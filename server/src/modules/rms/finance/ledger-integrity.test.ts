// Task 14.2.2 — final ledger integrity verification.
// Explicit, real-DB tests for: duplicate finalization/idempotency, verified-
// payment boundary, double-entry balance + immutability, currency/amount
// integrity, and transaction rollback/retry. No mocks of the verification
// boundary; the real transaction + idempotency mechanisms are exercised.
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { pool } from '../../../db/pool.js';
import { authenticateExistingAccountWithMfa } from '../../../test-fixtures/mfa-authenticated-account.js';
import { transaction } from '../../../db/tx.js';
import * as ledger from './ledger.repository.js';
import * as service from './finance.service.js';
import * as payments from '../../payments/payment.service.js';

const app = createApp({ nodeEnv: 'test' });

async function registerUser(role: string): Promise<{ id: string; token: string }> {
  const email = `li_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({
    firstName: 'Li', lastName: 'Tester', email, password, role, termsAccepted: true,
  });
  expect(reg.status, `role=${role} ${JSON.stringify(reg.body)}`).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at = NOW() WHERE identifier = $1 AND provider = 'email'`, [email]);
  await pool.query(`UPDATE users SET email_verified = TRUE, account_status = 'active', mfa_enrollment_required = FALSE WHERE email = $1`, [email]);
  const user = await pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email]);
  const userId = user.rows[0]!.id;
  await pool.query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, role]);
  const session = await authenticateExistingAccountWithMfa(app, {
    userId,
    email,
    password,
    provisionedRoles: [role],
  });
  return { id: userId, token: session.accessToken };
}

const created = { users: [] as string[], properties: [] as string[] };

afterAll(async () => {
  const props = created.properties;
  if (props.length) {
    await pool.query(`DELETE FROM allocation_reversals WHERE allocation_id IN (SELECT id FROM payment_allocations WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[])))`, [props]);
    await pool.query(`DELETE FROM payment_allocations WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM invoice_items WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM rent_ledger_entries WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM receipts WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM payment_transactions WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM invoices WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM tenancy_participants WHERE tenancy_id IN (SELECT id FROM tenancies WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM tenants WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM tenancies WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM units WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM properties WHERE id = ANY($1::uuid[])`, [props]);
  }
  // TRUNCATE bypasses the append-only triggers (migration 134).
  await pool.query(`TRUNCATE journal_entry_lines, journal_entries RESTART IDENTITY CASCADE`);
  for (const u of created.users) {
    await pool.query(`DELETE FROM user_roles WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM users WHERE id = $1`, [u]);
  }
});

async function seed(opts: { landlordId: string; tenantUserId: string }) {
  const prop = await pool.query<{ id: string }>(
    `INSERT INTO properties (title, property_type, address, city, county, created_by)
     VALUES ('LI Test','apartment','1 LI Rd','Nairobi','Nairobi',$1) RETURNING id`, [opts.landlordId]);
  const propertyId = prop.rows[0]!.id;
  created.properties.push(propertyId);
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [propertyId, opts.landlordId]);
  const unit = await pool.query<{ id: string }>(
    `INSERT INTO units (property_id, unit_number, unit_type, rent_amount, created_by) VALUES ($1,'L1','1_bedroom',10000,$2) RETURNING id`, [propertyId, opts.landlordId]);
  const unitId = unit.rows[0]!.id;
  const ten = await pool.query<{ id: string }>(
    `INSERT INTO tenancies (property_id, unit_id, status, start_date, rent_amount, rent_due_day, managed_by_user_id, created_by)
     VALUES ($1,$2,'active','2026-01-01',10000,1,$3,$3) RETURNING id`, [propertyId, unitId, opts.landlordId]);
  const tenancyId = ten.rows[0]!.id;
  const t = await pool.query<{ id: string }>(
    `INSERT INTO tenants (user_id, property_id, unit_id, tenancy_id, full_name, phone, status, created_by)
     VALUES ($1,$2,$3,$4,'LI Tenant','0722','active',$5) RETURNING id`, [opts.tenantUserId, propertyId, unitId, tenancyId, opts.landlordId]);
  const tenantId = t.rows[0]!.id;
  await pool.query(`INSERT INTO tenancy_participants (tenancy_id, user_id, role, is_primary, status, added_by) VALUES ($1,$2,'primary_tenant',TRUE,'active',$3)`, [tenancyId, opts.tenantUserId, opts.landlordId]);
  return { propertyId, unitId, tenancyId, tenantId };
}

