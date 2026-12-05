// Finance service (Task 14.2): allocation, reversal, balances, reconciliation.
// Authorization is resource-scoped (owner/manager for property; tenant own).
import { ForbiddenError, NotFoundError, ValidationError, ConflictError } from '../../../shared/errors.js';
import { transaction } from '../../../db/tx.js';
import type { PoolClient } from 'pg';
import { pool } from '../../../db/pool.js';
import * as authz from '../../auth/authorization.service.js';
import { findPropertyOwnerships, findPropertyAssignments } from '../../auth/auth.repository.js';
import * as billingRepo from '../billing/billing.repository.js';
import { toCents, centsToNumber } from '../billing/billing.calculations.js';
import * as ledger from './ledger.repository.js';
import { enqueueOutboxEventTransactional } from '../../auth/transactional-outbox.service.js';

async function canManageProperty(userId: string, propertyId: string): Promise<boolean> {
  const basic = await authz.canAccessProperty(userId, propertyId);
  if (!basic.allowed) return false;
  const ownerships = await findPropertyOwnerships(propertyId);
  if (ownerships.some((o) => o.userId === userId && o.status === 'active')) return true;
  const assignments = await findPropertyAssignments(propertyId);
  return assignments.some(
    (a) => a.userId === userId && a.status === 'active' &&
      (!a.effectiveFrom || new Date(a.effectiveFrom) <= new Date()) &&
      (!a.effectiveTo || new Date(a.effectiveTo) >= new Date()) &&
      (a.assignmentType === 'property_manager' || a.assignmentType === 'letting_agent'),
  );
}

async function assertCanViewInvoice(userId: string, invoice: billingRepo.GeneratedInvoiceRow): Promise<void> {
  if (await canManageProperty(userId, invoice.propertyId)) return;
  if (invoice.tenancyId && (await authz.canAccessTenancy(userId, invoice.tenancyId)).allowed) return;
  throw new ForbiddenError('You do not have access to this invoice');
}

async function assertCanManageInvoice(userId: string, invoice: billingRepo.GeneratedInvoiceRow): Promise<void> {
  if (!(await canManageProperty(userId, invoice.propertyId))) {
    throw new ForbiddenError('Only the property owner or an authorized manager may manage finances');
  }
}

async function loadInvoice(invoiceId: string): Promise<billingRepo.GeneratedInvoiceRow> {
  const inv = await billingRepo.findInvoiceById(invoiceId);
  if (!inv) throw new NotFoundError('Invoice');
  return inv;
}

async function loadInvoiceForUpdate(
  client: PoolClient,
  invoiceId: string,
): Promise<billingRepo.GeneratedInvoiceRow> {
  const result = await client.query<billingRepo.GeneratedInvoiceRow>(
    `SELECT ${billingRepo.INVOICE_COLUMNS}
       FROM invoices
      WHERE id = $1
      FOR UPDATE`,
    [invoiceId],
  );
  const invoice = result.rows[0];
  if (!invoice) throw new NotFoundError('Invoice');
  return invoice;
}

const PAYABLE = new Set(['issued', 'partially_paid', 'overdue']);

export async function invoiceSummary(userId: string, invoiceId: string) {
  const invoice = await loadInvoice(invoiceId);
  await assertCanViewInvoice(userId, invoice);
  return transaction(async (client) => {
    const allocated = await ledger.allocatedCentsForInvoice(client, invoiceId);
    const total = toCents(invoice.totalAmount);
    const derivedOutstanding = total - allocated;
    return {
      invoiceId,
      invoiceNumber: invoice.invoiceNumber,
      status: invoice.status,
      currency: invoice.currency,
      total: centsToNumber(total),
      allocated: centsToNumber(allocated),
      storedAmountPaid: Number(invoice.amountPaid),
      storedOutstanding: Number(invoice.amountOutstanding),
      derivedOutstanding: centsToNumber(derivedOutstanding),
    };
  });
}

export async function invoiceAllocations(userId: string, invoiceId: string) {
  const invoice = await loadInvoice(invoiceId);
  await assertCanViewInvoice(userId, invoice);
  return ledger.listAllocationsByInvoice(invoiceId);
}

