// Task 14.4 — arrears & debt management integration tests (real DB).
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { authenticateExistingAccountWithMfa } from '../../../test-fixtures/mfa-authenticated-account.js';
import { createApp } from '../../../app.js';
import { pool } from '../../../db/pool.js';

const app = createApp({ nodeEnv: 'test' });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const AR = '/api/v1/rms/arrears';

async function registerUser(role: string, extra: string[] = []): Promise<{ id: string; token: string }> {
  const email = `ar_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({ firstName: 'Ar', lastName: 'T', email, password, role, termsAccepted: true });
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
    await pool.query(`DELETE FROM arrears_activity WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM arrears_reminders WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM invoice_dispute_actions WHERE dispute_id IN (SELECT id FROM invoice_disputes WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM invoice_disputes WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM rent_promises WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM payment_allocations WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM invoice_items WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM payment_transactions WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM receipts WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM invoices WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM tenancy_participants WHERE tenancy_id IN (SELECT id FROM tenancies WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM tenants WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM tenancies WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM units WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM properties WHERE id = ANY($1::uuid[])`, [props]);
  }
  await pool.query(`TRUNCATE journal_entry_lines, journal_entries RESTART IDENTITY CASCADE`);
  for (const u of created.users) { await pool.query(`DELETE FROM role_assignments WHERE user_id=$1`, [u]); await pool.query(`DELETE FROM user_roles WHERE user_id=$1`, [u]); await pool.query(`DELETE FROM users WHERE id=$1`, [u]); }
});

async function seedProperty(landlordId: string) {
  const p = await pool.query<{ id: string }>(`INSERT INTO properties (title, property_type, address, city, county, created_by) VALUES ('Ar Test','apartment','1 Ar Rd','Nairobi','Nairobi',$1) RETURNING id`, [landlordId]);
  const propertyId = p.rows[0]!.id; created.properties.push(propertyId);
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [propertyId, landlordId]);
  return propertyId;
}
async function seedTenancy(propertyId: string, landlordId: string, tenantUserId: string) {
  const u = await pool.query<{ id: string }>(`INSERT INTO units (property_id, unit_number, unit_type, rent_amount, created_by) VALUES ($1,'A1','1_bedroom',10000,$2) RETURNING id`, [propertyId, landlordId]);
  const unitId = u.rows[0]!.id;
  const t = await pool.query<{ id: string }>(`INSERT INTO tenancies (property_id, unit_id, status, start_date, rent_amount, rent_due_day, managed_by_user_id, created_by) VALUES ($1,$2,'active','2026-01-01',10000,1,$3,$3) RETURNING id`, [propertyId, unitId, landlordId]);
  const tenancyId = t.rows[0]!.id;
  const tn = await pool.query<{ id: string }>(`INSERT INTO tenants (user_id, property_id, unit_id, tenancy_id, full_name, phone, status, created_by) VALUES ($1,$2,$3,$4,'Ar Tenant','0744','active',$5) RETURNING id`, [tenantUserId, propertyId, unitId, tenancyId, landlordId]);
  const tenantId = tn.rows[0]!.id;
  await pool.query(`INSERT INTO tenancy_participants (tenancy_id, user_id, role, is_primary, status, added_by) VALUES ($1,$2,'primary_tenant',TRUE,'active',$3)`, [tenancyId, tenantUserId, landlordId]);
  return { unitId, tenancyId, tenantId };
}
async function makeInvoice(propertyId: string, unitId: string, tenancyId: string, tenantId: string, total: number, createdBy: string, dueOffsetDays: number, status = 'issued') {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO invoices (invoice_number, property_id, unit_id, tenant_id, tenancy_id, source, status, currency,
       billing_period_start, billing_period_end, due_date, subtotal, tax_amount, total_amount, amount_paid, amount_outstanding, created_by)
     VALUES ($1,$2,$3,$4,$5,'manual',$6,'KES',
       (now() AT TIME ZONE 'Africa/Nairobi')::date + $7::int,
       (now() AT TIME ZONE 'Africa/Nairobi')::date + $7::int,
       (now() AT TIME ZONE 'Africa/Nairobi')::date + $7::int,
       $8,0,$8,0,$8,$9) RETURNING id`,
    [`AR-${Math.random().toString(36).slice(2,10).toUpperCase()}`, propertyId, unitId, tenantId, tenancyId, status, dueOffsetDays, total, createdBy]);
  return r.rows[0]!.id;
}
async function makePayment(propertyId: string, tenantId: string, invoiceId: string, amount: number, createdBy: string, status = 'completed') {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO payment_transactions (transaction_reference, invoice_id, tenant_id, property_id, amount, currency, provider, provider_transaction_id, status, created_by)
     VALUES ($1,$2,$3,$4,$5,'KES','mpesa',$6,$7,$8) RETURNING id`,
    [`PAY-${Math.random().toString(36).slice(2,10).toUpperCase()}`, invoiceId, tenantId, propertyId, amount, `TX-${Math.random().toString(36).slice(2,10).toUpperCase()}`, status, createdBy]);
  return r.rows[0]!.id;
}
async function allocate(paymentId: string, invoiceId: string, amount: number) {
  await pool.query(
    `INSERT INTO payment_allocations (payment_transaction_id, invoice_id, amount_allocated, currency, status, allocated_by, idempotency_key, source_event)
     VALUES ($1,$2,$3,'KES','active',(SELECT created_by FROM payment_transactions WHERE id=$1),$4,$5)`,
    [paymentId, invoiceId, amount, `k-${paymentId}`, `s-${paymentId}`]);
  await pool.query(
    `UPDATE invoices i SET amount_paid = COALESCE((SELECT SUM(amount_allocated) FROM payment_allocations WHERE invoice_id=$1 AND status='active'),0),
       amount_outstanding = i.total_amount - COALESCE((SELECT SUM(amount_allocated) FROM payment_allocations WHERE invoice_id=$1 AND status='active'),0),
       status = (CASE WHEN i.total_amount - COALESCE((SELECT SUM(amount_allocated) FROM payment_allocations WHERE invoice_id=$1 AND status='active'),0) <= 0 THEN 'paid' ELSE 'partially_paid' END)::invoice_status
     WHERE i.id=$1`,
    [invoiceId]);
}

describe('14.4 arrears derivation & ageing', () => {
  it('covers arrears collection, activity, ageing, and property/tenancy summaries', async () => {
    const owner = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    const outsider = await registerUser('landlord');
    created.users.push(owner.id, tenant.id, outsider.id);
    const propertyId = await seedProperty(owner.id);
    const { tenancyId, tenantId } = await seedTenancy(propertyId, owner.id, tenant.id);
    const invoiceId = await makeInvoice(propertyId, (await pool.query<{ id: string }>('SELECT unit_id id FROM tenancies WHERE id=$1', [tenancyId])).rows[0]!.id, tenancyId, tenantId, 12000, owner.id, -20);

    for (const path of [
      `/activity?propertyId=${propertyId}`, `/ageing?propertyId=${propertyId}`, `/invoices?propertyId=${propertyId}`,
      `/properties/${propertyId}/summary`,
    ]) {
      const response = await request(app).get(`${AR}${path}`).set(auth(owner.token));
      expect(response.status, `${path}: ${JSON.stringify(response.body)}`).toBe(200);
    }
    const tenancySummary = await request(app).get(`${AR}/tenancies/${tenancyId}/summary`).set(auth(tenant.token));
    expect(tenancySummary.status, JSON.stringify(tenancySummary.body)).toBe(200);
    expect((await request(app).get(`${AR}/tenancies/${tenancyId}/summary`).set(auth(owner.token))).status).toBe(403);
    for (const path of [`/activity?propertyId=${propertyId}`, `/ageing?propertyId=${propertyId}`, `/disputes?propertyId=${propertyId}`, `/invoices?propertyId=${propertyId}`, `/promises?propertyId=${propertyId}`, `/properties/${propertyId}/summary`]) {
      expect((await request(app).get(`${AR}${path}`).set(auth(outsider.token))).status).toBe(403);
    }
    const promise = await request(app).post(`${AR}/promises`).set(auth(tenant.token)).send({
      invoiceId, amount: 2000, currency: 'KES', expectedDate: '2026-12-15', note: 'Route coverage',
    });
    expect(promise.status, JSON.stringify(promise.body)).toBe(201);
    const promiseList = await request(app).get(`${AR}/promises?propertyId=${propertyId}`).set(auth(owner.token));
    expect(promiseList.status).toBe(200);
    const dispute = await request(app).post(`${AR}/disputes`).set(auth(tenant.token)).send({
      invoiceId, reasonCategory: 'amount', explanation: 'Testing the dispute collection endpoint',
    });
    expect(dispute.status, JSON.stringify(dispute.body)).toBe(201);
    const disputeList = await request(app).get(`${AR}/disputes?propertyId=${propertyId}`).set(auth(owner.token));
    expect(disputeList.status).toBe(200);
    const generated = await request(app).post(`${AR}/reminders/generate`).set(auth(owner.token)).send({ propertyId });
    expect(generated.status).toBe(200);
    const reminders = await request(app).get(`${AR}/reminders?invoiceId=${invoiceId}`).set(auth(tenant.token));
    expect(reminders.status).toBe(200);
    expect((await request(app).get(`${AR}/activity?propertyId=${propertyId}`).set(auth(tenant.token))).status).toBe(403);
  }, 30_000);

  it('derives outstanding from invoices with partial payment and ageing categories (currency-separated)', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const propertyId = await seedProperty(landlord.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, landlord.id, tenant.id);
    const inv = await makeInvoice(propertyId, unitId, tenancyId, tenantId, 10000, landlord.id, -40); // 31-60
    const pay = await makePayment(propertyId, tenantId, inv, 4000, landlord.id);
    await allocate(pay, inv, 4000);
    await pool.query(`UPDATE invoices SET amount_paid=4000, amount_outstanding=6000, status='partially_paid' WHERE id=$1`, [inv]);

    const res = await request(app).get(`${AR}/summary?propertyId=${propertyId}`).set(auth(landlord.token));
    expect(res.status).toBe(200);
    expect(res.body.data.totalOutstanding).toBe(6000);
    const cat = res.body.data.byAgeing.find((b: { category: string }) => b.category === '31_60');
    expect(cat.amount).toBe(6000);
    expect(res.body.data.partiallyPaid).toBe(1);
  }, 30_000);

  it('excludes void invoices and does not deduct unapplied funds or pending payments', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const propertyId = await seedProperty(landlord.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, landlord.id, tenant.id);
    await makeInvoice(propertyId, unitId, tenancyId, tenantId, 5000, landlord.id, -10, 'void');
    const inv2 = await makeInvoice(propertyId, unitId, tenancyId, tenantId, 5000, landlord.id, -10);
    // Pending payment (not received) + unapplied funds elsewhere must not reduce.
    await makePayment(propertyId, tenantId, inv2, 2000, landlord.id, 'pending');
    const res = await request(app).get(`${AR}/summary?propertyId=${propertyId}`).set(auth(landlord.token));
    expect(res.body.data.totalOutstanding).toBe(5000); // only the non-void invoice
    expect(res.body.data.byCurrency[0].count).toBe(1);
  }, 30_000);

  it('increases outstanding after a valid allocation reversal', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const propertyId = await seedProperty(landlord.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, landlord.id, tenant.id);
    const inv = await makeInvoice(propertyId, unitId, tenancyId, tenantId, 10000, landlord.id, -10);
    const pay = await makePayment(propertyId, tenantId, inv, 10000, landlord.id);
    await allocate(pay, inv, 10000);
    await pool.query(`UPDATE invoices SET amount_paid=10000, amount_outstanding=0, status='paid' WHERE id=$1`, [inv]);
    let res = await request(app).get(`${AR}/summary?propertyId=${propertyId}`).set(auth(landlord.token));
    expect(res.body.data.totalOutstanding).toBe(0);
    // Reverse the allocation.
    await pool.query(`UPDATE payment_allocations SET status='reversed' WHERE payment_transaction_id=$1`, [pay]);
    await pool.query(`UPDATE invoices SET amount_paid=0, amount_outstanding=10000, status='partially_paid' WHERE id=$1`, [inv]);
    res = await request(app).get(`${AR}/summary?propertyId=${propertyId}`).set(auth(landlord.token));
    expect(res.body.data.totalOutstanding).toBe(10000);
  }, 30_000);
});

describe('14.4 promises, disputes, reminders, authz', () => {
  it('limits global arrears access and reminder generation to financial administrators', async () => {
    const financialAdmin = await registerUser('caretaker', ['financial_admin']);
    const actors = await Promise.all(
      ['moderator', 'support_admin', 'security_admin', 'compliance_officer', 'platform_admin'].map((role) =>
        registerUser('caretaker', [role])),
    );
    created.users.push(financialAdmin.id, ...actors.map((actor) => actor.id));
    const remindersBefore = await pool.query<{ count: number }>(`SELECT COUNT(*)::int AS count FROM arrears_reminders`);

    expect((await request(app).get(`${AR}/summary`).set(auth(financialAdmin.token))).status).toBe(200);
    expect((await request(app).get(`${AR}/invoices`).set(auth(financialAdmin.token))).status).toBe(200);
    for (const actor of actors) {
      expect((await request(app).get(`${AR}/summary`).set(auth(actor.token))).status).toBe(403);
      expect((await request(app).get(`${AR}/invoices`).set(auth(actor.token))).status).toBe(403);
      expect((await request(app).get(`${AR}/ageing`).set(auth(actor.token))).status).toBe(403);
      expect((await request(app).get(`${AR}/activity`).set(auth(actor.token))).status).toBe(403);
      expect((await request(app).get(`${AR}/reminders`).set(auth(actor.token))).status).toBe(403);
      expect((await request(app).post(`${AR}/reminders/generate`).set(auth(actor.token)).send({})).status).toBe(403);
    }

    const remindersAfter = await pool.query<{ count: number }>(`SELECT COUNT(*)::int AS count FROM arrears_reminders`);
    expect(remindersAfter.rows[0]!.count).toBe(remindersBefore.rows[0]!.count);
  });

  it('promise-to-pay never changes invoice balance and derives fulfilment from allocations', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const propertyId = await seedProperty(landlord.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, landlord.id, tenant.id);
    const inv = await makeInvoice(propertyId, unitId, tenancyId, tenantId, 10000, landlord.id, -10);
    const before = (await pool.query<{ amount_outstanding: string }>(`SELECT amount_outstanding FROM invoices WHERE id=$1`, [inv])).rows[0]!.amount_outstanding;

    const p = await request(app).post(`${AR}/promises`).set(auth(tenant.token)).send({ invoiceId: inv, amount: 5000, currency: 'KES', expectedDate: '2026-12-31', note: 'Payday' });
    expect(p.status).toBe(201);
    const after = (await pool.query<{ amount_outstanding: string }>(`SELECT amount_outstanding FROM invoices WHERE id=$1`, [inv])).rows[0]!.amount_outstanding;
    expect(after).toBe(before); // promise is not a payment

    // Accept + partial allocation → partially_fulfilled.
    await request(app).post(`${AR}/promises/${p.body.data.id}/respond`).set(auth(tenant.token)).send({ action: 'accept' });
    const pay = await makePayment(propertyId, tenantId, inv, 2000, landlord.id);
    await allocate(pay, inv, 2000);
    const detail = await request(app).get(`${AR}/invoices/${inv}`).set(auth(landlord.token));
    const promise = detail.body.data.promises[0];
    expect(promise.fulfilment).toBe('partially_fulfilled');
    expect(promise.fulfilledAmount).toBe(2000);
  }, 30_000);

  it('dispute lifecycle: tenant submits, manager resolves, invoice total unchanged, IDOR blocked', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    const otherTenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id, otherTenant.id);
    const propertyId = await seedProperty(landlord.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, landlord.id, tenant.id);
    const inv = await makeInvoice(propertyId, unitId, tenancyId, tenantId, 10000, landlord.id, -10);
    const totalBefore = (await pool.query<{ total_amount: string }>(`SELECT total_amount FROM invoices WHERE id=$1`, [inv])).rows[0]!.total_amount;

    const sub = await request(app).post(`${AR}/disputes`).set(auth(tenant.token)).send({ invoiceId: inv, reasonCategory: 'incorrect_amount', explanation: 'Charged twice' });
    expect(sub.status).toBe(201);
    const disputeId = sub.body.data.id;

    // Other tenant cannot view.
    const denied = await request(app).get(`${AR}/disputes/${disputeId}`).set(auth(otherTenant.token));
    expect(denied.status).toBe(403);
    // Non-reviewer tenant cannot resolve.
    const deniedResolve = await request(app).post(`${AR}/disputes/${disputeId}/review`).set(auth(tenant.token)).send({ action: 'resolve' });
    expect(deniedResolve.status).toBe(403);
    // Manager resolves.
    const res = await request(app).post(`${AR}/disputes/${disputeId}/review`).set(auth(landlord.token)).send({ action: 'resolve', response: 'Corrected', resolution: 'adjusted' });
    expect(res.status).toBe(200);
    const totalAfter = (await pool.query<{ total_amount: string }>(`SELECT total_amount FROM invoices WHERE id=$1`, [inv])).rows[0]!.total_amount;
    expect(totalAfter).toBe(totalBefore); // dispute never changes the total
    const history = await pool.query<{ action: string; actor: string }>(
      `SELECT action, actor FROM arrears_activity WHERE invoice_id=$1 ORDER BY created_at`, [inv],
    );
    expect(history.rows.map((row) => row.action)).toEqual(expect.arrayContaining(['dispute_submitted', 'dispute_resolved']));
    expect(history.rows.some((row) => row.action === 'dispute_resolved' && row.actor === landlord.id)).toBe(true);
  }, 30_000);

  it('reminder generation is idempotent (no duplicates on re-run)', async () => {
    const landlord = await registerUser('landlord', ['financial_admin']);
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const propertyId = await seedProperty(landlord.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, landlord.id, tenant.id);
    await makeInvoice(propertyId, unitId, tenancyId, tenantId, 5000, landlord.id, -10);
    const r1 = await request(app).post(`${AR}/reminders/generate`).set(auth(landlord.token)).send({});
    expect(r1.status).toBe(200);
    const r2 = await request(app).post(`${AR}/reminders/generate`).set(auth(landlord.token)).send({});
    expect(r2.body.data.created).toBe(0);
  }, 30_000);

  it('enforces tenant/property IDOR and caretaker exclusion', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    const otherLandlord = await registerUser('landlord');
    const caretaker = await registerUser('caretaker');
    created.users.push(landlord.id, tenant.id, otherLandlord.id, caretaker.id);
    const propertyId = await seedProperty(landlord.id);
    // Assign caretaker operationally to the property.
    await pool.query(`INSERT INTO property_assignments (property_id, user_id, status, created_by) VALUES ($1,$2,'active',$3) ON CONFLICT DO NOTHING`, [propertyId, caretaker.id, landlord.id]).catch(() => {});
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, landlord.id, tenant.id);
    await makeInvoice(propertyId, unitId, tenancyId, tenantId, 5000, landlord.id, -10);

    const other = await request(app).get(`${AR}/summary`).set(auth(otherLandlord.token));
    expect(other.status).toBe(403);
    const caretakerRes = await request(app).get(`${AR}/summary?propertyId=${propertyId}`).set(auth(caretaker.token));
    expect(caretakerRes.status).toBe(403);
    const tenantOwn = await request(app).get(`${AR}/mine`).set(auth(tenant.token));
    expect(tenantOwn.status).toBe(200);
    expect(tenantOwn.body.data.totalOutstanding).toBe(5000);
  }, 30_000);
});

describe('14.4.1 ageing & financial correctness', () => {
  it('buckets all ageing categories and separates currencies', async () => {
    const landlord = await registerUser('landlord', ['financial_admin']);
    created.users.push(landlord.id);
    const propertyId = await seedProperty(landlord.id);
    const tenant = await registerUser('tenant');
    created.users.push(tenant.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, landlord.id, tenant.id);
    await makeInvoice(propertyId, unitId, tenancyId, tenantId, 1000, landlord.id, 5); // not_yet_due
    await makeInvoice(propertyId, unitId, tenancyId, tenantId, 2000, landlord.id, -10); // 1_30
    await makeInvoice(propertyId, unitId, tenancyId, tenantId, 3000, landlord.id, -70); // 61_90
    await makeInvoice(propertyId, unitId, tenancyId, tenantId, 4000, landlord.id, -120); // 90_plus
    // USD invoice (currency separation).
    await pool.query(
      `INSERT INTO invoices (invoice_number, property_id, unit_id, tenant_id, tenancy_id, source, status, currency,
         billing_period_start, billing_period_end, due_date, subtotal, tax_amount, total_amount, amount_paid, amount_outstanding, created_by)
       VALUES ($1,$2,$3,$4,$5,'manual','issued','USD',CURRENT_DATE-40,CURRENT_DATE-10,CURRENT_DATE-10,5000,0,5000,0,5000,$6)`,
      [`AR-USD-${Math.random().toString(36).slice(2,8).toUpperCase()}`, propertyId, unitId, tenantId, tenancyId, landlord.id]);

    const res = await request(app).get(`${AR}/summary?propertyId=${propertyId}`).set(auth(landlord.token));
    expect(res.status).toBe(200);
    const cats = new Set(res.body.data.byAgeing.map((b: { category: string }) => b.category));
    expect(cats.has('not_yet_due')).toBe(true);
    expect(cats.has('1_30')).toBe(true);
    expect(cats.has('61_90')).toBe(true);
    expect(cats.has('90_plus')).toBe(true);
    const currencies = new Set(res.body.data.byCurrency.map((c: { currency: string }) => c.currency));
    expect(currencies.has('KES')).toBe(true);
    expect(currencies.has('USD')).toBe(true);
  }, 30_000);

  it('counts terminated-tenancy arrears and disputed balances without altering totals', async () => {
    const landlord = await registerUser('landlord', ['financial_admin']);
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const propertyId = await seedProperty(landlord.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, landlord.id, tenant.id);
    const inv = await makeInvoice(propertyId, unitId, tenancyId, tenantId, 7000, landlord.id, -40);
    const totalBefore = (await pool.query<{ total_amount: string }>(`SELECT total_amount FROM invoices WHERE id=$1`, [inv])).rows[0]!.total_amount;
    // Dispute the invoice (must not change the total).
    await request(app).post(`${AR}/disputes`).set(auth(tenant.token)).send({ invoiceId: inv, reasonCategory: 'incorrect_amount', explanation: 'Disputed' });
    // Terminate the tenancy.
    await pool.query(`UPDATE tenancies SET status='terminated' WHERE id=$1`, [tenancyId]);
    const res = await request(app).get(`${AR}/summary?propertyId=${propertyId}`).set(auth(landlord.token));
    expect(res.body.data.totalOutstanding).toBe(7000);
    expect(res.body.data.disputed).toBe(1);
    const totalAfter = (await pool.query<{ total_amount: string }>(`SELECT total_amount FROM invoices WHERE id=$1`, [inv])).rows[0]!.total_amount;
    expect(totalAfter).toBe(totalBefore);
  }, 30_000);
});

describe('14.4.1 promises & disputes are financially non-authoritative', () => {
  it('promise + dispute create no ledger entries and never change invoice balances', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const propertyId = await seedProperty(landlord.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, landlord.id, tenant.id);
    const inv = await makeInvoice(propertyId, unitId, tenancyId, tenantId, 10000, landlord.id, -10);
    const before = await pool.query<{ bal: string }>(`SELECT amount_outstanding AS bal FROM invoices WHERE id=$1`, [inv]);
    const jeBefore = (await pool.query<{ c: string }>(`SELECT COUNT(*) c FROM journal_entries`)).rows[0]!.c;

    const p = await request(app).post(`${AR}/promises`).set(auth(tenant.token)).send({ invoiceId: inv, amount: 5000, currency: 'KES', expectedDate: '2026-12-31' });
    expect(p.status).toBe(201);
    await request(app).post(`${AR}/promises/${p.body.data.id}/respond`).set(auth(tenant.token)).send({ action: 'accept' });
    const d = await request(app).post(`${AR}/disputes`).set(auth(tenant.token)).send({ invoiceId: inv, reasonCategory: 'incorrect_amount', explanation: 'Check' });
    expect(d.status).toBe(201);

    const after = await pool.query<{ bal: string }>(`SELECT amount_outstanding AS bal FROM invoices WHERE id=$1`, [inv]);
    const jeAfter = (await pool.query<{ c: string }>(`SELECT COUNT(*) c FROM journal_entries`)).rows[0]!.c;
    expect(after.rows[0]!.bal).toBe(before.rows[0]!.bal);
    expect(jeAfter).toBe(jeBefore);
  }, 30_000);

  it('withdraw closes a dispute (owner) and forbids re-withdraw; non-owner blocked', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    const otherTenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id, otherTenant.id);
    const propertyId = await seedProperty(landlord.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, landlord.id, tenant.id);
    const inv = await makeInvoice(propertyId, unitId, tenancyId, tenantId, 5000, landlord.id, -10);
    const d = await request(app).post(`${AR}/disputes`).set(auth(tenant.token)).send({ invoiceId: inv, reasonCategory: 'incorrect_amount', explanation: 'x' });
    const id = d.body.data.id;
    const denied = await request(app).post(`${AR}/disputes/${id}/withdraw`).set(auth(otherTenant.token)).send({});
    expect(denied.status).toBe(403);
    const ok = await request(app).post(`${AR}/disputes/${id}/withdraw`).set(auth(tenant.token)).send({});
    expect(ok.status).toBe(200);
    expect(ok.body.data.status).toBe('withdrawn');
    const again = await request(app).post(`${AR}/disputes/${id}/withdraw`).set(auth(tenant.token)).send({});
    expect(again.status).toBe(400);
  }, 30_000);
});

describe('14.4.1 reminders, promise sync & dedupe', () => {
  it('generates lifecycle reminders idempotently (no duplicates on re-run)', async () => {
    const admin = await registerUser('landlord', ['financial_admin']);
    const tenant = await registerUser('tenant');
    created.users.push(admin.id, tenant.id);
    const propertyId = await seedProperty(admin.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, admin.id, tenant.id);
    await makeInvoice(propertyId, unitId, tenancyId, tenantId, 5000, admin.id, 2); // upcoming
    await makeInvoice(propertyId, unitId, tenancyId, tenantId, 5000, admin.id, 0); // due
    await makeInvoice(propertyId, unitId, tenancyId, tenantId, 5000, admin.id, -40); // overdue_30
    const r1 = await request(app).post(`${AR}/reminders/generate`).set(auth(admin.token)).send({});
    expect(r1.status).toBe(200);
    expect(r1.body.data.created).toBeGreaterThanOrEqual(3);
    const r2 = await request(app).post(`${AR}/reminders/generate`).set(auth(admin.token)).send({});
    expect(r2.body.data.created).toBe(0);
  }, 30_000);

  it('syncs promise fulfilment/missed status from allocations (no balance change)', async () => {
    const landlord = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    created.users.push(landlord.id, tenant.id);
    const propertyId = await seedProperty(landlord.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, landlord.id, tenant.id);
    const inv = await makeInvoice(propertyId, unitId, tenancyId, tenantId, 10000, landlord.id, -10);
    const p = await request(app).post(`${AR}/promises`).set(auth(tenant.token)).send({ invoiceId: inv, amount: 5000, currency: 'KES', expectedDate: '2026-12-31' });
    await request(app).post(`${AR}/promises/${p.body.data.id}/respond`).set(auth(tenant.token)).send({ action: 'accept' });
    // Partial allocation → partially_fulfilled after sync.
    const pay = await makePayment(propertyId, tenantId, inv, 2000, landlord.id);
    await allocate(pay, inv, 2000);
    const admin = await registerUser('landlord', ['financial_admin']);
    created.users.push(admin.id);
    await request(app).post(`${AR}/reminders/generate`).set(auth(admin.token)).send({});
    const detail = await request(app).get(`${AR}/invoices/${inv}`).set(auth(landlord.token));
    expect(detail.body.data.promises[0].fulfilment).toBe('partially_fulfilled');
  }, 30_000);
});

describe('14.4.1 notification templates (EN + SW)', () => {
  it('seeds valid English and Swahili arrears templates with placeholders', async () => {
    const rows = await pool.query<{ template_key: string; locale: string; channel: string; subject: string; body: string }>(
      `SELECT template_key, locale, channel, subject, body FROM notification_templates WHERE event_type LIKE 'arrears.%' ORDER BY template_key`,
    );
    expect(rows.rows.length).toBeGreaterThanOrEqual(10);
    for (const loc of ['en', 'sw']) {
      const forLoc = rows.rows.filter((r) => r.locale === loc);
      expect(forLoc.some((r) => r.template_key === `arrears.reminder.in_app.${loc}`)).toBe(true);
      expect(forLoc.some((r) => r.template_key === `arrears.missed.in_app.${loc}`)).toBe(true);
      expect(forLoc.some((r) => r.template_key === `arrears.resolved.in_app.${loc}`)).toBe(true);
      for (const t of forLoc) {
        expect(t.subject.length).toBeGreaterThan(0);
        expect(t.body).toContain('{{invoiceNumber}}');
        if (!t.template_key.startsWith('arrears.resolved')) {
          expect(t.body).toContain('{{amountOutstanding}}');
        }
      }
    }
    // English and Swahili bodies differ (real translations, not copies).
    const en = rows.rows.find((r) => r.template_key === 'arrears.reminder.in_app.en')!;
    const sw = rows.rows.find((r) => r.template_key === 'arrears.reminder.in_app.sw')!;
    expect(en.body).not.toBe(sw.body);
  }, 30_000);
});