async function makeInvoice(propertyId: string, unitId: string, tenancyId: string, tenantId: string, total: number, createdBy: string, currency = 'KES') {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO invoices (invoice_number, property_id, unit_id, tenant_id, tenancy_id, source, status, currency,
       billing_period_start, billing_period_end, due_date, subtotal, tax_amount, total_amount, amount_paid, amount_outstanding, created_by)
     VALUES ($1,$2,$3,$4,$5,'manual','issued',$6,'2026-01-01','2026-01-31','2026-01-01',$7,0,$7,0,$7,$8)
     RETURNING id`,
    [`LI-${Math.random().toString(36).slice(2, 10).toUpperCase()}`, propertyId, unitId, tenantId, tenancyId, currency, total, createdBy]);
  return r.rows[0]!.id;
}

async function makePayment(propertyId: string, tenantId: string, invoiceId: string, amount: number, createdBy: string, currency = 'KES', status = 'completed', providerTx = `TX-${Math.random().toString(36).slice(2, 10).toUpperCase()}`) {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO payment_transactions (transaction_reference, invoice_id, tenant_id, property_id, amount, currency, provider, provider_transaction_id, status, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,'mpesa',$7,$8,$9) RETURNING id`,
    [`PAY-${Math.random().toString(36).slice(2, 10).toUpperCase()}`, invoiceId, tenantId, propertyId, amount, currency, providerTx, status, createdBy]);
  return r.rows[0]!.id;
}

async function invoiceLike(id: string) {
  const { findInvoiceById } = await import('../billing/billing.repository.js');
  const inv = await findInvoiceById(id);
  if (!inv) throw new Error('invoice missing');
  return {
    id: inv.id, invoiceNumber: inv.invoiceNumber, propertyId: inv.propertyId,
    unitId: inv.unitId, tenantId: inv.tenantId, tenancyId: inv.tenancyId,
    currency: inv.currency, totalAmount: inv.totalAmount, amountPaid: inv.amountPaid,
    amountOutstanding: inv.amountOutstanding, billingPeriodStart: inv.billingPeriodStart,
    billingPeriodEnd: inv.billingPeriodEnd, dueDate: inv.dueDate, status: inv.status,
  };
}

// Every journal entry balances, evaluated per currency.
async function allEntriesBalancePerCurrency(): Promise<boolean> {
  const r = await pool.query<{ balanced: boolean }>(
    `SELECT (SUM(debit) = SUM(credit)) AS balanced
       FROM journal_entry_lines GROUP BY journal_entry_id, currency`,
  );
  return r.rows.every((x) => x.balanced);
}

async function entryCount(sourceType: string, sourceEventId: string): Promise<number> {
  const r = await pool.query<{ n: string }>(
    `SELECT COUNT(*)::text n FROM journal_entries WHERE source_type=$1 AND source_event_id=$2`,
    [sourceType, sourceEventId]);
  return Number(r.rows[0]!.n);
}

async function amountPaid(invoiceId: string): Promise<number> {
  const r = await pool.query<{ amount_paid: string }>(`SELECT amount_paid FROM invoices WHERE id=$1`, [invoiceId]);
  return Number(r.rows[0]!.amount_paid);
}

describe('14.2.2 duplicate finalization & idempotency', () => {
  it('repeated postVerifiedPayment posts one journal set and applies once', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makePayment(s.propertyId, s.tenantId, inv, 6000, landlord.id);

    // Re-read the invoice inside each post (as finalizePayment does FOR UPDATE).
    const post = () => transaction(async (client) => {
      const invLk = await invoiceLike(inv);
      return ledger.postVerifiedPayment(client, {
        payment: { id: pay, createdBy: landlord.id, provider: 'mpesa', providerTransactionId: 'DUP1' },
        invoice: invLk, amount: 6000, currency: 'KES', receiptReference: 'R-DUP', postedBy: landlord.id,
      });
    });

    const first = await post();
    const second = await post();
    // Consistent result, balances unchanged on the repeat.
    expect(second.newOutstanding).toBe(first.newOutstanding);
    expect(await amountPaid(inv)).toBe(6000);
    expect(await entryCount('payment', `payment:${pay}`)).toBe(1);
    expect(await entryCount('allocation', `payment:${pay}`)).toBe(1);
    expect(await allEntriesBalancePerCurrency()).toBe(true);
  }, 30_000);

  it('concurrent finalization yields exactly one effective posting', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makePayment(s.propertyId, s.tenantId, inv, 5000, landlord.id);
    const invLk = await invoiceLike(inv);
    const post = () => transaction((client) => ledger.postVerifiedPayment(client, {
      payment: { id: pay, createdBy: landlord.id, provider: 'mpesa', providerTransactionId: 'CONC1' },
      invoice: invLk, amount: 5000, currency: 'KES', receiptReference: 'R-CONC', postedBy: landlord.id,
    }));

    const results = await Promise.allSettled([post(), post()]);
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
    expect(await amountPaid(inv)).toBe(5000);
    const allocs = await pool.query<{ n: string }>(`SELECT COUNT(*)::text n FROM payment_allocations WHERE payment_transaction_id=$1`, [pay]);
    expect(Number(allocs.rows[0]!.n)).toBe(1);
    expect(await entryCount('payment', `payment:${pay}`)).toBe(1);
    expect(await allEntriesBalancePerCurrency()).toBe(true);
  }, 30_000);

  it('duplicate provider reference on the same payment cannot create a second event', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makePayment(s.propertyId, s.tenantId, inv, 5000, landlord.id, 'KES', 'completed', 'SAME-TXN');
    const invLk = await invoiceLike(inv);
    const post = () => transaction((client) => ledger.postVerifiedPayment(client, {
      payment: { id: pay, createdBy: landlord.id, provider: 'mpesa', providerTransactionId: 'SAME-TXN' },
      invoice: invLk, amount: 5000, currency: 'KES', receiptReference: 'R-SAME', postedBy: landlord.id,
    }));
    await post();
    await post();
    expect(await entryCount('payment', `payment:${pay}`)).toBe(1);
    expect(await amountPaid(inv)).toBe(5000);
  }, 30_000);
});

