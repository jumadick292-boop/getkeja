// Task 14.6 — landlord statements & financial reporting (real DB + HTTP).
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { authenticateExistingAccountWithMfa } from '../../../test-fixtures/mfa-authenticated-account.js';
import { createApp } from '../../../app.js';
import { pool } from '../../../db/pool.js';
import * as ledger from '../finance/ledger.repository.js';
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
  const email = `st_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({ firstName: 'St', lastName: 'T', email, password, role, termsAccepted: true });
  expect(reg.status, JSON.stringify(reg.body)).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at=NOW() WHERE identifier=$1 AND provider='email'`, [email]);
  await pool.query(`UPDATE users SET email_verified=TRUE, account_status='active', mfa_enrollment_required=FALSE WHERE email=$1`, [email]);
  const u = await pool.query<{ id: string }>(`SELECT id FROM users WHERE email=$1`, [email]);
  const id = u.rows[0]!.id; created.users.push(id);
  for (const r of [role, ...extra]) await pool.query(`INSERT INTO role_assignments (user_id, role_id, scope) VALUES ($1,$2,'global') ON CONFLICT DO NOTHING`, [id, r]);
  const session = await authenticateExistingAccountWithMfa(app, { userId: id, email, password });
  return { id, token: session.accessToken };
}
async function seedProperty(ownerId: string, organisationId: string | null = null): Promise<string> {
  const p = await pool.query<{ id: string }>(
    `INSERT INTO properties (organisation_id, title, property_type, status, address, city, county, country, total_units, created_by)
     VALUES ($1,'Stmt Prop','apartment','published','1 Rd','Nairobi','Nairobi','KE',1,$2) RETURNING id`, [organisationId, ownerId]);
  const id = p.rows[0]!.id; created.properties.push(id);
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [id, ownerId]);
  return id;
}
async function createOrg(name: string): Promise<string> {
  const o = await pool.query<{ id: string }>(`INSERT INTO organisations (name, slug, type) VALUES ($1,$2,'property_management') RETURNING id`, [name, `s-${Date.now()}-${Math.random().toString(36).slice(2)}`]);
  return o.rows[0]!.id;
}
async function addOrgMember(orgId: string, userId: string, status = 'active') {
  await pool.query(`INSERT INTO organisation_members (organisation_id, user_id, role, status) VALUES ($1,$2,'admin',$3)`, [orgId, userId, status]);
  await pool.query(
    `INSERT INTO role_assignments (user_id, role_id, scope, organization_id)
     VALUES ($1, 'organization_admin', 'organization', $2)`,
    [userId, orgId],
  );
}
let invSeq = 0;
async function insertInvoice(propertyId: string, createdBy: string, o: { total: number; currency?: string; issuedAt?: string; dueDate?: string; status?: string; tenantId?: string | null }): Promise<string> {
  invSeq += 1;
  const cur = o.currency ?? 'KES';
  const issued = o.issuedAt ?? '2026-11-15';
  const due = o.dueDate ?? '2026-11-20';
  const status = o.status ?? 'issued';
  const outstanding = status === 'paid' ? 0 : o.total;
  const r = await pool.query<{ id: string }>(
    `INSERT INTO invoices (invoice_number, property_id, tenant_id, currency, status, billing_period_start, billing_period_end, due_date, total_amount, amount_paid, amount_outstanding, issued_at, source, created_by)
     VALUES ($1,$2,$3,$4,$5,'2026-11-01','2026-11-30',$6,$7,$8,$9,$10,'manual',$11) RETURNING id`,
    [`INV-${Date.now()}-${invSeq}`, propertyId, o.tenantId ?? null, cur, status, due, o.total, status === 'paid' ? o.total : 0, outstanding, issued, createdBy]);
  return r.rows[0]!.id;
}
async function insertPayment(propertyId: string, createdBy: string, o: { amount: number; currency?: string; date?: string; status?: string; tenantId?: string | null }): Promise<string> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO payment_transactions (transaction_reference, property_id, tenant_id, amount, currency, provider, status, payment_date, created_by)
     VALUES ($1,$2,$3,$4,$5,'mpesa',$6,$7,$8) RETURNING id`,
    [`PAY-${Date.now()}-${Math.random().toString(36).slice(2)}`, propertyId, o.tenantId ?? null, o.amount, o.currency ?? 'KES', o.status ?? 'completed', o.date ?? '2026-11-20', createdBy]);
  return r.rows[0]!.id;
}
async function insertAllocation(paymentId: string, invoiceId: string, createdBy: string, o: { amount: number; currency?: string; at?: string; status?: string }): Promise<string> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO payment_allocations (payment_transaction_id, invoice_id, amount_allocated, currency, status, allocated_by, allocated_at, idempotency_key)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [paymentId, invoiceId, o.amount, o.currency ?? 'KES', o.status ?? 'active', createdBy, o.at ?? '2026-11-21', `k-${paymentId}-${invoiceId}-${Math.random().toString(36).slice(2)}`]);
  return r.rows[0]!.id;
}
let expSeq = 0;
async function insertExpense(propertyId: string, createdBy: string, o: { amount: number; currency?: string; status?: string; approvedAt?: string | null; cancelledAt?: string | null; category?: string }): Promise<string> {
  expSeq += 1;
  const r = await pool.query<{ id: string }>(
    `INSERT INTO property_expenses (property_id, category, description, amount, currency, expense_date, status, approved_by, approved_at, cancelled_at, created_by, organisation_id)
     VALUES ($1,$2,'Stmt Expense',$3,$4,'2026-11-10',$5,$6,$7,$8,$6,(SELECT organisation_id FROM properties WHERE id=$1)) RETURNING id`,
    [propertyId, o.category ?? 'other', o.amount, o.currency ?? 'KES', o.status ?? 'approved', o.approvedAt === null ? null : createdBy, o.approvedAt ?? '2026-11-12', o.cancelledAt ?? null]);
  return r.rows[0]!.id;
}
async function insertExpensePayment(expenseId: string, createdBy: string, o: { amount: number; currency?: string; date?: string; status?: string; reversedAt?: string | null }): Promise<string> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO expense_payments (expense_id, amount, currency, payment_method, payment_date, status, reversed_at, idempotency_key, source_event, created_by)
     VALUES ($1,$2,$3,'cash',$4,$5,$6,$7,$8,$9) RETURNING id`,
    [expenseId, o.amount, o.currency ?? 'KES', o.date ?? '2026-11-25', o.status ?? 'completed', o.reversedAt ?? null, `ep-${Math.random().toString(36).slice(2)}`, `ep-${expenseId}`, createdBy]);
  return r.rows[0]!.id;
}
async function gen(token: string, scope: 'property' | 'portfolio', propertyId: string | null) {
  return request(app).post(ST).set(auth(token)).send({ scope, propertyId, preset: 'custom', custom: P });
}
async function preview(token: string, scope: 'property' | 'portfolio', propertyId: string | null) {
  return request(app).post(`${ST}/preview`).set(auth(token)).send({ scope, propertyId, preset: 'custom', custom: P });
}
function cur(snap: any, currency = 'KES') { return snap.currencies.find((c: any) => c.currency === currency); }

