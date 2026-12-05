// Task 16.7 — end-to-end intended-audience: property create/update persistence
// and validation, category/intent compatibility, legacy NULL-category behavior,
// house-seeker search + map filtering, search/map parity, published-only and
// authorization/IDOR protections.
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
let otherToken: string;
let seekerToken: string;
let caretakerToken: string;
let caretakerId: string;
let seq = 0;
const propertyIds: string[] = [];

async function registerAndLogin(role: string): Promise<{ id: string; token: string }> {
  const email = `t167_${role}_${Date.now()}_${Math.floor(Math.random() * 1e6)}@example.com`;
  const reg = await request(app).post('/api/auth/register/email').send({
    firstName: 'T', lastName: role, email, password: 'password123', role, termsAccepted: true,
  });
  expect(reg.status).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at = NOW() WHERE identifier = $1 AND provider = 'email'`, [email]);
  await pool.query(`UPDATE users SET email_verified = TRUE, account_status = 'active', mfa_enrollment_required = FALSE WHERE email = $1`, [email]);
  const user = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  const userId = user.rows[0].id as string;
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

async function createPropertyWithListing(opts: {
  audience: string;
  category?: string;
  typeKey?: string;
  intent?: string;
  status?: string;
  lat?: number;
  lng?: number;
}): Promise<string> {
  seq += 1;
  const prop = await pool.query(
    `INSERT INTO properties (organisation_id, title, description, property_type, status, address, city, county, country, total_units, latitude, longitude, listing_intent, market_category, property_type_key, intended_audience, created_by, published_at)
     VALUES (NULL, $1, 'd', 'apartment', 'published', 'addr', 'Nairobi', 'Nairobi', 'KE', 1, $2, $3, $4, $5, $6, $7, $8, ${opts.status === 'draft' ? 'NULL' : 'NOW()'})
     RETURNING id`,
    [
      `P${seq}`, opts.lat ?? -1.29, opts.lng ?? 36.82, opts.intent ?? 'rent',
      opts.category ?? 'residential', opts.typeKey ?? 'one_bedroom_apartment',
      opts.audience, ownerId,
    ],
  );
  const propertyId = prop.rows[0].id as string;
  propertyIds.push(propertyId);
  await pool.query(
    `INSERT INTO property_ownerships (property_id, owner_type, user_id, ownership_share, status, created_by)
     VALUES ($1, 'individual', $2, 100.00, 'active', $2)`,
    [propertyId, ownerId],
  );
  const unit = await pool.query(
    `INSERT INTO units (property_id, unit_number, unit_type, bedrooms, bathrooms, rent_amount, deposit_amount, status, created_by)
     VALUES ($1, 'U', 'one_bedroom', 1, 1, 45000, 0, 'vacant', $2) RETURNING id`,
    [propertyId, ownerId],
  );
  await pool.query(
    `INSERT INTO property_listings (property_id, unit_id, title, description, status, rent_amount, deposit_amount, furnished, images, published_at, created_by)
     VALUES ($1, $2, 'L', 'd', $3, 45000, 0, false, '[]'::jsonb, ${opts.status === 'draft' ? 'NULL' : 'NOW()'}, $4)`,
    [propertyId, unit.rows[0].id as string, opts.status ?? 'published', ownerId],
  );
  return propertyId;
}

beforeAll(async () => {
  const owner = await registerAndLogin('landlord');
  ownerToken = owner.token;
  ownerId = owner.id;
  const other = await registerAndLogin('landlord');
  otherToken = other.token;
  const seeker = await registerAndLogin('house_seeker');
  seekerToken = seeker.token;
  const caretaker = await registerAndLogin('caretaker');
  caretakerToken = caretaker.token;
  caretakerId = caretaker.id;
});

afterAll(async () => {
  await pool.query('DELETE FROM property_listings WHERE property_id = ANY($1)', [propertyIds]);
  await pool.query('DELETE FROM units WHERE property_id = ANY($1)', [propertyIds]);
  await pool.query('DELETE FROM property_assignments WHERE property_id = ANY($1)', [propertyIds]);
  await pool.query('DELETE FROM property_ownerships WHERE property_id = ANY($1)', [propertyIds]);
  await pool.query('DELETE FROM properties WHERE id = ANY($1)', [propertyIds]);
  await pool.query(`DELETE FROM user_roles WHERE role_id IN ('landlord', 'house_seeker', 'caretaker')`);
  await pool.query(`DELETE FROM users WHERE email LIKE 't167%@example.com'`);
});

describe('Property audience persistence + validation', () => {
  it('persists a valid audience on create', async () => {
    const res = await request(app).post('/api/v1/landlord/properties').set(auth(ownerToken)).send({
      title: 'Family home', propertyType: 'apartment', address: 'a', city: 'Nairobi', county: 'Nairobi', country: 'KE',
      listingIntent: 'rent', marketCategory: 'residential', propertyTypeKey: 'one_bedroom_apartment', intendedAudience: 'families',
    });
    expect(res.status).toBe(201);
    propertyIds.push(res.body.id as string);
    expect(res.body.intendedAudience).toBe('families');
    const row = await pool.query('SELECT intended_audience FROM properties WHERE id = $1', [res.body.id]);
    expect(row.rows[0].intended_audience).toBe('families');
  });

  it('preserves audience when an unrelated field is updated', async () => {
    const created = await request(app).post('/api/v1/landlord/properties').set(auth(ownerToken)).send({
      title: 'H', propertyType: 'apartment', address: 'a', city: 'Nairobi', county: 'Nairobi', country: 'KE',
      listingIntent: 'rent', marketCategory: 'residential', propertyTypeKey: 'one_bedroom_apartment', intendedAudience: 'professionals',
    });
    const id = created.body.id as string;
    propertyIds.push(id);
    const upd = await request(app).patch(`/api/v1/landlord/properties/${id}`).set(auth(ownerToken)).send({ title: 'Renamed' });
    expect(upd.status).toBe(200);
    expect(upd.body.intendedAudience).toBe('professionals');
  });

  it('rejects an unknown audience value', async () => {
    const res = await request(app).post('/api/v1/landlord/properties').set(auth(ownerToken)).send({
      title: 'X', propertyType: 'apartment', address: 'a', city: 'Nairobi', county: 'Nairobi', country: 'KE',
      listingIntent: 'rent', marketCategory: 'residential', propertyTypeKey: 'one_bedroom_apartment', intendedAudience: 'rockstars',
    });
    expect(res.status).toBe(400);
  });

  it('enforces category/intent compatibility', async () => {
    const bad = await request(app).post('/api/v1/landlord/properties').set(auth(ownerToken)).send({
      title: 'Y', propertyType: 'apartment', address: 'a', city: 'Nairobi', county: 'Nairobi', country: 'KE',
      listingIntent: 'rent', marketCategory: 'student', propertyTypeKey: 'student_hostel', intendedAudience: 'families',
    });
    expect(bad.status).toBe(400);
  });

  it('keeps a legacy unclassified property editable (NULL category)', async () => {
    const created = await request(app).post('/api/v1/landlord/properties').set(auth(ownerToken)).send({
      title: 'Legacy', propertyType: 'apartment', address: 'a', city: 'Nairobi', county: 'Nairobi', country: 'KE',
    });
    expect(created.status).toBe(201);
    const id = created.body.id as string;
    propertyIds.push(id);
    const upd = await request(app).patch(`/api/v1/landlord/properties/${id}`).set(auth(ownerToken)).send({ intendedAudience: 'families' });
    expect(upd.status).toBe(200);
    expect(upd.body.intendedAudience).toBe('families');
  });
});

describe('House-seeker audience discovery', () => {
  it('filters search by audience', async () => {
    await createPropertyWithListing({ audience: 'families' });
    await createPropertyWithListing({ audience: 'professionals' });
    const res = await request(app).get(SEARCH).query({ intendedAudience: 'families' }).set(auth(seekerToken));
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].intendedAudience).toBe('families');
  });

  it('filters map by the same audience semantics', async () => {
    await createPropertyWithListing({ audience: 'families', lat: -1.3 });
    await createPropertyWithListing({ audience: 'professionals', lat: -1.31 });
    const res = await request(app).get(MAP).query({
      north: -1.2, south: -1.4, east: 36.9, west: 36.7, intendedAudience: 'professionals',
    }).set(auth(seekerToken));
    expect(res.status).toBe(200);
    expect((res.body.items as unknown[]).length).toBeGreaterThan(0);
    for (const item of res.body.items as { intendedAudience: string }[]) {
      expect(item.intendedAudience).toBe('professionals');
    }
  });

  it('returns the same dataset for search and map', async () => {
    const a = await createPropertyWithListing({ audience: 'tourists', category: 'short_stay', typeKey: 'holiday_home', intent: 'short_stay', lat: -1.3 });
    await createPropertyWithListing({ audience: 'families', lat: -1.3 });
    const search = await request(app).get(SEARCH).query({ intendedAudience: 'tourists', marketCategory: 'short_stay' }).set(auth(seekerToken));
    const map = await request(app).get(MAP).query({
      north: -1.2, south: -1.4, east: 36.9, west: 36.7, intendedAudience: 'tourists', marketCategory: 'short_stay',
    }).set(auth(seekerToken));
    const searchIds = (search.body.items as { listingId: string }[]).map((i) => i.listingId).sort();
    const mapIds = (map.body.items as { listingId: string }[]).map((i) => i.listingId).sort();
    expect(searchIds).toEqual(mapIds);
    expect(searchIds).toHaveLength(1);
    expect(a).toBeTruthy();
  });

  it('excludes unpublished listings from audience search', async () => {
    await createPropertyWithListing({ audience: 'students', status: 'draft' });
    const res = await request(app).get(SEARCH).query({ intendedAudience: 'students' }).set(auth(seekerToken));
    expect(res.body.total).toBe(0);
  });
});

describe('Authorization', () => {
  it('forbids a caretaker from creating a listing', async () => {
    const prop = await createPropertyWithListing({ audience: 'families' });
    await pool.query(
      `INSERT INTO property_assignments (property_id, user_id, assignment_type, status, assigned_by)
       VALUES ($1, $2, 'caretaker', 'active', $3)`,
      [prop, caretakerId, ownerId],
    );
    const res = await request(app).post('/api/v1/landlord/listings').set(auth(caretakerToken)).send({ propertyId: prop, title: 'z', rentAmount: 1 });
    expect(res.status).toBe(403);
  });

  it('denies a non-owner landlord creating a listing (IDOR)', async () => {
    const prop = await createPropertyWithListing({ audience: 'families' });
    const res = await request(app).post('/api/v1/landlord/listings').set(auth(otherToken)).send({ propertyId: prop, title: 'z', rentAmount: 1 });
    expect(res.status).toBe(403);
  });
});