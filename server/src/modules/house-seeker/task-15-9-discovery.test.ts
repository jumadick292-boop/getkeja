import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { authenticateExistingAccountWithMfa } from '../../test-fixtures/mfa-authenticated-account.js';
import { mapLegacyPropertyType, validateClassification } from '../property/classification.js';

// Task 15.9 — unified discovery, structured pricing on cards, legacy safety,
// category/intent filters, inventory-aware pricing, map published-only,
// saved-search dedup, provider authorization and archival integrity.

const app = createApp({ nodeEnv: 'test' });
const SEARCH = '/api/v1/house-seeker/listings';

let ownerToken: string;
let ownerUserId: string;
let otherToken: string;
let otherUserId: string;
let seekerToken: string;
let seekerUserId: string;
let propertyId: string;
let unitId: string;
let listingId: string;
const createdUserIds: string[] = [];
const createdPropertyIds: string[] = [];

async function registerAndLogin(role: string): Promise<{ id: string; token: string }> {
  const email = `t159${Date.now()}${Math.floor(Math.random() * 1000000)}@example.com`;
  const reg = await request(app).post('/api/auth/register/email').send({
    firstName: 'T',
    lastName: role,
    email,
    password: 'password123',
    role,
    termsAccepted: true,
  });
  expect(reg.status).toBe(201);
  await pool.query(
    `UPDATE user_login_identities SET verified_at = NOW() WHERE identifier = $1 AND provider = 'email'`,
    [email],
  );
  await pool.query(
    `UPDATE users SET email_verified = TRUE, account_status = 'active', mfa_enrollment_required = FALSE WHERE email = $1`,
    [email],
  );
  const user = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  const userId = user.rows[0].id as string;
  createdUserIds.push(userId);
  await pool.query(
    `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [userId, role],
  );
  const session = await authenticateExistingAccountWithMfa(app, {
    userId,
    email,
    password: 'password123',
    provisionedRoles: [role],
  });
  return { id: userId, token: session.accessToken };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function createProperty(opts: { intent?: string; category?: string; typeKey?: string; audience?: string } = {}) {
  const prop = await pool.query(
    `INSERT INTO properties (organisation_id, title, description, property_type, status, address, city, county, country, total_units, latitude, longitude, listing_intent, market_category, property_type_key, intended_audience, created_by, published_at)
     VALUES (NULL, 'Discovery Tower', 'Desc', 'apartment', 'published', '1 Discovery Way', 'Nairobi', 'Nairobi', 'KE', 1, -1.2921, 36.8219,
       $1, $2, $3, $4, $5, NOW())
     RETURNING id`,
    [opts.intent ?? 'rent', opts.category ?? 'residential', opts.typeKey ?? 'one_bedroom_apartment', opts.audience ?? 'general', ownerUserId],
  );
  propertyId = prop.rows[0].id as string;
  createdPropertyIds.push(propertyId);
  await pool.query(
    `INSERT INTO property_ownerships (property_id, owner_type, user_id, ownership_share, status, created_by)
     VALUES ($1, 'individual', $2, 100.00, 'active', $2)`,
    [propertyId, ownerUserId],
  );
  const unit = await pool.query(
    `INSERT INTO units (property_id, unit_number, unit_type, bedrooms, bathrooms, rent_amount, deposit_amount, status, created_by)
     VALUES ($1, 'D-1', 'one_bedroom', 1, 1, 45000, 90000, 'vacant', $2)
     RETURNING id`,
    [propertyId, ownerUserId],
  );
  unitId = unit.rows[0].id as string;
}

async function createListing(
  opts: { status?: string; rent?: number | null; unitRent?: number | null } = {},
): Promise<string> {
  if (typeof opts.unitRent === 'number') {
    await pool.query(`UPDATE units SET rent_amount = $2 WHERE id = $1`, [unitId, opts.unitRent]);
  }
  const listing = await pool.query(
    `INSERT INTO property_listings (property_id, unit_id, title, description, status, rent_amount, deposit_amount, available_from, furnished, images, published_at, created_by)
     VALUES ($1, $2, 'Discovery 1BR', 'Bright', $3, $4, 90000, '2026-12-01', TRUE, '[]'::jsonb, $5, $6)
     RETURNING id`,
    [propertyId, unitId, opts.status ?? 'published', opts.rent === undefined ? 45000 : opts.rent, (opts.status ?? 'published') === 'published' ? new Date() : null, ownerUserId],
  );
  listingId = listing.rows[0].id as string;
  return listingId;
}

async function addPropertyPricing(subjectType: string, subjectId: string | null, amount: number, basis = 'per_property', frequency = 'monthly') {
  await pool.query(
    `INSERT INTO property_pricing (property_id, subject_type, subject_id, listing_intent, amount, currency, price_basis, price_frequency, negotiable, status, created_by)
     VALUES ($1, $2, $3, 'rent', $4, 'KES', $5, $6, TRUE, 'active', $7)`,
    [propertyId, subjectType, subjectId, amount, basis, frequency, ownerUserId],
  );
}

async function cleanup() {
  const userIds = [...new Set(createdUserIds)];
  const propertyIds = [...new Set(createdPropertyIds)];
  if (userIds.length === 0 && propertyIds.length === 0) return;

  await pool.query(
    'DELETE FROM search_alert_deduplication WHERE user_id = ANY($1::uuid[])',
    [userIds],
  );
  await pool.query('DELETE FROM saved_searches WHERE user_id = ANY($1::uuid[])', [userIds]);
  await pool.query(
    `DELETE FROM notification_outbox
     WHERE recipient_user_ids && $1::uuid[] OR resource_id = ANY($2::uuid[])`,
    [userIds, propertyIds],
  );
  await pool.query('DELETE FROM notification_recipients WHERE user_id = ANY($1::uuid[])', [userIds]);
  await pool.query(
    'DELETE FROM notification_delivery_attempts WHERE recipient_id = ANY($1::uuid[])',
    [userIds],
  );
  await pool.query('DELETE FROM notifications WHERE user_id = ANY($1::uuid[])', [userIds]);
  await pool.query('DELETE FROM property_pricing WHERE property_id = ANY($1::uuid[])', [propertyIds]);
  await pool.query(
    'DELETE FROM property_inventory_units WHERE property_id = ANY($1::uuid[])',
    [propertyIds],
  );
  await pool.query('DELETE FROM property_listings WHERE property_id = ANY($1::uuid[])', [propertyIds]);
  await pool.query('DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])', [propertyIds]);
  await pool.query('DELETE FROM units WHERE property_id = ANY($1::uuid[])', [propertyIds]);
  await pool.query('DELETE FROM properties WHERE id = ANY($1::uuid[])', [propertyIds]);
  await pool.query('DELETE FROM role_assignments WHERE user_id = ANY($1::uuid[])', [userIds]);
  await pool.query('DELETE FROM user_roles WHERE user_id = ANY($1::uuid[])', [userIds]);
  await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]);
  createdUserIds.length = 0;
  createdPropertyIds.length = 0;
}

beforeEach(async () => {
  await cleanup();
  const owner = await registerAndLogin('landlord');
  ownerUserId = owner.id;
  ownerToken = owner.token;
  const other = await registerAndLogin('landlord');
  otherUserId = other.id;
  otherToken = other.token;
  const seeker = await registerAndLogin('house_seeker');
  seekerUserId = seeker.id;
  seekerToken = seeker.token;
  await createProperty();
});

afterEach(async () => {
  await cleanup();
});

describe('Published-only, category and intent discovery', () => {
  it('returns only published listings', async () => {
    const publishedListingId = await createListing({ status: 'published' });
    const draftListingId = await createListing({ status: 'draft', rent: 50000 });
    const res = await request(app).get(SEARCH).set(auth(seekerToken));
    expect(res.status).toBe(200);
    expect(res.body.items.every((i: { listingStatus?: string }) => i.listingStatus !== 'draft')).toBe(true);
    const resultListingIds = res.body.items.map((item: { listingId: string }) => item.listingId);
    expect(resultListingIds).toContain(publishedListingId);
    expect(resultListingIds).not.toContain(draftListingId);
  });

  it('filters by market category', async () => {
    const residentialListingId = await createListing();
    const res = await request(app).get(SEARCH).query({ marketCategory: 'commercial' }).set(auth(seekerToken));
    expect(res.body.items.every((item: { marketCategory: string }) => item.marketCategory === 'commercial')).toBe(true);
    expect(res.body.items.map((item: { listingId: string }) => item.listingId)).not.toContain(residentialListingId);
    const res2 = await request(app).get(SEARCH).query({ marketCategory: 'residential' }).set(auth(seekerToken));
    expect(res2.body.items.every((item: { marketCategory: string }) => item.marketCategory === 'residential')).toBe(true);
    expect(res2.body.items.map((item: { listingId: string }) => item.listingId)).toContain(residentialListingId);
  });

  it('separates rent from sale by intent', async () => {
    await createProperty({ intent: 'sale' });
    const saleListingId = await createListing();
    const rent = await request(app).get(SEARCH).query({ intent: 'rent' }).set(auth(seekerToken));
    expect(rent.body.items.every((item: { listingIntent: string }) => item.listingIntent === 'rent')).toBe(true);
    expect(rent.body.items.map((item: { listingId: string }) => item.listingId)).not.toContain(saleListingId);
    const sale = await request(app).get(SEARCH).query({ intent: 'sale' }).set(auth(seekerToken));
    expect(sale.body.items.map((item: { listingId: string }) => item.listingId)).toContain(saleListingId);
    expect(sale.body.items.find((item: { listingId: string }) => item.listingId === saleListingId)).toMatchObject({
      listingIntent: 'sale',
    });
  });

  it('paginates and combines filters', async () => {
    await createListing();
    const res = await request(app).get(SEARCH).query({ marketCategory: 'residential', intent: 'rent', limit: 1, offset: 0 }).set(auth(seekerToken));
    expect(res.body.limit).toBe(1);
    expect(res.body.items.length).toBe(1);
  });
});

describe('Structured pricing on discovery cards (Phase C)', () => {
  it('returns structured property-level pricing on the card', async () => {
    await createListing({ rent: null });
    await addPropertyPricing('property', null, 15000, 'per_property', 'monthly');
    const res = await request(app).get(SEARCH).set(auth(seekerToken));
    const item = res.body.items[0];
    expect(item.pricing).toBeTruthy();
    expect(Number(item.pricing.amount)).toBe(15000);
    expect(item.pricing.priceBasis).toBe('per_property');
    expect(item.pricing.priceFrequency).toBe('monthly');
  });

  it('resolves unit-specific structured pricing for an inventory unit', async () => {
    await createListing({ rent: null });
    const inv = await pool.query(
      `INSERT INTO property_inventory_units (property_id, category, label, rms_unit_id, status, created_by)
       VALUES ($1, 'residential', 'D-1', $2, 'active', $3) RETURNING id`,
      [propertyId, unitId, ownerUserId],
    );
    await addPropertyPricing('property', null, 99000, 'per_property', 'monthly');
    await addPropertyPricing('inventory_unit', inv.rows[0].id, 8000, 'per_bed', 'semester');
    const res = await request(app).get(SEARCH).set(auth(seekerToken));
    const item = res.body.items[0];
    expect(Number(item.pricing.amount)).toBe(8000);
    expect(item.pricing.priceBasis).toBe('per_bed');
    expect(item.pricing.priceFrequency).toBe('semester');
  });

  it('falls back to legacy rent when no structured pricing exists', async () => {
    await createListing({ rent: 45000 });
    const res = await request(app).get(SEARCH).set(auth(seekerToken));
    const item = res.body.items[0];
    expect(item.pricing).toBeNull();
    expect(Number(item.rentAmount)).toBe(45000);
  });

  it('does not fabricate structured pricing when none is configured', async () => {
    await createListing({ rent: null });
    const res = await request(app).get(SEARCH).set(auth(seekerToken));
    const item = res.body.items[0];
    expect(item.pricing).toBeNull();
    // Legacy fallback to the unit rent is used, never an invented structured price.
    expect(Number(item.rentAmount)).toBe(45000);
  });
});

describe('Legacy classification safety (Phase E)', () => {
  it('does not infer bedrooms for a legacy apartment', () => {
    expect(mapLegacyPropertyType('apartment')).toEqual({ marketCategory: 'residential', propertyTypeKey: null });
  });

  it('does not infer land use for a legacy land record', () => {
    expect(mapLegacyPropertyType('land')).toEqual({ marketCategory: 'land', propertyTypeKey: null });
  });

  it('keeps ambiguous legacy types unclassified', () => {
    expect(mapLegacyPropertyType('mixed_use')).toBeNull();
    expect(mapLegacyPropertyType('unknown')).toBeNull();
  });

  it('accepts family and tourist audiences for valid categories', () => {
    expect(validateClassification({ listingIntent: 'rent', marketCategory: 'residential', propertyTypeKey: 'one_bedroom_apartment', intendedAudience: 'families' }).valid).toBe(true);
    expect(validateClassification({ listingIntent: 'short_stay', marketCategory: 'short_stay', propertyTypeKey: 'holiday_home', intendedAudience: 'tourists' }).valid).toBe(true);
  });
});

describe('Map, saved-search dedup, provider authorization, archival', () => {
  it('map results exclude unpublished listings', async () => {
    const mapListingId = await createListing({ status: 'published' });
    const latitude = -1.05 + Math.random() * 0.1;
    const longitude = 36.0 + Math.random() * 0.1;
    await pool.query('UPDATE properties SET latitude = $2, longitude = $3 WHERE id = $1', [
      propertyId,
      latitude,
      longitude,
    ]);
    const bounds = {
      north: latitude + 0.0001,
      south: latitude - 0.0001,
      east: longitude + 0.0001,
      west: longitude - 0.0001,
    };
    const map = await request(app)
      .get('/api/v1/house-seeker/listings/map')
      .query(bounds)
      .set(auth(seekerToken));
    expect(map.status).toBe(200);
    expect(map.body.items.map((item: { listingId: string }) => item.listingId)).toContain(mapListingId);
    await pool.query(`UPDATE property_listings SET status = 'draft' WHERE id = $1`, [mapListingId]);
    const map2 = await request(app)
      .get('/api/v1/house-seeker/listings/map')
      .query(bounds)
      .set(auth(seekerToken));
    expect(map2.body.items.map((item: { listingId: string }) => item.listingId)).not.toContain(mapListingId);
  });

  it('deduplicates saved-search alerts per listing', async () => {
    await createListing();
    const saved = await pool.query(
      `INSERT INTO saved_searches (user_id, name, criteria, alerts_enabled) VALUES ($1, 'n', '{}'::jsonb, TRUE) RETURNING id`,
      [seekerUserId],
    );
    const searchId = saved.rows[0].id as string;
    await pool.query(
      `INSERT INTO search_alert_deduplication (user_id, saved_search_id, listing_id) VALUES ($1, $2, $3) ON CONFLICT (saved_search_id, listing_id) DO NOTHING`,
      [seekerUserId, searchId, listingId],
    );
    await pool.query(
      `INSERT INTO search_alert_deduplication (user_id, saved_search_id, listing_id) VALUES ($1, $2, $3) ON CONFLICT (saved_search_id, listing_id) DO NOTHING`,
      [seekerUserId, searchId, listingId],
    );
    const rows = await pool.query(`SELECT count(*)::int AS c FROM search_alert_deduplication WHERE saved_search_id = $1 AND listing_id = $2`, [searchId, listingId]);
    expect(rows.rows[0].c).toBe(1);
  });

  it('prevents a different owner from editing a listing (IDOR)', async () => {
    await createListing();
    const res = await request(app)
      .patch(`/api/v1/landlord/listings/${listingId}`)
      .set(auth(otherToken))
      .send({ title: 'Hijacked' });
    expect(res.status).toBe(403);
  });

  it('archiving a listing preserves historical applications', async () => {
    await createListing();
    const application = await pool.query(
      `INSERT INTO rental_applications (property_id, unit_id, user_id, applicant_name, applicant_email, applicant_phone, status, created_at, updated_at)
       VALUES ($1, $2, $3, 'A', 'a@example.com', '+254700000000', 'submitted', NOW(), NOW()) RETURNING id`,
      [propertyId, unitId, seekerUserId],
    );
    const archive = await request(app).post(`/api/v1/landlord/listings/${listingId}/archive`).set(auth(ownerToken)).send({});
    expect(archive.status).toBe(200);
    const still = await pool.query(`SELECT id FROM rental_applications WHERE id = $1`, [application.rows[0].id]);
    expect(still.rows.length).toBe(1);
    const listing = await pool.query(`SELECT status FROM property_listings WHERE id = $1`, [listingId]);
    expect(listing.rows[0].status).toBe('archived');
  });
});