describe('14.6 statements — correctness', () => {
  it('distinguishes income recognized, cash received, allocations, unapplied and receivables', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const inv = await insertInvoice(propertyId, owner.id, { total: 10000 });
    const pay = await insertPayment(propertyId, owner.id, { amount: 6000 });
    await insertAllocation(pay, inv, owner.id, { amount: 4000 });
    // 2000 of the 6000 payment is unapplied (unallocated).
    const r = await preview(owner.token, 'property', propertyId);
    expect(r.status).toBe(200);
    const c = cur(r.body.data);
    expect(c.period.rentInvoiced).toBe(10000);
    expect(c.period.rentReceived).toBe(6000);
    expect(c.period.rentAllocated).toBe(4000);
    expect(c.closing.unapplied).toBe(2000);
    expect(c.closing.receivables).toBe(6000);
  });

  it('distinguishes expense recognition from supplier cash payments and payables', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const e = await insertExpense(propertyId, owner.id, { amount: 5000 });
    await insertExpensePayment(e, owner.id, { amount: 2000 });
    const c = cur((await preview(owner.token, 'property', propertyId)).body.data);
    expect(c.period.expensesRecognized).toBe(5000);
    expect(c.period.supplierPayments).toBe(2000);
    expect(c.closing.payables).toBe(3000);
  });

  it('keeps currencies separate', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    await insertInvoice(propertyId, owner.id, { total: 10000, currency: 'KES' });
    await insertInvoice(propertyId, owner.id, { total: 500, currency: 'USD' });
    await insertPayment(propertyId, owner.id, { amount: 1000, currency: 'USD' });
    const snap = (await preview(owner.token, 'property', propertyId)).body.data;
    expect(cur(snap, 'KES').period.rentInvoiced).toBe(10000);
    expect(cur(snap, 'USD').period.rentInvoiced).toBe(500);
    expect(cur(snap, 'USD').period.rentReceived).toBe(1000);
    expect(cur(snap, 'USD').closing.unapplied).toBe(1000);
  });

  it('reflects allocation reversals (receivable restored) and expense payment reversals (payable reinstated)', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const inv = await insertInvoice(propertyId, owner.id, { total: 10000 });
    const pay = await insertPayment(propertyId, owner.id, { amount: 4000 });
    const alloc = await insertAllocation(pay, inv, owner.id, { amount: 4000 });
    await pool.query(`UPDATE payment_allocations SET status='reversed', reversed_at='2026-11-26' WHERE id=$1`, [alloc]);
    await pool.query(`INSERT INTO allocation_reversals (allocation_id, amount, currency, reason, reversed_by, reversed_at) VALUES ($1,4000,'KES','test',$2,'2026-11-26')`,
      [alloc, owner.id]);
    const e = await insertExpense(propertyId, owner.id, { amount: 3000 });
    const ep = await insertExpensePayment(e, owner.id, { amount: 1000, status: 'reversed', reversedAt: '2026-11-26' });
    void ep;
    const c = cur((await preview(owner.token, 'property', propertyId)).body.data);
    expect(c.closing.receivables).toBe(10000); // allocation reversed -> full outstanding
    expect(c.period.refunds).toBe(4000);
    expect(c.period.expenseReversals).toBe(1000);
    expect(c.closing.payables).toBe(3000); // 3000 recognized - 0 active payments
  });

  it('applies period boundaries (end exclusive) and previous/current separation', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    await insertInvoice(propertyId, owner.id, { total: 100, issuedAt: '2026-11-01' }); // at start (included)
    await insertInvoice(propertyId, owner.id, { total: 200, issuedAt: '2026-11-30' }); // last day (included)
    await insertInvoice(propertyId, owner.id, { total: 400, issuedAt: '2026-12-01' }); // next period (excluded)
    const c = cur((await preview(owner.token, 'property', propertyId)).body.data);
    expect(c.period.rentInvoiced).toBe(300);
  });
});