describe('14.2.2 verified-payment boundary', () => {
  it('pending and failed payments cannot be allocated', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pending = await makePayment(s.propertyId, s.tenantId, inv, 5000, landlord.id, 'KES', 'pending');
    const failed = await makePayment(s.propertyId, s.tenantId, inv, 5000, landlord.id, 'KES', 'failed');
    await expect(service.allocate(landlord.id, { paymentId: pending, invoiceId: inv, amount: 1000 })).rejects.toThrow(/verified/);
    await expect(service.allocate(landlord.id, { paymentId: failed, invoiceId: inv, amount: 1000 })).rejects.toThrow(/verified/);
    expect(await amountPaid(inv)).toBe(0);
    expect(await entryCount('payment', `payment:${pending}`)).toBe(0);
  }, 30_000);

  it('a transaction that later becomes verified posts exactly once', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makePayment(s.propertyId, s.tenantId, inv, 5000, landlord.id, 'KES', 'pending');
    await expect(service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 5000 })).rejects.toThrow(/verified/);

    // Becomes verified (authoritative state change), then posts once.
    await pool.query(`UPDATE payment_transactions SET status='completed' WHERE id=$1`, [pay]);
    const invLk = await invoiceLike(inv);
    const post = () => transaction((client) => ledger.postVerifiedPayment(client, {
      payment: { id: pay, createdBy: landlord.id, provider: 'mpesa', providerTransactionId: 'LATER1' },
      invoice: invLk, amount: 5000, currency: 'KES', receiptReference: 'R-LATER', postedBy: landlord.id,
    }));
    await post();
    await post();
    expect(await amountPaid(inv)).toBe(5000);
    expect(await entryCount('payment', `payment:${pay}`)).toBe(1);
    expect(await allEntriesBalancePerCurrency()).toBe(true);
  }, 30_000);
});

