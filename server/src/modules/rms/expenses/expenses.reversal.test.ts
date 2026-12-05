// Task 14.5.2 — concurrent payment reversal safety & accounting rollback.
//
// Real DB-backed. Proves that two concurrent reversals of the same completed
// payment yield exactly one success + one safe conflict, exactly one
// compensating journal entry, an unchanged original payment journal, a single
// payment reversal, correct payable restoration and status recalculation, and
// no duplicate audit rows. Also proves a mid-transaction posting failure rolls
// the whole reversal back (no partial accounting / audit).
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { authenticateExistingAccountWithMfa } from '../../../test-fixtures/mfa-authenticated-account.js';
import { createApp } from '../../../app.js';
import { pool } from '../../../db/pool.js';

const app = createApp({ nodeEnv: 'test' });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const EX = '/api/v1/rms/expenses';

const created = { users: [] as string[], properties: [] as string[] };
afterAll(async () => {
  const props = created.properties;
  if (props.length) {
    await pool.query(`DELETE FROM expense_activity WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM expense_payments WHERE expense_id IN (SELECT id FROM property_expenses WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM property_expenses WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM properties WHERE id = ANY($1::uuid[])`, [props]);
  }
  await pool.query(`TRUNCATE journal_entry_lines, journal_entries RESTART IDENTITY CASCADE`);
  for (const u of created.users) { await pool.query(`DELETE FROM role_assignments WHERE user_id=$1`, [u]); await pool.query(`DELETE FROM users WHERE id=$1`, [u]); }
});

async function registerUser(role: string): Promise<{ id: string; token: string }> {
  const email = `rev_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({ firstName: 'Rev', lastName: 'T', email, password, role, termsAccepted: true });
  expect(reg.status, JSON.stringify(reg.body)).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at=NOW() WHERE identifier=$1 AND provider='email'`, [email]);
  await pool.query(`UPDATE users SET email_verified=TRUE, account_status='active', mfa_enrollment_required=FALSE WHERE email=$1`, [email]);
  const u = await pool.query<{ id: string }>(`SELECT id FROM users WHERE email=$1`, [email]);
  const id = u.rows[0]!.id; created.users.push(id);
  await pool.query(`INSERT INTO role_assignments (user_id, role_id, scope) VALUES ($1,$2,'global') ON CONFLICT DO NOTHING`, [id, role]);
  const session = await authenticateExistingAccountWithMfa(app, { userId: id, email, password });
  return { id, token: session.accessToken };
}
function nairobiToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
async function setupApprovedExpense(amount = 10000) {
  const owner = await registerUser('landlord');
  const approver = await registerUser('landlord');
  const p = await pool.query<{ id: string }>(`INSERT INTO properties (title, property_type, address, city, county, created_by) VALUES ('Rev','apartment','1 Rd','Nairobi','Nairobi',$1) RETURNING id`, [owner.id]);
  const propertyId = p.rows[0]!.id; created.properties.push(propertyId);
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [propertyId, owner.id]);
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [propertyId, approver.id]);
  const cat = (await pool.query<{ id: string }>(`SELECT id FROM expense_categories WHERE name='Repairs and Maintenance'`)).rows[0]!.id;
  const e = await request(app).post(EX).set(auth(owner.token)).send({ propertyId, description: 'Repair', amount, currency: 'KES', expenseDate: nairobiToday(), dueDate: nairobiToday(), expenseCategoryId: cat });
  expect(e.status, JSON.stringify(e.body)).toBe(201);
  const id = e.body.data.id as string;
  await request(app).post(`${EX}/${id}/submit`).set(auth(owner.token)).send({});
  await request(app).post(`${EX}/${id}/approve`).set(auth(approver.token)).send({});
  return { owner, approver, propertyId, expenseId: id };
}
async function journalCount(sourceType: string, sourceEventId: string): Promise<number> {
  const r = await pool.query<{ c: string }>(`SELECT COUNT(*) c FROM journal_entries WHERE source_type=$1 AND source_event_id=$2`, [sourceType, sourceEventId]);
  return Number(r.rows[0]!.c);
}

