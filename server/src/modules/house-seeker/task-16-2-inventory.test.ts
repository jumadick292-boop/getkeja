import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { authenticateExistingAccountWithMfa } from '../../test-fixtures/mfa-authenticated-account.js';

// Task 16.2 — inventory-aware public discovery: whole property vs unit vs room
// vs bed, mixed-use category, pricing resolution, filters, map consistency,
// published-only, sibling exclusion, cross-property rejection, private-data safety.

const app = createApp({ nodeEnv: 'test' });
const SEARCH = '/api/v1/house-seeker/listings';
const MAP = '/api/v1/house-seeker/listings/map';

let ownerUserId: string;
let seekerToken: string;
let seq = 0;
const testFixtures = { users: [] as string[], properties: [] as string[], listings: [] as string[] };

async function registerAndLogin(role: string): Promise<{ id: string; token: string }> {
  const email = `t162${Date.now()}${Math.floor(Math.random() * 1000000)}@example.com`;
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
  });
  return { id: userId, token: session.accessToken };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function createProperty(category = 'residential', opts: { mixed?: boolean; lat?: number } = {}) {
  seq += 1;
  const prop = await pool.query(
    `INSERT INTO properties (organisation_id, title, description, property_type, status, address, city, county, country, total_units, latitude, longitude, listing_intent, market_category, property_type_key, intended_audience, is_mixed_use, created_by, published_at)
     VALUES (NULL, $1, 'd', 'apartment', 'published', 'a', 'Nairobi', 'Nairobi', 'KE', 1, $2, 36.8, 'rent', $3, 'one_bedroom_apartment', 'general', $4, $5, NOW())
     RETURNING id`,
    [`P${seq}`, opts.lat ?? -1.29, category, opts.mixed ?? false, ownerUserId],
  );
  const propertyId = prop.rows[0].id as string;
  testFixtures.properties.push(propertyId);
  return propertyId;
}

async function createUnit(propertyId: string) {
  const u = await pool.query(
    `INSERT INTO units (property_id, unit_number, unit_type, bedrooms, bathrooms, rent_amount, deposit_amount, status, created_by)
     VALUES ($1, $2, 'one_bedroom', 1, 1, 45000, 0, 'vacant', $3) RETURNING id`,
    [propertyId, `U${Math.floor(Math.random() * 1_000_000_000)}`, ownerUserId],
  );
  return u.rows[0].id as string;
}

async function createInventoryUnit(propertyId: string, rmsUnitId: string, category: string, label: string) {
  const inv = await pool.query(
    `INSERT INTO property_inventory_units (property_id, category, label, rms_unit_id, status, availability_status, created_by)
     VALUES ($1, $2, $3, $4, 'active', 'available', $5) RETURNING id`,
    [propertyId, category, label, rmsUnitId, ownerUserId],
  );
  return inv.rows[0].id as string;
}

async function createRoom(propertyId: string, opts: { price?: number; available?: number } = {}) {
  const r = await pool.query(
    `INSERT INTO student_rooms (property_id, room_number, occupancy_type, max_occupancy, total_beds, available_beds, occupied_beds, reserved_beds, price_per_room, price_unit, price_frequency, status, created_by)
     VALUES ($1, 'R1', 'single', 1, 1, $2, 0, 0, $3, 'per_room', 'semester', 'available', $4)
     RETURNING id`,
    [propertyId, opts.available ?? 1, opts.price ?? 25000, ownerUserId],
  );
  return r.rows[0].id as string;
}

async function createBed(propertyId: string, roomId: string, opts: { price?: number } = {}) {
  const b = await pool.query(
    `INSERT INTO student_beds (room_id, property_id, label, bed_type, status, price, price_unit, created_by)
     VALUES ($1, $2, 'B1', 'single', 'available', $3, 'per_bed', $4) RETURNING id`,
    [roomId, propertyId, opts.price ?? 8000, ownerUserId],
  );
  return b.rows[0].id as string;
}

async function createListing(propertyId: string, opts: {
  status?: string; rent?: number | null; unitId?: string; roomId?: string; bedId?: string;
} = {}) {
  const l = await pool.query(
    `INSERT INTO property_listings (property_id, unit_id, student_room_id, student_bed_id, title, description, status, rent_amount, deposit_amount, images, published_at, created_by)
     VALUES ($1, $2, $3, $4, 'L', 'd', $5, $6, 0, '[]'::jsonb, $7, $8)
     RETURNING id`,
    [propertyId, opts.unitId ?? null, opts.roomId ?? null, opts.bedId ?? null,
      opts.status ?? 'published', opts.rent === undefined ? 45000 : opts.rent,
      (opts.status ?? 'published') === 'published' ? new Date() : null, ownerUserId],
  );
  const listingId = l.rows[0].id as string;
  testFixtures.listings.push(listingId);
  return listingId;
}

