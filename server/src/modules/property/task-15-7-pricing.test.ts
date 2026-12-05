// Task 15.7 — advertised property pricing: taxonomy + validation,
// category-aware rules, inventory-scoped pricing, charges/utilities, sale vs
// rent, legacy compatibility, ownership/authz, public response correctness, and
// RMS/financial preservation. Real API + DB.
import { describe, expect, it, afterAll, vi } from 'vitest';
vi.setConfig({ testTimeout: 20000 });
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { authenticateExistingAccountWithMfa } from '../../test-fixtures/mfa-authenticated-account.js';
import {
  PRICE_BASES,
  PRICE_FREQUENCIES,
  CHARGE_TYPES,
  UTILITY_KEYS,
  allowedFrequenciesFor,
  allowedBasesFor,
  validatePropertyPricing,
  type PropertyPricingInput,
} from './pricing.js';
import { PROPERTY_TYPES } from './classification.js';

const app = createApp({ nodeEnv: 'test' });

interface Session { id: string; token: string }
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

async function registerUser(role: string): Promise<Session> {
  const email = `s157_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({ firstName: 'S', lastName: 'T', email, password, role, termsAccepted: true });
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

const created = { users: [] as string[], properties: [] as string[], listings: [] as string[] };
afterAll(async () => {
  for (const l of created.listings) {
    await pool.query(`DELETE FROM listing_status_history WHERE listing_id = $1`, [l]);
    await pool.query(`DELETE FROM property_listings WHERE id = $1`, [l]);
  }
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
  const res = await request(app).post('/api/v1/landlord/properties').set(auth(s.token)).send(body);
  if (res.body?.id) created.properties.push(res.body.id);
  return res;
}

const base = { title: 'Pricing Test', address: '1 Pricing Ave', city: 'Nairobi', county: 'Nairobi', propertyType: 'apartment' };

describe('Task 15.7 pricing taxonomy', () => {
  it('exposes bases, frequencies, charge types and utilities', () => {
    expect(PRICE_BASES.map((b) => b.key)).toEqual(expect.arrayContaining(['per_property', 'per_unit', 'per_room', 'per_bed', 'per_person', 'per_sqm', 'per_acre', 'per_hectare']));
    expect(PRICE_FREQUENCIES.map((f) => f.key)).toEqual(expect.arrayContaining(['daily', 'nightly', 'weekly', 'monthly', 'quarterly', 'half_yearly', 'annually', 'semester', 'academic_term', 'one_time', 'sale']));
    expect(CHARGE_TYPES.map((c) => c.key)).toEqual(expect.arrayContaining(['security_deposit', 'service_charge', 'cleaning_fee', 'parking']));
    expect(UTILITY_KEYS.map((u) => u.key)).toEqual(expect.arrayContaining(['electricity', 'water', 'internet']));
  });

  it('category-aware frequencies and bases', () => {
    expect(allowedFrequenciesFor('residential', 'rent')).toContain('monthly');
    expect(allowedFrequenciesFor('residential', 'rent')).not.toContain('nightly');
    expect(allowedFrequenciesFor('short_stay', 'rent')).toContain('nightly');
    expect(allowedFrequenciesFor('student', 'rent')).toContain('semester');
    expect(allowedBasesFor('student', 'rent')).toContain('per_bed');
    expect(allowedFrequenciesFor('residential', 'sale')).toEqual(['sale', 'one_time']);
    expect(allowedBasesFor('land', 'sale')).toContain('per_acre');
  });

  it('validatePropertyPricing accepts valid and rejects invalid', () => {
    const ok: PropertyPricingInput = { subjectType: 'property', listingIntent: 'rent', amount: 15000, priceBasis: 'per_property', priceFrequency: 'monthly' };
    expect(validatePropertyPricing(ok, 'residential').valid).toBe(true);
    const neg = validatePropertyPricing({ ...ok, amount: -1 }, 'residential');
    expect(neg.valid).toBe(false);
    const saleAsRent = validatePropertyPricing({ ...ok, priceFrequency: 'sale' }, 'residential');
    expect(saleAsRent.valid).toBe(false);
    const wrongFreq = validatePropertyPricing({ ...ok, priceFrequency: 'nightly' }, 'residential');
    expect(wrongFreq.valid).toBe(false);
    const badCharge = validatePropertyPricing({ ...ok, charges: [{ type: 'security_deposit', amount: -5, mandatory: true, includedInPrice: false }] }, 'residential');
    expect(badCharge.valid).toBe(false);
  });
});

describe('Task 15.7 schema + migration', () => {
  it('has the property_pricing table with the expected columns', async () => {
    const cols = await pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'property_pricing'`,
    );
    const names = cols.rows.map((r) => r.column_name);
    expect(names).toEqual(expect.arrayContaining(['subject_type', 'subject_id', 'listing_intent', 'amount', 'currency', 'price_basis', 'price_frequency', 'charges', 'utilities']));
  });
});

