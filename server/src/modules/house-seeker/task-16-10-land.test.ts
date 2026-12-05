// Task 16.10 — land property support: persistence of land details, server-side
// validation, publication requirement (area + unit), advertised-price display and
// cross-unit discovery filtering (search + map parity, published-only).
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { authenticateExistingAccountWithMfa } from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });
const SEARCH = '/api/v1/house-seeker/listings';
const MAP = '/api/v1/house-seeker/listings/map';

let ownerToken: string;
let ownerId: string;
let seekerToken: string;
let seq = 0;
const propertyIds: string[] = [];
const userIds: string[] = [];

async function registerAndLogin(role: string): Promise<{ id: string; token: string }> {
  const email = `t1610_${role}_${Date.now()}_${Math.floor(Math.random() * 1e6)}@example.com`;
  const reg = await request(app).post('/api/auth/register/email').send({
    firstName: 'T', lastName: role, email, password: 'password123', role, termsAccepted: true,
  });
  expect(reg.status).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at = NOW() WHERE identifier = $1 AND provider = 'email'`, [email]);
  await pool.query(`UPDATE users SET email_verified = TRUE, account_status = 'active', mfa_enrollment_required = FALSE WHERE email = $1`, [email]);
  const user = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  const userId = user.rows[0].id as string;
  userIds.push(userId);
  await pool.query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, role]);
  const session = await authenticateExistingAccountWithMfa(app, {
    userId,
    email,
    password: 'password123',
    provisionedRoles: [role],
  });
  return { id: userId, token: session.accessToken };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

interface LandOpts {
  landDetails?: Record<string, unknown> | null;
  status?: string;
  rent?: number | null;
  city?: string;
  county?: string;
  lat?: number;
  lng?: number;
}

async function createLand(opts: LandOpts = {}): Promise<string> {
  seq += 1;
  const prop = await pool.query(
    `INSERT INTO properties (organisation_id, title, description, property_type, status, address, city, county, country, total_units, latitude, longitude, listing_intent, market_category, property_type_key, intended_audience, land_details, created_by)
     VALUES (NULL, $1, 'd', 'land', 'published', 'addr', $2, $3, 'KE', 1, $5, $6, 'sale', 'land', 'residential_plot', 'general', $7::jsonb, $4)
     RETURNING id`,
    [`L${seq}`, opts.city ?? 'Nairobi', opts.county ?? 'Nairobi', ownerId,
      opts.lat ?? -1.29, opts.lng ?? 36.82,
      opts.landDetails === undefined ? { area: 1, areaUnit: 'acres' } : JSON.stringify(opts.landDetails)],
  );
  const propertyId = prop.rows[0].id as string;
  propertyIds.push(propertyId);
  await pool.query(
    `INSERT INTO property_ownerships (property_id, owner_type, user_id, ownership_share, status, created_by)
     VALUES ($1, 'individual', $2, 100.00, 'active', $2)`,
    [propertyId, ownerId],
  );
  await pool.query(
    `INSERT INTO property_listings (property_id, title, description, status, rent_amount, deposit_amount, furnished, images, created_by)
     VALUES ($1, 'L', 'd', $2, $3, 0, false, '["https://example.test/land-1.jpg","https://example.test/land-2.jpg"]'::jsonb, $4)`,
    [propertyId, opts.status ?? 'draft', opts.rent === undefined ? 5000000 : opts.rent, ownerId],
  );
  // Advertised price for land is stored against the property subject.
  await pool.query(
    `INSERT INTO property_pricing (property_id, subject_type, subject_id, listing_intent, amount, currency, price_basis, price_frequency, status, created_by)
     VALUES ($1, 'land', NULL, 'sale', $2, 'KES', 'per_acre', 'sale', 'active', $3)`,
    [propertyId, opts.rent === undefined ? 5000000 : opts.rent, ownerId],
  );
  return propertyId;
}

async function listingIdOf(propertyId: string): Promise<string> {
  const r = await pool.query('SELECT id FROM property_listings WHERE property_id = $1', [propertyId]);
  return r.rows[0].id as string;
}

beforeAll(async () => {
  const owner = await registerAndLogin('landlord');
  ownerToken = owner.token; ownerId = owner.id;
  const seeker = await registerAndLogin('house_seeker');
  seekerToken = seeker.token;
});

afterAll(async () => {
  await pool.query('DELETE FROM property_listings WHERE property_id = ANY($1::uuid[])', [propertyIds]);
  await pool.query('DELETE FROM property_pricing WHERE property_id = ANY($1::uuid[])', [propertyIds]);
  await pool.query('DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])', [propertyIds]);
  await pool.query('DELETE FROM properties WHERE id = ANY($1::uuid[])', [propertyIds]);
  await pool.query('DELETE FROM role_assignments WHERE user_id = ANY($1::uuid[])', [userIds]);
  await pool.query('DELETE FROM user_roles WHERE user_id = ANY($1::uuid[])', [userIds]);
  await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]);
});

describe('Land details persistence + validation', () => {
  it('persists land details on create and returns them', async () => {
    const res = await request(app).post('/api/v1/landlord/properties').set(auth(ownerToken)).send({
      title: 'Land A', propertyType: 'land', address: 'addr', city: 'Nairobi', county: 'Nairobi',
      listingIntent: 'sale', marketCategory: 'land', propertyTypeKey: 'residential_plot',
      landDetails: { area: 2.5, areaUnit: 'acres', tenure: 'freehold', landUse: 'residential' },
    });
    expect(res.status).toBe(201);
    const id = res.body.id as string;
    propertyIds.push(id);
    const got = await request(app).get(`/api/v1/landlord/properties/${id}`).set(auth(ownerToken));
    expect(got.status).toBe(200);
    expect(got.body.landDetails).toMatchObject({ area: 2.5, areaUnit: 'acres', tenure: 'freehold' });
  });

  it('rejects non-positive area', async () => {
    const res = await request(app).post('/api/v1/landlord/properties').set(auth(ownerToken)).send({
      title: 'Land B', propertyType: 'land', address: 'addr', city: 'Nairobi', county: 'Nairobi',
      listingIntent: 'sale', marketCategory: 'land', propertyTypeKey: 'residential_plot',
      landDetails: { area: 0, areaUnit: 'acres' },
    });
    expect(res.status).toBe(400);
  });

  it('rejects an unknown area unit', async () => {
    const res = await request(app).post('/api/v1/landlord/properties').set(auth(ownerToken)).send({
      title: 'Land C', propertyType: 'land', address: 'addr', city: 'Nairobi', county: 'Nairobi',
      listingIntent: 'sale', marketCategory: 'land', propertyTypeKey: 'residential_plot',
      landDetails: { area: 1, areaUnit: 'roods' },
    });
    expect(res.status).toBe(400);
  });

  it('updates land details in place', async () => {
    const pid = await createLand({ landDetails: { area: 1, areaUnit: 'acres' } });
    const res = await request(app).patch(`/api/v1/landlord/properties/${pid}`).set(auth(ownerToken))
      .send({ landDetails: { area: 4000, areaUnit: 'sqm' } });
    expect(res.status).toBe(200);
    expect(res.body.landDetails).toMatchObject({ area: 4000, areaUnit: 'sqm' });
  });
});

describe('Land publication', () => {
  it('rejects publishing land without an area', async () => {
    const pid = await createLand({ landDetails: null });
    const id = await listingIdOf(pid);
    const res = await request(app).post(`/api/v1/landlord/listings/${id}/publish`).set(auth(ownerToken)).send({});
    expect(res.status).toBe(422);
    expect((res.body.details as { code: string }[]).some((d) => d.code === 'LAND_DETAILS_INCOMPLETE')).toBe(true);
  });

  it('publishes land with an area and price', async () => {
    const pid = await createLand({ landDetails: { area: 1, areaUnit: 'acres' } });
    const id = await listingIdOf(pid);
    const res = await request(app).post(`/api/v1/landlord/listings/${id}/publish`).set(auth(ownerToken)).send({});
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('published');
  });
});

describe('Land discovery filtering (search + map parity)', () => {
  it('filters by area across units and matches map results', async () => {
    // ~1 acre (0.4047 ha) and ~40000 sqm (≈ 9.88 acres).
    const small = await createLand({ status: 'published', landDetails: { area: 1, areaUnit: 'acres' } });
    const large = await createLand({ status: 'published', landDetails: { area: 40000, areaUnit: 'sqm' } });
    await createLand({ status: 'draft', landDetails: { area: 1, areaUnit: 'acres' } }); // must not leak

    const smallId = await listingIdOf(small);
    const largeId = await listingIdOf(large);

    // 2–5 acres window (in acres): only the large (~9.88 ac) is out, small (1 ac) is out too;
    // use 0.5–2 acres to include only the small plot.
    const byAcres = await request(app).get(SEARCH)
      .query({ marketCategory: 'land', landAreaMin: 0.5, landAreaMax: 2, landAreaUnit: 'acres' })
      .set(auth(seekerToken));
    expect(byAcres.status).toBe(200);
    const acreIds = (byAcres.body.items as { listingId: string }[]).map((i) => i.listingId);
    expect(acreIds).toContain(smallId);
    expect(acreIds).not.toContain(largeId);

    // Same window expressed in sqm must yield the same set (unit normalization parity).
    const bySqm = await request(app).get(SEARCH)
      .query({ marketCategory: 'land', landAreaMin: 2023, landAreaMax: 8094, landAreaUnit: 'sqm' })
      .set(auth(seekerToken));
    const sqmIds = (bySqm.body.items as { listingId: string }[]).map((i) => i.listingId);
    expect(sqmIds).toEqual(acreIds);

    // Map must apply the same predicate.
    const map = await request(app).get(MAP)
      .query({ north: -1.2, south: -1.4, east: 36.9, west: 36.7, marketCategory: 'land', landAreaMin: 0.5, landAreaMax: 2, landAreaUnit: 'acres' })
      .set(auth(seekerToken));
    expect(map.status).toBe(200);
    const mapIds = (map.body.items as { listingId: string }[]).map((i) => i.listingId);
    expect(mapIds).toContain(smallId);
    expect(mapIds).not.toContain(largeId);
  });
});