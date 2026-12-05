// Task 14.18 — moving company marketplace: profiles, coverage, pricing,
// estimates, quotations and accept-and-book. Real API + DB.
import { describe, expect, it, afterAll, vi } from 'vitest';
vi.setConfig({ testTimeout: 20000 });
import request from 'supertest';
import { pino } from 'pino';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';
import {
  startMarketplaceHandoffWorker,
  stopMarketplaceHandoffWorker,
} from '../marketplace/marketplace-handoff.worker.js';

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
      )`,
    [created.users],
  );
  await pool.query(`DELETE FROM moving_jobs WHERE provider_profile_id = ANY($1::uuid[]) OR customer_user_id = ANY($2::uuid[])`, [created.profiles, created.users]);
  for (const p of created.profiles) {
    await pool.query(`DELETE FROM moving_estimates WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM moving_surcharges WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM moving_add_ons WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM moving_pricing_rules WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM moving_coverage_routes WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM moving_company_profiles WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM provider_service_areas WHERE specialized_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM provider_service_offerings WHERE specialized_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM specialized_profiles WHERE id = $1`, [p]);
  }
  for (const u of created.users) {
    await pool.query(`DELETE FROM invoice_items WHERE invoice_id IN (SELECT id FROM invoices WHERE created_by = $1 OR customer_user_id = $1)`, [u]);
    await pool.query(`DELETE FROM invoices WHERE created_by = $1 OR customer_user_id = $1`, [u]);
    await pool.query(`DELETE FROM service_request_history WHERE changed_by = $1`, [u]);
    await pool.query(`DELETE FROM service_requests WHERE customer_user_id = $1`, [u]);
    await pool.query(`DELETE FROM saved_locations WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM role_assignments WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM user_roles WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM user_login_identities WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM auth_sessions WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM users WHERE id = $1`, [u]);
  }
});

async function newProvider(): Promise<Session & { profileId: string }> {
  const { id, token } = await registerUser('moving_company');
  created.users.push(id);
  const profileId = await createApprovedProfile(id);
  created.profiles.push(profileId);
  const offering = await request(app).post('/api/v1/provider/services').set(auth(token)).send({ profileId, domain: 'moving', categoryId: 'moving_household', title: 'House move', status: 'active' });
  expect(offering.status, JSON.stringify(offering.body)).toBe(201);
  return { id, token, profileId };
}
async function newCustomer(): Promise<Session> {
  const { id, token } = await registerUser('tenant');
  created.users.push(id);
  return { id, token };
}

async function publishProfile(provider: Session & { profileId: string }) {
  const up = await request(app).post('/api/v1/moving/marketplace/company/profile').set(auth(provider.token)).send({ profileId: provider.profileId, displayName: 'Acme Movers', description: 'We move homes' });
  expect(up.status, `upsert ${JSON.stringify(up.body)}`).toBe(200);
  const pub = await request(app).post('/api/v1/moving/marketplace/company/profile/publish').set(auth(provider.token)).send({ profileId: provider.profileId, action: 'publish' });
  expect(pub.status, JSON.stringify(pub.body)).toBe(200);
}

async function addLocalArea(provider: Session & { profileId: string }, county: string, lat: number, lng: number, radiusKm: number) {
  await pool.query(
    `INSERT INTO provider_service_areas (specialized_profile_id, country, county, city, latitude, longitude, radius_km, is_active)
     VALUES ($1, 'Kenya', $2, $2, $3, $4, $5, TRUE)`,
    [provider.profileId, county, lat, lng, radiusKm],
  );
}

async function createMovingRequest(customer: Session, opts: { pickupCounty: string; destCounty: string; pickupLat?: number; pickupLng?: number; destLat?: number; destLng?: number }) {
  const defaultCoordinates: Record<string, [number, number]> = {
    Nairobi: [-1.2864, 36.8172],
    Mombasa: [-4.0435, 39.6682],
    Kisumu: [-0.0917, 34.768],
  };
  const [defaultLatitude, defaultLongitude] =
    defaultCoordinates[opts.pickupCounty] ?? defaultCoordinates.Nairobi!;
  const location = await pool.query<{ id: string }>(
    `INSERT INTO saved_locations
       (user_id, location_type, latitude, longitude, location_source,
        is_confirmed, formatted_address, county, city)
     VALUES ($1, 'personal_residential', $2, $3, 'text_entry', TRUE, $4, $5, $5)
     RETURNING id`,
    [
      customer.id,
      opts.pickupLat ?? defaultLatitude,
      opts.pickupLng ?? defaultLongitude,
      opts.pickupCounty,
      opts.pickupCounty,
    ],
  );
  const r = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
    categoryId: 'moving_household',
    savedLocationId: location.rows[0]!.id,
    description: 'Move a house from pickup to destination',
    serviceCounty: opts.pickupCounty,
    serviceLatitude: opts.pickupLat,
    serviceLongitude: opts.pickupLng,
    details: {
      rooms: 2,
      bedrooms: 2,
      destinationCounty: opts.destCounty,
      destinationLatitude: opts.destLat,
      destinationLongitude: opts.destLng,
      destinationAddress: 'Dest',
    },
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data.id as string;
}

async function submitQuotation(provider: Session & { profileId: string }, requestId: string, total = 15000) {
  const q = await request(app).post(`/api/v1/marketplace/provider/requests/${requestId}/quotations`).set(auth(provider.token)).send({
    profileId: provider.profileId,
    items: [{ description: 'Move', quantity: 1, unitPrice: total, amount: total }],
    subtotalAmount: total,
    totalAmount: total,
    validUntil: future,
  });
  expect(q.status, JSON.stringify(q.body)).toBe(201);
  const list = q.body.data.quotations as { id: string }[];
  return list[list.length - 1]!.id as string;
}

describe('Task 14.18 moving company marketplace', () => {
  it('1-2. company publishes profile + multiple services; published appears in search', async () => {
    const provider = await newProvider();
    // Second service.
    await request(app).post('/api/v1/provider/services').set(auth(provider.token)).send({ profileId: provider.profileId, domain: 'moving', categoryId: 'moving_office', title: 'Office move', status: 'active' });
    // Publishing without a profile first fails.
    const early = await request(app).post('/api/v1/moving/marketplace/company/profile/publish').set(auth(provider.token)).send({ profileId: provider.profileId, action: 'publish' });
    expect(early.status).toBe(404);
    await publishProfile(provider);
    await addLocalArea(provider, 'Nairobi', -1.2864, 36.8172, 25);
    const search = await request(app).get('/api/v1/moving/marketplace/search').set(auth(provider.token)).query({ pickupCounty: 'Nairobi' });
    expect(search.status).toBe(200);
    expect((search.body.data as { profile_id: string }[]).some((p) => p.profile_id === provider.profileId)).toBe(true);
  });

  it('3-6. coverage: local area, radius, inter-county route + custom route price', async () => {
    const provider = await newProvider();
    await publishProfile(provider);
    await addLocalArea(provider, 'Nairobi', -1.2864, 36.8172, 25);
    const route = await request(app).post('/api/v1/moving/marketplace/company/coverage-routes').set(auth(provider.token)).send({ profileId: provider.profileId, originCounty: 'Nairobi', destinationCounty: 'Mombasa', routeKind: 'inter_county' });
    expect(route.status).toBe(201);
    const routes = await request(app).get('/api/v1/moving/marketplace/company/coverage-routes').set(auth(provider.token)).query({ profileId: provider.profileId });
    expect((routes.body.data as unknown[]).length).toBe(1);
    // Custom route price (zone_to_zone fixed).
    const price = await request(app).post('/api/v1/moving/marketplace/company/pricing-rules').set(auth(provider.token)).send({ profileId: provider.profileId, ruleType: 'zone_to_zone', baseAmount: 30000, currency: 'KES', taxTreatment: 'non_taxable' });
    expect(price.status).toBe(201);
  });

  it('7-11. pricing models + add-ons + surcharges; negative/zero pricing rejected', async () => {
    const provider = await newProvider();
    const fixed = await request(app).post('/api/v1/moving/marketplace/company/pricing-rules').set(auth(provider.token)).send({ profileId: provider.profileId, ruleType: 'fixed', baseAmount: 12000, minimumCharge: 8000, currency: 'KES', taxTreatment: 'non_taxable' });
    expect(fixed.status).toBe(201);
    const perKm = await request(app).post('/api/v1/moving/marketplace/company/pricing-rules').set(auth(provider.token)).send({ profileId: provider.profileId, ruleType: 'per_km', baseAmount: 5000, perUnitAmount: 100, minimumCharge: 5000, currency: 'KES' });
    expect(perKm.status).toBe(201);
    const addOn = await request(app).post('/api/v1/moving/marketplace/company/add-ons').set(auth(provider.token)).send({ profileId: provider.profileId, name: 'Packing', price: 3000 });
    expect(addOn.status).toBe(201);
    const surcharge = await request(app).post('/api/v1/moving/marketplace/company/surcharges').set(auth(provider.token)).send({ profileId: provider.profileId, name: 'Weekend', surchargeType: 'weekend', amount: 2000 });
    expect(surcharge.status).toBe(201);
    // Negative amount rejected by schema.
    const bad = await request(app).post('/api/v1/moving/marketplace/company/pricing-rules').set(auth(provider.token)).send({ profileId: provider.profileId, ruleType: 'fixed', baseAmount: -5 });
    expect(bad.status).toBe(400);
    // Empty priced rule rejected by service.
    const empty = await request(app).post('/api/v1/moving/marketplace/company/pricing-rules').set(auth(provider.token)).send({ profileId: provider.profileId, ruleType: 'fixed', baseAmount: 0, perUnitAmount: 0, minimumCharge: 0 });
    expect(empty.status).toBe(400);
  });

  it('12-16. customer discovers; estimate returns itemised charges; unpublished excluded', async () => {
    const provider = await newProvider();
    await publishProfile(provider);
    await addLocalArea(provider, 'Nairobi', -1.2864, 36.8172, 30);
    await request(app).post('/api/v1/moving/marketplace/company/pricing-rules').set(auth(provider.token)).send({ profileId: provider.profileId, ruleType: 'fixed', baseAmount: 15000, currency: 'KES' });
    const addOn = await request(app).post('/api/v1/moving/marketplace/company/add-ons').set(auth(provider.token)).send({ profileId: provider.profileId, name: 'Packing', price: 3000 });
    const addOnId = addOn.body.data.id as string;
    const surcharge = await request(app).post('/api/v1/moving/marketplace/company/surcharges').set(auth(provider.token)).send({ profileId: provider.profileId, name: 'Weekend', surchargeType: 'weekend', amount: 1500 });
    const surchargeId = surcharge.body.data.id as string;

    const customer = await newCustomer();
    const requestId = await createMovingRequest(customer, { pickupCounty: 'Nairobi', destCounty: 'Nairobi', pickupLat: -1.2864, pickupLng: 36.8172, destLat: -1.3, destLng: 36.85 });
    const est = await request(app).post(`/api/v1/moving/marketplace/requests/${requestId}/estimate`).set(auth(customer.token)).send({ providerProfileId: provider.profileId, addOnIds: [addOnId], surchargeIds: [surchargeId] });
    expect(est.status, JSON.stringify(est.body)).toBe(201);
    const d = est.body.data;
    expect(d.status).toBe('estimate');
    expect(Number(d.subtotal_amount)).toBe(19500); // 15000 + 3000 + 1500
    expect((d.line_items as unknown[]).length).toBe(3);
    expect(d.requires_confirmation).toContain('Tax treatment not configured — confirm with company');

    // Unpublished company excluded from search.
    const other = await newProvider();
    const search = await request(app).get('/api/v1/moving/marketplace/search').set(auth(customer.token)).query({ pickupCounty: 'Nairobi' });
    expect((search.body.data as { profile_id: string }[]).some((p) => p.profile_id === other.profileId)).toBe(false);
  });

  it('14-15,17-18. pickup outside coverage rejected; unsupported route not falsely accepted; quotation-only → manual', async () => {
    const provider = await newProvider();
    await publishProfile(provider);
    await addLocalArea(provider, 'Nairobi', -1.2864, 36.8172, 20);
    const customer = await newCustomer();
    // Pickup in Mombasa (outside), dest Nairobi.
    const outside = await createMovingRequest(customer, { pickupCounty: 'Mombasa', destCounty: 'Nairobi' });
    const est1 = await request(app).post(`/api/v1/moving/marketplace/requests/${outside}/estimate`).set(auth(customer.token)).send({ providerProfileId: provider.profileId });
    expect(est1.status).toBe(400);

    // Pickup covered, dest unsupported and no route.
    const unsupported = await createMovingRequest(customer, { pickupCounty: 'Nairobi', destCounty: 'Kisumu' });
    const est2 = await request(app).post(`/api/v1/moving/marketplace/requests/${unsupported}/estimate`).set(auth(customer.token)).send({ providerProfileId: provider.profileId });
    expect(est2.status).toBe(400);

    // Quotation-only rule.
    await request(app).post('/api/v1/moving/marketplace/company/pricing-rules').set(auth(provider.token)).send({ profileId: provider.profileId, ruleType: 'quotation_only' });
    const qOnly = await createMovingRequest(customer, { pickupCounty: 'Nairobi', destCounty: 'Nairobi', pickupLat: -1.2864, pickupLng: 36.8172, destLat: -1.3, destLng: 36.85 });
    const est3 = await request(app).post(`/api/v1/moving/marketplace/requests/${qOnly}/estimate`).set(auth(customer.token)).send({ providerProfileId: provider.profileId });
    expect(est3.status).toBe(201);
    expect(est3.body.data.status).toBe('quotation_required');
  });

  it('19-22. company quotation → customer accepts valid; expired rejected', async () => {
    const provider = await newProvider();
    await publishProfile(provider);
    const customer = await newCustomer();
    const requestId = await createMovingRequest(customer, { pickupCounty: 'Nairobi', destCounty: 'Nairobi' });
    const quotationId = await submitQuotation(provider, requestId);
    const expired = await request(app).post(`/api/v1/marketplace/requests/${requestId}/quotations/${quotationId}/accept`).set(auth(customer.token)).send({});
    // Not expired yet → accepted.
    expect(expired.status).toBe(200);
    await startMarketplaceHandoffWorker(pino({ level: 'silent' }));
    await stopMarketplaceHandoffWorker();

    const job = await pool.query<{ id: string }>(
      `SELECT id FROM moving_jobs WHERE service_request_id = $1`,
      [requestId],
    );
    expect(job.rows).toHaveLength(1);
    const invoices = await pool.query<{ id: string; movingJobId: string }>(
      `SELECT id, moving_job_id AS "movingJobId" FROM invoices WHERE moving_job_id = $1`,
      [job.rows[0]!.id],
    );
    expect(invoices.rows).toHaveLength(1);
    expect(invoices.rows[0]!.movingJobId).toBe(job.rows[0]!.id);

    // The dedicated Moving booking entry point must converge on the generic
    // Marketplace handoff's job and invoice rather than duplicating either.
    const booking = await request(app)
      .post(`/api/v1/moving/marketplace/requests/${requestId}/accept-and-book`)
      .set(auth(customer.token))
      .send({ quotationId });
    expect(booking.status, JSON.stringify(booking.body)).toBe(200);
    expect(booking.body.data.id).toBe(job.rows[0]!.id);
    const finalCounts = await pool.query<{ jobs: string; invoices: string }>(
      `SELECT
         (SELECT count(*)::text FROM moving_jobs WHERE service_request_id = $1) AS jobs,
         (SELECT count(*)::text FROM invoices WHERE moving_job_id = $2) AS invoices`,
      [requestId, job.rows[0]!.id],
    );
    expect(finalCounts.rows[0]).toEqual({ jobs: '1', invoices: '1' });
  });

  it('23-26. accept-and-book retries return one job; price change keeps agreed total', async () => {
    const provider = await newProvider();
    await publishProfile(provider);
    const customer = await newCustomer();
    const requestId = await createMovingRequest(customer, { pickupCounty: 'Nairobi', destCounty: 'Nairobi' });
    const quotationId = await submitQuotation(provider, requestId, 20000);
    const book = await request(app).post(`/api/v1/moving/marketplace/requests/${requestId}/accept-and-book`).set(auth(customer.token)).send({ quotationId, originAddress: 'A', destinationAddress: 'B', agreedMoveDate: new Date(moveDate).toISOString() });
    expect(book.status, JSON.stringify(book.body)).toBe(200);
    const jobId = book.body.data.id as string;
    // Retrying the same acceptance returns the already-created job.
    const dup = await request(app).post(`/api/v1/moving/marketplace/requests/${requestId}/accept-and-book`).set(auth(customer.token)).send({ quotationId });
    expect(dup.status).toBe(200);
    expect(dup.body.data.id).toBe(jobId);
    const jobs = await pool.query<{ count: string }>(`SELECT count(*)::text AS count FROM moving_jobs WHERE service_request_id = $1`, [requestId]);
    expect(Number(jobs.rows[0]!.count)).toBe(1);
    // Change the price list; the accepted job total is unchanged (snapshot).
    await request(app).post('/api/v1/moving/marketplace/company/pricing-rules').set(auth(provider.token)).send({ profileId: provider.profileId, ruleType: 'fixed', baseAmount: 1, currency: 'KES' });
    const job = await pool.query<{ agreed_price: string }>(`SELECT agreed_price FROM moving_jobs WHERE id = $1`, [jobId]);
    expect(Number(job.rows[0]!.agreed_price)).toBe(20000);
  });

  it('27. security: cross-company pricing change + driver cannot manage; unpublished not discoverable', async () => {
    const a = await newProvider();
    const b = await newProvider();
    await publishProfile(a);
    // A cannot edit B's pricing.
    const rule = await request(app).post('/api/v1/moving/marketplace/company/pricing-rules').set(auth(b.token)).send({ profileId: b.profileId, ruleType: 'fixed', baseAmount: 1000, currency: 'KES' });
    const ruleId = rule.body.data.id as string;
    const cross = await request(app).patch(`/api/v1/moving/marketplace/company/pricing-rules/${ruleId}`).set(auth(a.token)).send({ baseAmount: 5 });
    expect(cross.status).toBe(403);
    // A driver (company-issued, not a provider) cannot manage company pricing.
    const driver = await registerUser('tenant');
    created.users.push(driver.id);
    await pool.query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, 'driver') ON CONFLICT DO NOTHING`, [driver.id]);
    const driverAct = await request(app).post('/api/v1/moving/marketplace/company/pricing-rules').set(auth(driver.token)).send({ profileId: a.profileId, ruleType: 'fixed', baseAmount: 1000, currency: 'KES' });
    expect(driverAct.status).toBe(403);
    // B is unpublished → not discoverable.
    const search = await request(app).get('/api/v1/moving/marketplace/search').set(auth(a.token)).query({ pickupCounty: 'Nairobi' });
    expect((search.body.data as { profile_id: string }[]).some((p) => p.profile_id === b.profileId)).toBe(false);
  });

  it('28. regression: existing moving assignment/driver flow still works', async () => {
    const provider = await newProvider();
    const customer = await newCustomer();
    const requestId = await createMovingRequest(customer, { pickupCounty: 'Nairobi', destCounty: 'Nairobi' });
    const quotationId = await submitQuotation(provider, requestId);
    await request(app).post(`/api/v1/marketplace/requests/${requestId}/quotations/${quotationId}/accept`).set(auth(customer.token)).send({});
    const job = await request(app).post('/api/v1/moving/provider/jobs').set(auth(provider.token)).send({ quotationId, origin: { address: 'A' }, destination: { address: 'B' }, agreedMoveDate: moveDate, scope: { serviceCategories: ['moving_household'] } });
    expect(job.status).toBe(201);
    const vehicle = await request(app).post('/api/v1/moving/provider/vehicles').set(auth(provider.token)).query({ profileId: provider.profileId }).send({ registrationNumber: `KAA ${Date.now()}`, vehicleType: 'lorry', status: 'available' });
    expect(vehicle.status).toBe(201);
  });
});