describe('Task 15.7 create + read pricing', () => {
  it('creates a residential whole-property monthly price', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, listingIntent: 'rent', marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    expect(p.status).toBe(201);
    const res = await request(app).post('/api/v1/landlord/pricing').set(auth(s.token)).send({
      propertyId: p.body.id, subjectType: 'property', listingIntent: 'rent', amount: 15000, currency: 'KES', priceBasis: 'per_property', priceFrequency: 'monthly',
      charges: [{ type: 'security_deposit', amount: 15000, currency: 'KES', mandatory: true, includedInPrice: false }],
      utilities: { electricity: { arrangement: 'metered' }, water: { arrangement: 'included' } },
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(Number(res.body.amount)).toBe(15000);
    expect(res.body.priceFrequency).toBe('monthly');
    expect(Array.isArray(res.body.charges)).toBe(true);
    expect(res.body.utilities.electricity.arrangement).toBe('metered');

    const list = await request(app).get(`/api/v1/landlord/properties/${p.body.id}/pricing`).set(auth(s.token));
    expect(list.status).toBe(200);
    expect(list.body.length).toBe(1);
  });

  it('rejects a negative amount and an inapplicable frequency', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    const neg = await request(app).post('/api/v1/landlord/pricing').set(auth(s.token)).send({
      propertyId: p.body.id, subjectType: 'property', listingIntent: 'rent', amount: -1, priceBasis: 'per_property', priceFrequency: 'monthly',
    });
    expect(neg.status).toBe(400);
    const badFreq = await request(app).post('/api/v1/landlord/pricing').set(auth(s.token)).send({
      propertyId: p.body.id, subjectType: 'property', listingIntent: 'rent', amount: 15000, priceBasis: 'per_property', priceFrequency: 'nightly',
    });
    expect(badFreq.status).toBe(400);
  });

  it('rejects a sale price expressed as monthly rent', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, listingIntent: 'sale', marketCategory: 'residential', propertyTypeKey: 'apartment' });
    const res = await request(app).post('/api/v1/landlord/pricing').set(auth(s.token)).send({
      propertyId: p.body.id, subjectType: 'property', listingIntent: 'rent', amount: 12000000, priceBasis: 'per_property', priceFrequency: 'sale',
    });
    expect(res.status).toBe(400);
  });

  it('prevents a duplicate active price for the same subject + intent (409)', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    const first = await request(app).post('/api/v1/landlord/pricing').set(auth(s.token)).send({
      propertyId: p.body.id, subjectType: 'property', listingIntent: 'rent', amount: 15000, priceBasis: 'per_property', priceFrequency: 'monthly',
    });
    expect(first.status).toBe(201);
    const dup = await request(app).post('/api/v1/landlord/pricing').set(auth(s.token)).send({
      propertyId: p.body.id, subjectType: 'property', listingIntent: 'rent', amount: 16000, priceBasis: 'per_property', priceFrequency: 'monthly',
    });
    expect(dup.status).toBe(409);
  });
});

