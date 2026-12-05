// Task 14.16 — complete driver operations + company fleet integration.
// Proves the new backend capabilities: enriched driver job detail, driver
// assignment notification, driver-as-conversation-participant, revocation of
// messaging access, route/ETA endpoint guards, assignment history, verification
// reason, and cross-company / cross-driver isolation. Uses real HTTP + DB.
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import * as argon2 from 'argon2';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import {
  authenticateExistingAccountWithMfa,
  createMfaAuthenticatedAccount,
} from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });
const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const moveDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

interface Session { id: string; token: string }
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
    await pool.query(`DELETE FROM moving_vehicles WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM moving_drivers WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM specialized_profiles WHERE id = $1`, [p]);
  }
  for (const u of created.users) {
    await pool.query(`DELETE FROM conversations WHERE customer_user_id = $1`, [u]).catch(() => {});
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
async function newCustomer() {
  const { id, token } = await registerUser('tenant');
  created.users.push(id);
  return { id, token };
}

// Customer with a saved pickup + destination location so routing has coords.
async function makeJobWithCoords(customer: Session, provider: Session & { profileId: string }) {
  const o = await pool.query<{ id: string }>(`INSERT INTO saved_locations (user_id, location_type, location_source, label, latitude, longitude, formatted_address) VALUES ($1,'personal_residential','manual_map_pin','Pickup',-1.2921,36.8219,'A') RETURNING id`, [customer.id]);
  const d = await pool.query<{ id: string }>(`INSERT INTO saved_locations (user_id, location_type, location_source, label, latitude, longitude, formatted_address) VALUES ($1,'personal_residential','manual_map_pin','Drop',-1.2500,36.9000,'B') RETURNING id`, [customer.id]);
  const req1 = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
    categoryId: 'moving_household',
    description: 'Move a house across town',
    details: { rooms: 2 },
    serviceCounty: 'Nairobi',
    savedLocationId: o.rows[0]!.id,
  });
  if (!req1.body?.data?.id) throw new Error(`REQ1 ${req1.status} ${JSON.stringify(req1.body)}`);
  const requestId = req1.body.data.id as string;
  const quote = await request(app).post(`/api/v1/marketplace/provider/requests/${requestId}/quotations`).set(auth(provider.token)).send({
    profileId: provider.profileId, items: [{ description: 'Move', quantity: 1, unitPrice: 15000, amount: 15000 }], subtotalAmount: 15000, totalAmount: 15000, validUntil: future,
  });
  const quotationId = quote.body.data.quotations[quote.body.data.quotations.length - 1].id as string;
  await request(app).post(`/api/v1/marketplace/requests/${requestId}/quotations/${quotationId}/accept`).set(auth(customer.token)).send({});
  const job = await request(app).post('/api/v1/moving/provider/jobs').set(auth(provider.token)).send({
    quotationId, origin: { address: 'A' }, destination: { address: 'B' }, agreedMoveDate: moveDate, scope: { serviceCategories: ['moving_household'] },
  });
  expect(job.status).toBe(201);
  const jobId = job.body.data.id as string;
  await pool.query(`UPDATE moving_jobs SET origin_location_id=$1, destination_location_id=$2 WHERE id=$3`, [o.rows[0]!.id, d.rows[0]!.id, jobId]);
  return { jobId, requestId, quotationId };
}

async function addVehicle(provider: Session & { profileId: string }, reg: string) {
  const r = await request(app).post('/api/v1/moving/provider/vehicles').set(auth(provider.token)).query({ profileId: provider.profileId }).send({ registrationNumber: reg, vehicleType: 'lorry', status: 'available' });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data.id as string;
}

