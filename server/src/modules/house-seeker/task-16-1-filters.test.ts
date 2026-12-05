import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { authenticateExistingAccountWithMfa } from '../../test-fixtures/mfa-authenticated-account.js';

// Task 16.1 — category-specific search filters + map category/intent filtering,
// validation, pagination totals, published-only and missing-coordinate handling.

const app = createApp({ nodeEnv: 'test' });
const SEARCH = '/api/v1/house-seeker/listings';
const MAP = '/api/v1/house-seeker/listings/map';

let ownerToken: string;
let ownerUserId: string;
let seekerToken: string;
const testFixtures = { users: [] as string[], properties: [] as string[], listings: [] as string[] };

async function registerAndLogin(role: string): Promise<{ id: string; token: string }> {
  const email = `t161${Date.now()}${Math.floor(Math.random() * 1000000)}@example.com`;
  const reg = await request(app).post('/api/auth/register/email').send({
    firstName: 'T', lastName: role, email, password: 'password123', role, termsAccepted: true,
  });
  expect(reg.status).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at = NOW() WHERE identifier = $1 AND provider = 'email'`, [email]);
  await pool.query(`UPDATE users SET email_verified = TRUE, account_status = 'active', mfa_enrollment_required = FALSE WHERE email = $1`, [email]);
  const user = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  const userId = user.rows[0].id as string;
  testFixtures.users.push(userId);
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

let seq = 0;
async function createPropertyWithListing(opts: {
  intent?: string;
  category?: string;
  typeKey?: string;
  lat?: number | null;
  detailsColumn?: 'commercial_details' | 'student_details' | 'short_stay_details' | null;
  details?: Record<string, unknown>;
  rent?: number;
  furnished?: boolean;
}): Promise<{ propertyId: string; unitId: string; listingId: string }> {
  seq += 1;
  const prop = await pool.query(
    `INSERT INTO properties (organisation_id, title, description, property_type, status, address, city, county, country, total_units, latitude, longitude, listing_intent, market_category, property_type_key, intended_audience, created_by, published_at, ${opts.detailsColumn ?? 'residential_details'})
     VALUES (NULL, $1, 'd', 'apartment', 'published', 'addr', 'Nairobi', 'Nairobi', 'KE', 1, $2, 36.8, $3, $4, $5, 'general', $6, NOW(), ${opts.detailsColumn ? '$7::jsonb' : "'{}'::jsonb"})
     RETURNING id`,
    [
      `P${seq}`, opts.lat === undefined ? -1.29 : opts.lat, opts.intent ?? 'rent',
      opts.category ?? 'residential', opts.typeKey ?? 'one_bedroom_apartment', ownerUserId,
      ...(opts.detailsColumn ? [JSON.stringify(opts.details ?? {})] : []),
    ],
  );
  const propertyId = prop.rows[0].id as string;
  testFixtures.properties.push(propertyId);
  await pool.query(
    `INSERT INTO property_ownerships (property_id, owner_type, user_id, ownership_share, status, created_by)
     VALUES ($1, 'individual', $2, 100.00, 'active', $2)`,
    [propertyId, ownerUserId],
  );
  const unit = await pool.query(
    `INSERT INTO units (property_id, unit_number, unit_type, bedrooms, bathrooms, rent_amount, deposit_amount, status, created_by)
     VALUES ($1, 'U', 'one_bedroom', 1, 1, 45000, 0, 'vacant', $2) RETURNING id`,
    [propertyId, ownerUserId],
  );
  const unitId = unit.rows[0].id as string;
  const listing = await pool.query(
    `INSERT INTO property_listings (property_id, unit_id, title, description, status, rent_amount, deposit_amount, furnished, images, published_at, created_by)
     VALUES ($1, $2, 'L', 'd', 'published', $3, 0, $4, '[]'::jsonb, NOW(), $5) RETURNING id`,
    [propertyId, unitId, opts.rent ?? 45000, opts.furnished ?? false, ownerUserId],
  );
  const listingId = listing.rows[0].id as string;
  testFixtures.listings.push(listingId);
  return { propertyId, unitId, listingId };
}

async function cleanup() {
  const { users, properties, listings } = testFixtures;
  await pool.query('DELETE FROM rental_applications WHERE property_id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM property_pricing WHERE property_id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM property_listings WHERE id = ANY($1::uuid[])', [listings]);
  await pool.query('DELETE FROM student_beds WHERE property_id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM student_rooms WHERE property_id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM property_inventory_units WHERE property_id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM units WHERE property_id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM properties WHERE id = ANY($1::uuid[])', [properties]);
  await pool.query(
    `DELETE FROM user_roles WHERE user_id = ANY($1::uuid[]) AND role_id IN ('landlord', 'house_seeker')`,
    [users],
  );
  await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [users]);
  users.length = 0;
  properties.length = 0;
  listings.length = 0;
}

beforeEach(async () => {
  await cleanup();
  const owner = await registerAndLogin('landlord');
  ownerUserId = owner.id;
  ownerToken = owner.token;
  const seeker = await registerAndLogin('house_seeker');
  seekerToken = seeker.token;
});

afterEach(cleanup);

describe('Commercial filters', () => {
  it('filters by floor area range', async () => {
    await createPropertyWithListing({ category: 'commercial', typeKey: 'office', detailsColumn: 'commercial_details', details: { floorArea: 120 } });
    await createPropertyWithListing({ category: 'commercial', typeKey: 'office', detailsColumn: 'commercial_details', details: { floorArea: 400 } });
    const res = await request(app).get(SEARCH).query({ marketCategory: 'commercial', floorAreaMin: 100, floorAreaMax: 200 }).set(auth(seekerToken));
    expect(res.body.total).toBe(1);
  });

  it('filters by commercial facility', async () => {
    await createPropertyWithListing({ category: 'commercial', typeKey: 'office', detailsColumn: 'commercial_details', details: { facilities: ['parking', 'lift'] } });
    await createPropertyWithListing({ category: 'commercial', typeKey: 'shop', detailsColumn: 'commercial_details', details: { facilities: ['storage'] } });
    const res = await request(app).get(SEARCH).query({ marketCategory: 'commercial', facilities: 'lift' }).set(auth(seekerToken));
    expect(res.body.total).toBe(1);
  });
});

describe('Student filters', () => {
  it('filters by price basis', async () => {
    const query = { marketCategory: 'student', studentPriceBasis: 'per_bed' };
    const baseline = (await request(app).get(SEARCH).query(query).set(auth(seekerToken))).body.total as number;
    const perBed = await createPropertyWithListing({ category: 'student', typeKey: 'student_hostel', detailsColumn: 'student_details', details: { priceUnit: 'per_bed' } });
    const perRoom = await createPropertyWithListing({ category: 'student', typeKey: 'student_hostel', detailsColumn: 'student_details', details: { priceUnit: 'per_room' } });
    const res = await request(app).get(SEARCH).query(query).set(auth(seekerToken));
    expect(res.body.total).toBe(baseline + 1);
    expect(res.body.items.some((item: { propertyId: string }) => item.propertyId === perBed.propertyId)).toBe(true);
    expect(res.body.items.some((item: { propertyId: string }) => item.propertyId === perRoom.propertyId)).toBe(false);
  });

  it('filters by minimum available beds from real inventory', async () => {
    const query = { marketCategory: 'student', minAvailableBeds: 2 };
    const baseline = (await request(app).get(SEARCH).query(query).set(auth(seekerToken))).body.total as number;
    const a = await createPropertyWithListing({ category: 'student', typeKey: 'student_hostel', detailsColumn: 'student_details', details: { priceUnit: 'per_bed' } });
    const b = await createPropertyWithListing({ category: 'student', typeKey: 'student_hostel', detailsColumn: 'student_details', details: { priceUnit: 'per_bed' } });
    await pool.query(
      `INSERT INTO student_rooms (property_id, room_number, occupancy_type, max_occupancy, total_beds, available_beds, occupied_beds, reserved_beds, price_unit, created_by)
       VALUES ($1, 'R1', 'shared', 2, 4, 3, 1, 0, 'per_bed', $2)`,
      [a.propertyId, ownerUserId],
    );
    const res = await request(app).get(SEARCH).query(query).set(auth(seekerToken));
    expect(res.body.total).toBe(baseline + 1);
    expect(res.body.items.some((item: { propertyId: string }) => item.propertyId === a.propertyId)).toBe(true);
    expect(res.body.items.some((item: { propertyId: string }) => item.propertyId === b.propertyId)).toBe(false);
  });
});

describe('Short-stay filters', () => {
  it('filters by guest capacity and price basis', async () => {
    const query = { marketCategory: 'short_stay', maxGuestsMin: 2, maxGuestsMax: 6, shortStayPriceBasis: 'per_unit' };
    const baseline = (await request(app).get(SEARCH).query(query).set(auth(seekerToken))).body.total as number;
    const matches = await createPropertyWithListing({ category: 'short_stay', typeKey: 'holiday_home', intent: 'short_stay', detailsColumn: 'short_stay_details', details: { maxGuests: 4, priceUnit: 'per_unit' } });
    const noMatch = await createPropertyWithListing({ category: 'short_stay', typeKey: 'guest_house', intent: 'short_stay', detailsColumn: 'short_stay_details', details: { maxGuests: 10, priceUnit: 'per_unit' } });
    const res = await request(app).get(SEARCH).query(query).set(auth(seekerToken));
    expect(res.body.total).toBe(baseline + 1);
    expect(res.body.items.some((item: { propertyId: string }) => item.propertyId === matches.propertyId)).toBe(true);
    expect(res.body.items.some((item: { propertyId: string }) => item.propertyId === noMatch.propertyId)).toBe(false);
  });
});

describe('Validation, combinations, pagination', () => {
  it('rejects an invalid floor-area range with 400', async () => {
    const res = await request(app).get(SEARCH).query({ floorAreaMin: 500, floorAreaMax: 100 }).set(auth(seekerToken));
    expect(res.status).toBe(400);
  });

  it('rejects an unknown price basis with 400', async () => {
    const res = await request(app).get(SEARCH).query({ studentPriceBasis: 'per_moon' }).set(auth(seekerToken));
    expect(res.status).toBe(400);
  });

  it('combines category, intent, price and attribute filters with accurate total', async () => {
    const query = { marketCategory: 'commercial', intent: 'rent', rentMin: 50000, rentMax: 70000, floorAreaMin: 100, floorAreaMax: 200, furnished: 'true' };
    const baseline = (await request(app).get(SEARCH).query(query).set(auth(seekerToken))).body.total as number;
    const matches = await createPropertyWithListing({ category: 'commercial', intent: 'rent', typeKey: 'office', detailsColumn: 'commercial_details', details: { floorArea: 150 }, rent: 60000, furnished: true });
    const wrongIntent = await createPropertyWithListing({ category: 'commercial', intent: 'sale', typeKey: 'office', detailsColumn: 'commercial_details', details: { floorArea: 150 }, rent: 60000 });
    const res = await request(app)
      .get(SEARCH)
      .query(query)
      .set(auth(seekerToken));
    expect(res.body.total).toBe(baseline + 1);
    expect(res.body.items.some((item: { propertyId: string }) => item.propertyId === matches.propertyId)).toBe(true);
    expect(res.body.items.some((item: { propertyId: string }) => item.propertyId === wrongIntent.propertyId)).toBe(false);
  });

  it('paginates filtered results with accurate total', async () => {
    const query = { marketCategory: 'commercial', limit: 2, offset: 0, sort: 'newest' };
    const baseline = (await request(app).get(SEARCH).query(query).set(auth(seekerToken))).body.total as number;
    const properties: string[] = [];
    for (let i = 0; i < 3; i++) {
      properties.push((await createPropertyWithListing({ category: 'commercial', typeKey: 'office', detailsColumn: 'commercial_details', details: { floorArea: 120 } })).propertyId);
    }
    const res = await request(app).get(SEARCH).query(query).set(auth(seekerToken));
    expect(res.body.total).toBe(baseline + 3);
    expect(res.body.items.length).toBe(2);
    expect(res.body.limit).toBe(2);
    expect(res.body.items.every((item: { propertyId: string }) => properties.includes(item.propertyId))).toBe(true);
  });
});

describe('Map discovery', () => {
  const bbox = { north: 0, south: -5, east: 40, west: 30 };

  it('filters map results by category and intent', async () => {
    const query = { ...bbox, marketCategory: 'commercial', intent: 'rent' };
    const baseline = (await request(app).get(MAP).query(query).set(auth(seekerToken))).body.count as number;
    const match = await createPropertyWithListing({ category: 'commercial', intent: 'rent', typeKey: 'office', detailsColumn: 'commercial_details', details: { floorArea: 100 } });
    const wrongCategory = await createPropertyWithListing({ category: 'residential', intent: 'rent' });
    const res = await request(app).get(MAP).query(query).set(auth(seekerToken));
    expect(res.body.count).toBe(baseline + 1);
    expect(res.body.items.some((item: { propertyId: string; marketCategory: string }) => item.propertyId === match.propertyId && item.marketCategory === 'commercial')).toBe(true);
    expect(res.body.items.some((item: { propertyId: string }) => item.propertyId === wrongCategory.propertyId)).toBe(false);
  });

  it('excludes listings without coordinates and unpublished listings', async () => {
    const baseline = (await request(app).get(MAP).query(bbox).set(auth(seekerToken))).body.count as number;
    const missingCoordinates = await createPropertyWithListing({ category: 'residential', lat: null });
    const withCoords = await createPropertyWithListing({ category: 'residential' });
    await pool.query(`UPDATE property_listings SET status = 'draft' WHERE id = $1`, [withCoords.listingId]);
    const res = await request(app).get(MAP).query(bbox).set(auth(seekerToken));
    expect(res.body.count).toBe(baseline);
    expect(res.body.items.some((item: { propertyId: string }) => item.propertyId === missingCoordinates.propertyId || item.propertyId === withCoords.propertyId)).toBe(false);
  });

  it('applies category attribute filters on the map', async () => {
    const query = { ...bbox, marketCategory: 'short_stay', maxGuestsMax: 6 };
    const baseline = (await request(app).get(MAP).query(query).set(auth(seekerToken))).body.count as number;
    const matches = await createPropertyWithListing({ category: 'short_stay', typeKey: 'holiday_home', intent: 'short_stay', detailsColumn: 'short_stay_details', details: { maxGuests: 4, priceUnit: 'per_night' } });
    const noMatch = await createPropertyWithListing({ category: 'short_stay', typeKey: 'guest_house', intent: 'short_stay', detailsColumn: 'short_stay_details', details: { maxGuests: 12, priceUnit: 'per_night' } });
    const res = await request(app).get(MAP).query(query).set(auth(seekerToken));
    expect(res.body.count).toBe(baseline + 1);
    expect(res.body.items.some((item: { propertyId: string }) => item.propertyId === matches.propertyId)).toBe(true);
    expect(res.body.items.some((item: { propertyId: string }) => item.propertyId === noMatch.propertyId)).toBe(false);
  });
});