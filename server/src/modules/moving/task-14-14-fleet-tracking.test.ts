// Task 14.14 — moving fleet (vehicles/drivers), assignment, live tracking.
// Reuses the Task 13.6 harness: accepted quotation -> moving job, then exercises
// vehicle/driver CRUD, driver+vehicle assignment (with conflict + verification
// guards), authorized live location updates, customer retrieval, tracking
// termination on completion/cancellation, and cross-user denial.
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });
const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const moveDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

interface Session { id: string; token: string }
interface CustomerSession extends Session { savedLocationId: string }
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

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
  await pool.query(
    `DELETE FROM moving_jobs WHERE provider_profile_id = ANY($1::uuid[]) OR customer_user_id = ANY($2::uuid[])`,
    [created.profiles, created.users],
  );
  for (const p of created.profiles) {
    await pool.query(`DELETE FROM moving_vehicles WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM moving_drivers WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM specialized_profiles WHERE id = $1`, [p]);
  }
  for (const u of created.users) {
    await pool.query(`DELETE FROM service_requests WHERE customer_user_id = $1`, [u]);
    await pool.query(`DELETE FROM user_roles WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM users WHERE id = $1`, [u]);
  }
});

async function newProvider() {
  const { id, token } = await registerUser('moving_company');
  created.users.push(id);
  const profileId = await createApprovedProfile(id);
  created.profiles.push(profileId);
  await request(app).post('/api/v1/provider/services').set(auth(token)).send({
    profileId, domain: 'moving', categoryId: 'moving_household', title: 'Moves', status: 'active',
  });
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

async function makeJob(customer: CustomerSession, provider: Session & { profileId: string }) {
  const created1 = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
    categoryId: 'moving_household',
    description: 'Move a house across town',
    details: { rooms: 2 },
    serviceCounty: 'Nairobi',
    savedLocationId: customer.savedLocationId,
  });
  const requestId = created1.body.data.id as string;
  const quote = await request(app).post(`/api/v1/marketplace/provider/requests/${requestId}/quotations`).set(auth(provider.token)).send({
    profileId: provider.profileId,
    items: [{ description: 'Move', quantity: 1, unitPrice: 15000, amount: 15000 }],
    subtotalAmount: 15000,
    totalAmount: 15000,
    validUntil: future,
  });
  const quotationId = quote.body.data.quotations[quote.body.data.quotations.length - 1].id as string;
  await request(app).post(`/api/v1/marketplace/requests/${requestId}/quotations/${quotationId}/accept`).set(auth(customer.token)).send({});
  const job = await request(app).post('/api/v1/moving/provider/jobs').set(auth(provider.token)).send({
    quotationId,
    origin: { address: 'A' },
    destination: { address: 'B' },
    agreedMoveDate: moveDate,
    scope: { serviceCategories: ['moving_household'] },
  });
  expect(job.status).toBe(201);
  return { jobId: job.body.data.id as string, requestId, quotationId };
}

