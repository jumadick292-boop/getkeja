// Task 14.3 — payment reconciliation + receipts integration tests (real DB).
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { authenticateExistingAccountWithMfa } from '../../../test-fixtures/mfa-authenticated-account.js';
import { createApp } from '../../../app.js';
import { pool } from '../../../db/pool.js';
import { transaction } from '../../../db/tx.js';

const app = createApp({ nodeEnv: 'test' });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const REC = '/api/v1/rms/finance/reconciliation';
const RCP = '/api/v1/rms/finance/receipts';

async function registerUser(role: string, extra: string[] = []): Promise<{ id: string; token: string }> {
  const email = `rc_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({ firstName: 'Rc', lastName: 'T', email, password, role, termsAccepted: true });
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
    await pool.query(`DELETE FROM reconciliation_exception_actions WHERE exception_id IN (SELECT id FROM reconciliation_exceptions WHERE batch_id IN (SELECT id FROM reconciliation_batches WHERE created_by = ANY($1::uuid[])))`, [created.users]);
    await pool.query(`DELETE FROM reconciliation_exceptions WHERE batch_id IN (SELECT id FROM reconciliation_batches WHERE created_by = ANY($1::uuid[]))`, [created.users]);
    await pool.query(`DELETE FROM reconciliation_matches WHERE batch_id IN (SELECT id FROM reconciliation_batches WHERE created_by = ANY($1::uuid[]))`, [created.users]);
    await pool.query(`DELETE FROM provider_transactions WHERE batch_id IN (SELECT id FROM reconciliation_batches WHERE created_by = ANY($1::uuid[]))`, [created.users]);
    await pool.query(`DELETE FROM reconciliation_batches WHERE created_by = ANY($1::uuid[])`, [created.users]);
    await pool.query(`DELETE FROM receipts WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM payment_allocations WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM invoice_items WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM payment_transactions WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM invoices WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM tenancy_participants WHERE tenancy_id IN (SELECT id FROM tenancies WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM tenants WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM tenancies WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM units WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM properties WHERE id = ANY($1::uuid[])`, [props]);
  }
  await pool.query(`TRUNCATE journal_entry_lines, journal_entries RESTART IDENTITY CASCADE`);
  for (const u of created.users) { await pool.query(`DELETE FROM role_assignments WHERE user_id=$1`, [u]); await pool.query(`DELETE FROM users WHERE id=$1`, [u]); }
});

async function seedProperty(landlordId: string) {
  const p = await pool.query<{ id: string }>(`INSERT INTO properties (title, property_type, address, city, county, created_by) VALUES ('Rc Test','apartment','1 Rc Rd','Nairobi','Nairobi',$1) RETURNING id`, [landlordId]);
  const propertyId = p.rows[0]!.id; created.properties.push(propertyId);
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [propertyId, landlordId]);
  return propertyId;
}
async function seedTenancy(propertyId: string, landlordId: string, tenantUserId: string) {
  const u = await pool.query<{ id: string }>(`INSERT INTO units (property_id, unit_number, unit_type, rent_amount, created_by) VALUES ($1,'A1','1_bedroom',10000,$2) RETURNING id`, [propertyId, landlordId]);
  const unitId = u.rows[0]!.id;
  const t = await pool.query<{ id: string }>(`INSERT INTO tenancies (property_id, unit_id, status, start_date, rent_amount, rent_due_day, managed_by_user_id, created_by) VALUES ($1,$2,'active','2026-01-01',10000,1,$3,$3) RETURNING id`, [propertyId, unitId, landlordId]);
  const tenancyId = t.rows[0]!.id;
  const tn = await pool.query<{ id: string }>(`INSERT INTO tenants (user_id, property_id, unit_id, tenancy_id, full_name, phone, status, created_by) VALUES ($1,$2,$3,$4,'Rc Tenant','0744','active',$5) RETURNING id`, [tenantUserId, propertyId, unitId, tenancyId, landlordId]);
  const tenantId = tn.rows[0]!.id;
  await pool.query(`INSERT INTO tenancy_participants (tenancy_id, user_id, role, is_primary, status, added_by) VALUES ($1,$2,'primary_tenant',TRUE,'active',$3)`, [tenancyId, tenantUserId, landlordId]);
  return { unitId, tenancyId, tenantId };
}
async function makeInvoice(propertyId: string, unitId: string, tenancyId: string, tenantId: string, total: number, createdBy: string) {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO invoices (invoice_number, property_id, unit_id, tenant_id, tenancy_id, source, status, currency,
       billing_period_start, billing_period_end, due_date, subtotal, tax_amount, total_amount, amount_paid, amount_outstanding, created_by)
     VALUES ($1,$2,$3,$4,$5,'manual','issued','KES',CURRENT_DATE-40,CURRENT_DATE-10,CURRENT_DATE+5,$6,0,$6,0,$6,$7) RETURNING id`,
    [`RC-${Math.random().toString(36).slice(2,10).toUpperCase()}`, propertyId, unitId, tenantId, tenancyId, total, createdBy]);
  return r.rows[0]!.id;
}
async function makePayment(propertyId: string, tenantId: string, invoiceId: string | null, amount: number, createdBy: string, providerTxId: string, status = 'completed') {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO payment_transactions (transaction_reference, invoice_id, tenant_id, property_id, amount, currency, provider, provider_transaction_id, status, created_by)
     VALUES ($1,$2,$3,$4,$5,'KES','mpesa',$6,$7,$8) RETURNING id`,
    [`PAY-${Math.random().toString(36).slice(2,10).toUpperCase()}`, invoiceId, tenantId, propertyId, amount, providerTxId, status, createdBy]);
  return r.rows[0]!.id;
}
async function allocate(paymentId: string, invoiceId: string, amount: number) {
  await pool.query(
    `INSERT INTO payment_allocations (payment_transaction_id, invoice_id, amount_allocated, currency, status, allocated_by, idempotency_key, source_event)
     VALUES ($1,$2,$3,'KES','active',(SELECT created_by FROM payment_transactions WHERE id=$1),$4,$5)`,
    [paymentId, invoiceId, amount, `k-${paymentId}`, `s-${paymentId}`]);
}
async function postLedger(paymentId: string, propertyId: string, amount: number, createdBy: string) {
  void propertyId;
  await transaction(async (client) => {
    const je = await client.query<{ id: string }>(
      `INSERT INTO journal_entries (source_type, source_event_id, currency, description, posted_by)
       VALUES ('payment',$1,'KES','rc test',$2) RETURNING id`,
      [`payment:${paymentId}`, createdBy]);
    await client.query(
      `INSERT INTO journal_entry_lines (journal_entry_id, account_code, debit, credit, currency)
       VALUES ($1,'CASH',$2,0,'KES'),($1,'RENTAL_INCOME',0,$2,'KES')`,
      [je.rows[0]!.id, amount]);
  });
}
async function importBatch(adminToken: string, rows: Array<Record<string, unknown>>) {
  const res = await request(app).post(`${REC}/batches/import`).set(auth(adminToken)).send({ provider: 'mpesa', source: 'csv_import', importReference: `ref-${Date.now()}`, rows });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.data as { batchId: string; inserted: number; duplicates: number; total: number };
}
async function runBatch(adminToken: string, batchId: string) {
  const res = await request(app).post(`${REC}/batches/${batchId}/run`).set(auth(adminToken)).send({});
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.data as { matched: number; unmatched: number; exceptions: number; status: string };
}
async function exceptionsFor(adminToken: string, batchId: string) {
  const res = await request(app).get(`${REC}/exceptions?batchId=${batchId}&limit=200`).set(auth(adminToken));
  expect(res.status).toBe(200);
  return res.body.data as Array<{ type: string; status: string }>;
}

describe('14.3 reconciliation matching', () => {
  it('matches evidence to an internal transaction by provider reference', async () => {
    const admin = await registerUser('landlord', ['financial_admin']);
    const tenant = await registerUser('tenant');
    created.users.push(admin.id, tenant.id);
    const propertyId = await seedProperty(admin.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, admin.id, tenant.id);
    const inv = await makeInvoice(propertyId, unitId, tenancyId, tenantId, 5000, admin.id);
    const pay = await makePayment(propertyId, tenantId, inv, 5000, admin.id, 'MPESA-TX-1');
    await allocate(pay, inv, 5000);
    await postLedger(pay, propertyId, 5000, admin.id);

    const batch = await importBatch(admin.token, [{ providerTransactionId: 'MPESA-TX-1', amount: 5000, currency: 'KES', providerStatus: 'success' }]);
    const result = await runBatch(admin.token, batch.batchId);
    expect(result.matched).toBe(1);
    expect(result.status).toBe('completed');
    const matches = await request(app).get(`${REC}/batches/${batch.batchId}/matches`).set(auth(admin.token));
    expect(matches.body.data.length).toBe(1);
    expect(matches.body.data[0].matchMethod).toBe('provider_reference');
  }, 30_000);

  it('records an amount_mismatch exception instead of matching', async () => {
    const admin = await registerUser('landlord', ['financial_admin']);
    created.users.push(admin.id);
    const propertyId = await seedProperty(admin.id);
    const tenant = await registerUser('tenant');
    created.users.push(tenant.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, admin.id, tenant.id);
    const inv = await makeInvoice(propertyId, unitId, tenancyId, tenantId, 5000, admin.id);
    const pay = await makePayment(propertyId, tenantId, inv, 5000, admin.id, 'MPESA-TX-2');
    await allocate(pay, inv, 5000);
    await postLedger(pay, propertyId, 5000, admin.id);

    const batch = await importBatch(admin.token, [{ providerTransactionId: 'MPESA-TX-2', amount: 4800, currency: 'KES', providerStatus: 'success' }]);
    const result = await runBatch(admin.token, batch.batchId);
    expect(result.matched).toBe(0);
    const ex = await exceptionsFor(admin.token, batch.batchId);
    expect(ex.some((e) => e.type === 'amount_mismatch')).toBe(true);
  }, 30_000);

  it('flags provider success with no internal transaction as an exception', async () => {
    const admin = await registerUser('landlord', ['financial_admin']);
    created.users.push(admin.id);
    const batch = await importBatch(admin.token, [{ providerTransactionId: 'MPESA-GHOST', amount: 1234, currency: 'KES', providerStatus: 'success' }]);
    const result = await runBatch(admin.token, batch.batchId);
    expect(result.unmatched).toBe(1);
    const ex = await exceptionsFor(admin.token, batch.batchId);
    expect(ex.some((e) => e.type === 'provider_success_no_internal')).toBe(true);
  }, 30_000);
});

describe('14.3 integrity checks, idempotency, concurrency', () => {
  it('detects unallocated verified payments and missing ledger postings', async () => {
    const admin = await registerUser('landlord', ['financial_admin']);
    created.users.push(admin.id);
    const propertyId = await seedProperty(admin.id);
    const tenant = await registerUser('tenant');
    created.users.push(tenant.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, admin.id, tenant.id);
    // Completed, unallocated, no ledger.
    await makePayment(propertyId, tenantId, null, 3000, admin.id, 'MPESA-UNALLOC');

    const batch = await importBatch(admin.token, [{ providerTransactionId: 'MPESA-OTHER', amount: 999, currency: 'KES', providerStatus: 'pending' }]);
    await runBatch(admin.token, batch.batchId);
    const ex = await exceptionsFor(admin.token, batch.batchId);
    expect(ex.some((e) => e.type === 'unallocated_payment')).toBe(true);
    expect(ex.some((e) => e.type === 'missing_ledger_posting')).toBe(true);
  }, 30_000);

  it('import is idempotent on provider transaction id (duplicates counted, no double insert)', async () => {
    const admin = await registerUser('landlord', ['financial_admin']);
    created.users.push(admin.id);
    const row = { providerTransactionId: 'MPESA-DUP', amount: 1000, currency: 'KES', providerStatus: 'success' };
    const b1 = await importBatch(admin.token, [row]);
    expect(b1.inserted).toBe(1);
    const b2 = await importBatch(admin.token, [row]);
    expect(b2.inserted).toBe(0);
    expect(b2.duplicates).toBe(1);
  }, 30_000);

  it('concurrent runs serialize and converge to a single completed result', async () => {
    const admin = await registerUser('landlord', ['financial_admin']);
    created.users.push(admin.id);
    const batch = await importBatch(admin.token, [{ providerTransactionId: 'MPESA-CONC', amount: 500, currency: 'KES', providerStatus: 'success' }]);
    const [r1, r2] = await Promise.all([runBatch(admin.token, batch.batchId), runBatch(admin.token, batch.batchId)]);
    expect([r1.status, r2.status]).toContain('completed');
    const matches = await request(app).get(`${REC}/batches/${batch.batchId}/matches`).set(auth(admin.token));
    expect(matches.body.data.length).toBeLessThanOrEqual(1);
  }, 30_000);
});

describe('14.3 exception authz + receipts', () => {
  it('denies non-finance system roles reconciliation and receipt mutations without side effects', async () => {
    const admin = await registerUser('landlord', ['financial_admin']);
    const actors = await Promise.all(
      ['moderator', 'support_admin', 'security_admin', 'compliance_officer', 'platform_admin'].map((role) =>
        registerUser('caretaker', [role])),
    );
    created.users.push(admin.id, ...actors.map((actor) => actor.id));

    const batch = await importBatch(admin.token, [
      { providerTransactionId: `MPESA-DENY-${Date.now()}`, amount: 101, currency: 'KES', providerStatus: 'success' },
    ]);
    await runBatch(admin.token, batch.batchId);
    const exResponse = await request(app).get(`${REC}/exceptions?batchId=${batch.batchId}`).set(auth(admin.token));
    const exceptionId = exResponse.body.data[0]?.id as string;
    expect(exceptionId).toBeTruthy();

    const propertyId = await seedProperty(admin.id);
    const tenant = await registerUser('tenant');
    created.users.push(tenant.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, admin.id, tenant.id);
    const invoiceId = await makeInvoice(propertyId, unitId, tenancyId, tenantId, 5000, admin.id);
    const paymentId = await makePayment(propertyId, tenantId, invoiceId, 5000, admin.id, `MPESA-RCPT-DENY-${Date.now()}`);
    const receiptResult = await pool.query<{ id: string }>(
      `INSERT INTO receipts (receipt_number, payment_transaction_id, invoice_id, tenant_id, tenancy_id, property_id, unit_id, amount, currency, payment_method, transaction_reference, outstanding_balance_after, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,5000,'KES','mpesa','MPESA-RCPT-DENY',0,$8) RETURNING id`,
      [`RCP-${Math.random().toString(36).slice(2, 10).toUpperCase()}`, paymentId, invoiceId, tenantId, tenancyId, propertyId, unitId, admin.id],
    );
    const receiptId = receiptResult.rows[0]!.id;

    for (const actor of actors) {
      expect((await request(app).get(`${REC}/batches`).set(auth(actor.token))).status).toBe(403);
      expect((await request(app).post(`${REC}/batches/${batch.batchId}/run`).set(auth(actor.token)).send({})).status).toBe(403);
      expect((await request(app).get(`${REC}/exceptions?batchId=${batch.batchId}`).set(auth(actor.token))).status).toBe(403);
      expect((await request(app).post(`${REC}/exceptions/${exceptionId}/assign`).set(auth(actor.token)).send({ note: 'unauthorized' })).status).toBe(403);
      expect((await request(app).post(`${REC}/exceptions/${exceptionId}/resolve`).set(auth(actor.token)).send({ resolution: 'adjusted', reason: 'unauthorized' })).status).toBe(403);
      expect((await request(app).post(`${REC}/exceptions/${exceptionId}/reject`).set(auth(actor.token)).send({ reason: 'unauthorized' })).status).toBe(403);
      expect((await request(app).post(`${RCP}/${receiptId}/correct`).set(auth(actor.token)).send({ reason: 'unauthorized' })).status).toBe(403);
      expect((await request(app).post(`${RCP}/${receiptId}/void`).set(auth(actor.token)).send({ reason: 'unauthorized' })).status).toBe(403);
    }

    const actions = await pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM reconciliation_exception_actions WHERE exception_id=$1`,
      [exceptionId],
    );
    const batchAfter = await pool.query<{ status: string }>(
      `SELECT status FROM reconciliation_batches WHERE id=$1`,
      [batch.batchId],
    );
    const receiptAfter = await pool.query<{ status: string }>(
      `SELECT status FROM receipts WHERE id=$1`,
      [receiptId],
    );
    expect(actions.rows[0]!.count).toBe(0);
    expect(batchAfter.rows[0]!.status).toBe('completed');
    expect(receiptAfter.rows[0]!.status).toBe('issued');
    expect((await pool.query(`SELECT id FROM receipts WHERE correction_of=$1`, [receiptId])).rows).toHaveLength(0);
  }, 30_000);

  it('allows the canonical super_admin reconciliation access without a separate platform role', async () => {
    const admin = await registerUser('caretaker', ['super_admin']);
    created.users.push(admin.id);
    const batch = await importBatch(admin.token, [
      { providerTransactionId: `MPESA-super-admin-${Date.now()}`, amount: 101, currency: 'KES', providerStatus: 'pending' },
    ]);
    expect((await request(app).get(`${REC}/batches`).set(auth(admin.token))).status).toBe(200);
    expect((await request(app).post(`${REC}/batches/${batch.batchId}/run`).set(auth(admin.token)).send({})).status).toBe(200);
  }, 30_000);

  it('covers batch, exception action, unmatched, and receipt collection routes with MFA authorization', async () => {
    const admin = await registerUser('landlord', ['financial_admin']);
    const plain = await registerUser('landlord');
    created.users.push(admin.id, plain.id);
    const batch = await importBatch(admin.token, [
      { providerTransactionId: 'MPESA-ASSIGN', amount: 101, currency: 'KES', providerStatus: 'success' },
      { providerTransactionId: 'MPESA-REJECT', amount: 102, currency: 'KES', providerStatus: 'success' },
    ]);
    await runBatch(admin.token, batch.batchId);
    const batchList = await request(app).get(`${REC}/batches`).set(auth(admin.token));
    expect(batchList.status).toBe(200);
    expect(batchList.body.data.some((b: { id: string }) => b.id === batch.batchId)).toBe(true);
    const batchDetail = await request(app).get(`${REC}/batches/${batch.batchId}`).set(auth(admin.token));
    expect(batchDetail.status).toBe(200);
    const unmatched = await request(app).get(`${REC}/batches/${batch.batchId}/unmatched`).set(auth(admin.token));
    expect(unmatched.status).toBe(200);
    expect(unmatched.body.data.length).toBeGreaterThan(0);

    const exceptions = await request(app).get(`${REC}/exceptions?batchId=${batch.batchId}&limit=200`).set(auth(admin.token));
    expect(exceptions.status).toBe(200);
    const assignId = exceptions.body.data.find((e: { provider_transaction_id?: string; providerTransactionId?: string; id: string }) =>
      JSON.stringify(e).includes('MPESA-ASSIGN'))?.id ?? exceptions.body.data[0].id;
    const rejectId = exceptions.body.data.find((e: { id: string }) => e.id !== assignId)?.id;
    expect(rejectId).toBeTruthy();
    expect((await request(app).get(`${REC}/exceptions/${assignId}`).set(auth(admin.token))).status).toBe(200);
    expect((await request(app).get(`${REC}/batches`).set(auth(plain.token))).status).toBe(403);
    expect((await request(app).get(`${REC}/batches/${batch.batchId}`).set(auth(plain.token))).status).toBe(403);
    expect((await request(app).get(`${REC}/batches/${batch.batchId}/unmatched`).set(auth(plain.token))).status).toBe(403);
    expect((await request(app).get(`${REC}/exceptions/${assignId}`).set(auth(plain.token))).status).toBe(403);
    expect((await request(app).post(`${REC}/exceptions/${assignId}/assign`).set(auth(plain.token)).send({ note: 'denied' })).status).toBe(403);
    expect((await request(app).post(`${REC}/exceptions/${rejectId}/reject`).set(auth(plain.token)).send({ reason: 'denied' })).status).toBe(403);
    const assigned = await request(app).post(`${REC}/exceptions/${assignId}/assign`).set(auth(admin.token)).send({ note: 'Investigating import' });
    expect(assigned.status).toBe(200);
    const rejected = await request(app).post(`${REC}/exceptions/${rejectId}/reject`).set(auth(admin.token)).send({ reason: 'Provider confirmed invalid transaction' });
    expect(rejected.status).toBe(200);
    const actions = await pool.query<{ action: string; actor: string; note: string | null }>(
      `SELECT action, actor, note FROM reconciliation_exception_actions WHERE exception_id = ANY($1::uuid[]) ORDER BY created_at`,
      [[assignId, rejectId]],
    );
    expect(actions.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: 'assigned', actor: admin.id, note: 'Investigating import' }),
      expect.objectContaining({ action: 'rejected', actor: admin.id, note: 'Provider confirmed invalid transaction' }),
    ]));
    const propertyId = await seedProperty(admin.id);
    const receiptList = await request(app).get(`${RCP}?propertyId=${propertyId}`).set(auth(admin.token));
    expect(receiptList.status).toBe(200);
    expect((await request(app).get(`${RCP}?propertyId=${propertyId}`).set(auth(plain.token))).status).toBe(403);
  }, 30_000);

  it('blocks non-admins from exceptions and requires a reason to resolve', async () => {
    const admin = await registerUser('landlord', ['financial_admin']);
    const plain = await registerUser('landlord');
    created.users.push(admin.id, plain.id);
    const batch = await importBatch(admin.token, [{ providerTransactionId: 'MPESA-EX', amount: 100, currency: 'KES', providerStatus: 'success' }]);
    await runBatch(admin.token, batch.batchId);
    const list = await exceptionsFor(admin.token, batch.batchId);
    const exId = (await request(app).get(`${REC}/exceptions?batchId=${batch.batchId}`).set(auth(admin.token))).body.data[0].id;

    const denied = await request(app).get(`${REC}/exceptions`).set(auth(plain.token));
    expect(denied.status).toBe(403);
    const noReason = await request(app).post(`${REC}/exceptions/${exId}/resolve`).set(auth(admin.token)).send({ resolution: 'adjusted', reason: '   ' });
    expect(noReason.status).toBe(400);
    const ok = await request(app).post(`${REC}/exceptions/${exId}/resolve`).set(auth(admin.token)).send({ resolution: 'adjusted', reason: 'Matched manually' });
    expect(ok.status).toBe(200);
    expect(list.length).toBeGreaterThan(0);
    const action = await pool.query<{ action: string; actor: string; note: string | null }>(
      `SELECT action, actor, note FROM reconciliation_exception_actions WHERE exception_id=$1 ORDER BY created_at DESC LIMIT 1`, [exId],
    );
    expect(action.rows[0]).toMatchObject({ action: 'resolved', actor: admin.id, note: 'Matched manually' });
  }, 30_000);

  it('serves receipts to owner only, supports correction (supersede) and void', async () => {
    const admin = await registerUser('landlord', ['financial_admin']);
    const tenant = await registerUser('tenant');
    const otherTenant = await registerUser('tenant');
    created.users.push(admin.id, tenant.id, otherTenant.id);
    const propertyId = await seedProperty(admin.id);
    const { unitId, tenancyId, tenantId } = await seedTenancy(propertyId, admin.id, tenant.id);
    const inv = await makeInvoice(propertyId, unitId, tenancyId, tenantId, 5000, admin.id);
    const pay = await makePayment(propertyId, tenantId, inv, 5000, admin.id, 'MPESA-RCPT');
    await allocate(pay, inv, 5000);
    const rcp = await pool.query<{ id: string }>(
      `INSERT INTO receipts (receipt_number, payment_transaction_id, invoice_id, tenant_id, tenancy_id, property_id, unit_id, amount, currency, payment_method, transaction_reference, outstanding_balance_after, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,5000,'KES','mpesa','MPESA-RCPT',0,$8) RETURNING id`,
      [`RCP-${Math.random().toString(36).slice(2,10).toUpperCase()}`, pay, inv, tenantId, tenancyId, propertyId, unitId, admin.id]);
    const receiptId = rcp.rows[0]!.id;

    const owner = await request(app).get(`${RCP}/${receiptId}`).set(auth(tenant.token));
    expect(owner.status).toBe(200);
    expect(owner.body.data.amountAllocated).toBe(5000);
    const denied = await request(app).get(`${RCP}/${receiptId}`).set(auth(otherTenant.token));
    expect(denied.status).toBe(403);

    const corrected = await request(app).post(`${RCP}/${receiptId}/correct`).set(auth(admin.token)).send({ reason: 'Typo in reference' });
    expect(corrected.status).toBe(200);
    const original = await pool.query<{ status: string; superseded_by: string | null }>(`SELECT status, superseded_by FROM receipts WHERE id=$1`, [receiptId]);
    expect(original.rows[0]!.status).toBe('superseded');
    expect(original.rows[0]!.superseded_by).toBe(corrected.body.data.receiptId);
    const correctionAudit = await pool.query<{ metadata: Record<string, unknown> }>(
      `SELECT metadata FROM authorization_audit WHERE user_id=$1 AND resource_id=$2 ORDER BY created_at DESC LIMIT 1`, [admin.id, receiptId],
    );
    expect(correctionAudit.rows[0]?.metadata).toMatchObject({ action: 'receipt_corrected', reason: 'Typo in reference' });

    const voided = await request(app).post(`${RCP}/${receiptId}/void`).set(auth(admin.token)).send({ reason: 'Payment reversed' });
    expect(voided.status).toBe(200);
    const afterVoid = await pool.query<{ status: string }>(`SELECT status FROM receipts WHERE id=$1`, [receiptId]);
    expect(afterVoid.rows[0]!.status).toBe('void');
    const voidAudit = await pool.query<{ metadata: Record<string, unknown> }>(
      `SELECT metadata FROM authorization_audit WHERE user_id=$1 AND resource_id=$2 ORDER BY created_at DESC LIMIT 1`, [admin.id, receiptId],
    );
    expect(voidAudit.rows[0]?.metadata).toMatchObject({ action: 'receipt_voided', reason: 'Payment reversed' });
  }, 30_000);
});