describe('14.6 statements — reproducibility & versioning', () => {
  it('issued snapshot is immutable; reissue creates a new version and supersedes the old', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    await insertInvoice(propertyId, owner.id, { total: 1000 });
    const g1 = await gen(owner.token, 'property', propertyId);
    expect(g1.status).toBe(201);
    expect(g1.body.data.version).toBe(1);
    const id1 = g1.body.data.id as string;
    // Mutate source after issuance.
    await insertInvoice(propertyId, owner.id, { total: 2000 });
    // Original snapshot unchanged.
    const d1 = await request(app).get(`${ST}/${id1}`).set(auth(owner.token));
    const snap1 = d1.body.data.snapshot;
    expect(cur(snap1).period.rentInvoiced).toBe(1000);
    // Reissue (correction) -> v2, supersedes v1.
    const g2 = await request(app).post(ST).set(auth(owner.token)).send({ scope: 'property', propertyId, preset: 'custom', custom: P, correctionReason: 'added invoice' });
    expect(g2.body.data.version).toBe(2);
    const d1b = await request(app).get(`${ST}/${id1}`).set(auth(owner.token));
    expect(d1b.body.data.status).toBe('superseded');
    const d2 = await request(app).get(`${ST}/${g2.body.data.id}`).set(auth(owner.token));
    expect(d2.body.data.status).toBe('issued');
    expect(cur(d2.body.data.snapshot).period.rentInvoiced).toBe(3000);
    // History retains both.
    const hist = await request(app).get(`${ST}?propertyId=${propertyId}`).set(auth(owner.token));
    expect(hist.body.data.data.length).toBe(2);
  });
});

