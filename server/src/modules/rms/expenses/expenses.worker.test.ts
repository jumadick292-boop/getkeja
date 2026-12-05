// Task 14.5.2 — recurring expense worker integrity (real DB + transactions).
//
// Exercises the actual job handler (generateDueExpenses, which the pg-boss
// worker invokes) and the database-level idempotency guarantee
// (uq_property_expenses_schedule_occurrence). Proves concurrency safety,
// duplicate-delivery safety, retry-after-partial-failure safety, pause/resume/
// cancel behaviour, month-end/leap-year clamping, draft-only generation and
// property/organization attribution.
import { describe, expect, it, afterEach, afterAll } from 'vitest';
import request from 'supertest';
import { authenticateExistingAccountWithMfa } from '../../../test-fixtures/mfa-authenticated-account.js';
import { createApp } from '../../../app.js';
import { pool } from '../../../db/pool.js';
import { transaction } from '../../../db/tx.js';
import { generateDueExpenses } from './expenses.service.js';
import { processRecurringExpensesCron } from './expenses.worker.js';
import * as repo from './expenses.repository.js';

const app = createApp({ nodeEnv: 'test' });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const EX = '/api/v1/rms/expenses';

const created = { users: [] as string[], properties: [] as string[] };

// Reset generated expense data between tests so the global due-schedule pool
// does not leak occurrences across cases (generateDueExpenses scans all due).
afterEach(async () => {
  const props = created.properties;
  if (!props.length) return;
  await pool.query(`DELETE FROM expense_activity WHERE property_id = ANY($1::uuid[])`, [props]);
  await pool.query(`DELETE FROM expense_payments WHERE expense_id IN (SELECT id FROM property_expenses WHERE property_id = ANY($1::uuid[]))`, [props]);
  await pool.query(`DELETE FROM expense_recurring_schedules WHERE property_id = ANY($1::uuid[])`, [props]);
  await pool.query(`DELETE FROM property_expenses WHERE property_id = ANY($1::uuid[])`, [props]);
});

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

async function registerUser(role: string): Promise<{ id: string; token: string }> {
  const email = `wrk_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({ firstName: 'Wrk', lastName: 'T', email, password, role, termsAccepted: true });
  expect(reg.status, JSON.stringify(reg.body)).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at=NOW() WHERE identifier=$1 AND provider='email'`, [email]);
  await pool.query(`UPDATE users SET email_verified=TRUE, account_status='active', mfa_enrollment_required=FALSE WHERE email=$1`, [email]);
  const u = await pool.query<{ id: string }>(`SELECT id FROM users WHERE email=$1`, [email]);
  const id = u.rows[0]!.id; created.users.push(id);
  await pool.query(`INSERT INTO role_assignments (user_id, role_id, scope) VALUES ($1,$2,'global') ON CONFLICT DO NOTHING`, [id, role]);
  const session = await authenticateExistingAccountWithMfa(app, { userId: id, email, password });
  return { id, token: session.accessToken };
}

async function seedPropertyWithOrg(landlordId: string): Promise<{ propertyId: string; orgId: string }> {
  const org = await pool.query<{ id: string }>(`INSERT INTO organisations (name, slug, type) VALUES ('Wrk Org', $1, 'property_management') RETURNING id`, [`wrk-${Date.now()}-${Math.random().toString(36).slice(2)}`]);
  const orgId = org.rows[0]!.id;
  const p = await pool.query<{ id: string }>(
    `INSERT INTO properties (organisation_id, title, property_type, status, address, city, county, country, total_units, created_by)
     VALUES ($1,'Wrk Prop','apartment','published','1 Rd','Nairobi','Nairobi','KE',1,$2) RETURNING id`, [orgId, landlordId]);
  const propertyId = p.rows[0]!.id; created.properties.push(propertyId);
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [propertyId, landlordId]);
  return { propertyId, orgId };
}

