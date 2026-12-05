// Task 15.2 — residential listing attributes: taxonomy, type-specific
// validation, persistence of structured details, pricing/availability on
// listings, and legacy compatibility. Real API + DB.
import { describe, expect, it, afterAll, vi } from 'vitest';
vi.setConfig({ testTimeout: 20000 });
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { authenticateExistingAccountWithMfa } from '../../test-fixtures/mfa-authenticated-account.js';
import {
  AMENITIES,
  AVAILABILITY_STATUSES,
  PRICE_FREQUENCIES,
  applicableRoomFields,
  validateResidentialDetails,
} from './residential.js';

const app = createApp({ nodeEnv: 'test' });

interface Session { id: string; token: string }
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

async function registerUser(role: string): Promise<Session> {
  const email = `c152_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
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
  title: 'Residential Test',
  address: '1 Test Road',
  city: 'Nairobi',
  county: 'Nairobi',
  propertyType: 'apartment',
  listingIntent: 'rent',
  marketCategory: 'residential',
};

async function createProperty(s: Session, body: Record<string, unknown>) {
  return request(app).post('/api/v1/landlord/properties').set(auth(s.token)).send(body);
}

describe('Task 15.2 residential taxonomy', () => {
  it('exposes amenities, availability and price frequencies', () => {
    expect(AMENITIES.length).toBeGreaterThanOrEqual(20);
    expect(AVAILABILITY_STATUSES.map((a) => a.key)).toContain('available');
    expect(AVAILABILITY_STATUSES.map((a) => a.key)).toContain('under_maintenance');
    expect(PRICE_FREQUENCIES.map((p) => p.key)).toEqual(
      expect.arrayContaining(['monthly', 'weekly', 'daily', 'annual', 'sale', 'one_time']),
    );
  });

  it('applicableRoomFields varies by property type', () => {
    // Bedsitter: no bedroom count.
    expect(applicableRoomFields('bedsitter')).not.toContain('bedrooms');
    expect(applicableRoomFields('bedsitter')).toContain('bathrooms');
    // Single room: no living room count.
    expect(applicableRoomFields('single_room')).not.toContain('livingRooms');
    // Two-bedroom apartment: bedrooms required.
    expect(applicableRoomFields('two_bedroom_apartment')).toContain('bedrooms');
    // Land: no room fields at all.
    expect(applicableRoomFields('residential_plot')).toEqual([]);
    // Non-residential: empty.
    expect(applicableRoomFields('office')).toEqual([]);
  });

  it('validates type-specific required fields', () => {
    // Apartment requires at least one bedroom.
    const missing = validateResidentialDetails({ bathrooms: 1 }, 'two_bedroom_apartment');
    expect(missing.valid).toBe(false);
    expect(missing.errors.join(' ')).toContain('bedroom');
    // Bedsitter does not require bedrooms.
    expect(validateResidentialDetails({ bathrooms: 1 }, 'bedsitter').valid).toBe(true);
  });

  it('rejects unknown amenities and bad pricing', () => {
    expect(validateResidentialDetails({ amenities: ['not_real'] }, 'bedsitter').valid).toBe(false);
    const noFreq = validateResidentialDetails({ advertisedPrice: 15000 }, 'bedsitter');
    expect(noFreq.valid).toBe(false);
    expect(noFreq.errors.join(' ')).toContain('priceFrequency');
    const ok = validateResidentialDetails({ advertisedPrice: 15000, priceFrequency: 'monthly' }, 'bedsitter');
    expect(ok.valid).toBe(true);
  });
});

describe('Task 15.2 residential property API', () => {
  it('creates a property with structured residential details and persists them', async () => {
    const s = await newLandlord();
    const r = await createProperty(s, {
      ...base,
      propertyTypeKey: 'two_bedroom_apartment',
      intendedAudience: 'families',
      residentialDetails: {
        condition: 'good',
        availabilityStatus: 'available',
        furnishedStatus: 'semi_furnished',
        bedrooms: 2,
        bathrooms: 1,
        toilets: 1,
        livingRooms: 1,
        kitchens: 1,
        kitchenType: 'separate',
        hasBalcony: true,
        floorNumber: 3,
        totalFloors: 5,
        propertySize: 85,
        sizeUnit: 'sqm',
        amenities: ['water', 'electricity', 'wifi', 'parking'],
        advertisedPrice: 45000,
        priceFrequency: 'monthly',
        currency: 'KES',
      },
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    created.properties.push(r.body.id);
    expect(r.body.residentialDetails.bedrooms).toBe(2);
    expect(r.body.residentialDetails.amenities).toContain('wifi');

    // Reload to confirm persistence.
    const get = await request(app).get(`/api/v1/landlord/properties/${r.body.id}`).set(auth(s.token));
    expect(get.status).toBe(200);
    expect(get.body.residentialDetails.priceFrequency).toBe('monthly');
    expect(get.body.residentialDetails.advertisedPrice).toBe(45000);
  });

  it('rejects a two-bedroom apartment with no bedrooms (type-specific validation)', async () => {
    const s = await newLandlord();
    const r = await createProperty(s, {
      ...base,
      propertyTypeKey: 'two_bedroom_apartment',
      residentialDetails: { bathrooms: 1 },
    });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('bedroom');
  });

  it('updates residential details on an existing property', async () => {
    const s = await newLandlord();
    const c = await createProperty(s, { ...base, propertyTypeKey: 'bedsitter', residentialDetails: { bathrooms: 1 } });
    expect(c.status).toBe(201);
    created.properties.push(c.body.id);
    const u = await request(app)
      .patch(`/api/v1/landlord/properties/${c.body.id}`)
      .set(auth(s.token))
      .send({ residentialDetails: { bathrooms: 1, amenities: ['water'], availabilityStatus: 'occupied' } });
    expect(u.status, JSON.stringify(u.body)).toBe(200);
    expect(u.body.residentialDetails.availabilityStatus).toBe('occupied');
    expect(u.body.residentialDetails.amenities).toEqual(['water']);
  });
});

describe('Task 15.2 listing pricing and availability', () => {
  it('creates a listing with pricing frequency and availability status', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, propertyTypeKey: 'one_bedroom_apartment', residentialDetails: { bedrooms: 1, bathrooms: 1 } });
    expect(p.status).toBe(201);
    created.properties.push(p.body.id);

    const l = await request(app)
      .post('/api/v1/landlord/listings')
      .set(auth(s.token))
      .send({
        propertyId: p.body.id,
        title: 'One bed Kilimani',
        rentAmount: 30000,
        depositAmount: 30000,
        pricingFrequency: 'monthly',
        availabilityStatus: 'available',
        furnished: true,
      });
    expect(l.status, JSON.stringify(l.body)).toBe(201);
    created.listings.push(l.body.id);
    expect(l.body.pricingFrequency).toBe('monthly');
    expect(l.body.availabilityStatus).toBe('available');

    // Update availability + frequency.
    const u = await request(app)
      .patch(`/api/v1/landlord/listings/${l.body.id}`)
      .set(auth(s.token))
      .send({ availabilityStatus: 'reserved', pricingFrequency: 'annual' });
    expect(u.status, JSON.stringify(u.body)).toBe(200);
    expect(u.body.availabilityStatus).toBe('reserved');
    expect(u.body.pricingFrequency).toBe('annual');
  });

  it('rejects an invalid availability status', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, propertyTypeKey: 'bedsitter', residentialDetails: { bathrooms: 1 } });
    created.properties.push(p.body.id);
    const l = await request(app)
      .post('/api/v1/landlord/listings')
      .set(auth(s.token))
      .send({ propertyId: p.body.id, title: 'Bad', rentAmount: 1000, availabilityStatus: 'flying' });
    expect(l.status).toBe(400);
  });
});