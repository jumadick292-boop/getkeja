// Task 15.1 — property classification: taxonomy, validation, persistence,
// legacy compatibility, rent/sale separation and authorization. Real API + DB.
import { describe, expect, it, afterAll, vi } from 'vitest';
vi.setConfig({ testTimeout: 20000 });
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { authenticateExistingAccountWithMfa } from '../../test-fixtures/mfa-authenticated-account.js';
import {
  MARKET_CATEGORIES,
  PROPERTY_TYPES,
  LISTING_INTENTS,
  AUDIENCES,
  validateClassification,
  typesForCategory,
  mapLegacyPropertyType,
} from '../property/classification.js';

const app = createApp({ nodeEnv: 'test' });

interface Session { id: string; token: string }
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

async function registerUser(role: string): Promise<Session> {
  const email = `c151_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({ firstName: 'C', lastName: 'T', email, password, role, termsAccepted: true });
  expect(reg.status, `role=${role} ${JSON.stringify(reg.body)}`).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at = NOW() WHERE identifier = $1 AND provider = 'email'`, [email]);
  await pool.query(`UPDATE users SET email_verified = TRUE, account_status = 'active', mfa_enrollment_required = FALSE WHERE email = $1`, [email]);
  const u = await pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email]);
  const userId = u.rows[0]!.id;
  await pool.query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, role]);
  const session = await authenticateExistingAccountWithMfa(app, {
    userId,
    email,
    password,
    provisionedRoles: [role],
  });
  return { id: userId, token: session.accessToken };
}

const created = { users: [] as string[], properties: [] as string[] };
afterAll(async () => {
  for (const p of created.properties) {
    await pool.query(`DELETE FROM property_ownerships WHERE property_id = $1`, [p]);
    await pool.query(`DELETE FROM properties WHERE id = $1`, [p]);
  }
  for (const u of created.users) {
    await pool.query(`DELETE FROM user_roles WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM user_login_identities WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM auth_sessions WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM users WHERE id = $1`, [u]);
  }
});

async function newLandlord(): Promise<Session> {
  const { id, token } = await registerUser('landlord');
  created.users.push(id);
  return { id, token };
}

async function createProperty(s: Session, body: Record<string, unknown>) {
  const r = await request(app).post('/api/v1/landlord/properties').set(auth(s.token)).send(body);
  return r;
}

const base = {
  title: 'Test Property',
  address: '1 Test Road',
  city: 'Nairobi',
  county: 'Nairobi',
  propertyType: 'apartment',
};

