// Task 15.3 — commercial listing attributes: taxonomy, type-specific
// validation, persistence, pricing/availability, and that commercial and
// residential details coexist without cross-contamination. Real API + DB.
import { describe, expect, it, afterAll, vi } from 'vitest';
vi.setConfig({ testTimeout: 20000 });
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { authenticateExistingAccountWithMfa } from '../../test-fixtures/mfa-authenticated-account.js';
import {
  COMMERCIAL_FACILITIES,
  PERMITTED_USES,
  PRICE_FREQUENCIES,
  applicableSpaceFields,
  validateCommercialDetails,
} from './commercial.js';
import { PROPERTY_TYPES } from './classification.js';

const app = createApp({ nodeEnv: 'test' });

interface Session { id: string; token: string }
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

async function registerUser(role: string): Promise<Session> {
  const email = `c153_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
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

const created = { users: [] as string[], properties: [] as string[], listings: [] as string[] };
afterAll(async () => {
  for (const l of created.listings) {
    await pool.query(`DELETE FROM listing_status_history WHERE listing_id = $1`, [l]);
    await pool.query(`DELETE FROM property_listings WHERE id = $1`, [l]);
  }
  for (const p of created.properties) {
    await pool.query(`DELETE FROM property_media WHERE property_id = $1`, [p]);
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

const base = {
  title: 'Commercial Test',
  address: '1 Business Ave',
  city: 'Nairobi',
  county: 'Nairobi',
  propertyType: 'commercial',
  listingIntent: 'rent',
  marketCategory: 'commercial',
};

async function createProperty(s: Session, body: Record<string, unknown>) {
  return request(app).post('/api/v1/landlord/properties').set(auth(s.token)).send(body);
}

describe('Task 15.3 commercial taxonomy', () => {
  it('classification includes shared office and co-working types', () => {
    const keys = PROPERTY_TYPES.filter((t) => t.category === 'commercial').map((t) => t.key);
    expect(keys).toContain('shared_office');
    expect(keys).toContain('coworking_space');
    expect(keys).toContain('warehouse');
    expect(keys).toContain('hospitality_premises');
  });

  it('exposes facilities, permitted uses and price frequencies', () => {
    expect(COMMERCIAL_FACILITIES.length).toBeGreaterThanOrEqual(20);
    expect(PERMITTED_USES.length).toBeGreaterThanOrEqual(5);
    expect(PRICE_FREQUENCIES.map((p) => p.key)).toEqual(
      expect.arrayContaining(['monthly', 'annual', 'sale', 'per_sqm', 'per_sqft']),
    );
  });

  it('applicableSpaceFields varies by type and excludes non-commercial', () => {
    expect(applicableSpaceFields('shop')).toContain('shopfront');
    expect(applicableSpaceFields('shop')).toContain('displayArea');
    expect(applicableSpaceFields('office')).toContain('meetingRooms');
    expect(applicableSpaceFields('office')).toContain('reception');
    expect(applicableSpaceFields('warehouse')).toContain('ceilingHeight');
    expect(applicableSpaceFields('warehouse')).toContain('loading');
    expect(applicableSpaceFields('residential_plot')).toEqual([]);
    expect(applicableSpaceFields('bedsitter')).toEqual([]);
  });

  it('rejects non-commercial property types and unknown facilities', () => {
    expect(validateCommercialDetails({ floorArea: 100 }, 'bedsitter').valid).toBe(false);
    expect(validateCommercialDetails({ facilities: ['teleporter'] }, 'office').valid).toBe(false);
    expect(validateCommercialDetails({ permittedUses: ['hacking'] }, 'office').valid).toBe(false);
  });

  it('requires price frequency when advertised price is set', () => {
    const r = validateCommercialDetails({ advertisedPrice: 50000 }, 'office');
    expect(r.valid).toBe(false);
    expect(r.errors.join(' ')).toContain('priceFrequency');
    expect(validateCommercialDetails({ advertisedPrice: 50000, priceFrequency: 'per_sqm' }, 'office').valid).toBe(true);
  });
});

describe('Task 15.3 commercial property API', () => {
  it('creates an office with structured commercial details and persists them', async () => {
    const s = await newLandlord();
    const r = await createProperty(s, {
      ...base,
      propertyTypeKey: 'office',
      intendedAudience: 'professionals',
      commercialDetails: {
        condition: 'good',
        furnishedStatus: 'furnished',
        availabilityStatus: 'available',
        floorArea: 250,
        sizeUnit: 'sqm',
        numberOfFloors: 4,
        floorNumber: 2,
        officeRooms: 6,
        privateOffices: 4,
        meetingRooms: 2,
        receptionArea: true,
        toilets: 2,
        layout: 'partitioned',
        permittedUses: ['office_use'],
        facilities: ['electricity', 'fibre', 'air_conditioning', 'parking', 'cctv'],
        businessDistrict: 'Westlands',
        advertisedPrice: 1200000,
        priceFrequency: 'annual',
        currency: 'KES',
        negotiable: true,
      },
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    created.properties.push(r.body.id);
    expect(r.body.commercialDetails.officeRooms).toBe(6);
    expect(r.body.commercialDetails.facilities).toContain('fibre');
    // Residential details must remain null for a commercial listing.
    expect(r.body.residentialDetails ?? null).toBeNull();

    const get = await request(app).get(`/api/v1/landlord/properties/${r.body.id}`).set(auth(s.token));
    expect(get.status).toBe(200);
    expect(get.body.commercialDetails.priceFrequency).toBe('annual');
    expect(get.body.commercialDetails.floorArea).toBe(250);
  });

  it('rejects a commercial listing whose type is residential', async () => {
    const s = await newLandlord();
    const r = await createProperty(s, {
      ...base,
      propertyTypeKey: 'bedsitter',
      commercialDetails: { floorArea: 50 },
    });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('commercial');
  });

  it('updates commercial details on an existing property', async () => {
    const s = await newLandlord();
    const c = await createProperty(s, { ...base, propertyTypeKey: 'warehouse', commercialDetails: { floorArea: 500 } });
    expect(c.status).toBe(201);
    created.properties.push(c.body.id);
    const u = await request(app)
      .patch(`/api/v1/landlord/properties/${c.body.id}`)
      .set(auth(s.token))
      .send({ commercialDetails: { floorArea: 800, ceilingHeight: 6, loadingDocks: 2, availabilityStatus: 'occupied' } });
    expect(u.status, JSON.stringify(u.body)).toBe(200);
    expect(u.body.commercialDetails.ceilingHeight).toBe(6);
    expect(u.body.commercialDetails.availabilityStatus).toBe('occupied');
  });

  it('coexists with residential details on different properties', async () => {
    const s = await newLandlord();
    const res = await createProperty(s, {
      ...base,
      title: 'Res',
      marketCategory: 'residential',
      propertyType: 'apartment',
      propertyTypeKey: 'two_bedroom_apartment',
      residentialDetails: { bedrooms: 2, bathrooms: 1 },
    });
    expect(res.status).toBe(201);
    created.properties.push(res.body.id);
    expect(res.body.residentialDetails.bedrooms).toBe(2);
    expect(res.body.commercialDetails ?? null).toBeNull();
  });

  it('creates a commercial listing with pricing frequency and availability', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, propertyTypeKey: 'shop', commercialDetails: { floorArea: 60, shopfront: true } });
    expect(p.status).toBe(201);
    created.properties.push(p.body.id);
    const l = await request(app)
      .post('/api/v1/landlord/listings')
      .set(auth(s.token))
      .send({ propertyId: p.body.id, title: 'Retail shop', rentAmount: 80000, pricingFrequency: 'monthly', availabilityStatus: 'available' });
    expect(l.status, JSON.stringify(l.body)).toBe(201);
    created.listings.push(l.body.id);
    expect(l.body.pricingFrequency).toBe('monthly');
    expect(l.body.availabilityStatus).toBe('available');
  });
});