async function createSchedule(token: string, propertyId: string, input: { frequency: string; startDate: string; amount?: number; endDate?: string }) {
  const r = await request(app).post(`${EX}/schedules`).set(auth(token)).send({
    propertyId, description: 'Rent', amount: input.amount ?? 5000, currency: 'KES',
    frequency: input.frequency, startDate: input.startDate, endDate: input.endDate ?? null,
    expenseCategoryId: (await pool.query<{ id: string }>(`SELECT id FROM expense_categories WHERE name='Rent'`)).rows[0]?.id
      ?? (await pool.query<{ id: string }>(`SELECT id FROM expense_categories WHERE name='Cleaning'`)).rows[0]!.id,
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data as { id: string; nextGenerationDate: string; status: string };
}

async function expensesForSchedule(scheduleId: string) {
  const r = await pool.query<{ id: string; status: string; expense_date: string }>(
    `SELECT id, status, expense_date::text AS expense_date FROM property_expenses WHERE recurrence_schedule_id=$1`, [scheduleId]);
  return r.rows;
}

describe('14.5.2 recurring worker integrity', () => {
  it('two concurrent generations produce exactly one expense (no duplicate occurrence)', async () => {
    const owner = await registerUser('landlord');
    const { propertyId } = await seedPropertyWithOrg(owner.id);
    const s = await createSchedule(owner.token, propertyId, { frequency: 'monthly', startDate: '2026-10-15' });
    const results = await Promise.all([generateDueExpenses(), generateDueExpenses()]);
    const totalCreated = results.reduce((n, r) => n + r.created, 0);
    expect(totalCreated).toBe(1);
    expect((await expensesForSchedule(s.id)).length).toBe(1);
  });

  it('duplicate job delivery does not create a second expense', async () => {
    const owner = await registerUser('landlord');
    const { propertyId } = await seedPropertyWithOrg(owner.id);
    const s = await createSchedule(owner.token, propertyId, { frequency: 'monthly', startDate: '2026-10-15' });
    expect((await generateDueExpenses()).created).toBe(1);
    expect((await generateDueExpenses()).created).toBe(0);
    expect((await expensesForSchedule(s.id)).length).toBe(1);
  });

  it('the pg-boss job handler runs the generation path safely', async () => {
    const owner = await registerUser('landlord');
    const { propertyId } = await seedPropertyWithOrg(owner.id);
    const s = await createSchedule(owner.token, propertyId, { frequency: 'monthly', startDate: '2020-03-15' });
    await expect(processRecurringExpensesCron()).resolves.toBeUndefined();
    expect((await expensesForSchedule(s.id)).length).toBe(1);
  });

  it('retry after a partial failure (expense inserted, schedule not advanced) creates no duplicate', async () => {
    const owner = await registerUser('landlord');
    const { propertyId } = await seedPropertyWithOrg(owner.id);
    const s = await createSchedule(owner.token, propertyId, { frequency: 'monthly', startDate: '2020-04-15' });
    // Simulate a crash AFTER the expense insert but BEFORE the schedule advanced:
    // the DB unique constraint must still block a duplicate on retry.
    const generatedKey = `schedule:${s.id}:${s.nextGenerationDate}`;
    await pool.query(
      `INSERT INTO property_expenses (property_id, category, description, amount, currency, expense_date, due_date, recurrence, reference_number, organisation_id, created_by, recurrence_schedule_id, status)
       VALUES ($1,'other','Rent',5000,'KES',$2,$2,'recurring',$3,
         (SELECT organisation_id FROM properties WHERE id=$1),(SELECT created_by FROM expense_recurring_schedules WHERE id=$4),$4,'draft')`,
      [propertyId, s.nextGenerationDate, generatedKey, s.id]);
    const res = await generateDueExpenses();
    expect(res.created).toBe(0);
    expect((await expensesForSchedule(s.id)).length).toBe(1);
  });

  it('a rolled-back partial generation leaves nothing behind and a retry succeeds', async () => {
    const owner = await registerUser('landlord');
    const { propertyId } = await seedPropertyWithOrg(owner.id);
    const s = await createSchedule(owner.token, propertyId, { frequency: 'monthly', startDate: '2020-05-15' });
    await expect(transaction(async (client) => {
      await repo.createExpense(client, {
        propertyId, unitId: null, expenseCategoryId: null, category: 'other', description: 'Rent', amount: 5000, currency: 'KES',
        expenseDate: s.nextGenerationDate, dueDate: s.nextGenerationDate, recurrence: 'recurring', supplierId: null, vendorName: null,
        referenceNumber: `schedule:${s.id}:${s.nextGenerationDate}`, attachmentDocumentId: null, organisationId: null,
        notes: 'x', createdBy: owner.id, recurrenceScheduleId: s.id,
      });
      throw new Error('boom');
    })).rejects.toThrow('boom');
    expect((await expensesForSchedule(s.id)).length).toBe(0);
    expect((await generateDueExpenses()).created).toBe(1);
    expect((await expensesForSchedule(s.id)).length).toBe(1);
  });

  it('pause prevents generation; resume allows the next eligible occurrence', async () => {
    const owner = await registerUser('landlord');
    const { propertyId } = await seedPropertyWithOrg(owner.id);
    const s = await createSchedule(owner.token, propertyId, { frequency: 'monthly', startDate: '2020-06-15' });
    expect((await request(app).post(`${EX}/schedules/${s.id}/status`).set(auth(owner.token)).send({ status: 'paused' })).status).toBe(200);
    expect((await generateDueExpenses()).created).toBe(0);
    expect((await expensesForSchedule(s.id)).length).toBe(0);
    expect((await request(app).post(`${EX}/schedules/${s.id}/status`).set(auth(owner.token)).send({ status: 'active' })).status).toBe(200);
    expect((await generateDueExpenses()).created).toBe(1);
    expect((await expensesForSchedule(s.id)).length).toBe(1);
  });

  it('cancellation prevents future generation', async () => {
    const owner = await registerUser('landlord');
    const { propertyId } = await seedPropertyWithOrg(owner.id);
    const s = await createSchedule(owner.token, propertyId, { frequency: 'monthly', startDate: '2020-07-15' });
    expect((await request(app).post(`${EX}/schedules/${s.id}/status`).set(auth(owner.token)).send({ status: 'cancelled' })).status).toBe(200);
    expect((await generateDueExpenses()).created).toBe(0);
    expect((await expensesForSchedule(s.id)).length).toBe(0);
  });

  it('month-end and leap-year next generation dates are clamped; generated records are drafts with correct attribution', async () => {
    const owner = await registerUser('landlord');
    const { propertyId, orgId } = await seedPropertyWithOrg(owner.id);
    const monthEnd = await createSchedule(owner.token, propertyId, { frequency: 'monthly', startDate: '2026-01-31' });
    expect(monthEnd.nextGenerationDate).toBe('2026-02-28');
    const leap = await createSchedule(owner.token, propertyId, { frequency: 'monthly', startDate: '2024-01-31' });
    expect(leap.nextGenerationDate).toBe('2024-02-29');

    await generateDueExpenses();
    const gen = (await expensesForSchedule(monthEnd.id))[0]!;
    expect(gen.status).toBe('draft');
    expect(gen.expense_date).toBe('2026-02-28');
    const full = await pool.query<{ property_id: string; organisation_id: string | null }>(
      `SELECT property_id, organisation_id FROM property_expenses WHERE id=$1`, [gen.id]);
    expect(full.rows[0]!.property_id).toBe(propertyId);
    expect(full.rows[0]!.organisation_id).toBe(orgId);
  });
});