async function addPricing(subjectType: string, subjectId: string | null, amount: number, basis = 'per_property', freq = 'monthly') {
  await pool.query(
    `INSERT INTO property_pricing (property_id, subject_type, subject_id, listing_intent, amount, currency, price_basis, price_frequency, negotiable, status, created_by)
     VALUES ($1, $2, $3, 'rent', $4, 'KES', $5, $6, false, 'active', $7)`,
    [propertyId(), subjectType, subjectId, amount, basis, freq, ownerUserId],
  );
}
// helper to read the last created property id (set in beforeEach)
let _propertyId = '';
function propertyId() { return _propertyId; }

async function cleanup() {
  const { users, properties, listings } = testFixtures;
  await pool.query('DELETE FROM rental_applications WHERE property_id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM property_pricing WHERE property_id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM property_listings WHERE id = ANY($1::uuid[])', [listings]);
  await pool.query('DELETE FROM student_beds WHERE property_id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM student_rooms WHERE property_id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM property_inventory_units WHERE property_id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM units WHERE property_id = ANY($1::uuid[])', [properties]);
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
  const seeker = await registerAndLogin('house_seeker');
  seekerToken = seeker.token;
});

afterEach(cleanup);

async function firstCard(query: Record<string, unknown> = {}) {
  const res = await request(app).get(SEARCH).query({ sort: 'newest', ...query }).set(auth(seekerToken));
  expect(res.status).toBe(200);
  return res.body;
}

interface InventoryDiscoveryCard {
  propertyId: string;
  listingScope?: string;
  inventoryUnitId?: string | null;
  inventoryLabel?: string;
  inventoryCategory?: string;
  effectiveCategory?: string;
  roomLabel?: string;
  roomPrice?: number | string;
  roomPriceUnit?: string;
  bedLabel?: string;
  bedPrice?: number | string;
  pricing?: { amount: number | string } | null;
  rentAmount?: number | string;
}

function cardForProperty(body: { items: InventoryDiscoveryCard[] }, propertyId: string): InventoryDiscoveryCard {
  const card = body.items.find((item) => item.propertyId === propertyId);
  if (!card) throw new Error(`Expected discovery result for property ${propertyId}`);
  return card;
}

describe('listing scope discovery', () => {
  it('discovers a whole-property listing (scope=property)', async () => {
    const baseline = (await firstCard({ scope: 'property' })).total as number;
    _propertyId = await createProperty();
    await createListing(_propertyId);
    const body = await firstCard();
    expect(body.total).toBe(baseline + 1);
    const card = cardForProperty(body, _propertyId);
    expect(card.listingScope).toBe('property');
    expect(card.inventoryUnitId).toBeNull();
  });

  it('discovers an inventory unit with its label and category', async () => {
    _propertyId = await createProperty();
    const unitId = await createUnit(_propertyId);
    await createInventoryUnit(_propertyId, unitId, 'residential', 'Apt 1A');
    await createListing(_propertyId, { unitId });
    const body = await firstCard();
    const card = cardForProperty(body, _propertyId);
    expect(card.listingScope).toBe('unit');
    expect(card.inventoryLabel).toBe('Apt 1A');
    expect(card.effectiveCategory).toBe('residential');
  });

  it('uses the inventory unit category for a mixed-use property', async () => {
    _propertyId = await createProperty('residential', { mixed: true });
    const unitId = await createUnit(_propertyId);
    await createInventoryUnit(_propertyId, unitId, 'commercial', 'Shop G02');
    await createListing(_propertyId, { unitId });
    const body = await firstCard();
    const card = cardForProperty(body, _propertyId);
    expect(card.effectiveCategory).toBe('commercial');
    expect(card.inventoryCategory).toBe('commercial');
  });

  it('discovers a student room listing with room identity and price', async () => {
    _propertyId = await createProperty('student');
    const roomId = await createRoom(_propertyId, { price: 25000 });
    await createListing(_propertyId, { roomId, rent: null });
    const body = await firstCard();
    const card = cardForProperty(body, _propertyId);
    expect(card.listingScope).toBe('room');
    expect(card.roomLabel).toBe('R1');
    expect(Number(card.roomPrice)).toBe(25000);
    expect(card.roomPriceUnit).toBe('per_room');
  });

  it('discovers a student bed listing with bed identity and price', async () => {
    _propertyId = await createProperty('student');
    const roomId = await createRoom(_propertyId);
    const bedId = await createBed(_propertyId, roomId, { price: 8000 });
    await createListing(_propertyId, { bedId, rent: null });
    const body = await firstCard();
    const card = cardForProperty(body, _propertyId);
    expect(card.listingScope).toBe('bed');
    expect(card.bedLabel).toBe('B1');
    expect(Number(card.bedPrice)).toBe(8000);
  });
});