describe('Task 15.7 category-specific pricing', () => {
  it('commercial per-square-metre monthly rent', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, listingIntent: 'rent', marketCategory: 'commercial', propertyTypeKey: 'shop' });
    const res = await request(app).post('/api/v1/landlord/pricing').set(auth(s.token)).send({
      propertyId: p.body.id, subjectType: 'property', listingIntent: 'rent', amount: 1200, priceBasis: 'per_sqm', priceFrequency: 'monthly',
      charges: [{ type: 'service_charge', amount: 300, currency: 'KES', mandatory: true, includedInPrice: false }],
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.priceBasis).toBe('per_sqm');
  });

  it('student per-bed per-semester pricing', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, listingIntent: 'rent', marketCategory: 'student', propertyTypeKey: 'student_hostel' });
    const res = await request(app).post('/api/v1/landlord/pricing').set(auth(s.token)).send({
      propertyId: p.body.id, subjectType: 'student_bed', listingIntent: 'rent', amount: 20000, priceBasis: 'per_bed', priceFrequency: 'semester',
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.priceFrequency).toBe('semester');
  });

  it('short-stay nightly per-property pricing with cleaning fee', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, listingIntent: 'short_stay', marketCategory: 'short_stay', propertyTypeKey: 'serviced_apartment' });
    const res = await request(app).post('/api/v1/landlord/pricing').set(auth(s.token)).send({
      propertyId: p.body.id, subjectType: 'short_stay', listingIntent: 'rent', amount: 5000, priceBasis: 'per_property', priceFrequency: 'nightly',
      charges: [{ type: 'cleaning_fee', amount: 1000, currency: 'KES', mandatory: true, includedInPrice: false }],
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.priceFrequency).toBe('nightly');
  });

  it('land sale price per acre', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, listingIntent: 'sale', marketCategory: 'land', propertyTypeKey: 'residential_plot' });
    const res = await request(app).post('/api/v1/landlord/pricing').set(auth(s.token)).send({
      propertyId: p.body.id, subjectType: 'land', listingIntent: 'sale', amount: 5000000, priceBasis: 'per_acre', priceFrequency: 'sale', negotiable: true,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.priceBasis).toBe('per_acre');
    expect(res.body.negotiable).toBe(true);
  });
});