async function addVehicle(provider: Session & { profileId: string }, reg: string) {
  const r = await request(app).post('/api/v1/moving/provider/vehicles').set(auth(provider.token)).query({ profileId: provider.profileId }).send({
    registrationNumber: reg, vehicleType: '7-ton lorry', status: 'available',
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data.id as string;
}

async function addDriver(provider: Session & { profileId: string }, name: string, opts: { verified?: boolean; userId?: string } = {}) {
  const r = await request(app).post('/api/v1/moving/provider/drivers').set(auth(provider.token)).query({ profileId: provider.profileId }).send({
    fullName: name, phone: '+254700000000', status: 'available', userId: opts.userId ?? null,
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  const driverId = r.body.data.id as string;
  if (opts.verified) {
    await pool.query(`UPDATE moving_drivers SET verification_status = 'approved' WHERE id = $1`, [driverId]);
  }
  return driverId;
}

describe('Task 14.14 moving fleet + tracking', () => {
  it('1. provider manages vehicles and drivers', async () => {
    const provider = await newProvider();
    const vehicleId = await addVehicle(provider, 'KDA 123A');
    const driverId = await addDriver(provider, 'John Driver');
    expect(vehicleId).toBeTruthy();
    expect(driverId).toBeTruthy();

    const vehicles = await request(app).get('/api/v1/moving/provider/vehicles').set(auth(provider.token)).query({ profileId: provider.profileId });
    expect(vehicles.body.data.length).toBeGreaterThanOrEqual(1);
    const drivers = await request(app).get('/api/v1/moving/provider/drivers').set(auth(provider.token)).query({ profileId: provider.profileId });
    expect(drivers.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('2. assignment requires a verified, owned driver and available vehicle', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { jobId } = await makeJob(customer, provider);
    const vehicleId = await addVehicle(provider, 'KDB 456B');
    const unverified = await addDriver(provider, 'Unverified Driver');
    const verified = await addDriver(provider, 'Verified Driver', { verified: true });

    // Unverified driver rejected.
    const bad = await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/assign`).set(auth(provider.token)).send({ driverId: unverified, vehicleId });
    expect(bad.status).toBe(400);

    // Verified driver + vehicle accepted.
    const ok = await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/assign`).set(auth(provider.token)).send({ driverId: verified, vehicleId });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.data.assignment.driverId).toBe(verified);
    expect(ok.body.data.assignment.vehicleId).toBe(vehicleId);
  });

  it('3. driver shares live location; customer retrieves it; access is authorized', async () => {
    const customer = await newCustomer();
    const other = await newCustomer();
    const provider = await newProvider();
    const driverUser = await registerUser('moving_company');
    created.users.push(driverUser.id);
    const { jobId } = await makeJob(customer, provider);
    const vehicleId = await addVehicle(provider, 'KDC 789C');
    const driverId = await addDriver(provider, 'Live Driver', { verified: true, userId: driverUser.id });
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/assign`).set(auth(provider.token)).send({ driverId, vehicleId });

    // Move to an active tracking state.
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/progress`).set(auth(provider.token)).send({ toStatus: 'preparation' });
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/progress`).set(auth(provider.token)).send({ toStatus: 'ready_for_move' });
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/progress`).set(auth(provider.token)).send({ toStatus: 'heading_to_pickup' });

    // Driver shares location.
    const share = await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/location`).set(auth(driverUser.token)).send({ latitude: -1.2921, longitude: 36.8219, accuracyMeters: 12 });
    expect(share.status, JSON.stringify(share.body)).toBe(200);
    expect(share.body.data.latitude).toBeCloseTo(-1.2921, 4);

    // Customer reads it.
    const custLoc = await request(app).get(`/api/v1/moving/jobs/${jobId}/location`).set(auth(customer.token));
    expect(custLoc.status).toBe(200);
    expect(custLoc.body.data.trackingActive).toBe(true);
    expect(custLoc.body.data.location.latitude).toBeCloseTo(-1.2921, 4);
    expect(custLoc.body.data.stale).toBe(false);

    // Other customer denied.
    const denied = await request(app).get(`/api/v1/moving/jobs/${jobId}/location`).set(auth(other.token));
    expect(denied.status).toBe(403);
  });

  it('4. a non-assigned provider user cannot share location', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const { jobId } = await makeJob(customer, provider);
    const vehicleId = await addVehicle(provider, 'KDD 000D');
    const driverId = await addDriver(provider, 'Assigned Only', { verified: true });
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/assign`).set(auth(provider.token)).send({ driverId, vehicleId });
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/progress`).set(auth(provider.token)).send({ toStatus: 'preparation' });
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/progress`).set(auth(provider.token)).send({ toStatus: 'ready_for_move' });
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/progress`).set(auth(provider.token)).send({ toStatus: 'heading_to_pickup' });

    // A different provider cannot share location for this job.
    const otherProvider = await newProvider();
    const denied = await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/location`).set(auth(otherProvider.token)).send({ latitude: 0, longitude: 0 });
    expect(denied.status).toBe(403);
  });

  it('5. tracking terminates when the job completes', async () => {
    const customer = await newCustomer();
    const provider = await newProvider();
    const driverUser = await registerUser('moving_company');
    created.users.push(driverUser.id);
    const { jobId } = await makeJob(customer, provider);
    const vehicleId = await addVehicle(provider, 'KDE 111E');
    const driverId = await addDriver(provider, 'Finisher', { verified: true, userId: driverUser.id });
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/assign`).set(auth(provider.token)).send({ driverId, vehicleId });

    // Drive to unloading via the full lifecycle.
    for (const to of ['preparation', 'ready_for_move', 'heading_to_pickup', 'arrived_at_pickup', 'loading', 'in_progress', 'en_route_to_destination', 'arrived_at_destination', 'unloading']) {
      const r = await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/progress`).set(auth(provider.token)).send({ toStatus: to });
      expect(r.status, `to=${to} ${JSON.stringify(r.body)}`).toBe(200);
    }
    // Provider submits completion, customer confirms.
    await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/completion`).set(auth(provider.token)).send({ notes: 'done', outstandingIssue: false, evidenceDocumentIds: [] });
    const confirm = await request(app).post(`/api/v1/moving/jobs/${jobId}/confirm-completion`).set(auth(customer.token)).send({ confirm: true });
    expect(confirm.status).toBe(200);

    // Location is now unavailable and further updates are rejected.
    const loc = await request(app).get(`/api/v1/moving/jobs/${jobId}/location`).set(auth(customer.token));
    expect(loc.body.data.trackingActive).toBe(false);
    expect(loc.body.data.location).toBeNull();
    const upd = await request(app).post(`/api/v1/moving/provider/jobs/${jobId}/location`).set(auth(driverUser.token)).send({ latitude: 1, longitude: 1 });
    expect(upd.status).toBe(409);
  });

  it('6. vehicle double-booking on the same day is prevented', async () => {
    const customerA = await newCustomer();
    const customerB = await newCustomer();
    const provider = await newProvider();
    const jobA = await makeJob(customerA, provider);
    const jobB = await makeJob(customerB, provider);
    const vehicleId = await addVehicle(provider, 'KDF 222F');
    const driver1 = await addDriver(provider, 'Driver One', { verified: true });
    const driver2 = await addDriver(provider, 'Driver Two', { verified: true });

    const a = await request(app).post(`/api/v1/moving/provider/jobs/${jobA.jobId}/assign`).set(auth(provider.token)).send({ driverId: driver1, vehicleId });
    expect(a.status).toBe(200);
    const b = await request(app).post(`/api/v1/moving/provider/jobs/${jobB.jobId}/assign`).set(auth(provider.token)).send({ driverId: driver2, vehicleId });
    expect(b.status).toBe(409);
  });
});
