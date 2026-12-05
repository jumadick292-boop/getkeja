// Task 14.6.1 — financial statement accounting integrity & versioning closure.
// Focus: effective-dated (historical) reconstruction across period boundaries,
// ledger income/cash-movement tie-out, reissue correction-reason enforcement,
// and concurrency-safe versioning. Real DB + HTTP.
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { authenticateExistingAccountWithMfa } from '../../../test-fixtures/mfa-authenticated-account.js';
import { createApp } from '../../../app.js';
import { pool } from '../../../db/pool.js';
import * as ledger from '../finance/ledger.repository.js';
import * as finance from '../finance/finance.service.js';
import * as payments from '../../payments/payment.service.js';
import { transaction } from '../../../db/tx.js';

const app = createApp({ nodeEnv: 'test' });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const ST = '/api/v1/rms/statements';
const P = { start: '2026-11-01', end: '2026-11-30' }; // inclusive end -> exclusive 2026-12-01

const created = { users: [] as string[], properties: [] as string[] };
afterAll(async () => {
  const props = created.properties;
  if (props.length) {
    await pool.query(`DELETE FROM financial_statement_access WHERE statement_id IN (SELECT id FROM financial_statements WHERE property_id = ANY($1::uuid[]) OR property_ids && $1::uuid[])`, [props]);
    await pool.query(`DELETE FROM financial_statement_exports WHERE statement_id IN (SELECT id FROM financial_statements WHERE property_id = ANY($1::uuid[]) OR property_ids && $1::uuid[])`, [props]);
    await pool.query(`DELETE FROM financial_statements WHERE property_id = ANY($1::uuid[]) OR property_ids && $1::uuid[]`, [props]);
    await pool.query(`DELETE FROM expense_payments WHERE expense_id IN (SELECT id FROM property_expenses WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM expense_activity WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_expenses WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM allocation_reversals WHERE allocation_id IN (SELECT id FROM payment_allocations WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[])))`, [props]);
    await pool.query(`DELETE FROM payment_allocations WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM payment_transactions WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM invoices WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM properties WHERE id = ANY($1::uuid[])`, [props]);
  }
  await pool.query(`TRUNCATE journal_entry_lines, journal_entries RESTART IDENTITY CASCADE`);
  for (const u of created.users) { await pool.query(`DELETE FROM role_assignments WHERE user_id=$1`, [u]); await pool.query(`DELETE FROM users WHERE id=$1`, [u]); }
});