describe('14.6 statements — reconciliation', () => {
  it('internal reconciliation checks are balanced for consistent source records', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const inv = await insertInvoice(propertyId, owner.id, { total: 10000 });
    const pay = await insertPayment(propertyId, owner.id, { amount: 4000 });
    await insertAllocation(pay, inv, owner.id, { amount: 4000 });
    // Keep the stored invoice balance consistent with the allocation (as the real flow does).
    await pool.query(`UPDATE invoices SET amount_paid=4000, amount_outstanding=6000, status='partially_paid' WHERE id=$1`, [inv]);
    const snap = (await preview(owner.token, 'property', propertyId)).body.data;
    const checks: Array<{ name: string; status: string }> = snap.reconciliation.checks;
    const byName = new Map<string, { status: string }>();
    for (const check of checks) byName.set(check.name, check);
    expect(byName.get('cash-movement')!.status).toBe('balanced');
    expect(byName.get('allocations-coverage')!.status).toBe('balanced');
    expect(byName.get('invoice-outstanding')!.status).toBe('balanced');
  });

  it('surfaces a difference when stored invoice outstanding drifts from derived', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const inv = await insertInvoice(propertyId, owner.id, { total: 10000 });
    await pool.query(`UPDATE invoices SET amount_outstanding = 9999 WHERE id=$1`, [inv]);
    const snap = (await preview(owner.token, 'property', propertyId)).body.data;
    const check = snap.reconciliation.checks.find((c: any) => c.name === 'invoice-outstanding');
    expect(check.status).toBe('difference');
    expect(snap.reconciliation.status).toBe('differences');
  });

  it('ledger tie-out balances when the ledger is posted for the source records', async () => {
    // Clean global financial tables so the portfolio ledger tie-out is deterministic.
    await pool.query(`TRUNCATE journal_entry_lines, journal_entries, allocation_reversals, payment_allocations, payment_transactions, expense_payments, property_expenses, invoices RESTART IDENTITY CASCADE`);
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const inv = await insertInvoice(propertyId, owner.id, { total: 10000 });
    const pay = await insertPayment(propertyId, owner.id, { amount: 4000 });
    await insertAllocation(pay, inv, owner.id, { amount: 4000 });
    const e = await insertExpense(propertyId, owner.id, { amount: 3000 });
    await insertExpensePayment(e, owner.id, { amount: 1000 });
    // Post the full double-entry for these records.
    await transaction(async (client) => {
      await ledger.postJournal(client, { sourceType: 'invoice', sourceEventId: `inv:${inv}`, currency: 'KES', description: 'inv', postedBy: owner.id, lines: [{ account: 'RENTAL_RECEIVABLE', debit: 10000 }, { account: 'RENTAL_INCOME', credit: 10000 }] });
      await ledger.postJournal(client, { sourceType: 'payment', sourceEventId: `pay:${pay}`, currency: 'KES', description: 'pay', postedBy: owner.id, lines: [{ account: 'CASH', debit: 4000 }, { account: 'CUSTOMER_FUNDS', credit: 4000 }] });
      await ledger.postJournal(client, { sourceType: 'allocation', sourceEventId: `al:${pay}`, currency: 'KES', description: 'al', postedBy: owner.id, lines: [{ account: 'CUSTOMER_FUNDS', debit: 4000 }, { account: 'RENTAL_RECEIVABLE', credit: 4000 }] });
      await ledger.postJournal(client, { sourceType: 'expense', sourceEventId: `exp:${e}`, currency: 'KES', description: 'exp', postedBy: owner.id, lines: [{ account: 'EXPENSES', debit: 3000 }, { account: 'ACCOUNTS_PAYABLE', credit: 3000 }] });
      await ledger.postJournal(client, { sourceType: 'expense_payment', sourceEventId: `ep:${e}`, currency: 'KES', description: 'ep', postedBy: owner.id, lines: [{ account: 'ACCOUNTS_PAYABLE', debit: 1000 }, { account: 'CASH', credit: 1000 }] });
    });
    const snap = (await preview(owner.token, 'property', propertyId)).body.data;
    const ledgerChecks = snap.reconciliation.checks.filter((c: any) => c.name.startsWith('ledger-'));
    // Only assert the accounts touched by this property's currency exist and are balanced.
    for (const name of ['ledger-cash', 'ledger-payables', 'ledger-unapplied']) {
      const c = ledgerChecks.find((x: any) => x.name === name);
      expect(c, name).toBeTruthy();
      expect(c.status, `${name} diff=${c.difference}`).toBe('balanced');
    }
  });
});