describe('14.5.2 concurrent reversal & rollback', () => {
  it('two concurrent reversals: exactly one succeeds, the other conflicts; accounting is single and correct', async () => {
    const { approver, expenseId } = await setupApprovedExpense(10000);
    const pay = await request(app).post(`${EX}/${expenseId}/payments`).set(auth(approver.token)).send({ amount: 4000, currency: 'KES', paymentMethod: 'cash', paymentDate: nairobiToday(), reference: 'R1' });
    expect(pay.status).toBe(201);
    const payId = pay.body.data.payment.id as string;

    const [a, b] = await Promise.all([
      request(app).post(`${EX}/${expenseId}/payments/${payId}/reverse`).set(auth(approver.token)).send({ reason: 'duplicate' }),
      request(app).post(`${EX}/${expenseId}/payments/${payId}/reverse`).set(auth(approver.token)).send({ reason: 'duplicate' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);

    // Exactly one compensating entry; original payment journal unchanged.
    expect(await journalCount('expense_payment_reversal', `expense_reversal:${payId}`)).toBe(1);
    expect(await journalCount('expense_payment', `expense_payment:${payId}`)).toBe(1);

    // Payment reversed exactly once.
    const p = await pool.query<{ status: string; reversed_at: string | null }>(`SELECT status, reversed_at FROM expense_payments WHERE id=$1`, [payId]);
    expect(p.rows[0]!.status).toBe('reversed');
    expect(p.rows[0]!.reversed_at).not.toBeNull();

    // Payable restored and status recalculated (approved, outstanding 10000).
    const detail = await request(app).get(`${EX}/${expenseId}`).set(auth(approver.token));
    expect(detail.body.data.totalPaid).toBe(0);
    expect(detail.body.data.outstanding).toBe(10000);
    expect(detail.body.data.expense.status).toBe('approved');

    // No duplicate audit rows.
    const audit = await pool.query<{ c: string }>(`SELECT COUNT(*) c FROM expense_activity WHERE expense_id=$1 AND action='expense_payment_reversed'`, [expenseId]);
    expect(Number(audit.rows[0]!.c)).toBe(1);
  });

  it('a posting failure mid-reversal rolls the whole transaction back', async () => {
    const { approver, expenseId } = await setupApprovedExpense(10000);
    const pay = await request(app).post(`${EX}/${expenseId}/payments`).set(auth(approver.token)).send({ amount: 3000, currency: 'KES', paymentMethod: 'cash', paymentDate: nairobiToday(), reference: 'R2' });
    const payId = pay.body.data.payment.id as string;

    // Force the reversal's ledger posting to fail AFTER the row locks are held.
    await pool.query(`CREATE OR REPLACE FUNCTION trg_fail_reversal_fn() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'forced reversal failure'; END $$ LANGUAGE plpgsql`);
    await pool.query(`CREATE TRIGGER trg_fail_reversal BEFORE INSERT ON journal_entries FOR EACH ROW WHEN (NEW.source_type = 'expense_payment_reversal') EXECUTE FUNCTION trg_fail_reversal_fn()`);
    try {
      const res = await request(app).post(`${EX}/${expenseId}/payments/${payId}/reverse`).set(auth(approver.token)).send({ reason: 'boom' });
      expect(res.status).toBe(500);
    } finally {
      await pool.query(`DROP TRIGGER IF EXISTS trg_fail_reversal ON journal_entries`);
      await pool.query(`DROP FUNCTION IF EXISTS trg_fail_reversal_fn`);
    }

    // Nothing partial persisted.
    expect(await journalCount('expense_payment_reversal', `expense_reversal:${payId}`)).toBe(0);
    const p = await pool.query<{ status: string }>(`SELECT status FROM expense_payments WHERE id=$1`, [payId]);
    expect(p.rows[0]!.status).toBe('completed');
    const audit = await pool.query<{ c: string }>(`SELECT COUNT(*) c FROM expense_activity WHERE expense_id=$1 AND action='expense_payment_reversed'`, [expenseId]);
    expect(Number(audit.rows[0]!.c)).toBe(0);
    const detail = await request(app).get(`${EX}/${expenseId}`).set(auth(approver.token));
    expect(detail.body.data.totalPaid).toBe(3000);
    expect(detail.body.data.expense.status).toBe('partially_paid');

    // A subsequent normal reversal succeeds (trigger removed).
    const ok = await request(app).post(`${EX}/${expenseId}/payments/${payId}/reverse`).set(auth(approver.token)).send({ reason: 'now' });
    expect(ok.status).toBe(200);
    expect(await journalCount('expense_payment_reversal', `expense_reversal:${payId}`)).toBe(1);
  });
});