async function inviteAndActivateDriver(provider: Session & { profileId: string }) {
  const email = `drv_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const invite = await request(app).post('/api/v1/moving/provider/drivers/invite').set(auth(provider.token)).query({ profileId: provider.profileId }).send({ fullName: 'Ops Driver', email });
  expect(invite.status, JSON.stringify(invite.body)).toBe(201);
  const driverId = invite.body.data.driver.id as string;
  const userId = invite.body.data.driver.userId as string;
  const hash = await argon2.hash('TempPass-123!');
  await pool.query(`UPDATE user_login_identities SET password_hash=$1 WHERE user_id=$2 AND provider='email'`, [hash, userId]);
  const session = await authenticateExistingAccountWithMfa(app, {
    userId,
    email,
    password: 'TempPass-123!',
  });
  const token = session.accessToken;
  await request(app).post('/api/v1/moving/driver/change-password').set(auth(token)).send({ currentPassword: 'TempPass-123!', newPassword: 'Ops-123!' });
  await request(app).patch(`/api/v1/moving/provider/drivers/${driverId}`).set(auth(provider.token)).send({ verificationStatus: 'approved', verificationReason: 'Licence verified' });
  return { driverId, userId, token, email };
}

describe('Task 14.16 driver operations + fleet integration', { timeout: 60000 }, () => {
  it('1. driver job detail is enriched with customer, provider contact and coordinates', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { jobId } = await makeJobWithCoords(customer, provider);
    const vehicleId = await addVehicle(provider, 'KAA 200A');
    const drv = await inviteAndActivateDriver(provider);
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/assign`).set(auth(provider.token)).send({ driverId: drv.driverId, vehicleId });

    const detail = await request(app).get(`/api/v1/moving/driver/jobs/${jobId}`).set(auth(drv.token));
    expect(detail.status, JSON.stringify(detail.body)).toBe(200);
    expect(detail.body.data.customer).toBeTruthy();
    expect(detail.body.data.customer.name).toBeTruthy();
    expect(detail.body.data.provider).toBeTruthy();
    expect(detail.body.data.originCoordinates.latitude).toBeCloseTo(-1.2921, 3);
    expect(detail.body.data.destinationCoordinates.latitude).toBeCloseTo(-1.25, 3);
    expect(detail.body.data.assignment.vehicleRegistration).toBe('KAA 200A');
  });

  it('2. the assigned driver receives an assignment notification (outbox recipient)', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { jobId } = await makeJobWithCoords(customer, provider);
    const vehicleId = await addVehicle(provider, 'KAA 201A');
    const drv = await inviteAndActivateDriver(provider);
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/assign`).set(auth(provider.token)).send({ driverId: drv.driverId, vehicleId });
    const ob = await pool.query<{ recipient_user_ids: string[] }>(
      `SELECT recipient_user_ids FROM notification_outbox WHERE event_type='moving_job.driver_assigned' AND resource_id=$1 ORDER BY created_at DESC LIMIT 1`, [jobId]);
    expect(ob.rows[0]?.recipient_user_ids).toContain(drv.userId);
  });

  it('3. an assigned driver can open the job conversation; unassigned driver cannot', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { jobId } = await makeJobWithCoords(customer, provider);
    const vehicleId = await addVehicle(provider, 'KAA 202A');
    const drv = await inviteAndActivateDriver(provider);
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/assign`).set(auth(provider.token)).send({ driverId: drv.driverId, vehicleId });

    const open = await request(app).post('/api/v1/messaging/conversations').set(auth(drv.token)).send({ type: 'moving_job', movingJobId: jobId });
    const convId = (open.body.data?.conversation?.id ?? open.body.conversation?.id) as string;
    expect(convId, JSON.stringify(open.body)).toBeTruthy();
    expect(open.status).toBe(201);
    const send = await request(app).post(`/api/v1/messaging/conversations/${convId}/messages`).set(auth(drv.token)).send({ content: 'On my way', type: 'text' });
    expect(send.status, JSON.stringify(send.body)).toBe(201);

    // A second, unassigned driver cannot open the same job conversation.
    const other = await inviteAndActivateDriver(provider);
    const denied = await request(app).post('/api/v1/messaging/conversations').set(auth(other.token)).send({ type: 'moving_job', movingJobId: jobId });
    expect(denied.status).toBe(403);
  });

  it('4. suspending a driver revokes conversation access and blocks job detail', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { jobId } = await makeJobWithCoords(customer, provider);
    const vehicleId = await addVehicle(provider, 'KAA 203A');
    const drv = await inviteAndActivateDriver(provider);
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/assign`).set(auth(provider.token)).send({ driverId: drv.driverId, vehicleId });
    await request(app).post('/api/v1/messaging/conversations').set(auth(drv.token)).send({ type: 'moving_job', movingJobId: jobId });

    await request(app).post(`/api/v1/moving/provider/drivers/${drv.driverId}/status`).set(auth(provider.token)).send({ status: 'suspended' });
    // Session revoked -> driver token rejected.
    const detail = await request(app).get(`/api/v1/moving/driver/jobs/${jobId}`).set(auth(drv.token));
    expect(detail.status).toBe(401);
    // Participant row deactivated.
    const part = await pool.query<{ left_at: string | null }>(
      `SELECT cp.left_at FROM conversation_participants cp JOIN conversations c ON c.id=cp.conversation_id WHERE c.moving_job_id=$1 AND cp.user_id=$2`, [jobId, drv.userId]);
    expect(part.rows[0]?.left_at).toBeTruthy();
  });

  it('5. route endpoint is driver-authorized and reports unavailable coordinates as 409', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    // Job without saved coordinates.
    const location = await pool.query<{ id: string }>(
      `INSERT INTO saved_locations
         (user_id, location_type, location_source, label, latitude, longitude, formatted_address)
       VALUES ($1, 'personal_residential', 'manual_map_pin', 'Home', -1.2921, 36.8219, 'Nairobi')
       RETURNING id`,
      [customer.id],
    );
    const req1 = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
      categoryId: 'moving_household',
      description: 'Move a house across town',
      details: { rooms: 1 },
      serviceCounty: 'Nairobi',
      savedLocationId: location.rows[0]!.id,
    });
    const requestId = req1.body.data.id as string;
    const quote = await request(app).post(`/api/v1/marketplace/provider/requests/${requestId}/quotations`).set(auth(provider.token)).send({ profileId: provider.profileId, items: [{ description: 'M', quantity: 1, unitPrice: 9000, amount: 9000 }], subtotalAmount: 9000, totalAmount: 9000, validUntil: future });
    const quotationId = quote.body.data.quotations[quote.body.data.quotations.length - 1].id as string;
    await request(app).post(`/api/v1/marketplace/requests/${requestId}/quotations/${quotationId}/accept`).set(auth(customer.token)).send({});
    const job = await request(app).post('/api/v1/moving/provider/jobs').set(auth(provider.token)).send({ quotationId, origin: { address: 'A' }, destination: { address: 'B' }, agreedMoveDate: moveDate, scope: { serviceCategories: ['moving_household'] } });
    const jobId = job.body.data.id as string;
    const vehicleId = await addVehicle(provider, 'KAA 204A');
    const drv = await inviteAndActivateDriver(provider);
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/assign`).set(auth(provider.token)).send({ driverId: drv.driverId, vehicleId });

    const route = await request(app).get(`/api/v1/moving/driver/jobs/${jobId}/route`).set(auth(drv.token)).query({ to: 'pickup' });
    expect(route.status).toBe(409);

    // Unassigned driver is denied.
    const other = await inviteAndActivateDriver(provider);
    const denied = await request(app).get(`/api/v1/moving/driver/jobs/${jobId}/route`).set(auth(other.token)).query({ to: 'pickup' });
    expect(denied.status).toBe(403);
  });

  it('6. assignment history records active + revoked assignments', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { jobId } = await makeJobWithCoords(customer, provider);
    const v1 = await addVehicle(provider, 'KAA 205A');
    const drv1 = await inviteAndActivateDriver(provider);
    const drv2 = await inviteAndActivateDriver(provider);
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/assign`).set(auth(provider.token)).send({ driverId: drv1.driverId, vehicleId: v1 });
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/assign`).set(auth(provider.token)).send({ driverId: drv2.driverId, vehicleId: v1 });
    const hist = await request(app).get(`/api/v1/moving/provider/jobs/${jobId}/assignments`).set(auth(provider.token));
    expect(hist.status, JSON.stringify(hist.body)).toBe(200);
    expect(hist.body.data.length).toBe(2);
    expect(hist.body.data.filter((a: { isActive: boolean }) => a.isActive).length).toBe(1);
  });

  it('7. verification reason is stored and returned; company cannot manage another company', async () => {
    const providerA = await newProvider();
    const providerB = await newProvider();
    const drv = await inviteAndActivateDriver(providerA);
    // B cannot see A's drivers' verification via update.
    const x = await request(app).patch(`/api/v1/moving/provider/drivers/${drv.driverId}`).set(auth(providerB.token)).send({ verificationStatus: 'rejected', verificationReason: 'nope' });
    expect(x.status).toBe(403);
    const list = await request(app).get('/api/v1/moving/provider/drivers').set(auth(providerA.token)).query({ profileId: providerA.profileId });
    const found = list.body.data.find((d: { id: string }) => d.id === drv.driverId);
    expect(found.verificationReason).toBe('Licence verified');
  });
});
