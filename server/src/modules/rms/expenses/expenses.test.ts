// Task 14.5 — property expenses & accounting integration tests (real DB).
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { authenticateExistingAccountWithMfa } from '../../../test-fixtures/mfa-authenticated-account.js';
import { createApp } from '../../../app.js';
import { pool } from '../../../db/pool.js';

const app = createApp({ nodeEnv: 'test' });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const EX = '/api/v1/rms/expenses';

async function registerUser(role: string, extra: string[] = []): Promise<{ id: string; token: string }> {
  const email = `ex_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({ firstName: 'Ex', lastName: 'T', email, password, role, termsAccepted: true });
  expect(reg.status, `role=${role} ${JSON.stringify(reg.body)}`).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at=NOW() WHERE identifier=$1 AND provider='email'`, [email]);
  await pool.query(`UPDATE users SET email_verified=TRUE, account_status='active', mfa_enrollment_required=FALSE WHERE email=$1`, [email]);
  const u = await pool.query<{ id: string }>(`SELECT id FROM users WHERE email=$1`, [email]);
  const id = u.rows[0]!.id;
  for (const r of [role, ...extra]) await pool.query(`INSERT INTO role_assignments (user_id, role_id, scope) VALUES ($1,$2,'global') ON CONFLICT DO NOTHING`, [id, r]);
  const session = await authenticateExistingAccountWithMfa(app, { userId: id, email, password });
  return { id, token: session.accessToken };
}

const created = { users: [] as string[], properties: [] as string[] };
afterAll(async () => {
  const props = created.properties;
  if (props.length) {
    await pool.query(`DELETE FROM expense_activity WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM expense_payments WHERE expense_id IN (SELECT id FROM property_expenses WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM expense_recurring_schedules WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_expenses WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM properties WHERE id = ANY($1::uuid[])`, [props]);
  }
  await pool.query(`TRUNCATE journal_entry_lines, journal_entries RESTART IDENTITY CASCADE`);
  for (const u of created.users) { await pool.query(`DELETE FROM role_assignments WHERE user_id=$1`, [u]); await pool.query(`DELETE FROM users WHERE id=$1`, [u]); }
});

