// Financial ledger repository (Task 14.2).
//
// Append-only double-entry journal + payment allocations. Monetary math uses
// integer cents (bigint) via billing.calculations; no float totals. All callers
// pass a transaction client so journal + allocation + invoice updates commit
// atomically.
import type { PoolClient } from 'pg';
import { pool } from '../../../db/pool.js';
import { toCents, centsToNumber } from '../billing/billing.calculations.js';

export interface JournalLineInput {
  account: string; // ledger_accounts.code
  debit?: number | string;
  credit?: number | string;
  memo?: string | null;
}

export interface PostedJournal {
  id: string;
  entryNumber: string;
}

export function walletInvoiceReceivableAccount(
  movingJobId: string | null,
  marketplaceRequestId: string | null,
): 'RENTAL_RECEIVABLE' | 'MARKETPLACE_AR' {
  return movingJobId || marketplaceRequestId
    ? 'MARKETPLACE_AR'
    : 'RENTAL_RECEIVABLE';
}

/**
 * Post a balanced journal entry. Idempotent on (source_type, source_event_id):
 * if the same source event is processed again, returns null and writes nothing.
 * Throws if lines do not balance in their currency.
 */
export async function postJournal(
  client: PoolClient,
  input: {
    sourceType: string;
    sourceEventId: string;
    currency: string;
    description: string;
    postedBy: string | null;
    lines: JournalLineInput[];
  },
): Promise<PostedJournal | null> {
  if (input.lines.length === 0) {
    throw new Error(`Journal entry ${input.sourceType}:${input.sourceEventId} requires at least one line`);
  }

  // Validate balance in cents.
  let debit = 0n;
  let credit = 0n;
  for (const l of input.lines) {
    debit += toCents(l.debit ?? 0);
    credit += toCents(l.credit ?? 0);
  }
  if (debit !== credit) {
    throw new Error(`Journal entry ${input.sourceType}:${input.sourceEventId} does not balance (debit ${debit} != credit ${credit})`);
  }

  const ins = await client.query<{ id: string; entry_number: string }>(
    `INSERT INTO journal_entries (source_type, source_event_id, currency, description, posted_by)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (source_type, source_event_id) DO NOTHING
     RETURNING id, entry_number::text AS "entry_number"`,
    [input.sourceType, input.sourceEventId, input.currency, input.description, input.postedBy],
  );
  const row = ins.rows[0];
  if (!row) return null; // already posted for this source event

  for (const l of input.lines) {
    // eslint-disable-next-line no-await-in-loop
    await client.query(
      `INSERT INTO journal_entry_lines (journal_entry_id, account_code, debit, credit, currency, memo)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [row.id, l.account, centsToNumber(toCents(l.debit ?? 0)), centsToNumber(toCents(l.credit ?? 0)), input.currency, l.memo ?? null],
    );
  }
  return { id: row.id, entryNumber: row.entry_number };
}

export interface AllocationRow {
  id: string;
  paymentTransactionId: string;
  invoiceId: string;
  amountAllocated: string;
  currency: string;
  status: string;
  createdAt: Date;
}

/**
 * Create an allocation idempotently by idempotency_key. Returns the allocation
 * row and whether it was newly created (false on duplicate).
 */
export async function createAllocation(
  client: PoolClient,
  input: {
    paymentTransactionId: string;
    invoiceId: string;
    amountCents: bigint;
    currency: string;
    actor: string;
    idempotencyKey: string;
    sourceEvent: string;
    notes?: string | null;
  },
): Promise<{ allocation: AllocationRow; created: boolean }> {
  const ins = await client.query<AllocationRow>(
    `INSERT INTO payment_allocations (
       payment_transaction_id, invoice_id, amount_allocated, currency, status,
       allocated_by, idempotency_key, source_event, notes
     ) VALUES ($1,$2,$3,$4,'active',$5,$6,$7,$8)
     ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
     RETURNING id, payment_transaction_id AS "paymentTransactionId",
       invoice_id AS "invoiceId", amount_allocated AS "amountAllocated",
       currency, status, allocated_at AS "createdAt"`,
    [
      input.paymentTransactionId, input.invoiceId,
      centsToNumber(input.amountCents), input.currency, input.actor,
      input.idempotencyKey, input.sourceEvent, input.notes ?? null,
    ],
  );
  if (ins.rows[0]) return { allocation: ins.rows[0], created: true };
  const existing = await client.query<AllocationRow>(
    `SELECT id, payment_transaction_id AS "paymentTransactionId",
       invoice_id AS "invoiceId", amount_allocated AS "amountAllocated",
       currency, status, allocated_at AS "createdAt"
     FROM payment_allocations WHERE idempotency_key = $1`,
    [input.idempotencyKey],
  );
  return { allocation: existing.rows[0]!, created: false };
}

export interface InvoiceLike {
  id: string;
  invoiceNumber: string;
  propertyId: string;
  unitId: string | null;
  tenantId: string | null;
  tenancyId: string | null;
  currency: string;
  totalAmount: string;
  amountPaid: string;
  amountOutstanding: string;
  billingPeriodStart: string;
  billingPeriodEnd: string;
  dueDate: string;
  status: string;
}

/**
 * Apply a verified payment to an invoice through the ledger. Posts the receipt
 * journal (Dr Cash / Cr Customer Funds) and, for the allocated portion, the
 * allocation journal (Dr Customer Funds / Cr Rental Receivable), records the
 * allocation, updates the invoice balance and writes the legacy
 * rent_ledger_entries row. Idempotent per payment.
 *
 * Returns the allocated/unapplied split and the new invoice status/outstanding.
 */
export async function postVerifiedPayment(
  client: PoolClient,
  input: {
    payment: { id: string; createdBy: string | null; provider: string; providerTransactionId: string | null };
    invoice: InvoiceLike;
    amount: number; // total received
    currency: string;
    receiptReference: string;
    postedBy: string | null;
  },
): Promise<{ allocated: number; unapplied: number; newOutstanding: number; newStatus: string }> {
  const amountCents = toCents(input.amount);
  const outstandingCents = toCents(input.invoice.amountOutstanding);
  const allocatedCents = amountCents < outstandingCents ? amountCents : outstandingCents;
  const unappliedCents = amountCents - allocatedCents;
  const currency = input.currency || input.invoice.currency || 'KES';

  // Entry A: money received (Dr Cash / Cr Customer Funds liability).
  await postJournal(client, {
    sourceType: 'payment',
    sourceEventId: `payment:${input.payment.id}`,
    currency,
    description: `Payment ${input.payment.providerTransactionId ?? input.payment.id} received`,
    postedBy: input.postedBy,
    lines: [
      { account: 'CASH', debit: centsToNumber(amountCents), memo: input.receiptReference },
      { account: 'CUSTOMER_FUNDS', credit: centsToNumber(amountCents) },
    ],
  });

  let newPaidCents = toCents(input.invoice.amountPaid);
  let newOutstandingCents = outstandingCents;
  let applied = false;

  if (allocatedCents > 0n) {
    const { created } = await createAllocation(client, {
      paymentTransactionId: input.payment.id,
      invoiceId: input.invoice.id,
      amountCents: allocatedCents,
      currency,
      actor: input.postedBy ?? 'system',
      idempotencyKey: `alloc:payment:${input.payment.id}`,
      sourceEvent: `payment:${input.payment.id}`,
    });

    if (created) {
      // Entry B: apply funds (Dr Customer Funds / Cr Rental Receivable).
      await postJournal(client, {
        sourceType: 'allocation',
        sourceEventId: `payment:${input.payment.id}`,
        currency,
        description: `Allocate to invoice ${input.invoice.invoiceNumber}`,
        postedBy: input.postedBy,
        lines: [
          { account: 'CUSTOMER_FUNDS', debit: centsToNumber(allocatedCents) },
          { account: 'RENTAL_RECEIVABLE', credit: centsToNumber(allocatedCents) },
        ],
      });

      newPaidCents += allocatedCents;
      newOutstandingCents = outstandingCents - allocatedCents;
      if (newOutstandingCents < 0n) newOutstandingCents = 0n;
      applied = true;
    }
    // If the allocation already existed (retry/concurrent), do not re-apply.
  }

  const newStatus = newOutstandingCents <= 0n ? 'paid' : 'partially_paid';

  // Mutate the invoice and write the legacy ledger row only when this call
  // actually applied new funds (never on an idempotent retry).
  if (applied) {
    await client.query(
      `UPDATE invoices SET status = $2, amount_paid = $3, amount_outstanding = $4,
         updated_by = $5, updated_at = NOW() WHERE id = $1`,
      [input.invoice.id, newStatus, centsToNumber(newPaidCents), centsToNumber(newOutstandingCents), input.postedBy ?? 'system'],
    );

    // Legacy ledger row (kept for existing consumers/tests).
    await client.query(
      `INSERT INTO rent_ledger_entries (
        tenancy_id, tenant_id, property_id, unit_id, invoice_id, entry_type,
        amount, currency, billing_period_start, billing_period_end, due_date,
        payment_date, reference, notes, created_by
      ) VALUES ($1,$2,$3,$4,$5,'payment',$6,$7,$8,$9,$10,NOW(),$11,$12,$13)`,
      [
        input.invoice.tenancyId, input.invoice.tenantId, input.invoice.propertyId, input.invoice.unitId,
        input.invoice.id, centsToNumber(allocatedCents), currency,
        input.invoice.billingPeriodStart, input.invoice.billingPeriodEnd, input.invoice.dueDate,
        input.receiptReference,
        `${input.payment.provider} payment ${input.payment.providerTransactionId ?? input.payment.id}`,
        input.postedBy ?? 'system',
      ],
    );
  }

  return {
    allocated: centsToNumber(allocatedCents),
    unapplied: centsToNumber(unappliedCents),
    newOutstanding: centsToNumber(newOutstandingCents),
    newStatus,
  };
}

export interface AllocationDetail extends AllocationRow {
  invoiceNumber: string | null;
  reversedAt: Date | null;
}

export async function listAllocationsByInvoice(invoiceId: string): Promise<AllocationDetail[]> {
  const r = await pool.query<AllocationDetail>(
    `SELECT pa.id, pa.payment_transaction_id AS "paymentTransactionId",
            pa.invoice_id AS "invoiceId", pa.amount_allocated AS "amountAllocated",
            pa.currency, pa.status, pa.reversed_at AS "reversedAt",
            pa.allocated_at AS "createdAt", i.invoice_number AS "invoiceNumber"
       FROM payment_allocations pa
       LEFT JOIN invoices i ON i.id = pa.invoice_id
      WHERE pa.invoice_id = $1
      ORDER BY pa.allocated_at DESC`,
    [invoiceId],
  );
  return r.rows;
}

export async function findAllocationById(id: string): Promise<AllocationDetail | undefined> {
  const r = await pool.query<AllocationDetail>(
    `SELECT pa.id, pa.payment_transaction_id AS "paymentTransactionId",
            pa.invoice_id AS "invoiceId", pa.amount_allocated AS "amountAllocated",
            pa.currency, pa.status, pa.reversed_at AS "reversedAt",
            pa.allocated_at AS "createdAt", i.invoice_number AS "invoiceNumber"
       FROM payment_allocations pa
       LEFT JOIN invoices i ON i.id = pa.invoice_id
      WHERE pa.id = $1`,
    [id],
  );
  return r.rows[0];
}

/** Sum of active (not reversed) allocations for an invoice, in cents. */
export async function allocatedCentsForInvoice(client: PoolClient, invoiceId: string): Promise<bigint> {
  const r = await client.query<{ total: string | null }>(
    `SELECT COALESCE(SUM(amount_allocated), 0)::text AS total
       FROM payment_allocations WHERE invoice_id = $1 AND status = 'active'`,
    [invoiceId],
  );
  return toCents(r.rows[0]?.total ?? '0');
}

/** Sum of active allocations for a payment transaction, in cents. */
export async function allocatedCentsForPayment(client: PoolClient, paymentId: string): Promise<bigint> {
  const r = await client.query<{ total: string | null }>(
    `SELECT COALESCE(SUM(amount_allocated), 0)::text AS total
       FROM payment_allocations WHERE payment_transaction_id = $1 AND status = 'active'`,
    [paymentId],
  );
  return toCents(r.rows[0]?.total ?? '0');
}

export interface PaymentForAllocation {
  id: string;
  tenantId: string | null;
  propertyId: string;
  amount: string;
  currency: string;
  status: string;
  createdBy: string | null;
  provider: string;
}

export async function findPaymentForAllocation(client: PoolClient, paymentId: string): Promise<PaymentForAllocation | undefined> {
  const r = await client.query<PaymentForAllocation>(
    `SELECT id, tenant_id AS "tenantId", property_id AS "propertyId",
            amount, currency, status, created_by AS "createdBy", provider
       FROM payment_transactions WHERE id = $1 FOR UPDATE`,
    [paymentId],
  );
  return r.rows[0];
}

/** Unapplied funds per tenant+currency = completed payments - active allocations. */
export async function unappliedFunds(filters: { tenantId?: string; propertyId?: string }): Promise<Array<{ tenantId: string | null; currency: string; amount: string }>> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let i = 1;
  if (filters.tenantId) { conditions.push(`pt.tenant_id = $${i++}`); values.push(filters.tenantId); }
  if (filters.propertyId) { conditions.push(`pt.property_id = $${i++}`); values.push(filters.propertyId); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const r = await pool.query<{ tenantId: string | null; currency: string; amount: string }>(
    `WITH received AS (
       SELECT pt.tenant_id, pt.currency, COALESCE(SUM(pt.amount),0) AS total
         FROM payment_transactions pt ${where} AND pt.status = 'completed'
        GROUP BY pt.tenant_id, pt.currency
     ), allocated AS (
       SELECT pt.tenant_id, pa.currency, COALESCE(SUM(pa.amount_allocated),0) AS total
         FROM payment_allocations pa
         JOIN payment_transactions pt ON pt.id = pa.payment_transaction_id
        WHERE pa.status = 'active' AND pt.property_id = $${values.indexOf(filters.propertyId!) + 1}
          ${filters.tenantId ? `AND pt.tenant_id = $${values.indexOf(filters.tenantId) + 1}` : ''}
        GROUP BY pt.tenant_id, pa.currency
     )
     SELECT r.tenant_id AS "tenantId", r.currency, (r.total - COALESCE(a.total,0))::text AS amount
       FROM received r
       LEFT JOIN allocated a ON a.tenant_id = r.tenant_id AND a.currency = r.currency
      WHERE (r.total - COALESCE(a.total,0)) > 0`,
    values,
  );
  return r.rows;
}

export async function listJournalEntries(filters: { currency?: string; limit?: number; offset?: number }): Promise<Array<Record<string, unknown>>> {
  const values: unknown[] = [];
  let i = 1;
  let where = '';
  if (filters.currency) { where = `WHERE currency = $${i++}`; values.push(filters.currency); }
  values.push(filters.limit ?? 50, filters.offset ?? 0);
  const r = await pool.query(
    `SELECT je.id, je.entry_number AS "entryNumber", je.source_type AS "sourceType",
            je.source_event_id AS "sourceEventId", je.currency, je.description,
            je.posted_at AS "postedAt",
            COALESCE(SUM(jel.debit),0) AS "totalDebit",
            COALESCE(SUM(jel.credit),0) AS "totalCredit"
       FROM journal_entries je
       LEFT JOIN journal_entry_lines jel ON jel.journal_entry_id = je.id
       ${where}
      GROUP BY je.id
      ORDER BY je.posted_at DESC
      LIMIT $${i++} OFFSET $${i++}`,
    values,
  );
  return r.rows;
}

export async function listJournalLines(journalEntryId: string): Promise<Array<Record<string, unknown>>> {
  const r = await pool.query(
    `SELECT account_code AS "accountCode", debit, credit, currency, memo
       FROM journal_entry_lines WHERE journal_entry_id = $1 ORDER BY account_code`,
    [journalEntryId],
  );
  return r.rows;
}

/** Reverse an allocation: mark reversed, record reversal, post reversing journal. */
export async function reverseAllocation(
  client: PoolClient,
  input: { allocationId: string; reason: string; actor: string; providerPayload?: Record<string, unknown> },
): Promise<{ amount: number; currency: string; invoiceId: string }> {
  const alloc = await client.query<AllocationDetail>(
    `SELECT pa.id, pa.payment_transaction_id AS "paymentTransactionId",
            pa.invoice_id AS "invoiceId", pa.amount_allocated AS "amountAllocated",
            pa.currency, pa.status, pa.reversed_at AS "reversedAt",
            pa.allocated_at AS "createdAt"
       FROM payment_allocations pa
      WHERE pa.id = $1 FOR UPDATE`,
    [input.allocationId],
  );
  const a = alloc.rows[0];
  if (!a) throw new Error('Allocation not found');
  if (a.status !== 'active') throw new Error('Allocation is not active');

  const amountCents = toCents(a.amountAllocated);

  await client.query(
    `UPDATE payment_allocations SET status = 'reversed', reversed_at = NOW() WHERE id = $1`,
    [a.id],
  );
  await client.query(
    `INSERT INTO allocation_reversals (allocation_id, amount, currency, reason, reversed_by, provider_payload)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [a.id, centsToNumber(amountCents), a.currency, input.reason, input.actor, JSON.stringify(input.providerPayload ?? {})],
  );

  const payment = await client.query<{ provider: string; createdBy: string | null }>(
    `SELECT provider::text AS provider, created_by AS "createdBy"
       FROM payment_transactions WHERE id=$1`,
    [a.paymentTransactionId],
  );
  const invoiceType = await client.query<{ movingJobId: string | null; marketplaceRequestId: string | null }>(
    `SELECT moving_job_id AS "movingJobId", marketplace_request_id AS "marketplaceRequestId"
       FROM invoices WHERE id=$1`,
    [a.invoiceId],
  );
  const receivableAccount = walletInvoiceReceivableAccount(
    invoiceType.rows[0]?.movingJobId ?? null,
    invoiceType.rows[0]?.marketplaceRequestId ?? null,
  );

  if (payment.rows[0]?.provider === 'wallet') {
    const customerId = payment.rows[0].createdBy;
    if (!customerId) throw new Error('Wallet payment has no customer owner');
    const wallet = await client.query<{ id: string }>(
      `SELECT id FROM wallet_accounts
       WHERE owner_type='user' AND owner_user_id=$1 AND purpose='customer' AND status='active'
       FOR UPDATE LIMIT 1`,
      [customerId],
    );
    if (!wallet.rows[0]) throw new Error('Customer wallet account not found');
    await client.query(
      `INSERT INTO wallet_ledger_entries (
         wallet_account_id,direction,balance_class,amount,currency,transaction_type,
         source_type,source_event_id,reversal_of_entry_id,payment_transaction_id,
         invoice_id,property_id,metadata
       ) VALUES ($1,'credit','available',$2,'KES','wallet_allocation_reversal',
                 'wallet_allocation_reversal',$3,NULL,$4,$5,$6,$7)
       ON CONFLICT (wallet_account_id,source_type,source_event_id) DO NOTHING`,
      [wallet.rows[0].id, amountCents.toString(),
       `wallet-allocation-reversal:${a.id}`, a.paymentTransactionId, a.invoiceId,
       null, JSON.stringify({ allocationId: a.id })],
    );
    await postJournal(client, {
      sourceType: 'allocation_reversal',
      sourceEventId: `reversal:${a.id}`,
      currency: a.currency,
      description: `Reverse wallet allocation ${a.id}: ${input.reason}`,
      postedBy: input.actor,
      lines: [
        { account: receivableAccount, debit: centsToNumber(amountCents) },
        { account: 'WALLET_FUNDS', credit: centsToNumber(amountCents) },
      ],
    });
  } else {
    await postJournal(client, {
      sourceType: 'allocation_reversal',
      sourceEventId: `reversal:${a.id}`,
      currency: a.currency,
      description: `Reverse allocation ${a.id}: ${input.reason}`,
      postedBy: input.actor,
      lines: [
        { account: receivableAccount, debit: centsToNumber(amountCents) },
        { account: 'CUSTOMER_FUNDS', credit: centsToNumber(amountCents) },
      ],
    });
  }

  // Restore invoice outstanding.
  const inv = await client.query<{ totalAmount: string; amountPaid: string }>(
    `SELECT total_amount AS "totalAmount", amount_paid AS "amountPaid" FROM invoices WHERE id = $1 FOR UPDATE`,
    [a.invoiceId],
  );
  const invRow = inv.rows[0]!;
  const newPaidCents = toCents(invRow.amountPaid) - amountCents;
  const outstandingCents = toCents(invRow.totalAmount) - (newPaidCents < 0n ? 0n : newPaidCents);
  const newStatus = outstandingCents <= 0n ? 'paid' : (newPaidCents <= 0n ? 'issued' : 'partially_paid');
  await client.query(
    `UPDATE invoices SET amount_paid = $2, amount_outstanding = $3, status = $4, updated_at = NOW() WHERE id = $1`,
    [a.invoiceId, centsToNumber(newPaidCents < 0n ? 0n : newPaidCents), centsToNumber(outstandingCents), newStatus],
  );

  return { amount: centsToNumber(amountCents), currency: a.currency, invoiceId: a.invoiceId };
}

export async function reverseAllocationPartially(
  client: PoolClient,
  input: {
    allocationId: string;
    amountCents: bigint;
    reason: string;
    actor: string;
    sourceEventId: string;
  },
): Promise<{ amount: number; currency: string; invoiceId: string }> {
  const alloc = await client.query<AllocationDetail>(
    `SELECT pa.id, pa.payment_transaction_id AS "paymentTransactionId",
            pa.invoice_id AS "invoiceId", pa.amount_allocated AS "amountAllocated",
            pa.currency, pa.status, pa.reversed_at AS "reversedAt",
            pa.allocated_at AS "createdAt", i.invoice_number AS "invoiceNumber"
       FROM payment_allocations pa
       LEFT JOIN invoices i ON i.id=pa.invoice_id
      WHERE pa.id=$1 FOR UPDATE`,
    [input.allocationId],
  );
  const a = alloc.rows[0];
  if (!a) throw new Error('Allocation not found');
  if (a.status !== 'active') throw new Error('Allocation is not active');
  const allocatedCents = toCents(a.amountAllocated);
  if (input.amountCents <= 0n || input.amountCents > allocatedCents) {
    throw new Error('Partial allocation reversal amount is invalid');
  }

  const remainingAllocationCents = allocatedCents - input.amountCents;
  if (remainingAllocationCents === 0n) {
    await client.query(
      `UPDATE payment_allocations SET status='reversed', reversed_at=NOW() WHERE id=$1`,
      [a.id],
    );
  } else {
    await client.query(
      `UPDATE payment_allocations SET amount_allocated=$2, updated_at=NOW() WHERE id=$1`,
      [a.id, centsToNumber(remainingAllocationCents)],
    );
  }
  await client.query(
    `INSERT INTO allocation_reversals (allocation_id, amount, currency, reason, reversed_by, provider_payload)
     VALUES ($1,$2,$3,$4,$5,'{}')`,
    [a.id, centsToNumber(input.amountCents), a.currency, input.reason, input.actor],
  );

  const payment = await client.query<{ provider: string; createdBy: string | null }>(
    `SELECT provider::text AS provider, created_by AS "createdBy"
       FROM payment_transactions WHERE id=$1`,
    [a.paymentTransactionId],
  );
  const invoiceType = await client.query<{ movingJobId: string | null; marketplaceRequestId: string | null }>(
    `SELECT moving_job_id AS "movingJobId", marketplace_request_id AS "marketplaceRequestId"
       FROM invoices WHERE id=$1`,
    [a.invoiceId],
  );
  const receivableAccount = walletInvoiceReceivableAccount(
    invoiceType.rows[0]?.movingJobId ?? null,
    invoiceType.rows[0]?.marketplaceRequestId ?? null,
  );

  if (payment.rows[0]?.provider === 'wallet') {
    const customerId = payment.rows[0].createdBy;
    if (!customerId) throw new Error('Wallet payment has no customer owner');
    const wallet = await client.query<{ id: string }>(
      `SELECT id FROM wallet_accounts
       WHERE owner_type='user' AND owner_user_id=$1 AND purpose='customer' AND status='active'
       FOR UPDATE LIMIT 1`,
      [customerId],
    );
    if (!wallet.rows[0]) throw new Error('Customer wallet account not found');
    await client.query(
      `INSERT INTO wallet_ledger_entries (
         wallet_account_id,direction,balance_class,amount,currency,transaction_type,
         source_type,source_event_id,reversal_of_entry_id,payment_transaction_id,
         invoice_id,property_id,metadata
       ) VALUES ($1,'credit','available',$2,'KES','wallet_allocation_reversal',
                 'wallet_allocation_reversal',$3,NULL,$4,$5,NULL,$6)
       ON CONFLICT (wallet_account_id,source_type,source_event_id) DO NOTHING`,
      [wallet.rows[0].id, input.amountCents.toString(),
       input.sourceEventId, a.paymentTransactionId, a.invoiceId,
       JSON.stringify({ allocationId: a.id, partial: true })],
    );
  }

  await postJournal(client, {
    sourceType: 'allocation_reversal',
    sourceEventId: `${input.sourceEventId}:${a.id}`,
    currency: a.currency,
    description: `Partial reverse allocation ${a.id}: ${input.reason}`,
    postedBy: input.actor,
    lines: [
      { account: receivableAccount, debit: centsToNumber(input.amountCents) },
      {
        account: payment.rows[0]?.provider === 'wallet' ? 'WALLET_FUNDS' : 'CUSTOMER_FUNDS',
        credit: centsToNumber(input.amountCents),
      },
    ],
  });

  const inv = await client.query<{ totalAmount: string; amountPaid: string }>(
    `SELECT total_amount AS "totalAmount", amount_paid AS "amountPaid"
       FROM invoices WHERE id=$1 FOR UPDATE`,
    [a.invoiceId],
  );
  const invRow = inv.rows[0]!;
  const newPaidCents = toCents(invRow.amountPaid) - input.amountCents;
  const safePaidCents = newPaidCents < 0n ? 0n : newPaidCents;
  const outstandingCents = toCents(invRow.totalAmount) - safePaidCents;
  const newStatus = outstandingCents <= 0n
    ? 'paid'
    : safePaidCents <= 0n
      ? 'issued'
      : 'partially_paid';
  await client.query(
    `UPDATE invoices SET amount_paid=$2, amount_outstanding=$3, status=$4, updated_at=NOW()
     WHERE id=$1`,
    [a.invoiceId, centsToNumber(safePaidCents),
     centsToNumber(outstandingCents < 0n ? 0n : outstandingCents), newStatus],
  );
  return { amount: centsToNumber(input.amountCents), currency: a.currency, invoiceId: a.invoiceId };
}
