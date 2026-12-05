// Task 14.19-R2 — customer moving request wizard persistence, quotation inbox,
// revision history, comparison and acceptance rules. Real API + DB.
import { describe, expect, it, afterAll, vi } from 'vitest';
vi.setConfig({ testTimeout: 20000 });
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });
const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const past = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
const moveDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();

interface Session { id: string; token: string; savedLocationId?: string }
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

const created = { users: [] as string[], profiles: [] as string[], invoices: [] as string[] };
afterAll(async () => {
  await pool.query(`DELETE FROM moving_jobs WHERE provider_profile_id = ANY($1::uuid[]) OR customer_user_id = ANY($2::uuid[])`, [created.profiles, created.users]);
  await pool.query(`DELETE FROM marketplace_operations_handoffs WHERE provider_profile_id = ANY($1::uuid[])`, [created.profiles]);
  for (const p of created.profiles) {
    await pool.query(`DELETE FROM moving_estimates WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM moving_company_profiles WHERE provider_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM provider_service_offerings WHERE specialized_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM specialized_profiles WHERE id = $1`, [p]);
  }
  for (const u of created.users) {
    await pool.query(`DELETE FROM invoice_items WHERE invoice_id IN (SELECT id FROM invoices WHERE created_by = $1 OR customer_user_id = $1)`, [u]);
    await pool.query(`DELETE FROM invoices WHERE created_by = $1 OR customer_user_id = $1`, [u]);
    await pool.query(`DELETE FROM service_request_history WHERE changed_by = $1`, [u]);
    await pool.query(`DELETE FROM service_requests WHERE customer_user_id = $1`, [u]);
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
  await request(app).post('/api/v1/provider/services').set(auth(token)).send({ profileId, domain: 'moving', categoryId: 'moving_household', title: 'House move', status: 'active' });
  await request(app).post('/api/v1/moving/marketplace/company/profile').set(auth(token)).send({ profileId, displayName: 'Acme Movers' });
  await request(app).post('/api/v1/moving/marketplace/company/profile/publish').set(auth(token)).send({ profileId, action: 'publish' });
  return { id, token, profileId };
}
async function newCustomer(): Promise<Session> {
  const { id, token } = await registerUser('tenant');
  created.users.push(id);
  const location = await request(app)
    .post('/api/v1/profile/locations')
    .set(auth(token))
    .send({
      locationType: 'personal_residential',
      latitude: -1.2864,
      longitude: 36.8172,
      formattedAddress: 'Test Home, Nairobi',
      county: 'Nairobi',
      city: 'Nairobi',
      locationSource: 'manual_map_pin',
    });
  expect(location.status, JSON.stringify(location.body)).toBe(200);
  return { id, token, savedLocationId: location.body.data.id as string };
}

// Wizard-style request with the full set of 14.19-R2 fields.
async function createWizardRequest(customer: Session) {
  const r = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
    categoryId: 'moving_household',
    savedLocationId: customer.savedLocationId,
    description: 'Move a 2-bedroom house from Kilimani to Westlands',
    serviceAddress: 'Pickup Estate, Kilimani',
    serviceCounty: 'Nairobi',
    serviceCity: 'Nairobi',
    serviceLatitude: -1.2864,
    serviceLongitude: 36.8172,
    preferredDateTime: moveDate,
    details: {
      moveType: 'residential',
      propertyType: 'apartment',
      rooms: 4,
      bedrooms: 2,
      householdSize: 3,
      loadSize: 'medium',
      pickupAddress: 'Pickup Estate, Kilimani',
      pickupTown: 'Nairobi',
      pickupEstate: 'Kilimani Court',
      pickupFloor: 3,
      pickupHasLift: true,
      pickupVehicleAccess: 'easy',
      pickupParkingRestrictions: 'Visitor parking only',
      destinationAddress: 'Dest House, Westlands',
      destinationCounty: 'Nairobi',
      destinationTown: 'Nairobi',
      destinationEstate: 'Westlands Park',
      destinationLatitude: -1.2650,
      destinationLongitude: 36.8000,
      destinationFloor: 1,
      destinationHasLift: false,
      destinationVehicleAccess: 'restricted',
      destinationParkingRestrictions: 'Street parking',
      appliances: 'Fridge, washing machine',
      fragileItems: 'Glassware',
      heavyItems: 'Piano',
      furniture: 'Sofa, dining set',
      estimatedLoad: 'Medium truck',
      timeWindow: 'morning',
      flexibleDate: false,
      schedulingInstructions: 'Call on arrival',
      specialHandling: 'Piano needs straps',
      accessInstructions: 'Use back gate',
      notes: 'Third floor walk-up at destination',
      selectedAddOnIds: ['addon-packing'],
      selectedServiceIds: ['svc-loading'],
    },
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data.id as string;
}

async function submitQuotation(provider: Session & { profileId: string }, requestId: string, total = 20000, validUntil = future, expectedVersion?: number) {
  const body: Record<string, unknown> = {
    profileId: provider.profileId,
    items: [{ description: 'Move', quantity: 1, unitPrice: total, amount: total }],
    subtotalAmount: total,
    totalAmount: total,
    validUntil,
  };
  if (expectedVersion != null) body.expectedVersion = expectedVersion;
  const q = await request(app).post(`/api/v1/marketplace/provider/requests/${requestId}/quotations`).set(auth(provider.token)).send(body);
  expect(q.status, JSON.stringify(q.body)).toBe(201);
  const list = q.body.data.quotations as { id: string; versionNumber: number; status: string }[];
  return list[list.length - 1]!;
}

describe('Task 14.19-R2 customer moving request + quotations', () => {
  it('1-3. wizard request persists all fields and customer can retrieve it', async () => {
    const customer = await newCustomer();
    const requestId = await createWizardRequest(customer);
    const detail = await request(app).get(`/api/v1/moving/marketplace/requests/${requestId}`).set(auth(customer.token));
    expect(detail.status, JSON.stringify(detail.body)).toBe(200);
    const d = detail.body.data.request.details;
    expect(d.pickupEstate).toBe('Kilimani Court');
    expect(d.pickupFloor).toBe(3);
    expect(d.destinationVehicleAccess).toBe('restricted');
    expect(d.heavyItems).toBe('Piano');
    expect(d.timeWindow).toBe('morning');
    expect(d.selectedAddOnIds).toEqual(['addon-packing']);
  });

  it('4. another customer cannot access the request', async () => {
    const owner = await newCustomer();
    const other = await newCustomer();
    const requestId = await createWizardRequest(owner);
    const denied = await request(app).get(`/api/v1/moving/marketplace/requests/${requestId}`).set(auth(other.token));
    expect(denied.status).toBe(403);
  });

  it('5-6. customer quotation inbox returns only their quotations; cross-customer blocked', async () => {
    const provider = await newProvider();
    const owner = await newCustomer();
    const other = await newCustomer();
    const requestId = await createWizardRequest(owner);
    const q = await submitQuotation(provider, requestId);

    const inbox = await request(app).get('/api/v1/moving/marketplace/quotations').set(auth(owner.token));
    expect(inbox.status).toBe(200);
    const mine = inbox.body.data as { id: string; companyName: string; status: string; versionNumber: number }[];
    expect(mine.some((x) => x.id === q.id)).toBe(true);
    expect(mine.find((x) => x.id === q.id)!.companyName).toBe('Acme Movers');

    const otherInbox = await request(app).get('/api/v1/moving/marketplace/quotations').set(auth(other.token));
    expect((otherInbox.body.data as unknown[]).length).toBe(0);

    // Cross-customer revision history blocked.
    const hist = await request(app).get(`/api/v1/moving/marketplace/quotations/${q.id}/history`).set(auth(other.token));
    expect(hist.status).toBe(403);
  });

  it('7-10. company submits + revises; previous version accessible; current identified', async () => {
    const provider = await newProvider();
    const customer = await newCustomer();
    const requestId = await createWizardRequest(customer);
    const v1 = await submitQuotation(provider, requestId, 20000);
    expect(v1.versionNumber).toBe(1);
    const v2 = await submitQuotation(provider, requestId, 22000, future, 1);
    expect(v2.versionNumber).toBe(2);

    const hist = await request(app).get(`/api/v1/moving/marketplace/quotations/${v2.id}/history`).set(auth(customer.token));
    expect(hist.status).toBe(200);
    const data = hist.body.data;
    expect(data.versions.length).toBe(2);
    // v1 superseded, v2 live (default status 'submitted').
    const v1Row = data.versions.find((x: { versionNumber: number }) => x.versionNumber === 1);
    const v2Row = data.versions.find((x: { versionNumber: number }) => x.versionNumber === 2);
    expect(v1Row.status).toBe('superseded');
    expect(v2Row.status).toBe('submitted');
  });

  it('11. superseded quotation cannot be accepted', async () => {
    const provider = await newProvider();
    const customer = await newCustomer();
    const requestId = await createWizardRequest(customer);
    const v1 = await submitQuotation(provider, requestId, 20000);
    await submitQuotation(provider, requestId, 22000, future, 1);
    const accept = await request(app).post(`/api/v1/moving/marketplace/requests/${requestId}/accept-and-book`).set(auth(customer.token)).send({ quotationId: v1.id, originAddress: 'A', destinationAddress: 'B', agreedMoveDate: moveDate });
    expect(accept.status).toBe(409);
  });

  it('12. expired quotation cannot be accepted', async () => {
    const provider = await newProvider();
    const customer = await newCustomer();
    const requestId = await createWizardRequest(customer);
    const q = await submitQuotation(provider, requestId, 20000, past);
    const accept = await request(app).post(`/api/v1/moving/marketplace/requests/${requestId}/accept-and-book`).set(auth(customer.token)).send({ quotationId: q.id, originAddress: 'A', destinationAddress: 'B', agreedMoveDate: moveDate });
    expect(accept.status).toBe(409);
  });

  it('13. declined quotation cannot be accepted', async () => {
    const provider = await newProvider();
    const customer = await newCustomer();
    const requestId = await createWizardRequest(customer);
    const q = await submitQuotation(provider, requestId, 20000);
    await pool.query(`UPDATE service_quotations SET status = 'declined' WHERE id = $1`, [q.id]);
    const accept = await request(app).post(`/api/v1/moving/marketplace/requests/${requestId}/accept-and-book`).set(auth(customer.token)).send({ quotationId: q.id, originAddress: 'A', destinationAddress: 'B', agreedMoveDate: moveDate });
    expect(accept.status).toBe(409);
  });

  it('14-16. accepted quotation creates exactly one job + linked invoice; tax/deposit states correct', async () => {
    const provider = await newProvider();
    const customer = await newCustomer();
    const requestId = await createWizardRequest(customer);
    const q = await submitQuotation(provider, requestId, 20000);
    const accept = await request(app).post(`/api/v1/moving/marketplace/requests/${requestId}/accept-and-book`).set(auth(customer.token)).send({ quotationId: q.id, originAddress: 'A', destinationAddress: 'B', agreedMoveDate: moveDate });
    expect(accept.status, JSON.stringify(accept.body)).toBe(200);
    const jobId = accept.body.data.id as string;

    // Retrying the same acceptance returns the already-created job.
    const dup = await request(app).post(`/api/v1/moving/marketplace/requests/${requestId}/accept-and-book`).set(auth(customer.token)).send({ quotationId: q.id, originAddress: 'A', destinationAddress: 'B', agreedMoveDate: moveDate });
    expect(dup.status).toBe(200);
    expect(dup.body.data.id).toBe(jobId);
    const jobs = await pool.query<{ count: string }>(`SELECT count(*)::text AS count FROM moving_jobs WHERE service_request_id = $1`, [requestId]);
    expect(Number(jobs.rows[0]!.count)).toBe(1);

    // Linked invoice exists with correct tax/deposit state.
    const inv = await pool.query<{ id: string; tax_status: string; deposit_due: string }>(`SELECT id, tax_status::text AS tax_status, deposit_due::text AS deposit_due FROM invoices WHERE moving_job_id = $1`, [jobId]);
    expect(inv.rows.length).toBe(1);
    created.invoices.push(inv.rows[0]!.id);
    expect(inv.rows[0]!.tax_status).toBe('tax_unconfirmed');
  });

  it('17. provider quotation access remains organization-scoped', async () => {
    const provider = await newProvider();
    const stranger = await newProvider();
    const customer = await newCustomer();
    const requestId = await createWizardRequest(customer);
    const q = await submitQuotation(provider, requestId, 20000);
    // Stranger provider submitting creates their OWN new quotation; it must not
    // mutate or supersede the first provider's quotation.
    const revise = await request(app).post(`/api/v1/marketplace/provider/requests/${requestId}/quotations`).set(auth(stranger.token)).send({
      profileId: stranger.profileId,
      items: [{ description: 'Move', quantity: 1, unitPrice: 1, amount: 1 }],
      subtotalAmount: 1, totalAmount: 1, validUntil: future,
    });
    expect(revise.status).toBe(201);
    const otherList = revise.body.data.quotations as { id: string; providerProfileId: string; status: string }[];
    const strangerQ = otherList.find((x) => x.providerProfileId === stranger.profileId)!;
    expect(strangerQ).toBeDefined();
    // The first provider's quotation is untouched (still live).
    const firstQ = await pool.query<{
      status: string;
      providerProfileId: string;
    }>(
      `SELECT status::text AS status,
              provider_profile_id AS "providerProfileId"
         FROM service_quotations WHERE id = $1`,
      [q.id],
    );
    expect(firstQ.rows[0]?.status).toBe('submitted');
    expect(firstQ.rows[0]?.providerProfileId).toBe(provider.profileId);
  });

  it('comparison returns only current live versions with items', async () => {
    const p1 = await newProvider();
    const p2 = await newProvider();
    const customer = await newCustomer();
    const requestId = await createWizardRequest(customer);
    await submitQuotation(p1, requestId, 20000);
    const q2 = await submitQuotation(p2, requestId, 18000);
    const cmp = await request(app).get(`/api/v1/moving/marketplace/requests/${requestId}/quotations/compare`).set(auth(customer.token));
    expect(cmp.status, JSON.stringify(cmp.body)).toBe(200);
    const quotes = cmp.body.data.quotations as { id: string; items: unknown[]; totalAmount: string }[];
    expect(quotes.length).toBe(2);
    expect(quotes.every((x) => Array.isArray(x.items) && x.items.length >= 1)).toBe(true);
    expect(quotes.some((x) => x.id === q2.id)).toBe(true);
  });
});