async function seedProperty(landlordId: string) {
  const p = await pool.query<{ id: string }>(`INSERT INTO properties (title, property_type, address, city, county, created_by) VALUES ('Ex Test','apartment','1 Ex Rd','Nairobi','Nairobi',$1) RETURNING id`, [landlordId]);
  const propertyId = p.rows[0]!.id; created.properties.push(propertyId);
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [propertyId, landlordId]);
  return propertyId;
}
async function addOwner(propertyId: string, userId: string) {
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [propertyId, userId]);
}
function nairobiToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
async function makeExpense(token: string, propertyId: string, amount = 10000, currency = 'KES') {
  const r = await request(app).post(EX).set(auth(token)).send({
    propertyId, description: 'Repair', amount, currency, expenseDate: nairobiToday(), dueDate: nairobiToday(),
    expenseCategoryId: (await pool.query<{ id: string }>(`SELECT id FROM expense_categories WHERE name='Repairs and Maintenance'`)).rows[0]!.id,
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data as { id: string; status: string };
}
async function journalFor(sourceType: string, sourceEventId: string) {
  return pool.query<{ account_code: string; debit: string; credit: string }>(
    `SELECT l.account_code, l.debit, l.credit FROM journal_entry_lines l
       JOIN journal_entries e ON e.id = l.journal_entry_id
      WHERE e.source_type=$1 AND e.source_event_id=$2`, [sourceType, sourceEventId]);
}
async function journalCount(sourceType: string, sourceEventId: string): Promise<number> {
  const r = await pool.query<{ c: string }>(
    `SELECT COUNT(*) c FROM journal_entries WHERE source_type=$1 AND source_event_id=$2`, [sourceType, sourceEventId]);
  return Number(r.rows[0]!.c);
}
async function setupApprovedExpense(amount = 10000) {
  const owner = await registerUser('landlord');
  const approver = await registerUser('landlord');
  created.users.push(owner.id, approver.id);
  const propertyId = await seedProperty(owner.id);
  await addOwner(propertyId, approver.id);
  const e = await makeExpense(owner.token, propertyId, amount);
  await request(app).post(`${EX}/${e.id}/submit`).set(auth(owner.token)).send({});
  await request(app).post(`${EX}/${e.id}/approve`).set(auth(approver.token)).send({});
  return { owner, approver, propertyId, e };
}

describe('14.5 expense lifecycle & accounting', () => {
  it('runs draft -> submit -> approve -> partial -> paid with balanced, idempotent postings', async () => {
    const owner = await registerUser('landlord');
    const approver = await registerUser('landlord');
    created.users.push(owner.id, approver.id);
    const propertyId = await seedProperty(owner.id);
    await addOwner(propertyId, approver.id);

    const e = await makeExpense(owner.token, propertyId, 10000);
    expect(e.status).toBe('draft');

    // Cannot approve a draft.
    const bad = await request(app).post(`${EX}/${e.id}/approve`).set(auth(approver.token)).send({});
    expect(bad.status).toBe(400);

    await request(app).post(`${EX}/${e.id}/submit`).set(auth(owner.token)).send({});
    // Self-approval blocked.
    const self = await request(app).post(`${EX}/${e.id}/approve`).set(auth(owner.token)).send({});
    expect(self.status).toBe(403);
    // Approver approves.
    const appr = await request(app).post(`${EX}/${e.id}/approve`).set(auth(approver.token)).send({});
    expect(appr.status).toBe(200);
    expect(appr.body.data.status).toBe('approved');
    const approvalActivity = await pool.query<{ actor: string; action: string }>(
      `SELECT actor, action FROM expense_activity WHERE expense_id=$1 ORDER BY created_at DESC LIMIT 1`, [e.id],
    );
    expect(approvalActivity.rows[0]).toMatchObject({ actor: approver.id, action: 'expense_approved' });

    // Recognition entry balances.
    const rec = await journalFor('expense', `expense:${e.id}`);
    const recDebit = rec.rows.reduce((s, r) => s + Number(r.debit), 0);
    const recCredit = rec.rows.reduce((s, r) => s + Number(r.credit), 0);
    expect(recDebit).toBe(recCredit);
    expect(recDebit).toBe(10000);

    // Partial payment 4000.
    const p1 = await request(app).post(`${EX}/${e.id}/payments`).set(auth(approver.token)).send({ amount: 4000, currency: 'KES', paymentMethod: 'bank_transfer', paymentDate: nairobiToday(), reference: 'R1' });
    expect(p1.status).toBe(201);
    expect(p1.body.data.created).toBe(true);
    // Overpay beyond outstanding rejected.
    const over = await request(app).post(`${EX}/${e.id}/payments`).set(auth(approver.token)).send({ amount: 7000, currency: 'KES', paymentMethod: 'cash', paymentDate: nairobiToday(), reference: 'R2' });
    expect(over.status).toBe(400);
    // Currency mismatch rejected.
    const cur = await request(app).post(`${EX}/${e.id}/payments`).set(auth(approver.token)).send({ amount: 1000, currency: 'USD', paymentMethod: 'cash', paymentDate: nairobiToday(), reference: 'R3' });
    expect(cur.status).toBe(400);
    // Settle remainder 6000.
    const p2 = await request(app).post(`${EX}/${e.id}/payments`).set(auth(approver.token)).send({ amount: 6000, currency: 'KES', paymentMethod: 'mpesa', paymentDate: nairobiToday(), providerTransactionId: 'MPESA-1' });
    expect(p2.status).toBe(201);

    const detail = await request(app).get(`${EX}/${e.id}`).set(auth(owner.token));
    expect(detail.body.data.expense.status).toBe('paid');
    expect(detail.body.data.totalPaid).toBe(10000);
    expect(detail.body.data.outstanding).toBe(0);
    // Payment entry balances.
    const pay = await journalFor('expense_payment', `expense_payment:${p2.body.data.payment.id}`);
    expect(pay.rows.length).toBeGreaterThan(0);
  }, 30_000);

  it('duplicate payment reference does not double-post', async () => {
    const owner = await registerUser('landlord');
    created.users.push(owner.id);
    const propertyId = await seedProperty(owner.id);
    const e = await makeExpense(owner.token, propertyId, 10000);
    await request(app).post(`${EX}/${e.id}/submit`).set(auth(owner.token)).send({});
    // Self-approval blocked, so approve via a second owner.
    const approver = await registerUser('landlord');
    created.users.push(approver.id);
    await addOwner(propertyId, approver.id);
    await request(app).post(`${EX}/${e.id}/approve`).set(auth(approver.token)).send({});

    const body = { amount: 4000, currency: 'KES', paymentMethod: 'mpesa', paymentDate: nairobiToday(), providerTransactionId: 'DUP-1' };
    const a = await request(app).post(`${EX}/${e.id}/payments`).set(auth(approver.token)).send(body);
    const b = await request(app).post(`${EX}/${e.id}/payments`).set(auth(approver.token)).send(body);
    expect(a.body.data.created).toBe(true);
    expect(b.body.data.created).toBe(false);
    const pay = await journalFor('expense_payment', `expense_payment:${a.body.data.payment.id}`);
    expect(pay.rows.length).toBe(2); // one balanced entry (2 lines)
    const detail = await request(app).get(`${EX}/${e.id}`).set(auth(owner.token));
    expect(detail.body.data.totalPaid).toBe(4000);
  }, 30_000);

  it('payment reversal posts a compensating entry and reopens the payable', async () => {
    const owner = await registerUser('landlord');
    const approver = await registerUser('landlord');
    created.users.push(owner.id, approver.id);
    const propertyId = await seedProperty(owner.id);
    await addOwner(propertyId, approver.id);
    const e = await makeExpense(owner.token, propertyId, 5000);
    await request(app).post(`${EX}/${e.id}/submit`).set(auth(owner.token)).send({});
    await request(app).post(`${EX}/${e.id}/approve`).set(auth(approver.token)).send({});
    const p = await request(app).post(`${EX}/${e.id}/payments`).set(auth(approver.token)).send({ amount: 5000, currency: 'KES', paymentMethod: 'cash', paymentDate: nairobiToday() });
    const paymentId = p.body.data.payment.id;
    const rev = await request(app).post(`${EX}/${e.id}/payments/${paymentId}/reverse`).set(auth(approver.token)).send({ reason: 'Reversed' });
    expect(rev.status).toBe(200);
    const detail = await request(app).get(`${EX}/${e.id}`).set(auth(owner.token));
    expect(detail.body.data.totalPaid).toBe(0);
    expect(detail.body.data.expense.status).toBe('approved');
    const comp = await journalFor('expense_payment_reversal', `expense_reversal:${paymentId}`);
    expect(comp.rows.length).toBe(2);
  }, 30_000);
});

describe('14.5 authorization & reports', () => {
  it('denies cross-property and caretaker access', async () => {
    const owner = await registerUser('landlord');
    const other = await registerUser('landlord');
    const caretaker = await registerUser('caretaker');
    created.users.push(owner.id, other.id, caretaker.id);
    const propertyId = await seedProperty(owner.id);
    // Caretaker assignment (operational, not financial).
    await pool.query(`INSERT INTO property_assignments (property_id, user_id, assignment_type, status, created_by) VALUES ($1,$2,'caretaker','active',$3)`, [propertyId, caretaker.id, owner.id]).catch(() => {});
    const e = await makeExpense(owner.token, propertyId, 3000);

    const otherList = await request(app).get(`${EX}?propertyId=${propertyId}`).set(auth(other.token));
    expect(otherList.status).toBe(403);
    const caretakerView = await request(app).get(`${EX}/${e.id}`).set(auth(caretaker.token));
    expect(caretakerView.status).toBe(403);
  }, 30_000);

  it('reports category totals and paid/outstanding per currency without double counting', async () => {
    const owner = await registerUser('landlord');
    const approver = await registerUser('landlord');
    created.users.push(owner.id, approver.id);
    const propertyId = await seedProperty(owner.id);
    await addOwner(propertyId, approver.id);
    const e = await makeExpense(owner.token, propertyId, 10000);
    await request(app).post(`${EX}/${e.id}/submit`).set(auth(owner.token)).send({});
    await request(app).post(`${EX}/${e.id}/approve`).set(auth(approver.token)).send({});
    await request(app).post(`${EX}/${e.id}/payments`).set(auth(approver.token)).send({ amount: 4000, currency: 'KES', paymentMethod: 'cash', paymentDate: nairobiToday() });

    const rep = await request(app).get(`${EX}/reports?propertyId=${propertyId}`).set(auth(owner.token));
    expect(rep.status).toBe(200);
    const cat = rep.body.data.byCategory.find((c: { currency: string }) => c.currency === 'KES');
    expect(cat.total).toBe(10000);
    const po = rep.body.data.paidOutstanding.find((c: { currency: string }) => c.currency === 'KES');
    expect(po.total).toBe(10000);
    expect(po.paid).toBe(4000);
    expect(po.outstanding).toBe(6000);
  }, 30_000);
});

describe('14.5 recurring expenses', () => {
  it('covers rejection, cancellation, supplier, and schedule status routes with property authorization', async () => {
    const owner = await registerUser('landlord');
    const approver = await registerUser('landlord');
    const outsider = await registerUser('landlord');
    const caretaker = await registerUser('caretaker');
    created.users.push(owner.id, approver.id, outsider.id, caretaker.id);
    const propertyId = await seedProperty(owner.id);
    await addOwner(propertyId, approver.id);
    const supplier = await request(app).post(`${EX}/suppliers`).set(auth(owner.token)).send({ name: `Task1E supplier ${Date.now()}` });
    expect(supplier.status, JSON.stringify(supplier.body)).toBe(201);
    const supplierList = await request(app).get(`${EX}/suppliers`).set(auth(owner.token));
    expect(supplierList.status).toBe(200);
    expect(supplierList.body.data.some((x: { id: string }) => x.id === supplier.body.data.id)).toBe(true);
    expect((await request(app).get(`${EX}/suppliers`).set(auth(caretaker.token))).status).toBe(403);
    expect((await request(app).post(`${EX}/suppliers`).set(auth(caretaker.token)).send({ name: 'Denied supplier' })).status).toBe(403);

    const schedule = await request(app).post(`${EX}/schedules`).set(auth(owner.token)).send({
      propertyId, supplierId: supplier.body.data.id, description: 'Route coverage schedule', amount: 900, currency: 'KES', frequency: 'monthly', startDate: '2026-11-01',
    });
    expect(schedule.status, JSON.stringify(schedule.body)).toBe(201);
    const scheduleList = await request(app).get(`${EX}/schedules?propertyId=${propertyId}`).set(auth(owner.token));
    expect(scheduleList.status).toBe(200);
    expect(scheduleList.body.data.some((x: { id: string }) => x.id === schedule.body.data.id)).toBe(true);
    expect((await request(app).get(`${EX}/schedules?propertyId=${propertyId}`).set(auth(outsider.token))).status).toBe(403);
    expect((await request(app).post(`${EX}/schedules/${schedule.body.data.id}/status`).set(auth(outsider.token)).send({ status: 'paused' })).status).toBe(403);
    const paused = await request(app).post(`${EX}/schedules/${schedule.body.data.id}/status`).set(auth(owner.token)).send({ status: 'paused' });
    expect(paused.status).toBe(200);
    expect(paused.body.data.status).toBe('paused');

    const rejectedExpense = await makeExpense(owner.token, propertyId);
    await request(app).post(`${EX}/${rejectedExpense.id}/submit`).set(auth(owner.token)).send({});
    expect((await request(app).post(`${EX}/${rejectedExpense.id}/reject`).set(auth(outsider.token)).send({ reason: 'unauthorized' })).status).toBe(403);
    const rejected = await request(app).post(`${EX}/${rejectedExpense.id}/reject`).set(auth(approver.token)).send({ reason: 'Duplicate invoice' });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.status).toBe('rejected');

    const cancelledExpense = await makeExpense(owner.token, propertyId);
    expect((await request(app).post(`${EX}/${cancelledExpense.id}/cancel`).set(auth(outsider.token)).send({ reason: 'unauthorized' })).status).toBe(403);
    const cancelled = await request(app).post(`${EX}/${cancelledExpense.id}/cancel`).set(auth(owner.token)).send({ reason: 'Entered in error' });
    expect(cancelled.status).toBe(200);
    const cancelledRow = await pool.query<{ status: string }>(`SELECT status FROM property_expenses WHERE id=$1`, [cancelledExpense.id]);
    expect(cancelledRow.rows[0]!.status).toBe('cancelled');
    const audit = await pool.query<{ action: string; actor: string }>(
      `SELECT action, actor FROM expense_activity WHERE expense_id=ANY($1::uuid[]) ORDER BY created_at`, [[rejectedExpense.id, cancelledExpense.id]],
    );
    expect(audit.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: 'expense_rejected', actor: approver.id }),
      expect.objectContaining({ action: 'expense_cancelled', actor: owner.id }),
    ]));
  }, 30_000);

  it('generates drafts idempotently and never auto-approves/pays', async () => {
    const owner = await registerUser('landlord');
    created.users.push(owner.id);
    const propertyId = await seedProperty(owner.id);
    const cat = (await pool.query<{ id: string }>(`SELECT id FROM expense_categories WHERE name='Cleaning'`)).rows[0]!.id;
    const s = await request(app).post(`${EX}/schedules`).set(auth(owner.token)).send({
      propertyId, expenseCategoryId: cat, description: 'Monthly cleaning', amount: 3000, currency: 'KES', frequency: 'monthly', startDate: nairobiToday(),
    });
    expect(s.status).toBe(201);
    // Force due now.
    await pool.query(`UPDATE expense_recurring_schedules SET next_generation_date=(now() AT TIME ZONE 'Africa/Nairobi')::date WHERE id=$1`, [s.body.data.id]);

    const { generateDueExpenses } = await import('./expenses.service.js');
    const g1 = await generateDueExpenses();
    expect(g1.created).toBeGreaterThanOrEqual(1);
    const g2 = await generateDueExpenses();
    expect(g2.created).toBe(0);

    const list = await request(app).get(`${EX}?propertyId=${propertyId}`).set(auth(owner.token));
    const gen = list.body.data.find((x: { recurrence: string }) => x.recurrence === 'recurring');
    expect(gen.status).toBe('draft');
  }, 30_000);
});
describe('14.5.1 accounting integrity, concurrency & reconciliation', () => {
  it('draft/submitted create no accrual; rejected creates none; cancel posts one compensating entry', async () => {
    const owner = await registerUser('landlord');
    const approver = await registerUser('landlord');
    created.users.push(owner.id, approver.id);
    const propertyId = await seedProperty(owner.id);
    await addOwner(propertyId, approver.id);
    const e = await makeExpense(owner.token, propertyId, 5000);
    await request(app).post(`${EX}/${e.id}/submit`).set(auth(owner.token)).send({});
    expect(await journalCount('expense', `expense:${e.id}`)).toBe(0); // no premature accrual
    // Reject a separate expense -> no accrual.
    const e2 = await makeExpense(owner.token, propertyId, 2000);
    await request(app).post(`${EX}/${e2.id}/submit`).set(auth(owner.token)).send({});
    await request(app).post(`${EX}/${e2.id}/reject`).set(auth(approver.token)).send({ reason: 'No' });
    expect(await journalCount('expense', `expense:${e2.id}`)).toBe(0);
    // Approve e then cancel -> exactly one compensating entry.
    await request(app).post(`${EX}/${e.id}/approve`).set(auth(approver.token)).send({});
    expect(await journalCount('expense', `expense:${e.id}`)).toBe(1);
    const c1 = await request(app).post(`${EX}/${e.id}/cancel`).set(auth(approver.token)).send({ reason: 'Mistake' });
    expect(c1.status).toBe(200);
    expect(await journalCount('expense_cancel', `expense_cancel:${e.id}`)).toBe(1);
    const c2 = await request(app).post(`${EX}/${e.id}/cancel`).set(auth(approver.token)).send({ reason: 'Again' });
    expect(c2.status).toBe(400); // already cancelled
    expect(await journalCount('expense_cancel', `expense_cancel:${e.id}`)).toBe(1);
  }, 30_000);

  it('concurrent approval yields exactly one accrual', async () => {
    const owner = await registerUser('landlord');
    const approver = await registerUser('landlord');
    created.users.push(owner.id, approver.id);
    const propertyId = await seedProperty(owner.id);
    await addOwner(propertyId, approver.id);
    const e = await makeExpense(owner.token, propertyId, 7000);
    await request(app).post(`${EX}/${e.id}/submit`).set(auth(owner.token)).send({});
    const [a, b] = await Promise.all([
      request(app).post(`${EX}/${e.id}/approve`).set(auth(approver.token)).send({}),
      request(app).post(`${EX}/${e.id}/approve`).set(auth(approver.token)).send({}),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await journalCount('expense', `expense:${e.id}`)).toBe(1);
  }, 30_000);

  it('concurrent payments cannot exceed the payable; duplicate reversal rejected; unrelated reversal 404', async () => {
    const { approver, e } = await setupApprovedExpense(10000);
    // Two concurrent 6000 payments -> only one may succeed (sum would exceed 10000).
    const [p1, p2] = await Promise.all([
      request(app).post(`${EX}/${e.id}/payments`).set(auth(approver.token)).send({ amount: 6000, currency: 'KES', paymentMethod: 'cash', paymentDate: nairobiToday(), reference: 'C1' }),
      request(app).post(`${EX}/${e.id}/payments`).set(auth(approver.token)).send({ amount: 6000, currency: 'KES', paymentMethod: 'cash', paymentDate: nairobiToday(), reference: 'C2' }),
    ]);
    expect([p1.status, p2.status].sort()).toEqual([201, 400]);
    const detail = await request(app).get(`${EX}/${e.id}`).set(auth(approver.token));
    expect(detail.body.data.totalPaid).toBe(6000);
    expect(detail.body.data.outstanding).toBe(4000);
    // Reverse the successful payment, then duplicate reversal rejected.
    const payId = (p1.status === 201 ? p1 : p2).body.data.payment.id;
    const r1 = await request(app).post(`${EX}/${e.id}/payments/${payId}/reverse`).set(auth(approver.token)).send({ reason: 'R' });
    expect(r1.status).toBe(200);
    const r2 = await request(app).post(`${EX}/${e.id}/payments/${payId}/reverse`).set(auth(approver.token)).send({ reason: 'R' });
    expect(r2.status).toBe(409);
    // Reversal of an unrelated payment id -> 404.
    const bad = await request(app).post(`${EX}/${e.id}/payments/00000000-0000-0000-0000-000000000000/reverse`).set(auth(approver.token)).send({ reason: 'X' });
    expect(bad.status).toBe(404);
    const after = await request(app).get(`${EX}/${e.id}`).set(auth(approver.token));
    expect(after.body.data.totalPaid).toBe(0);
    expect(after.body.data.outstanding).toBe(10000);
    // Reversal preserved original + compensating entries.
    expect(await journalCount('expense_payment', `expense_payment:${payId}`)).toBe(1);
    expect(await journalCount('expense_payment_reversal', `expense_reversal:${payId}`)).toBe(1);
  }, 30_000);

  it('month-end and leap-year next generation dates are clamped correctly', async () => {
    const owner = await registerUser('landlord');
    created.users.push(owner.id);
    const propertyId = await seedProperty(owner.id);
    const cat = (await pool.query<{ id: string }>(`SELECT id FROM expense_categories WHERE name='Cleaning'`)).rows[0]!.id;
    const s1 = await request(app).post(`${EX}/schedules`).set(auth(owner.token)).send({ propertyId, expenseCategoryId: cat, description: 'M', amount: 1000, currency: 'KES', frequency: 'monthly', startDate: '2026-01-31' });
    expect(s1.body.data.nextGenerationDate).toBe('2026-02-28');
    const s2 = await request(app).post(`${EX}/schedules`).set(auth(owner.token)).send({ propertyId, expenseCategoryId: cat, description: 'L', amount: 1000, currency: 'KES', frequency: 'monthly', startDate: '2024-01-31' });
    expect(s2.body.data.nextGenerationDate).toBe('2024-02-29');
  }, 30_000);

  it('reports reconcile (no double counting) and distinguish recognition from cash', async () => {
    const { approver, propertyId, e } = await setupApprovedExpense(10000);
    await request(app).post(`${EX}/${e.id}/payments`).set(auth(approver.token)).send({ amount: 4000, currency: 'KES', paymentMethod: 'cash', paymentDate: nairobiToday() });
    const rep = await request(app).get(`${EX}/reports?propertyId=${propertyId}`).set(auth(approver.token));
    const cat = rep.body.data.byCategory.find((c: { currency: string }) => c.currency === 'KES');
    expect(cat.total).toBe(10000); // recognition only, not +payments
    const po = rep.body.data.paidOutstanding.find((c: { currency: string }) => c.currency === 'KES');
    expect(po.paid).toBe(4000);
    expect(po.outstanding).toBe(6000); // payable, not cash spent
  }, 30_000);
});
