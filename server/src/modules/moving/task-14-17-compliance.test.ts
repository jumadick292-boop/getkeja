// Task 14.17 — driver compliance documents, availability & assignment readiness.
// Uses the real API + DB. The private S3 storage service is mocked with an
// in-memory store (no AWS in CI); validation (magic-byte + size) runs for real.
import { describe, expect, it, afterAll, vi } from 'vitest';

const store = (globalThis as unknown as { __docStore: Map<string, Buffer> }).__docStore ?? new Map<string, Buffer>();
(globalThis as unknown as { __docStore: Map<string, Buffer> }).__docStore = store;

vi.mock('../../modules/profile/private-document-storage.service.js', () => ({
  putPrivateDocument: async (key: string, buffer: Buffer) => { store.set(key, buffer); },
  deletePrivateDocument: async (key: string) => { store.delete(key); },
  signedPrivateDocumentUrl: async (key: string) => `https://signed.test/${encodeURIComponent(key)}`,
}));

import request from 'supertest';
import * as argon2 from 'argon2';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { authenticateExistingAccountWithMfa, createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';
import { runMovingExpirySweep } from './moving-expiry.worker.js';

const app = createApp({ nodeEnv: 'test' });
const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const moveDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
const moveDate2 = new Date(Date.now() + 11 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhgYQ0AAvMB0h5bWJcAAAAASUVORK5CYII=', 'base64');

interface Session { id: string; token: string }
interface CustomerSession extends Session { savedLocationId: string }
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

async function registerUser(role: string): Promise<Session> {
  const account = await createMfaAuthenticatedAccount(app, {
    legacyRole: role,
    provisionedRoles: role === 'house_seeker' ? [] : [role],
  });
  return { id: account.id, token: account.accessToken };
}

async function createApprovedProfile(userId: string): Promise<string> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO specialized_profiles (user_id, profile_category, business_name, verification_status)
     VALUES ($1, 'moving_service_provider'::profile_category, $2, 'approved') RETURNING id`,
    [userId, `Biz ${userId}`],
  );
  return r.rows[0]!.id;
}

const created = { users: [] as string[], profiles: [] as string[] };
afterAll(async () => {
  await pool.query(
    `DELETE FROM marketplace_operations_handoffs
      WHERE service_request_id IN (
        SELECT id FROM service_requests WHERE customer_user_id = ANY($1::uuid[])
      )
         OR provider_profile_id = ANY($2::uuid[])`,
    [created.users, created.profiles],
  );
  await pool.query(
    `DELETE FROM invoices
      WHERE source = 'moving'
        AND created_by = ANY($1::uuid[])
        AND NOT EXISTS (
          SELECT 1 FROM wallet_ledger_entries entries WHERE entries.invoice_id = invoices.id
        )`,
    [created.users],
  );
  await pool.query(`DELETE FROM moving_jobs WHERE provider_profile_id = ANY($1::uuid[]) OR customer_user_id = ANY($2::uuid[])`, [created.profiles, created.users]);
  for (const p of created.profiles) {
    await pool.query(`DELETE FROM moving_driver_documents WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM moving_driver_document_requirements WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM moving_vehicles WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM moving_drivers WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM specialized_profiles WHERE id = $1`, [p]);
  }
  for (const u of created.users) {
    await pool.query(`DELETE FROM service_requests WHERE customer_user_id = $1`, [u]);
    await pool.query(`DELETE FROM role_assignments WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM user_roles WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM user_login_identities WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM auth_sessions WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM users WHERE id = $1`, [u]);
  }
});

async function newProvider() {
  const { id, token } = await registerUser('moving_company');
  created.users.push(id);
  const profileId = await createApprovedProfile(id);
  created.profiles.push(profileId);
  await request(app).post('/api/v1/provider/services').set(auth(token)).send({ profileId, domain: 'moving', categoryId: 'moving_household', title: 'Moves', status: 'active' });
  return { id, token, profileId };
}
async function newCustomer(): Promise<CustomerSession> {
  const { id, token } = await registerUser('tenant');
  created.users.push(id);
  const location = await pool.query<{ id: string }>(
    `INSERT INTO saved_locations
       (user_id, location_type, location_source, label, latitude, longitude, formatted_address)
     VALUES ($1, 'personal_residential', 'manual_map_pin', 'Home', -1.2921, 36.8219, 'Nairobi')
     RETURNING id`,
    [id],
  );
  return { id, token, savedLocationId: location.rows[0]!.id };
}
async function makeJob(customer: CustomerSession, provider: Session & { profileId: string }, date = moveDate) {
  const req1 = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
    categoryId: 'moving_household',
    description: 'Move a house across town',
    details: { rooms: 2 },
    serviceCounty: 'Nairobi',
    savedLocationId: customer.savedLocationId,
  });
  const requestId = req1.body.data.id as string;
  const quote = await request(app).post(`/api/v1/marketplace/provider/requests/${requestId}/quotations`).set(auth(provider.token)).send({ profileId: provider.profileId, items: [{ description: 'Move', quantity: 1, unitPrice: 15000, amount: 15000 }], subtotalAmount: 15000, totalAmount: 15000, validUntil: future });
  const quotationId = quote.body.data.quotations[quote.body.data.quotations.length - 1].id as string;
  await request(app).post(`/api/v1/marketplace/requests/${requestId}/quotations/${quotationId}/accept`).set(auth(customer.token)).send({});
  const job = await request(app).post('/api/v1/moving/provider/jobs').set(auth(provider.token)).send({ quotationId, origin: { address: 'A' }, destination: { address: 'B' }, agreedMoveDate: date, scope: { serviceCategories: ['moving_household'] } });
  expect(job.status).toBe(201);
  return { jobId: job.body.data.id as string, requestId };
}
async function addVehicle(provider: Session & { profileId: string }, reg: string) {
  const r = await request(app).post('/api/v1/moving/provider/vehicles').set(auth(provider.token)).query({ profileId: provider.profileId }).send({ registrationNumber: reg, vehicleType: 'lorry', status: 'available' });
  return r.body.data.id as string;
}
async function inviteDriver(provider: Session & { profileId: string }, verified = true) {
  const email = `drv_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const invite = await request(app).post('/api/v1/moving/provider/drivers/invite').set(auth(provider.token)).query({ profileId: provider.profileId }).send({ fullName: 'C Driver', email });
  const driverId = invite.body.data.driver.id as string;
  const identity = await pool.query<{ userId: string }>(
    `SELECT COALESCE(user_id, (SELECT id FROM users WHERE lower(email) = lower(moving_drivers.email) LIMIT 1)) AS "userId"
       FROM moving_drivers WHERE id = $1`,
    [driverId],
  );
  const userId = identity.rows[0]?.userId;
  if (!userId) throw new Error('Invited driver email identity was not provisioned');
  if (verified) await request(app).patch(`/api/v1/moving/provider/drivers/${driverId}`).set(auth(provider.token)).send({ verificationStatus: 'approved' });
  const hash = await argon2.hash('TempPass-123!');
  await pool.query(`UPDATE user_login_identities SET password_hash=$1 WHERE user_id=$2 AND provider='email'`, [hash, userId]);
  const authenticated = await authenticateExistingAccountWithMfa(app, {
    userId,
    email,
    password: 'TempPass-123!',
  });
  const token = authenticated.accessToken;
  const cp = await request(app).post('/api/v1/moving/driver/change-password').set(auth(token)).send({ currentPassword: 'TempPass-123!', newPassword: 'C-12345!' });
  if (cp.status !== 200) throw new Error(`CHANGEPW ${cp.status} ${JSON.stringify(cp.body)}`);
  return { driverId, userId, token, email };
}
async function uploadDoc(driverToken: string, type: string, buffer = PNG, name = 'licence.png', mime = 'image/png') {
  return request(app).post('/api/v1/moving/driver/documents').set(auth(driverToken)).field('documentType', type).attach('file', buffer, { filename: name, contentType: mime });
}
async function setMandatory(provider: Session & { profileId: string }, type: string) {
  return request(app).post('/api/v1/moving/provider/document-requirements').set(auth(provider.token)).query({ profileId: provider.profileId }).send({ documentType: type, isMandatory: true });
}

describe('Task 14.17 compliance + availability + readiness', { timeout: 120000 }, () => {
  it('1-3. upload valid licence; reject bad type; reject oversized', async () => {
    const provider = await newProvider();
    const drv = await inviteDriver(provider);
    const ok = await uploadDoc(drv.token, 'driving_licence');
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
    expect(ok.body.data.status).toBe('uploaded');
    expect(ok.body.data.version).toBe(1);

    const badType = await request(app).post('/api/v1/moving/driver/documents').set(auth(drv.token)).field('documentType', 'driving_licence').attach('file', Buffer.from('hello'), { filename: 'x.txt', contentType: 'text/plain' });
    expect(badType.status).toBeGreaterThanOrEqual(400);

    const big = await uploadDoc(drv.token, 'driving_licence', Buffer.alloc(11 * 1024 * 1024, 1));
    expect(big.status).toBe(413);
  });

  it('4-7. company access; cross-company 403; cross-driver 403; driver cannot approve', async () => {
    const providerA = await newProvider();
    const providerB = await newProvider();
    const drv = await inviteDriver(providerA);
    const up = await uploadDoc(drv.token, 'driving_licence');
    const docId = up.body.data.id as string;

    const own = await request(app).get(`/api/v1/moving/provider/documents/${docId}/download-url`).set(auth(providerA.token));
    expect(own.status, JSON.stringify(own.body)).toBe(200);
    const cross = await request(app).get(`/api/v1/moving/provider/documents/${docId}/download-url`).set(auth(providerB.token));
    expect(cross.status).toBe(403);

    const drv2 = await inviteDriver(providerA);
    const crossDriver = await request(app).get(`/api/v1/moving/driver/documents/${docId}/download-url`).set(auth(drv2.token));
    expect(crossDriver.status).toBe(403);

    // Driver cannot approve (not a provider).
    const selfApprove = await request(app).post(`/api/v1/moving/provider/documents/${docId}/review`).set(auth(drv.token)).send({ decision: 'approved' });
    expect(selfApprove.status).toBe(403);
  });

  it('8-11. reviewer approves; rejects with reason; driver replaces; history retained', async () => {
    const provider = await newProvider();
    const drv = await inviteDriver(provider);
    const up = await uploadDoc(drv.token, 'driving_licence');
    const docId = up.body.data.id as string;
    const approve = await request(app).post(`/api/v1/moving/provider/documents/${docId}/review`).set(auth(provider.token)).send({ decision: 'approved' });
    expect(approve.status, JSON.stringify(approve.body)).toBe(200);
    expect(approve.body.data.status).toBe('approved');

    const up2 = await uploadDoc(drv.token, 'national_id');
    const doc2 = up2.body.data.id as string;
    const reject = await request(app).post(`/api/v1/moving/provider/documents/${doc2}/review`).set(auth(provider.token)).send({ decision: 'rejected', reason: 'Blurry' });
    expect(reject.body.data.status).toBe('rejected');
    expect(reject.body.data.rejectionReason).toBe('Blurry');

    const replace = await request(app).post(`/api/v1/moving/driver/documents/${doc2}/replace`).set(auth(drv.token)).field('documentType', 'national_id').attach('file', PNG, { filename: 'id2.png', contentType: 'image/png' });
    expect(replace.status, JSON.stringify(replace.body)).toBe(200);
    expect(replace.body.data.version).toBe(2);
    expect(replace.body.data.supersedesId).toBe(doc2);

    const list = await request(app).get('/api/v1/moving/driver/compliance').set(auth(drv.token));
    const docs = list.body.data.documents as { id: string }[];
    expect(docs.length).toBeGreaterThanOrEqual(3);
  });

  it('12-17. readiness: missing/pending/rejected/expired block; approved permits', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const vehicleId = await addVehicle(provider, 'KAA 300A');
    await setMandatory(provider, 'driving_licence');

    // Missing mandatory doc blocks.
    const drv = await inviteDriver(provider);
    const j1 = await makeJob(customer, provider);
    const blocked = await request(app).post(`/api/v1/moving/provider/jobs/${j1.jobId}/assign`).set(auth(provider.token)).send({ driverId: drv.driverId, vehicleId });
    expect(blocked.status).toBe(400);
    expect(blocked.body.message).toContain('driving_licence');

    // Pending doc blocks.
    await uploadDoc(drv.token, 'driving_licence');
    const j2 = await makeJob(customer, provider, moveDate2);
    const pending = await request(app).post(`/api/v1/moving/provider/jobs/${j2.jobId}/assign`).set(auth(provider.token)).send({ driverId: drv.driverId, vehicleId });
    expect(pending.status).toBe(400);

    // Rejected doc blocks.
    const list = await request(app).get('/api/v1/moving/driver/compliance').set(auth(drv.token));
    const docId = (list.body.data.documents[0] as { id: string }).id;
    await request(app).post(`/api/v1/moving/provider/documents/${docId}/review`).set(auth(provider.token)).send({ decision: 'rejected', reason: 'no' });
    const j3 = await makeJob(customer, provider);
    const rejected = await request(app).post(`/api/v1/moving/provider/jobs/${j3.jobId}/assign`).set(auth(provider.token)).send({ driverId: drv.driverId, vehicleId });
    expect(rejected.status).toBe(400);

    // Approved but expired blocks.
    await request(app).post(`/api/v1/moving/provider/documents/${docId}/review`).set(auth(provider.token)).send({ decision: 'approved' });
    await pool.query(`UPDATE moving_driver_documents SET expires_at = NOW() - INTERVAL '1 day' WHERE id = $1`, [docId]);
    const j4 = await makeJob(customer, provider, moveDate2);
    const expired = await request(app).post(`/api/v1/moving/provider/jobs/${j4.jobId}/assign`).set(auth(provider.token)).send({ driverId: drv.driverId, vehicleId });
    expect(expired.status).toBe(400);

    // Approved + valid permits.
    await pool.query(`UPDATE moving_driver_documents SET expires_at = NOW() + INTERVAL '30 days' WHERE id = $1`, [docId]);
    const j5 = await makeJob(customer, provider);
    const ok = await request(app).post(`/api/v1/moving/provider/jobs/${j5.jobId}/assign`).set(auth(provider.token)).send({ driverId: drv.driverId, vehicleId });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
  });

  it('18-21. driver availability self; unavailable blocked; company override; active job blocks', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const drv = await inviteDriver(provider);
    const vehicleId = await addVehicle(provider, 'KAA 301A');

    const unavail = await request(app).post('/api/v1/moving/driver/availability').set(auth(drv.token)).send({ availability: 'unavailable' });
    expect(unavail.status, JSON.stringify(unavail.body)).toBe(200);
    const j1 = await makeJob(customer, provider);
    const blocked = await request(app).post(`/api/v1/moving/provider/jobs/${j1.jobId}/assign`).set(auth(provider.token)).send({ driverId: drv.driverId, vehicleId });
    expect(blocked.status).toBe(400);

    const override = await request(app).post(`/api/v1/moving/provider/drivers/${drv.driverId}/availability`).set(auth(provider.token)).send({ availability: 'available', reason: 'cleared' });
    expect(override.status, JSON.stringify(override.body)).toBe(200);
    const j2 = await makeJob(customer, provider, moveDate2);
    const ok = await request(app).post(`/api/v1/moving/provider/jobs/${j2.jobId}/assign`).set(auth(provider.token)).send({ driverId: drv.driverId, vehicleId });
    expect(ok.status).toBe(200);

    // Active job prevents marking available.
    const tryAvail = await request(app).post('/api/v1/moving/driver/availability').set(auth(drv.token)).send({ availability: 'available' });
    expect(tryAvail.status).toBe(409);
  });

  it('22-24. busy driver conflict; suspended blocked; revoked cannot manage docs', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const drv = await inviteDriver(provider);
    const vehicleId = await addVehicle(provider, 'KAA 302A');
    const j1 = await makeJob(customer, provider);
    const j2 = await makeJob(customer, provider, moveDate2);
    await request(app).post(`/api/v1/moving/provider/jobs/${j1.jobId}/assign`).set(auth(provider.token)).send({ driverId: drv.driverId, vehicleId });
    // Same driver, same vehicle, overlapping date -> conflict.
    const conflict = await request(app).post(`/api/v1/moving/provider/jobs/${j2.jobId}/assign`).set(auth(provider.token)).send({ driverId: drv.driverId, vehicleId });
    expect(conflict.status).toBeGreaterThanOrEqual(400);

    // Suspend blocks.
    await request(app).post(`/api/v1/moving/provider/drivers/${drv.driverId}/status`).set(auth(provider.token)).send({ status: 'suspended' });
    const j3 = await makeJob(customer, provider, moveDate2);
    const suspended = await request(app).post(`/api/v1/moving/provider/jobs/${j3.jobId}/assign`).set(auth(provider.token)).send({ driverId: drv.driverId, vehicleId });
    expect(suspended.status).toBeGreaterThanOrEqual(400);

    // Revoked driver cannot upload.
    await request(app).post(`/api/v1/moving/provider/drivers/${drv.driverId}/revoke-invitation`).set(auth(provider.token));
    const up = await uploadDoc(drv.token, 'driving_licence');
    expect(up.status).toBe(401);
  });

  it('25-27. vehicle conflict + concurrent assignment cannot double-book', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const drvA = await inviteDriver(provider);
    const drvB = await inviteDriver(provider);
    const vehicleId = await addVehicle(provider, 'KAA 303A');
    const j1 = await makeJob(customer, provider);
    const j2 = await makeJob(customer, provider);
    // Concurrent: same vehicle, different drivers, same date -> one wins.
    const results = await Promise.all([
      request(app).post(`/api/v1/moving/provider/jobs/${j1.jobId}/assign`).set(auth(provider.token)).send({ driverId: drvA.driverId, vehicleId }),
      request(app).post(`/api/v1/moving/provider/jobs/${j2.jobId}/assign`).set(auth(provider.token)).send({ driverId: drvB.driverId, vehicleId }),
    ]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses[0]).toBe(200);
    expect(statuses[1]).toBeGreaterThanOrEqual(400);
  });

  it('28-29. expiry sweep idempotent; rejected-doc notification reaches driver', async () => {
    const provider = await newProvider();
    const drv = await inviteDriver(provider);
    // Expiring doc.
    const up = await uploadDoc(drv.token, 'driving_licence');
    const docId = up.body.data.id as string;
    await request(app).post(`/api/v1/moving/provider/documents/${docId}/review`).set(auth(provider.token)).send({ decision: 'approved' });
    await pool.query(`UPDATE moving_driver_documents SET expires_at = NOW() + INTERVAL '2 days' WHERE id = $1`, [docId]);
    await runMovingExpirySweep();
    await runMovingExpirySweep();
    const ob = await pool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM notification_outbox WHERE event_type = 'driver.document_expiring' AND resource_id = $1`, [docId]);
    expect(Number(ob.rows[0]!.count)).toBe(1);

    // Rejected doc notifies driver.
    const up2 = await uploadDoc(drv.token, 'national_id');
    const doc2 = up2.body.data.id as string;
    await request(app).post(`/api/v1/moving/provider/documents/${doc2}/review`).set(auth(provider.token)).send({ decision: 'rejected', reason: 'bad' });
    const n = await pool.query<{ recipient_user_ids: string[] }>(
      `SELECT recipient_user_ids FROM notification_outbox WHERE event_type = 'driver.document_reviewed' AND resource_id = $1 ORDER BY created_at DESC LIMIT 1`, [doc2]);
    expect(n.rows[0]?.recipient_user_ids).toContain(drv.userId);
  });
});