describe('14.2.2 double-entry integrity', () => {
  it('an unbalanced journal entry cannot be posted and writes nothing', async () => {
    const landlord = await registerUser('landlord');
    created.users.push(landlord.id);
    const before = await pool.query<{ n: string }>(`SELECT COUNT(*)::text n FROM journal_entries`);
    await expect(transaction((client) => ledger.postJournal(client, {
      sourceType: 'manual', sourceEventId: `unbal:${Date.now()}`, currency: 'KES',
      description: 'bad', postedBy: landlord.id,
      lines: [
        { account: 'CASH', debit: 100 },
        { account: 'RENTAL_INCOME', credit: 50 },
      ],
    }))).rejects.toThrow(/does not balance/);
    const after = await pool.query<{ n: string }>(`SELECT COUNT(*)::text n FROM journal_entries`);
    expect(Number(after.rows[0]!.n)).toBe(Number(before.rows[0]!.n));
  }, 30_000);

  it('duplicate source-event references do not create a second entry', async () => {
    const landlord = await registerUser('landlord');
    created.users.push(landlord.id);
    const key = `dup:${Date.now()}`;
    const post = () => transaction((client) => ledger.postJournal(client, {
      sourceType: 'manual', sourceEventId: key, currency: 'KES',
      description: 'dup', postedBy: landlord.id,
      lines: [{ account: 'CASH', debit: 100 }, { account: 'RENTAL_INCOME', credit: 100 }],
    }));
    const first = await post();
    const second = await post();
    expect(first).not.toBeNull();
    expect(second).toBeNull();
    expect(await entryCount('manual', key)).toBe(1);
  }, 30_000);

  it('the database rejects a directly inserted unbalanced entry at commit', async () => {
    const landlord = await registerUser('landlord');
    created.users.push(landlord.id);
    const key = `db-unbalanced:${Date.now()}`;
    await expect(transaction(async (client) => {
      const entry = await client.query<{ id: string }>(
        `INSERT INTO journal_entries (source_type, source_event_id, currency, posted_by)
         VALUES ('manual', $1, 'KES', $2) RETURNING id`,
        [key, landlord.id],
      );
      await client.query(
        `INSERT INTO journal_entry_lines (journal_entry_id, account_code, debit, credit, currency)
         VALUES ($1, 'CASH', 100, 0, 'KES'), ($1, 'RENTAL_INCOME', 0, 99, 'KES')`,
        [entry.rows[0]!.id],
      );
    })).rejects.toThrow(/must have non-empty, balanced lines/);
    expect(await entryCount('manual', key)).toBe(0);
  }, 30_000);

  it('the database accepts a valid multi-line entry in one transaction', async () => {
    const landlord = await registerUser('landlord');
    created.users.push(landlord.id);
    const key = `db-multiline:${Date.now()}`;
    await transaction(async (client) => {
      const entry = await client.query<{ id: string }>(
        `INSERT INTO journal_entries (source_type, source_event_id, currency, posted_by)
         VALUES ('manual', $1, 'KES', $2) RETURNING id`,
        [key, landlord.id],
      );
      await client.query(
        `INSERT INTO journal_entry_lines (journal_entry_id, account_code, debit, credit, currency)
         VALUES ($1, 'CASH', 60, 0, 'KES'),
                ($1, 'CASH', 40, 0, 'KES'),
                ($1, 'RENTAL_INCOME', 0, 100, 'KES')`,
        [entry.rows[0]!.id],
      );
    });
    const lines = await pool.query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM journal_entry_lines jel
        JOIN journal_entries je ON je.id = jel.journal_entry_id
       WHERE je.source_type = 'manual' AND je.source_event_id = $1`,
      [key],
    );
    expect(Number(lines.rows[0]!.n)).toBe(3);
  }, 30_000);

  it('posted journal lines and entries cannot be edited or deleted (append-only)', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makePayment(s.propertyId, s.tenantId, inv, 5000, landlord.id);
    const invLk = await invoiceLike(inv);
    await transaction((client) => ledger.postVerifiedPayment(client, {
      payment: { id: pay, createdBy: landlord.id, provider: 'mpesa', providerTransactionId: 'IMM1' },
      invoice: invLk, amount: 5000, currency: 'KES', receiptReference: 'R-IMM', postedBy: landlord.id,
    }));

    await expect(pool.query(`UPDATE journal_entry_lines SET debit = debit + 1 WHERE journal_entry_id = (SELECT id FROM journal_entries WHERE source_event_id = $1 LIMIT 1)`, [`payment:${pay}`])).rejects.toThrow(/append-only/);
    await expect(pool.query(`DELETE FROM journal_entry_lines WHERE journal_entry_id = (SELECT id FROM journal_entries WHERE source_event_id = $1 LIMIT 1)`, [`payment:${pay}`])).rejects.toThrow(/append-only/);
    await expect(pool.query(`DELETE FROM journal_entries WHERE source_event_id = $1`, [`payment:${pay}`])).rejects.toThrow(/append-only/);
    // Original entry is still present and intact.
    expect(await entryCount('payment', `payment:${pay}`)).toBe(1);
  }, 30_000);

  it('reversal entries are traceable to the original source and append-only', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makePayment(s.propertyId, s.tenantId, inv, 4000, landlord.id);
    const alloc = await service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 4000 });
    await service.reverse(landlord.id, alloc.allocationId, 'Charged in error');

    // Original allocation journal remains; a reversal journal is added (append-only).
    // (Manual allocate posts the allocation leg only; the receipt leg is posted by
    // finalizePayment, which is not part of this path.)
    expect(await entryCount('allocation', `manual:${alloc.allocationId}`)).toBe(1);
    expect(await entryCount('allocation_reversal', `reversal:${alloc.allocationId}`)).toBe(1);
    const rev = await pool.query<{ allocation_id: string }>(`SELECT allocation_id FROM allocation_reversals WHERE allocation_id=$1`, [alloc.allocationId]);
    expect(rev.rows.length).toBe(1);
    expect(await allEntriesBalancePerCurrency()).toBe(true);
  }, 30_000);
});

describe('14.2.2 currency & amount integrity', () => {
  it('rejects cross-currency allocation with no implicit conversion', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const usdInv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id, 'USD');
    const pay = await makePayment(s.propertyId, s.tenantId, usdInv, 5000, landlord.id, 'KES');
    await expect(service.allocate(landlord.id, { paymentId: pay, invoiceId: usdInv, amount: 1000 })).rejects.toThrow(/Currency mismatch/);
    expect(await amountPaid(usdInv)).toBe(0);
  }, 30_000);

  it('enforces available-funds and invoice-outstanding boundaries (0.01 precision)', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 1000, landlord.id);
    // Payment of 1000.10 → 1000 allocates, 0.10 unapplied; exact decimal math.
    const pay = await makePayment(s.propertyId, s.tenantId, inv, 1000.10, landlord.id);
    const res = await service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 1000 });
    expect(res.created).toBe(true);
    expect(await amountPaid(inv)).toBe(1000);
    const unapplied = await service.unapplied(landlord.id, {
      tenantId: s.tenantId,
      propertyId: s.propertyId,
    });
    expect(Number(unapplied.find((u) => u.currency === 'KES')!.amount)).toBe(0.10);

    // 1-cent over invoice outstanding is rejected; balances untouched.
    const inv2 = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 100, landlord.id);
    const pay2 = await makePayment(s.propertyId, s.tenantId, inv2, 200, landlord.id);
    await expect(service.allocate(landlord.id, { paymentId: pay2, invoiceId: inv2, amount: 100.01 })).rejects.toThrow(/exceeds invoice outstanding/);
    expect(await amountPaid(inv2)).toBe(0);
  }, 30_000);

  it('ledger and invoice balances agree after allocation (precision consistent)', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 3333.33, landlord.id);
    const pay = await makePayment(s.propertyId, s.tenantId, inv, 3333.33, landlord.id);
    await service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 3333.33 });
    const r = await pool.query<{ amount_paid: string; alloc: string }>(
      `SELECT i.amount_paid, (SELECT COALESCE(SUM(amount_allocated),0) FROM payment_allocations WHERE invoice_id=$1 AND status='active') AS alloc
         FROM invoices i WHERE i.id=$1`, [inv]);
    expect(Number(r.rows[0]!.amount_paid)).toBe(Number(r.rows[0]!.alloc));
    expect(await amountPaid(inv)).toBe(3333.33);
    expect(await allEntriesBalancePerCurrency()).toBe(true);
  }, 30_000);
});

describe('14.2.2 transaction rollback & retry', () => {
  it('a downstream failure rolls back the whole posting (no partial state) and retry succeeds', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makePayment(s.propertyId, s.tenantId, inv, 5000, landlord.id);
    const invLk = await invoiceLike(inv);

    // Posting succeeds, then a downstream step throws → entire tx rolls back.
    await expect(transaction(async (client) => {
      await ledger.postVerifiedPayment(client, {
        payment: { id: pay, createdBy: landlord.id, provider: 'mpesa', providerTransactionId: 'RB1' },
        invoice: invLk, amount: 5000, currency: 'KES', receiptReference: 'R-RB', postedBy: landlord.id,
      });
      throw new Error('downstream failure');
    })).rejects.toThrow('downstream failure');

    // No partial state: invoice untouched, no allocation, no journal.
    expect(await amountPaid(inv)).toBe(0);
    const allocs = await pool.query<{ n: string }>(`SELECT COUNT(*)::text n FROM payment_allocations WHERE payment_transaction_id=$1`, [pay]);
    expect(Number(allocs.rows[0]!.n)).toBe(0);
    expect(await entryCount('payment', `payment:${pay}`)).toBe(0);

    // Retry cleanly succeeds and applies exactly once.
    await transaction((client) => ledger.postVerifiedPayment(client, {
      payment: { id: pay, createdBy: landlord.id, provider: 'mpesa', providerTransactionId: 'RB1' },
      invoice: invLk, amount: 5000, currency: 'KES', receiptReference: 'R-RB', postedBy: landlord.id,
    }));
    expect(await amountPaid(inv)).toBe(5000);
    expect(await entryCount('payment', `payment:${pay}`)).toBe(1);
    expect(await allEntriesBalancePerCurrency()).toBe(true);
  }, 30_000);

  it('a journal line FK failure leaves no orphan entry (atomic) and retry works', async () => {
    const landlord = await registerUser('landlord');
    created.users.push(landlord.id);
    const key = `fk:${Date.now()}`;
    // Invalid account_code violates the FK on the second line insert.
    await expect(transaction((client) => ledger.postJournal(client, {
      sourceType: 'manual', sourceEventId: key, currency: 'KES',
      description: 'fk fail', postedBy: landlord.id,
      lines: [{ account: 'CASH', debit: 100 }, { account: 'NO_SUCH_ACCOUNT', credit: 100 }],
    }))).rejects.toThrow();
    // Entry insert rolled back with its lines — no orphan.
    expect(await entryCount('manual', key)).toBe(0);

    // Retry with valid accounts succeeds.
    await transaction((client) => ledger.postJournal(client, {
      sourceType: 'manual', sourceEventId: key, currency: 'KES',
      description: 'fk ok', postedBy: landlord.id,
      lines: [{ account: 'CASH', debit: 100 }, { account: 'RENTAL_INCOME', credit: 100 }],
    }));
    expect(await entryCount('manual', key)).toBe(1);
  }, 30_000);

  it('a failed allocation journal rolls back the allocation and invoice projection', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makePayment(s.propertyId, s.tenantId, inv, 5000, landlord.id);
    const key = `allocation-rollback:${Date.now()}`;

    await expect(transaction(async (client) => {
      const payment = await ledger.findPaymentForAllocation(client, pay);
      expect(payment?.status).toBe('completed');
      const { allocation } = await ledger.createAllocation(client, {
        paymentTransactionId: pay,
        invoiceId: inv,
        amountCents: 500000n,
        currency: 'KES',
        actor: landlord.id,
        idempotencyKey: key,
        sourceEvent: key,
      });
      await ledger.postJournal(client, {
        sourceType: 'allocation',
        sourceEventId: key,
        currency: 'KES',
        description: 'Injected journal failure',
        postedBy: landlord.id,
        lines: [
          { account: 'CUSTOMER_FUNDS', debit: 5000 },
          { account: 'MISSING_ACCOUNT', credit: 5000 },
        ],
      });
      await client.query(
        `UPDATE invoices SET amount_paid = 5000, amount_outstanding = 5000 WHERE id = $1`,
        [inv],
      );
      return allocation.id;
    })).rejects.toThrow();

    const allocations = await pool.query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM payment_allocations WHERE idempotency_key = $1`,
      [key],
    );
    expect(Number(allocations.rows[0]!.n)).toBe(0);
    expect(await amountPaid(inv)).toBe(0);
    expect(await entryCount('allocation', key)).toBe(0);
  }, 30_000);

  it('a second reversal of the same allocation is rejected and leaves state intact', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makePayment(s.propertyId, s.tenantId, inv, 4000, landlord.id);
    const alloc = await service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 4000 });
    await service.reverse(landlord.id, alloc.allocationId, 'first');
    await expect(service.reverse(landlord.id, alloc.allocationId, 'second')).rejects.toThrow(/not active/);
    const revs = await pool.query<{ n: string }>(`SELECT COUNT(*)::text n FROM allocation_reversals WHERE allocation_id=$1`, [alloc.allocationId]);
    expect(Number(revs.rows[0]!.n)).toBe(1);
    expect(await amountPaid(inv)).toBe(0);
    expect(await allEntriesBalancePerCurrency()).toBe(true);
  }, 30_000);
});