async function registerUser(role: string, extra: string[] = []): Promise<{ id: string; token: string }> {
  const email = `it_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({ firstName: 'It', lastName: 'T', email, password, role, termsAccepted: true });
  expect(reg.status, JSON.stringify(reg.body)).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at=NOW() WHERE identifier=$1 AND provider='email'`, [email]);
  await pool.query(`UPDATE users SET email_verified=TRUE, account_status='active', mfa_enrollment_required=FALSE WHERE email=$1`, [email]);
  const u = await pool.query<{ id: string }>(`SELECT id FROM users WHERE email=$1`, [email]);
  const id = u.rows[0]!.id; created.users.push(id);
  for (const r of [role, ...extra]) await pool.query(`INSERT INTO role_assignments (user_id, role_id, scope) VALUES ($1,$2,'global') ON CONFLICT DO NOTHING`, [id, r]);
  const session = await authenticateExistingAccountWithMfa(app, { userId: id, email, password });
  return { id, token: session.accessToken };
}
async function seedProperty(ownerId: string): Promise<string> {
  const p = await pool.query<{ id: string }>(
    `INSERT INTO properties (organisation_id, title, property_type, status, address, city, county, country, total_units, created_by)
     VALUES (NULL,'Integrity Prop','apartment','published','1 Rd','Nairobi','Nairobi','KE',1,$1) RETURNING id`, [ownerId]);
  const id = p.rows[0]!.id; created.properties.push(id);
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [id, ownerId]);
  return id;
}
let invSeq = 0;
async function insertInvoice(propertyId: string, createdBy: string, o: { total: number; currency?: string; issuedAt?: string; dueDate?: string }): Promise<string> {
  invSeq += 1;
  const r = await pool.query<{ id: string }>(
    `INSERT INTO invoices (invoice_number, property_id, tenant_id, currency, status, billing_period_start, billing_period_end, due_date, total_amount, amount_paid, amount_outstanding, issued_at, source, created_by)
     VALUES ($1,$2,NULL,$3,'issued','2026-10-01','2026-10-31',$4,$5,0,$5,$6,'manual',$7) RETURNING id`,
    [`INV-${Date.now()}-${invSeq}`, propertyId, o.currency ?? 'KES', o.dueDate ?? '2026-10-20', o.total, o.issuedAt ?? '2026-10-15', createdBy]);
  return r.rows[0]!.id;
}
async function insertPayment(propertyId: string, createdBy: string, o: { amount: number; currency?: string; date?: string }): Promise<string> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO payment_transactions (transaction_reference, property_id, tenant_id, amount, currency, provider, status, payment_date, created_by)
     VALUES ($1,$2,NULL,$3,$4,'mpesa','completed',$5,$6) RETURNING id`,
    [`PAY-${Date.now()}-${Math.random().toString(36).slice(2)}`, propertyId, o.amount, o.currency ?? 'KES', o.date ?? '2026-10-20', createdBy]);
  return r.rows[0]!.id;
}
async function insertAllocation(paymentId: string, invoiceId: string, createdBy: string, o: { amount: number; at?: string }): Promise<string> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO payment_allocations (payment_transaction_id, invoice_id, amount_allocated, currency, status, allocated_by, allocated_at, idempotency_key)
     VALUES ($1,$2,$3,'KES','active',$4,$5,$6) RETURNING id`,
    [paymentId, invoiceId, o.amount, createdBy, o.at ?? '2026-10-21', `k-${paymentId}-${Math.random().toString(36).slice(2)}`]);
  return r.rows[0]!.id;
}
let expSeq = 0;
async function insertExpense(propertyId: string, createdBy: string, o: { amount: number; approvedAt?: string }): Promise<string> {
  expSeq += 1;
  const r = await pool.query<{ id: string }>(
    `INSERT INTO property_expenses (property_id, category, description, amount, currency, expense_date, status, approved_by, approved_at, created_by, organisation_id)
     VALUES ($1,'other','Integrity Expense',$2,'KES','2026-10-10','approved',$3,$4,$3,(SELECT organisation_id FROM properties WHERE id=$1)) RETURNING id`,
    [propertyId, o.amount, createdBy, o.approvedAt ?? '2026-10-10']);
  return r.rows[0]!.id;
}
async function insertExpensePayment(expenseId: string, createdBy: string, o: { amount: number; date?: string; status?: string; reversedAt?: string | null }): Promise<string> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO expense_payments (expense_id, amount, currency, payment_method, payment_date, status, reversed_at, idempotency_key, source_event, created_by)
     VALUES ($1,$2,'KES','cash',$3,$4,$5,$6,$7,$8) RETURNING id`,
    [expenseId, o.amount, o.date ?? '2026-10-25', o.status ?? 'completed', o.reversedAt ?? null, `ep-${Math.random().toString(36).slice(2)}`, `ep-${expenseId}`, createdBy]);
  return r.rows[0]!.id;
}
function cur(snap: any, currency = 'KES') { return snap.currencies.find((c: any) => c.currency === currency); }
async function preview(token: string, propertyId: string) {
  return request(app).post(`${ST}/preview`).set(auth(token)).send({ scope: 'property', propertyId, preset: 'custom', custom: P });
}
async function gen(token: string, propertyId: string, extra: Record<string, unknown> = {}) {
  return request(app).post(ST).set(auth(token)).send({ scope: 'property', propertyId, preset: 'custom', custom: P, ...extra });
}

describe('14.6.1 — effective-dated receivables across periods', () => {
  it('reconstructs opening vs closing receivables from historical allocations', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const inv = await insertInvoice(propertyId, owner.id, { total: 10000, issuedAt: '2026-10-15' });
    const payOct = await insertPayment(propertyId, owner.id, { amount: 4000, date: '2026-10-20' });
    await insertAllocation(payOct, inv, owner.id, { amount: 4000, at: '2026-10-21' });
    const payNov = await insertPayment(propertyId, owner.id, { amount: 2000, date: '2026-11-10' });
    await insertAllocation(payNov, inv, owner.id, { amount: 2000, at: '2026-11-11' });

    const c = cur((await preview(owner.token, propertyId)).body.data);
    expect(c.opening.receivables).toBe(6000); // 10000 - 4000 allocated before Nov
    expect(c.closing.receivables).toBe(4000); // 10000 - 6000 allocated before Dec
    expect(c.period.rentInvoiced).toBe(0); // invoice issued before the period
    expect(c.period.rentReceived).toBe(2000); // only the Nov receipt
    expect(c.period.rentAllocated).toBe(2000); // only the Nov allocation
  });

  it('treats a mid-period allocation reversal as active at opening but not at closing', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const inv = await insertInvoice(propertyId, owner.id, { total: 10000, issuedAt: '2026-10-01' });
    const pay = await insertPayment(propertyId, owner.id, { amount: 10000, date: '2026-10-05' });
    const alloc = await insertAllocation(pay, inv, owner.id, { amount: 10000, at: '2026-10-06' });
    await pool.query(`UPDATE payment_allocations SET status='reversed' WHERE id=$1`, [alloc]);
    await pool.query(`INSERT INTO allocation_reversals (allocation_id, amount, currency, reason, reversed_by, reversed_at) VALUES ($1,10000,'KES','test',$2,'2026-11-05')`, [alloc, owner.id]);

    const c = cur((await preview(owner.token, propertyId)).body.data);
    expect(c.opening.receivables).toBe(0); // allocation still active at Nov start
    expect(c.closing.receivables).toBe(10000); // reversed before Dec -> restored
    expect(c.period.refunds).toBe(10000);
  });
});

describe('14.6.1 — effective-dated supplier reversals across periods', () => {
  it('reinstates payable and reverses supplier cash when the reversal lands in a later period', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const e = await insertExpense(propertyId, owner.id, { amount: 3000, approvedAt: '2026-10-10' });
    await insertExpensePayment(e, owner.id, { amount: 1000, date: '2026-10-25', status: 'reversed', reversedAt: '2026-11-05' });

    const c = cur((await preview(owner.token, propertyId)).body.data);
    expect(c.period.expenseReversals).toBe(1000);
    expect(c.opening.payables).toBe(2000); // 3000 approved - 1000 paid before Nov
    expect(c.closing.payables).toBe(3000); // reversal reinstates the payable
    expect(c.closing.cash).toBe(0); // -1000 opening + 1000 reversal
  });
});

describe('14.6.1 — ledger tie-out (income & cash movement)', () => {
  it('ties RENTAL_INCOME to invoiced and cash movement to source', async () => {
    await pool.query(`TRUNCATE journal_entry_lines, journal_entries, allocation_reversals, payment_allocations, payment_transactions, expense_payments, property_expenses, invoices RESTART IDENTITY CASCADE`);
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const dates = await pool.query<{ today: string; tomorrow: string }>(
      `SELECT CURRENT_DATE::text AS today, (CURRENT_DATE + 1)::text AS tomorrow`,
    );
    const today = dates.rows[0]!.today;
    const tomorrow = dates.rows[0]!.tomorrow;
    const inv = await insertInvoice(propertyId, owner.id, { total: 10000, issuedAt: today });
    const pay = await insertPayment(propertyId, owner.id, { amount: 4000, date: today });
    await insertAllocation(pay, inv, owner.id, { amount: 4000, at: today });
    await pool.query(`UPDATE invoices SET amount_paid=4000, amount_outstanding=6000, status='partially_paid' WHERE id=$1`, [inv]);
    const e = await insertExpense(propertyId, owner.id, { amount: 3000, approvedAt: today });
    await insertExpensePayment(e, owner.id, { amount: 1000, date: today });
    await transaction(async (client) => {
      await ledger.postJournal(client, { sourceType: 'invoice', sourceEventId: `inv:${inv}`, currency: 'KES', description: 'inv', postedBy: owner.id, lines: [{ account: 'RENTAL_RECEIVABLE', debit: 10000 }, { account: 'RENTAL_INCOME', credit: 10000 }] });
      await ledger.postJournal(client, { sourceType: 'payment', sourceEventId: `pay:${pay}`, currency: 'KES', description: 'pay', postedBy: owner.id, lines: [{ account: 'CASH', debit: 4000 }, { account: 'CUSTOMER_FUNDS', credit: 4000 }] });
      await ledger.postJournal(client, { sourceType: 'allocation', sourceEventId: `al:${pay}`, currency: 'KES', description: 'al', postedBy: owner.id, lines: [{ account: 'CUSTOMER_FUNDS', debit: 4000 }, { account: 'RENTAL_RECEIVABLE', credit: 4000 }] });
      await ledger.postJournal(client, { sourceType: 'expense', sourceEventId: `exp:${e}`, currency: 'KES', description: 'exp', postedBy: owner.id, lines: [{ account: 'EXPENSES', debit: 3000 }, { account: 'ACCOUNTS_PAYABLE', credit: 3000 }] });
      await ledger.postJournal(client, { sourceType: 'expense_payment', sourceEventId: `ep:${e}`, currency: 'KES', description: 'ep', postedBy: owner.id, lines: [{ account: 'ACCOUNTS_PAYABLE', debit: 1000 }, { account: 'CASH', credit: 1000 }] });
    });
    const snap = (await request(app).post(`${ST}/preview`).set(auth(owner.token)).send({
      scope: 'property',
      propertyId,
      preset: 'custom',
      custom: { start: today, end: tomorrow },
    })).body.data;
    const checks: Array<{ name: string; status: string }> = snap.reconciliation.checks;
    const byName = new Map<string, { status: string }>();
    for (const check of checks) byName.set(check.name, check);
    expect(byName.get('ledger-income')!.status, JSON.stringify(byName.get('ledger-income'))).toBe('balanced');
    expect(byName.get('ledger-cash-movement')!.status, JSON.stringify(byName.get('ledger-cash-movement'))).toBe('balanced');
    expect(snap.reconciliation.status).toBe('balanced');
  });

  it('reconciles a completed payment reversal in historical cash and customer-funds balances', async () => {
    await pool.query(`TRUNCATE journal_entry_lines, journal_entries, allocation_reversals, payment_allocations, payment_reversals, payment_transactions, expense_payments, property_expenses, invoices RESTART IDENTITY CASCADE`);
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const dates = await pool.query<{ today: string; tomorrow: string }>(
      `SELECT CURRENT_DATE::text AS today, (CURRENT_DATE + 1)::text AS tomorrow`,
    );
    const today = dates.rows[0]!.today;
    const tomorrow = dates.rows[0]!.tomorrow;
    const invoice = await insertInvoice(propertyId, owner.id, { total: 4000, issuedAt: today });
    const pay = await insertPayment(propertyId, owner.id, { amount: 4000, date: today });
    await transaction((client) => ledger.postJournal(client, {
      sourceType: 'payment',
      sourceEventId: `pay:${pay}`,
      currency: 'KES',
      description: 'Seed verified receipt',
      postedBy: owner.id,
      lines: [
        { account: 'CASH', debit: 4000 },
        { account: 'CUSTOMER_FUNDS', credit: 4000 },
      ],
    }));
    await finance.allocate(owner.id, { paymentId: pay, invoiceId: invoice, amount: 4000 });
    await payments.recordPaymentReversal({
      paymentTransactionId: pay,
      reversalReference: `REV-STATEMENT-${Date.now()}`,
      providerReversalId: `PROVIDER-REV-STATEMENT-${Date.now()}`,
      amount: 4000,
      currency: 'KES',
      reason: 'Provider-confirmed full reversal',
      createdBy: owner.id,
    });

    const response = await request(app).post(`${ST}/preview`).set(auth(owner.token)).send({
      scope: 'property',
      propertyId,
      preset: 'custom',
      custom: { start: today, end: tomorrow },
    });
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    const snapshot = response.body.data;
    const c = cur(snapshot);
    expect(c.period.rentReceived).toBe(4000);
    expect(c.period.paymentReversals).toBe(4000);
    expect(c.period.refunds).toBe(4000);
    expect(c.closing.cash).toBe(0);
    expect(c.closing.unapplied).toBe(0);
    expect(c.closing.receivables).toBe(4000);
    for (const name of ['cash-movement', 'allocations-coverage', 'ledger-cash', 'ledger-unapplied', 'ledger-cash-movement']) {
      expect(snapshot.reconciliation.checks.find((check: any) => check.name === name)?.status, name).toBe('balanced');
    }
    expect(snapshot.transactions.some((item: any) => item.sourceType === 'payment_reversal')).toBe(true);
  }, 30_000);
});

describe('14.6.1 — reissue governance & concurrency', () => {
  it('requires a correction reason to reissue and records the new version', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    await insertInvoice(propertyId, owner.id, { total: 1000, issuedAt: '2026-11-15' });
    const g1 = await gen(owner.token, propertyId);
    expect(g1.body.data.version).toBe(1);
    // Missing reason -> rejected.
    const bad = await gen(owner.token, propertyId);
    expect(bad.status).toBe(400);
    // With reason -> v2.
    const g2 = await gen(owner.token, propertyId, { correctionReason: 'correcting opening balance' });
    expect(g2.status).toBe(201);
    expect(g2.body.data.version).toBe(2);
  });

  it('serializes concurrent generation into distinct versions with one active statement', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    await insertInvoice(propertyId, owner.id, { total: 1000, issuedAt: '2026-11-15' });
    const [a, b] = await Promise.all([gen(owner.token, propertyId, { correctionReason: 'concurrent' }), gen(owner.token, propertyId, { correctionReason: 'concurrent' })]);
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    const versions = [a.body.data.version, b.body.data.version].sort();
    expect(versions).toEqual([1, 2]);
    const hist = await request(app).get(`${ST}?propertyId=${propertyId}`).set(auth(owner.token));
    const issued = hist.body.data.data.filter((r: any) => r.status === 'issued');
    expect(issued.length).toBe(1);
    expect(hist.body.data.data.length).toBe(2);
  });
});

describe('14.6.1 — authorization regression', () => {
  it('denies outsiders preview and generation', async () => {
    const owner = await registerUser('landlord');
    const other = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    await insertInvoice(propertyId, owner.id, { total: 1000, issuedAt: '2026-11-15' });
    expect((await preview(other.token, propertyId)).status).toBe(403);
    expect((await gen(other.token, propertyId)).status).toBe(403);
  });
});