export async function unapplied(userId: string, filters: { tenantId?: string; propertyId?: string }) {
  // Unapplied funds are property-scoped financial records. Never permit the
  // empty filter case to expose every customer's balance to any authenticated user.
  if (!filters.propertyId || !(await canManageProperty(userId, filters.propertyId))) {
    throw new ForbiddenError('A managed property scope is required');
  }
  return ledger.unappliedFunds(filters);
}

/**
 * Manually allocate a verified (completed) payment to an eligible invoice.
 * Validates currency, payer, available balance and invoice outstanding; atomic
 * and idempotent.
 */
export async function allocate(userId: string, input: {
  paymentId: string;
  invoiceId: string;
  amount: number;
  idempotencyKey?: string;
  notes?: string | null;
}): Promise<{ allocationId: string; created: boolean; allocated: number }> {
  const amountCents = toCents(input.amount);
  if (amountCents <= 0n) throw new ValidationError('Allocation amount must be positive');
  const key = input.idempotencyKey ?? `manual:${input.paymentId}:${input.invoiceId}:${amountCents.toString()}`;
  const requestedInvoice = await loadInvoice(input.invoiceId);
  await assertCanManageInvoice(userId, requestedInvoice);

  return transaction(async (client) => {
    // Keep the lock order consistent with autoAllocate: payment, then invoice.
    const payment = await ledger.findPaymentForAllocation(client, input.paymentId);
    if (!payment) throw new NotFoundError('Payment transaction');
    if (!(await canManageProperty(userId, payment.propertyId))) {
      throw new ForbiddenError('Not authorized to allocate this payment');
    }
    if (payment.status !== 'completed') {
      throw new ConflictError('Only verified (completed) payments can be allocated');
    }

    const invoice = await loadInvoiceForUpdate(client, input.invoiceId);
    await assertCanManageInvoice(userId, invoice);

    // Idempotency first: an existing allocation with this key is returned as-is
    // (no re-validation, no double effect).
    const existing = await client.query<{ id: string }>(
      `SELECT id FROM payment_allocations WHERE idempotency_key = $1`,
      [key],
    );
    if (existing.rows[0]) {
      return { allocationId: existing.rows[0].id, created: false, allocated: centsToNumber(amountCents) };
    }

    if (payment.currency !== invoice.currency) {
      throw new ValidationError(`Currency mismatch: payment ${payment.currency} vs invoice ${invoice.currency}`);
    }
    if (!PAYABLE.has(invoice.status)) {
      throw new ConflictError(`Invoice is ${invoice.status} and cannot receive allocations`);
    }
    if (payment.tenantId && invoice.tenantId && payment.tenantId !== invoice.tenantId) {
      throw new ForbiddenError('Payment payer does not match the invoice tenant');
    }

    const available = toCents(payment.amount) - (await ledger.allocatedCentsForPayment(client, payment.id));
    if (amountCents > available) {
      throw new ValidationError(`Allocation ${centsToNumber(amountCents)} exceeds available unapplied ${centsToNumber(available)}`);
    }
    const allocatedBefore = await ledger.allocatedCentsForInvoice(client, invoice.id);
    const outstanding = toCents(invoice.totalAmount) - allocatedBefore;
    if (amountCents > outstanding) {
      throw new ValidationError(`Allocation ${centsToNumber(amountCents)} exceeds invoice outstanding ${centsToNumber(outstanding)}`);
    }

    const key2 = key;
    const { allocation, created } = await ledger.createAllocation(client, {
      paymentTransactionId: payment.id,
      invoiceId: invoice.id,
      amountCents,
      currency: invoice.currency,
      actor: userId,
      idempotencyKey: key2,
      sourceEvent: `manual:${payment.id}:${invoice.id}`,
      notes: input.notes ?? null,
    });
    if (!created) {
      return { allocationId: allocation.id, created: false, allocated: centsToNumber(amountCents) };
    }

    await ledger.postJournal(client, {
      sourceType: 'allocation',
      sourceEventId: `manual:${allocation.id}`,
      currency: invoice.currency,
      description: `Manual allocation to ${invoice.invoiceNumber}`,
      postedBy: userId,
      lines: [
        { account: 'CUSTOMER_FUNDS', debit: centsToNumber(amountCents) },
        { account: 'RENTAL_RECEIVABLE', credit: centsToNumber(amountCents) },
      ],
    });

    const newPaid = allocatedBefore + amountCents;
    const newOutstanding = toCents(invoice.totalAmount) - newPaid;
    const status = newOutstanding <= 0n ? 'paid' : 'partially_paid';
    await client.query(
      `UPDATE invoices SET amount_paid = $2, amount_outstanding = $3, status = $4, updated_by = $5, updated_at = NOW() WHERE id = $1`,
      [invoice.id, centsToNumber(newPaid), centsToNumber(newOutstanding < 0n ? 0n : newOutstanding), status, userId],
    );

    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `allocation.created:${allocation.id}`,
      eventType: 'payment.allocated',
      category: 'billing',
      priority: 'normal',
      recipientUserIds: invoice.tenantId ? [invoice.tenantId] : [],
      organisationId: null,
      resourceType: 'invoice',
      resourceId: invoice.id,
      payload: { invoiceId: invoice.id, paymentId: payment.id, amount: centsToNumber(amountCents), currency: invoice.currency, deepLink: `/tenant/invoices/${invoice.id}` },
      channels: ['in_app'],
      classification: 'best_effort',
    });

    return { allocationId: allocation.id, created: true, allocated: centsToNumber(amountCents) };
  });
}