describe('manual allocation concurrency', () => {
  it('serializes competing payments that together exceed invoice outstanding', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const firstPayment = await makePayment(s.propertyId, s.tenantId, inv, 6000, landlord.id);
    const secondPayment = await makePayment(s.propertyId, s.tenantId, inv, 6000, landlord.id);

    const results = await Promise.allSettled([
      service.allocate(landlord.id, { paymentId: firstPayment, invoiceId: inv, amount: 6000 }),
      service.allocate(landlord.id, { paymentId: secondPayment, invoiceId: inv, amount: 6000 }),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);

    const allocated = await pool.query<{ total: string; count: string }>(
      `SELECT COALESCE(SUM(amount_allocated), 0)::text AS total, COUNT(*)::text AS count
         FROM payment_allocations
        WHERE invoice_id = $1 AND status = 'active'`,
      [inv],
    );
    expect(Number(allocated.rows[0]!.total)).toBe(6000);
    expect(Number(allocated.rows[0]!.count)).toBe(1);
    expect(await amountPaid(inv)).toBe(6000);
    expect(Number(allocated.rows[0]!.total)).toBeLessThanOrEqual(10000);
  }, 30_000);

  it('permits concurrent allocations whose combined amount is within outstanding', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const firstPayment = await makePayment(s.propertyId, s.tenantId, inv, 4000, landlord.id);
    const secondPayment = await makePayment(s.propertyId, s.tenantId, inv, 4000, landlord.id);

    const results = await Promise.all([
      service.allocate(landlord.id, { paymentId: firstPayment, invoiceId: inv, amount: 4000 }),
      service.allocate(landlord.id, { paymentId: secondPayment, invoiceId: inv, amount: 4000 }),
    ]);
    expect(results.every((result) => result.created)).toBe(true);
    const allocated = await pool.query<{ total: string; count: string }>(
      `SELECT COALESCE(SUM(amount_allocated), 0)::text AS total, COUNT(*)::text AS count
         FROM payment_allocations
        WHERE invoice_id = $1 AND status = 'active'`,
      [inv],
    );
    expect(Number(allocated.rows[0]!.total)).toBe(8000);
    expect(Number(allocated.rows[0]!.count)).toBe(2);
    expect(await amountPaid(inv)).toBe(8000);
    expect(Number(allocated.rows[0]!.total)).toBeLessThanOrEqual(10000);
  }, 30_000);

  it('returns the original allocation on a retry without changing financial totals', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 10000, landlord.id);
    const pay = await makePayment(s.propertyId, s.tenantId, inv, 5000, landlord.id);
    const request = {
      paymentId: pay,
      invoiceId: inv,
      amount: 5000,
      idempotencyKey: `manual-retry:${Date.now()}`,
    };

    const first = await service.allocate(landlord.id, request);
    const retry = await service.allocate(landlord.id, request);
    expect(first.created).toBe(true);
    expect(retry).toEqual({ allocationId: first.allocationId, created: false, allocated: 5000 });
    expect(await amountPaid(inv)).toBe(5000);
    expect(await entryCount('allocation', `manual:${first.allocationId}`)).toBe(1);
  }, 30_000);
});