describe('Task 15.7 authorization', () => {
  it('denies pricing access to a non-owner (IDOR)', async () => {
    const owner = await newLandlord();
    const other = await newLandlord();
    const p = await createProperty(owner, { ...base, marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    const list = await request(app).get(`/api/v1/landlord/properties/${p.body.id}/pricing`).set(auth(other.token));
    expect(list.status).toBe(403);
    const create = await request(app).post('/api/v1/landlord/pricing').set(auth(other.token)).send({
      propertyId: p.body.id, subjectType: 'property', listingIntent: 'rent', amount: 15000, priceBasis: 'per_property', priceFrequency: 'monthly',
    });
    expect(create.status).toBe(403);
  });
});

describe('Task 15.7 public response + legacy compatibility', () => {
  it('exposes structured pricing on the listing detail and keeps legacy fields consistent', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, listingIntent: 'rent', marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    // Structured advertised price.
    await request(app).post('/api/v1/landlord/pricing').set(auth(s.token)).send({
      propertyId: p.body.id, subjectType: 'property', listingIntent: 'rent', amount: 15000, priceBasis: 'per_property', priceFrequency: 'monthly',
    });
    // Legacy listing (rent_amount + monthly) for the same property.
    const listing = await request(app).post('/api/v1/landlord/listings').set(auth(s.token)).send({
      propertyId: p.body.id, title: 'Priced bedsitter', rentAmount: 15000, pricingFrequency: 'monthly', availabilityStatus: 'available',
    });
    expect(listing.status, JSON.stringify(listing.body)).toBe(201);
    created.listings.push(listing.body.id);
    for (let index = 0; index < 2; index += 1) {
      await pool.query(
        `INSERT INTO property_media (property_id, type, url, public_id, mime_type, sort_order, uploaded_by)
         VALUES ($1, 'image', $2, $3, 'image/jpeg', $4, $5)`,
        [p.body.id, `https://example.test/pricing-${index}.jpg`, `pricing-photo-${p.body.id}-${index}`, index, s.id],
      );
    }
    const publish = await request(app).post(`/api/v1/landlord/listings/${listing.body.id}/publish`).set(auth(s.token)).send({});
    expect(publish.status, JSON.stringify(publish.body)).toBe(200);

    const seeker = await registerUser('house_seeker');
    created.users.push(seeker.id);
    const detail = await request(app).get(`/api/v1/house-seeker/listings/${listing.body.id}`).set(auth(seeker.token));
    expect(detail.status).toBe(200);
    // Structured pricing present and consistent with legacy rent.
    expect(detail.body.pricing).toBeTruthy();
    expect(Number(detail.body.pricing.amount)).toBe(15000);
    expect(detail.body.pricing.priceFrequency).toBe('monthly');
    // Legacy fields remain and do not contradict.
    expect(Number(detail.body.rentAmount)).toBe(15000);
    expect(detail.body.pricingFrequency).toBe('monthly');
  });

  it('does not expose an unpublished listing', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    const listing = await request(app).post('/api/v1/landlord/listings').set(auth(s.token)).send({
      propertyId: p.body.id, title: 'Hidden', rentAmount: 15000, pricingFrequency: 'monthly',
    });
    created.listings.push(listing.body.id);
    const seeker = await registerUser('house_seeker');
    created.users.push(seeker.id);
    const detail = await request(app).get(`/api/v1/house-seeker/listings/${listing.body.id}`).set(auth(seeker.token));
    expect(detail.status).toBe(404);
  });
});

describe('Task 15.7 RMS / financial preservation', () => {
  it('configuring pricing creates no invoice, payment, tenancy or deposit transaction', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    const before = await pool.query<{ invoices: string; tenancies: string }>(`SELECT
      (SELECT count(*)::text FROM invoices WHERE property_id = $1) AS invoices,
      (SELECT count(*)::text FROM tenancies WHERE property_id = $1) AS tenancies`, [p.body.id]);
    await request(app).post('/api/v1/landlord/pricing').set(auth(s.token)).send({
      propertyId: p.body.id, subjectType: 'property', listingIntent: 'rent', amount: 15000, priceBasis: 'per_property', priceFrequency: 'monthly',
      charges: [{ type: 'security_deposit', amount: 15000, currency: 'KES', mandatory: true, includedInPrice: false }],
    });
    const after = await pool.query<{ invoices: string; tenancies: string }>(`SELECT
      (SELECT count(*)::text FROM invoices WHERE property_id = $1) AS invoices,
      (SELECT count(*)::text FROM tenancies WHERE property_id = $1) AS tenancies`, [p.body.id]);
    expect(after.rows[0]!.invoices).toBe(before.rows[0]!.invoices);
    expect(after.rows[0]!.tenancies).toBe(before.rows[0]!.tenancies);
    // No tenant_deposits row was created by configuring a charge.
    const dep = await pool.query<{ c: string }>('SELECT count(*)::text AS c FROM tenant_deposits td JOIN tenancies t ON t.id = td.tenancy_id WHERE t.property_id = $1', [p.body.id]);
    expect(dep.rows[0]!.c).toBe('0');
  });

  it('legacy property_listings pricing_frequency constraint is unchanged (still 4 values)', async () => {
    // The legacy CHECK remains; the new full frequency set lives in property_pricing.
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    const bad = await request(app).post('/api/v1/landlord/listings').set(auth(s.token)).send({
      propertyId: p.body.id, title: 'Bad freq', rentAmount: 15000, pricingFrequency: 'nightly',
    });
    expect(bad.status).toBe(400);
  });
});