/**
 * Automatic allocation policy: oldest eligible issued invoice first, restricted
 * to the verified payer, tenancy and currency. Never crosses tenancy/currency.
 */
export async function autoAllocate(userId: string, paymentId: string): Promise<{ allocations: number; allocated: number; unapplied: number }> {
  return transaction(async (client) => {
    const payment = await ledger.findPaymentForAllocation(client, paymentId);
    if (!payment) throw new NotFoundError('Payment transaction');
    if (!(await canManageProperty(userId, payment.propertyId))) throw new ForbiddenError('Not authorized to allocate this payment');
    if (payment.status !== 'completed') throw new ConflictError('Only verified payments can be allocated');
    const available0 = toCents(payment.amount) - (await ledger.allocatedCentsForPayment(client, payment.id));
    if (available0 <= 0n) return { allocations: 0, allocated: 0, unapplied: 0 };

    const invoices = await client.query<billingRepo.GeneratedInvoiceRow>(
      `SELECT ${billingRepo.INVOICE_COLUMNS}
       FROM invoices
      WHERE status = ANY($1::invoice_status[]) AND currency = $2
        AND property_id = $3 AND tenant_id IS NOT DISTINCT FROM $4::uuid
      ORDER BY billing_period_start ASC
      FOR UPDATE`,
      [Array.from(PAYABLE), payment.currency, payment.propertyId, payment.tenantId],
    );

    let available = available0;
    let count = 0;
    let totalAllocated = 0n;
    for (const inv of invoices.rows) {
      if (available <= 0n) break;
      const allocatedBefore = await ledger.allocatedCentsForInvoice(client, inv.id);
      const outstanding = toCents(inv.totalAmount) - allocatedBefore;
      if (outstanding <= 0n) continue;
      const take = available < outstanding ? available : outstanding;
      const { created } = await ledger.createAllocation(client, {
        paymentTransactionId: payment.id,
        invoiceId: inv.id,
        amountCents: take,
        currency: payment.currency,
        actor: userId,
        idempotencyKey: `auto:${payment.id}:${inv.id}`,
        sourceEvent: `auto:${payment.id}`,
      });
      if (created) {
        await ledger.postJournal(client, {
          sourceType: 'allocation',
          sourceEventId: `auto:${payment.id}:${inv.id}`,
          currency: payment.currency,
          description: `Auto allocation to ${inv.invoiceNumber}`,
          postedBy: userId,
          lines: [
            { account: 'CUSTOMER_FUNDS', debit: centsToNumber(take) },
            { account: 'RENTAL_RECEIVABLE', credit: centsToNumber(take) },
          ],
        });
        const newPaid = allocatedBefore + take;
        const newOut = toCents(inv.totalAmount) - newPaid;
        await client.query(
          `UPDATE invoices SET amount_paid=$2, amount_outstanding=$3, status=$4, updated_at=NOW() WHERE id=$1`,
          [inv.id, centsToNumber(newPaid), centsToNumber(newOut < 0n ? 0n : newOut), newOut <= 0n ? 'paid' : 'partially_paid'],
        );
        available -= take;
        totalAllocated += take;
        count += 1;
      }
    }
    return { allocations: count, allocated: centsToNumber(totalAllocated), unapplied: centsToNumber(available) };
  });
}