describe('pricing resolution', () => {
  it('resolves unit-specific structured pricing over property pricing', async () => {
    _propertyId = await createProperty();
    const unitId = await createUnit(_propertyId);
    const invId = await createInventoryUnit(_propertyId, unitId, 'residential', 'Apt 1A');
    await addPricing('property', null, 99000);
    await addPricing('inventory_unit', invId, 30000);
    await createListing(_propertyId, { unitId, rent: null });
    const body = await firstCard();
    const card = cardForProperty(body, _propertyId);
    expect(card.pricing).not.toBeNull();
    expect(card.pricing).not.toBeUndefined();
    expect(Number(card.pricing?.amount)).toBe(30000);
  });

  it('falls back to legacy rent when no structured pricing exists', async () => {
    _propertyId = await createProperty();
    await createListing(_propertyId, { rent: 45000 });
    const body = await firstCard();
    const card = cardForProperty(body, _propertyId);
    expect(card.pricing).toBeNull();
    expect(Number(card.rentAmount)).toBe(45000);
  });
});

describe('filters, map, publication, integrity', () => {
  it('filters by scope and inventory category', async () => {
    const scopeBaseline = (await firstCard({ scope: 'unit' })).total as number;
    const categoryBaseline = (await firstCard({ inventoryCategory: 'commercial' })).total as number;
    const missBaseline = (await firstCard({ inventoryCategory: 'residential' })).total as number;
    _propertyId = await createProperty('residential', { mixed: true });
    const unitId = await createUnit(_propertyId);
    await createInventoryUnit(_propertyId, unitId, 'commercial', 'Shop 1');
    await createListing(_propertyId, { unitId });
    const byScope = await firstCard({ scope: 'unit' });
    expect(byScope.total).toBe(scopeBaseline + 1);
    expect(byScope.items.some((item: { propertyId: string }) => item.propertyId === _propertyId)).toBe(true);
    const byCat = await firstCard({ inventoryCategory: 'commercial' });
    expect(byCat.total).toBe(categoryBaseline + 1);
    expect(byCat.items.some((item: { propertyId: string }) => item.propertyId === _propertyId)).toBe(true);
    const miss = await firstCard({ inventoryCategory: 'residential' });
    expect(miss.total).toBe(missBaseline);
    expect(miss.items.some((item: { propertyId: string }) => item.propertyId === _propertyId)).toBe(false);
  });

  it('keeps map results consistent with scope/category and coordinates', async () => {
    const query = { north: 0, south: -5, east: 40, west: 30, inventoryCategory: 'commercial' };
    const baseline = (await request(app).get(MAP).query(query).set(auth(seekerToken))).body.count as number;
    _propertyId = await createProperty('residential', { mixed: true, lat: -1.29 });
    const unitId = await createUnit(_propertyId);
    await createInventoryUnit(_propertyId, unitId, 'commercial', 'Shop 1');
    await createListing(_propertyId, { unitId });
    const res = await request(app).get(MAP).query(query).set(auth(seekerToken));
    expect(res.body.count).toBe(baseline + 1);
    const card = cardForProperty(res.body, _propertyId);
    expect(card.listingScope).toBe('unit');
    expect(card.effectiveCategory).toBe('commercial');
  });

  it('excludes unpublished listings and unpublished siblings', async () => {
    const baseline = (await firstCard()).total as number;
    _propertyId = await createProperty();
    const unitA = await createUnit(_propertyId);
    const unitB = await createUnit(_propertyId);
    await createInventoryUnit(_propertyId, unitA, 'residential', 'Apt A');
    await createInventoryUnit(_propertyId, unitB, 'residential', 'Apt B');
    await createListing(_propertyId, { unitId: unitA, status: 'published' });
    await createListing(_propertyId, { unitId: unitB, status: 'draft' });
    const body = await firstCard();
    expect(body.total).toBe(baseline + 1);
    const card = cardForProperty(body, _propertyId);
    expect(card.inventoryLabel).toBe('Apt A');
  });

  it('rejects a cross-property room reference', async () => {
    const p1 = await createProperty();
    const p2 = await createProperty();
    const room2 = await createRoom(p2);
    await expect(createListing(p1, { roomId: room2 })).rejects.toThrow();
  });

  it('does not expose private landlord/tenant fields on public cards', async () => {
    _propertyId = await createProperty();
    await createListing(_propertyId);
    const body = await firstCard();
    const keys = Object.keys(cardForProperty(body, _propertyId));
    expect(keys).not.toContain('landlordUserId');
    expect(keys).not.toContain('tenantId');
    expect(keys).not.toContain('applicantEmail');
  });

  it('paginates with accurate totals across scopes', async () => {
    const query = { scope: 'unit', limit: 2, offset: 0 };
    const baseline = (await firstCard(query)).total as number;
    _propertyId = await createProperty();
    for (let i = 0; i < 3; i++) {
      const unitId = await createUnit(_propertyId);
      await createInventoryUnit(_propertyId, unitId, 'residential', `Apt ${i}`);
      await createListing(_propertyId, { unitId });
    }
    const body = await firstCard(query);
    expect(body.total).toBe(baseline + 3);
    expect(body.items.length).toBe(2);
    expect(body.items.every((item: { propertyId: string }) => item.propertyId === _propertyId)).toBe(true);
  });
});