describe('14.6 statements — authorization & exports', () => {
  it('keeps portfolio statement visibility scoped for non-finance system roles', async () => {
    const financialAdmin = await registerUser('caretaker', ['financial_admin']);
    const actors = await Promise.all(
      ['moderator', 'support_admin', 'security_admin', 'compliance_officer', 'platform_admin'].map((role) =>
        registerUser('caretaker', [role])),
    );
    const propertyId = await seedProperty(financialAdmin.id);
    const generated = await request(app).post(ST).set(auth(financialAdmin.token)).send({
      scope: 'portfolio',
      preset: 'current_month',
    });
    expect(generated.status, JSON.stringify(generated.body)).toBe(201);
    expect((await request(app).get(ST).set(auth(financialAdmin.token))).body.data.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: generated.body.data.id })]),
    );
    const adminDetail = await request(app).get(`${ST}/${generated.body.data.id}`).set(auth(financialAdmin.token));
    expect(adminDetail.body.data.snapshot.propertyIds).toContain(propertyId);

    for (const actor of actors) {
      const history = await request(app).get(ST).set(auth(actor.token));
      expect(history.status).toBe(200);
      expect(history.body.data.data).toHaveLength(0);
      expect((await request(app).get(`${ST}/${generated.body.data.id}`).set(auth(actor.token))).status).toBe(403);
    }
  });

  it('denies cross-property, caretaker, cross-org and revoked-membership access', async () => {
    const owner = await registerUser('landlord');
    const other = await registerUser('landlord');
    const caretaker = await registerUser('caretaker');
    const orgA = await createOrg('StmtOrgA');
    const admin = await registerUser('landlord', ['financial_admin']);
    const propertyId = await seedProperty(owner.id, orgA);
    await insertInvoice(propertyId, owner.id, { total: 1000 });

    expect((await preview(other.token, 'property', propertyId)).status).toBe(403);
    expect((await preview(caretaker.token, 'property', propertyId)).status).toBe(403);
    // Cross-org admin denied.
    const orgB = await createOrg('StmtOrgB');
    await addOrgMember(orgB, admin.id);
    expect((await preview(admin.token, 'property', propertyId)).status).toBe(403);
    // Grant membership -> allowed; revoke -> denied.
    await addOrgMember(orgA, admin.id);
    expect((await preview(admin.token, 'property', propertyId)).status).toBe(200);
    await pool.query(`UPDATE organisation_members SET status='revoked' WHERE organisation_id=$1 AND user_id=$2`, [orgA, admin.id]);
    expect((await preview(admin.token, 'property', propertyId)).status).toBe(403);
  });

  it('exports CSV and PDF securely; outsiders are denied', async () => {
    const owner = await registerUser('landlord');
    const other = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    await insertInvoice(propertyId, owner.id, { total: 1000 });
    const g = await gen(owner.token, 'property', propertyId);
    const id = g.body.data.id as string;

    const transactions = await request(app).get(`${ST}/${id}/transactions`).set(auth(owner.token));
    expect(transactions.status, JSON.stringify(transactions.body)).toBe(200);
    expect(Array.isArray(transactions.body.data)).toBe(true);
    const reconciliation = await request(app).get(`${ST}/${id}/reconciliation`).set(auth(owner.token));
    expect(reconciliation.status, JSON.stringify(reconciliation.body)).toBe(200);
    expect(reconciliation.body.data).toBeTruthy();

    const csv = await request(app).get(`${ST}/${id}/export?format=csv`).set(auth(owner.token));
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain('rentInvoiced');

    const pdf = await request(app).get(`${ST}/${id}/export?format=pdf`).set(auth(owner.token)).buffer(true).parse((res, cb) => { const chunks: Buffer[] = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => cb(null, Buffer.concat(chunks))); });
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    const exportRecords = await pool.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM financial_statement_exports WHERE statement_id=$1 AND created_by=$2`, [id, owner.id]);
    expect(Number(exportRecords.rows[0]!.count)).toBeGreaterThanOrEqual(2);
    const accessRecords = await pool.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM financial_statement_access WHERE statement_id=$1 AND user_id=$2 AND action='export'`, [id, owner.id]);
    expect(Number(accessRecords.rows[0]!.count)).toBe(2);

    expect((await request(app).get(`${ST}/${id}/export?format=csv`).set(auth(other.token))).status).toBe(403);
    expect((await request(app).get(`${ST}/${id}`).set(auth(other.token))).status).toBe(403);
    expect((await request(app).get(`${ST}/${id}/transactions`).set(auth(other.token))).status).toBe(403);
    expect((await request(app).get(`${ST}/${id}/reconciliation`).set(auth(other.token))).status).toBe(403);
  });

  it('dashboard summary derives from real data', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    await insertInvoice(propertyId, owner.id, { total: 10000, issuedAt: new Date().toISOString().slice(0, 10) });
    const d = await request(app).get(`${ST}/dashboard?propertyId=${propertyId}`).set(auth(owner.token));
    expect(d.status).toBe(200);
    expect(Array.isArray(d.body.data.totals)).toBe(true);
    expect(d.body.data.byProperty.length).toBeGreaterThan(0);
  });
});