export async function reverse(userId: string, allocationId: string, reason: string) {
  if (!reason || !reason.trim()) throw new ValidationError('A reason is required to reverse an allocation');
  const alloc = await ledger.findAllocationById(allocationId);
  if (!alloc) throw new NotFoundError('Allocation');
  const invoice = await loadInvoice(alloc.invoiceId);
  await assertCanManageInvoice(userId, invoice);
  return transaction(async (client) => {
    const result = await ledger.reverseAllocation(client, { allocationId, reason: reason.trim(), actor: userId });
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `allocation.reversed:${allocationId}`,
      eventType: 'allocation.reversed',
      category: 'billing',
      priority: 'high',
      recipientUserIds: invoice.tenantId ? [invoice.tenantId] : [],
      organisationId: null,
      resourceType: 'invoice',
      resourceId: invoice.id,
      payload: { invoiceId: invoice.id, allocationId, amount: result.amount, currency: result.currency, reason, deepLink: `/tenant/invoices/${invoice.id}` },
      channels: ['in_app'],
      classification: 'critical',
    });
    return result;
  });
}

export async function transactionDetail(userId: string, paymentId: string) {
  const payment = await pool.query(
    `SELECT id, invoice_id AS "invoiceId", tenant_id AS "tenantId", property_id AS "propertyId",
            amount, currency, provider, status, provider_transaction_id AS "providerTransactionId",
            payment_date AS "paymentDate", created_at AS "createdAt"
       FROM payment_transactions WHERE id = $1`,
    [paymentId],
  );
  const row = payment.rows[0] as Record<string, unknown> | undefined;
  if (!row) throw new NotFoundError('Payment transaction');
  const propId = row.propertyId as string;
  const tenancyId = row.tenantId ? null : null;
  void tenancyId;
  if (!(await canManageProperty(userId, propId))) {
    // Fall back to tenant access via the invoice's tenancy.
    const inv = row.invoiceId ? await billingRepo.findInvoiceById(row.invoiceId as string) : undefined;
    if (!inv || !(await authz.canAccessTenancy(userId, inv.tenancyId)).allowed) {
      throw new ForbiddenError('Not authorized');
    }
  }
  const allocations = await ledger.listAllocationsByInvoice(row.invoiceId as string);
  return { transaction: row, allocations };
}

export async function ledgerEntries(userId: string, filters: { currency?: string; limit?: number; offset?: number }) {
  if (!(await authz.hasFinancialAdminAccess(userId))) {
    throw new ForbiddenError('Platform financial administrator access required');
  }
  return ledger.listJournalEntries(filters);
}

export async function ledgerEntryLines(userId: string, entryId: string) {
  if (!(await authz.hasFinancialAdminAccess(userId))) {
    throw new ForbiddenError('Platform financial administrator access required');
  }
  return ledger.listJournalLines(entryId);
}

export async function propertyActivity(userId: string, propertyId: string) {
  if (!(await canManageProperty(userId, propertyId))) throw new ForbiddenError('Not authorized');
  const invoices = await billingRepo.listInvoices({ propertyId, limit: 100 });
  const unappliedRows = await ledger.unappliedFunds({ propertyId });
  return { invoices, unapplied: unappliedRows };
}

export async function reconcile(userId: string, invoiceId: string) {
  const invoice = await loadInvoice(invoiceId);
  await assertCanViewInvoice(userId, invoice);
  return transaction(async (client) => {
    const allocated = await ledger.allocatedCentsForInvoice(client, invoiceId);
    const derivedOutstanding = toCents(invoice.totalAmount) - allocated;
    const storedOutstanding = toCents(invoice.amountOutstanding);
    return {
      invoiceId,
      currency: invoice.currency,
      total: centsToNumber(toCents(invoice.totalAmount)),
      allocated: centsToNumber(allocated),
      derivedOutstanding: centsToNumber(derivedOutstanding),
      storedOutstanding: centsToNumber(storedOutstanding),
      balanced: derivedOutstanding === storedOutstanding,
    };
  });
}

export type { PoolClient };