describe('payment reversal accounting integrity', () => {
  it('fully reverses all allocations across invoices and posts compensating entries atomically', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const firstInvoice = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 3000, landlord.id);
    const secondInvoice = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 4000, landlord.id);
    const pay = await makePayment(s.propertyId, s.tenantId, firstInvoice, 7000, landlord.id);
    await transaction((client) => ledger.postJournal(client, {
      sourceType: 'payment',
      sourceEventId: `payment:${pay}`,
      currency: 'KES',
      description: 'Seed verified receipt',
      postedBy: landlord.id,
      lines: [
        { account: 'CASH', debit: 7000 },
        { account: 'CUSTOMER_FUNDS', credit: 7000 },
      ],
    }));
    await service.allocate(landlord.id, { paymentId: pay, invoiceId: firstInvoice, amount: 3000 });
    await service.allocate(landlord.id, { paymentId: pay, invoiceId: secondInvoice, amount: 4000 });

    const reversalId = await payments.recordPaymentReversal({
      paymentTransactionId: pay,
      reversalReference: `REV-FULL-${Date.now()}`,
      providerReversalId: `PROVIDER-REV-FULL-${Date.now()}`,
      amount: 7000,
      currency: 'KES',
      reason: 'Provider-confirmed full reversal',
      createdBy: landlord.id,
      providerPayload: { confirmed: true },
    });

    const state = await pool.query<{
      paymentStatus: string;
      reversalStatus: string;
    }>(
      `SELECT pt.status AS "paymentStatus", pr.status AS "reversalStatus"
         FROM payment_transactions pt
         JOIN payment_reversals pr ON pr.payment_transaction_id = pt.id
        WHERE pt.id = $1 AND pr.id = $2`,
      [pay, reversalId],
    );
    expect(state.rows[0]).toEqual({ paymentStatus: 'reversed', reversalStatus: 'completed' });
    expect(await amountPaid(firstInvoice)).toBe(0);
    expect(await amountPaid(secondInvoice)).toBe(0);
    const active = await pool.query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM payment_allocations
        WHERE payment_transaction_id = $1 AND status = 'active'`,
      [pay],
    );
    expect(Number(active.rows[0]!.n)).toBe(0);
    const reversals = await pool.query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM allocation_reversals ar
        JOIN payment_allocations pa ON pa.id = ar.allocation_id
       WHERE pa.payment_transaction_id = $1`,
      [pay],
    );
    expect(Number(reversals.rows[0]!.n)).toBe(2);
    expect(await entryCount('payment_reversal', reversalId)).toBe(1);
    expect(await allEntriesBalancePerCurrency()).toBe(true);
    await expect(payments.recordPaymentReversal({
      paymentTransactionId: pay,
      reversalReference: `REV-OVER-${Date.now()}`,
      amount: 1,
      reason: 'Attempt to reverse again',
      createdBy: landlord.id,
    })).rejects.toThrow(/Only completed payments can be reversed/);
  }, 30_000);

  it('allows partial reversal only from unapplied funds and prevents duplicate or excessive reversals', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 3000, landlord.id);
    const pay = await makePayment(s.propertyId, s.tenantId, inv, 5000, landlord.id);
    await transaction((client) => ledger.postJournal(client, {
      sourceType: 'payment',
      sourceEventId: `payment:${pay}`,
      currency: 'KES',
      description: 'Seed verified receipt',
      postedBy: landlord.id,
      lines: [
        { account: 'CASH', debit: 5000 },
        { account: 'CUSTOMER_FUNDS', credit: 5000 },
      ],
    }));
    await service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 3000 });
    const providerReference = `PROVIDER-REV-PART-${Date.now()}`;
    const firstReference = `REV-PART-${Date.now()}`;
    await payments.recordPaymentReversal({
      paymentTransactionId: pay,
      reversalReference: firstReference,
      providerReversalId: providerReference,
      amount: 1000,
      currency: 'KES',
      reason: 'Provider-confirmed partial reversal',
      createdBy: landlord.id,
      providerPayload: { confirmed: true },
    });
    await expect(payments.recordPaymentReversal({
      paymentTransactionId: pay,
      reversalReference: `REV-DUP-${Date.now()}`,
      providerReversalId: providerReference,
      amount: 1000,
      currency: 'KES',
      reason: 'Duplicate provider reference',
      createdBy: landlord.id,
    })).rejects.toThrow(/already been recorded/);
    await expect(payments.recordPaymentReversal({
      paymentTransactionId: pay,
      reversalReference: `REV-TOO-MUCH-${Date.now()}`,
      providerReversalId: `PROVIDER-REV-TOO-MUCH-${Date.now()}`,
      amount: 1001,
      currency: 'KES',
      reason: 'Exceeds unapplied balance',
      createdBy: landlord.id,
    })).rejects.toThrow(/Reverse the relevant invoice allocations/);

    const invoiceBeforeFullReversal = await pool.query<{ amount_paid: string; amount_outstanding: string }>(
      `SELECT amount_paid, amount_outstanding FROM invoices WHERE id = $1`,
      [inv],
    );
    expect(Number(invoiceBeforeFullReversal.rows[0]!.amount_paid)).toBe(3000);
    expect(Number(invoiceBeforeFullReversal.rows[0]!.amount_outstanding)).toBe(0);

    await payments.recordPaymentReversal({
      paymentTransactionId: pay,
      reversalReference: `REV-REMAINDER-${Date.now()}`,
      providerReversalId: `PROVIDER-REV-REMAINDER-${Date.now()}`,
      amount: 4000,
      currency: 'KES',
      reason: 'Provider-confirmed remaining reversal',
      createdBy: landlord.id,
      providerPayload: { confirmed: true },
    });
    expect(await amountPaid(inv)).toBe(0);
    const status = await pool.query<{ status: string }>(
      `SELECT status FROM payment_transactions WHERE id = $1`,
      [pay],
    );
    expect(status.rows[0]!.status).toBe('reversed');
    expect(await allEntriesBalancePerCurrency()).toBe(true);
  }, 30_000);

  it('rolls back reversal, allocation, invoice, and journal changes on a downstream failure', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const s = await seed({ landlordId: landlord.id, tenantUserId: tenant.id });
    const inv = await makeInvoice(s.propertyId, s.unitId, s.tenancyId, s.tenantId, 4000, landlord.id);
    const pay = await makePayment(s.propertyId, s.tenantId, inv, 4000, landlord.id);
    await transaction((client) => ledger.postJournal(client, {
      sourceType: 'payment',
      sourceEventId: `payment:${pay}`,
      currency: 'KES',
      description: 'Seed verified receipt',
      postedBy: landlord.id,
      lines: [
        { account: 'CASH', debit: 4000 },
        { account: 'CUSTOMER_FUNDS', credit: 4000 },
      ],
    }));
    const allocation = await service.allocate(landlord.id, { paymentId: pay, invoiceId: inv, amount: 4000 });
    const circularPayload: Record<string, unknown> = {};
    circularPayload.self = circularPayload;
    const reversalReference = `REV-ROLLBACK-${Date.now()}`;
    await expect(payments.recordPaymentReversal({
      paymentTransactionId: pay,
      reversalReference,
      providerReversalId: `PROVIDER-REV-ROLLBACK-${Date.now()}`,
      amount: 4000,
      reason: 'Injected failure after allocation row update',
      createdBy: landlord.id,
      providerPayload: circularPayload,
    })).rejects.toThrow();

    const unchanged = await pool.query<{
      paymentStatus: string;
      allocationStatus: string;
      reversalCount: string;
    }>(
      `SELECT pt.status AS "paymentStatus", pa.status AS "allocationStatus",
              (SELECT COUNT(*)::text FROM payment_reversals WHERE payment_transaction_id = pt.id) AS "reversalCount"
         FROM payment_transactions pt
         JOIN payment_allocations pa ON pa.payment_transaction_id = pt.id
        WHERE pt.id = $1 AND pa.id = $2`,
      [pay, allocation.allocationId],
    );
    expect(unchanged.rows[0]?.paymentStatus).toBe('completed');
    expect(unchanged.rows[0]?.allocationStatus).toBe('active');
    expect(unchanged.rows[0]?.reversalCount).toBe('0');
    const journal = await pool.query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM journal_entries
        WHERE source_type = 'payment_reversal'
          AND description = $1`,
      [`Provider-confirmed payment reversal ${reversalReference}`],
    );
    expect(journal.rows[0]!.n).toBe('0');
    expect(await amountPaid(inv)).toBe(4000);
  }, 30_000);
});