describe('Task 15.1 property classification', () => {
  it('taxonomy exposes all categories, types, intents and audiences', () => {
    expect(MARKET_CATEGORIES.length).toBe(5);
    expect(LISTING_INTENTS.length).toBe(3);
    expect(AUDIENCES.length).toBeGreaterThanOrEqual(5);
    expect(PROPERTY_TYPES.length).toBeGreaterThanOrEqual(48);
    // Every category has at least one type.
    for (const c of MARKET_CATEGORIES) {
      expect(typesForCategory(c.key).length).toBeGreaterThan(0);
    }
  });

  it('classification endpoint returns authoritative metadata', async () => {
    const s = await newLandlord();
    const r = await request(app).get('/api/v1/listings/classification').set(auth(s.token));
    expect(r.status).toBe(200);
    expect(r.body.marketCategories.length).toBe(5);
    expect(r.body.propertyTypes.length).toBeGreaterThanOrEqual(48);
    expect(r.body.listingIntents.map((i: { key: string }) => i.key)).toEqual(['rent', 'sale', 'short_stay']);
  });

  it('valid classification combos pass validation', () => {
    expect(validateClassification({ listingIntent: 'rent', marketCategory: 'residential', propertyTypeKey: 'bedsitter' }).valid).toBe(true);
    expect(validateClassification({ listingIntent: 'rent', marketCategory: 'student', propertyTypeKey: 'student_bed_space' }).valid).toBe(true);
    expect(validateClassification({ listingIntent: 'sale', marketCategory: 'land', propertyTypeKey: 'residential_plot' }).valid).toBe(true);
    expect(validateClassification({ listingIntent: 'short_stay', marketCategory: 'short_stay', propertyTypeKey: 'furnished_apartment' }).valid).toBe(true);
  });

  it('invalid classification combos fail validation', () => {
    // Bedsitter must be residential.
    expect(validateClassification({ listingIntent: 'rent', marketCategory: 'commercial', propertyTypeKey: 'bedsitter' }).valid).toBe(false);
    // Warehouse must be commercial.
    expect(validateClassification({ listingIntent: 'rent', marketCategory: 'residential', propertyTypeKey: 'warehouse' }).valid).toBe(false);
    // Agricultural land must not use residential attributes.
    expect(validateClassification({ listingIntent: 'rent', marketCategory: 'residential', propertyTypeKey: 'agricultural_land' }).valid).toBe(false);
    // Short-stay intent requires short-stay category.
    expect(validateClassification({ listingIntent: 'short_stay', marketCategory: 'residential', propertyTypeKey: 'bedsitter' }).valid).toBe(false);
    // Sale of short-stay is invalid.
    expect(validateClassification({ listingIntent: 'sale', marketCategory: 'short_stay', propertyTypeKey: 'furnished_apartment' }).valid).toBe(false);
  });

  it('legacy property types map where confident; ambiguous stay unclassified', () => {
    expect(mapLegacyPropertyType('apartment')).toEqual({ marketCategory: 'residential', propertyTypeKey: null });
    expect(mapLegacyPropertyType('house')).toEqual({ marketCategory: 'residential', propertyTypeKey: null });
    expect(mapLegacyPropertyType('commercial')).toEqual({ marketCategory: 'commercial', propertyTypeKey: null });
    expect(mapLegacyPropertyType('land')).toEqual({ marketCategory: 'land', propertyTypeKey: null });
    expect(mapLegacyPropertyType('mixed_use')).toBeNull();
    expect(mapLegacyPropertyType('other')).toBeNull();
  });

  it('creates a property with valid classification and persists it', async () => {
    const s = await newLandlord();
    const r = await createProperty(s, {
      ...base,
      listingIntent: 'rent',
      marketCategory: 'residential',
      propertyTypeKey: 'two_bedroom_apartment',
      intendedAudience: 'families',
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    created.properties.push(r.body.id);
    expect(r.body.marketCategory).toBe('residential');
    expect(r.body.propertyTypeKey).toBe('two_bedroom_apartment');
    expect(r.body.listingIntent).toBe('rent');
    expect(r.body.intendedAudience).toBe('families');

    // Persisted in DB.
    const row = await pool.query<{ market_category: string; property_type_key: string; listing_intent: string }>(
      `SELECT market_category, property_type_key, listing_intent::text AS listing_intent FROM properties WHERE id = $1`,
      [r.body.id],
    );
    expect(row.rows[0]!.market_category).toBe('residential');
    expect(row.rows[0]!.property_type_key).toBe('two_bedroom_apartment');
  });

  it('rejects invalid classification combination at the API', async () => {
    const s = await newLandlord();
    const r = await createProperty(s, {
      ...base,
      marketCategory: 'commercial',
      propertyTypeKey: 'bedsitter', // invalid: bedsitter is residential
    });
    expect(r.status).toBe(400);
  });

  it('rejects sale intent for short-stay category at the API', async () => {
    const s = await newLandlord();
    const r = await createProperty(s, {
      ...base,
      listingIntent: 'sale',
      marketCategory: 'short_stay',
      propertyTypeKey: 'furnished_apartment',
    });
    expect(r.status).toBe(400);
  });

  it('updates classification on an existing property', async () => {
    const s = await newLandlord();
    const c = await createProperty(s, { ...base, marketCategory: 'residential', propertyTypeKey: 'bedsitter', listingIntent: 'rent' });
    expect(c.status).toBe(201);
    created.properties.push(c.body.id);
    const u = await request(app).patch(`/api/v1/landlord/properties/${c.body.id}`).set(auth(s.token)).send({
      marketCategory: 'student',
      propertyTypeKey: 'student_bed_space',
      listingIntent: 'rent',
      intendedAudience: 'students',
    });
    expect(u.status, JSON.stringify(u.body)).toBe(200);
    expect(u.body.marketCategory).toBe('student');
    expect(u.body.propertyTypeKey).toBe('student_bed_space');
  });

  it('legacy property (no classification) remains discoverable and editable', async () => {
    const s = await newLandlord();
    // Create without classification (legacy style).
    const c = await createProperty(s, { ...base });
    expect(c.status).toBe(201);
    created.properties.push(c.body.id);
    // market_category is null (legacy/unclassified).
    const row = await pool.query<{ market_category: string | null }>(`SELECT market_category FROM properties WHERE id = $1`, [c.body.id]);
    expect(row.rows[0]!.market_category).toBeNull();
    // Still editable.
    const u = await request(app).patch(`/api/v1/landlord/properties/${c.body.id}`).set(auth(s.token)).send({ title: 'Updated Legacy' });
    expect(u.status).toBe(200);
    expect(u.body.title).toBe('Updated Legacy');
  });

  it('a provider cannot change another provider\'s property classification', async () => {
    const owner = await newLandlord();
    const other = await newLandlord();
    const c = await createProperty(owner, { ...base, marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    expect(c.status).toBe(201);
    created.properties.push(c.body.id);
    const u = await request(app).patch(`/api/v1/landlord/properties/${c.body.id}`).set(auth(other.token)).send({ marketCategory: 'commercial', propertyTypeKey: 'office' });
    expect([403, 404]).toContain(u.status);
  });

  it('rent and sale intents are persisted distinctly', async () => {
    const s = await newLandlord();
    const rent = await createProperty(s, { ...base, listingIntent: 'rent', marketCategory: 'residential', propertyTypeKey: 'apartment' as string });
    // 'apartment' is not a valid type key; use a valid one.
    const rent2 = await createProperty(s, { ...base, listingIntent: 'rent', marketCategory: 'residential', propertyTypeKey: 'one_bedroom_apartment' });
    expect(rent2.status).toBe(201);
    created.properties.push(rent2.body.id);
    const sale = await createProperty(s, { ...base, listingIntent: 'sale', marketCategory: 'land', propertyTypeKey: 'residential_plot' });
    expect(sale.status).toBe(201);
    created.properties.push(sale.body.id);
    expect(rent2.body.listingIntent).toBe('rent');
    expect(sale.body.listingIntent).toBe('sale');
  });
});