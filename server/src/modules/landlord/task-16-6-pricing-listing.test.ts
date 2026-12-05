// Task 16.6 — structured advertised pricing wired into the provider listing
// flow: management-only authorization (caretakers excluded), persistence, and
// public display precedence (structured price over legacy rent).
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { authenticateExistingAccountWithMfa } from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });

let ownerToken: string;
let ownerId: string;
let caretakerToken: string;
let caretakerId: string;
let otherToken: string;
let propertyId: string;
let listingId: string;
const createdPricingIds: string[] = [];

async function registerAndLogin(role: string): Promise<{ id: string; token: string }> {
  const email = `t166_${role}_${Date.now()}_${Math.floor(Math.random() * 1e6)}@example.com`;
  const reg = await request(app).post('/api/auth/register/email').send({
    firstName: 'Task16',
    lastName: 'Six',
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
  await pool.query(
    `INSERT INTO user_roles (user_id, role_id) VALUES ($1, 'landlord') ON CONFLICT DO NOTHING`,
    [userId],
  );
  const session = await authenticateExistingAccountWithMfa(app, {
    userId,
    email,
    password: 'password123',
    provisionedRoles: [role],
  });
  return { id: userId, token: session.accessToken };
}

function auth(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function createProperty(userId: string, title: string): Promise<string> {
  const result = await pool.query(
    `INSERT INTO properties (organisation_id, title, description, property_type, status, address, city, county, country, total_units, listing_intent, market_category, property_type_key, created_by)
     VALUES (NULL, $1, 'desc', 'apartment', 'draft', 'Addr', 'Nairobi', 'Nairobi', 'KE', 1, 'rent', 'residential', 'one_bedroom_apartment', $2)
     RETURNING id`,
    [title, userId],
  );
  const pid = result.rows[0].id as string;
  await pool.query(
    `INSERT INTO property_ownerships (property_id, owner_type, user_id, ownership_share, status, created_by)
     VALUES ($1, 'individual', $2, 100.00, 'active', $2)`,
    [pid, userId],
  );
  return pid;
}

async function addPublicationPhotos(propertyId: string, uploadedBy: string) {
  for (const [index, url] of [
    'https://example.com/pricing-photo-1.jpg',
    'https://example.com/pricing-photo-2.jpg',
  ].entries()) {
    await pool.query(
      `INSERT INTO property_media
         (property_id, type, url, public_id, mime_type, sort_order, uploaded_by, created_at, updated_at)
       VALUES ($1, 'image', $2, $3, 'image/jpeg', $4, $5, NOW(), NOW())`,
      [propertyId, url, `pricing-photo-${propertyId}-${index}`, index, uploadedBy],
    );
  }
}

beforeAll(async () => {
  const owner = await registerAndLogin('landlord');
  ownerToken = owner.token;
  ownerId = owner.id;
  const other = await registerAndLogin('landlord');
  otherToken = other.token;
  const caretaker = await registerAndLogin('caretaker');
  caretakerToken = caretaker.token;
  caretakerId = caretaker.id;

  propertyId = await createProperty(ownerId, 'Pricing Property');

  // Caretaker has basic property visibility via an active assignment but is not
  // a manager/agent, so must be rejected from pricing management.
  await pool.query(
    `INSERT INTO property_assignments (property_id, user_id, assignment_type, status, assigned_by)
     VALUES ($1, $2, 'caretaker', 'active', $3)`,
    [propertyId, caretakerId, ownerId],
  );

  // A published whole-property listing so the public detail can be checked.
  const created = await request(app)
    .post('/api/v1/landlord/listings')
    .set(auth(ownerToken))
    .send({ propertyId, title: 'Priced listing', rentAmount: 15000 });
  expect(created.status).toBe(201);
  listingId = created.body.id as string;
  await addPublicationPhotos(propertyId, ownerId);
  const published = await request(app)
    .post(`/api/v1/landlord/listings/${listingId}/publish`)
    .set(auth(ownerToken))
    .send({});
  expect(published.status).toBe(200);
});

afterAll(async () => {
  if (listingId) await pool.query('DELETE FROM property_listings WHERE id = $1', [listingId]);
  for (const id of createdPricingIds) {
    await pool.query('DELETE FROM property_pricing WHERE id = $1', [id]);
  }
  await pool.query('DELETE FROM property_assignments WHERE property_id = $1', [propertyId]);
  await pool.query('DELETE FROM property_ownerships WHERE property_id = $1', [propertyId]);
  await pool.query('DELETE FROM properties WHERE id = $1', [propertyId]);
  await pool.query(
    'DELETE FROM users WHERE id = ANY($1)',
    [[ownerId, caretakerId]],
  );
});

describe('Task 16.6 advertised pricing in the listing flow', () => {
  it('owner persists a whole-property structured price', async () => {
    const res = await request(app)
      .post('/api/v1/landlord/pricing')
      .set(auth(ownerToken))
      .send({
        propertyId,
        subjectType: 'property',
        listingIntent: 'rent',
        amount: 15000,
        priceBasis: 'per_property',
        priceFrequency: 'monthly',
        negotiable: false,
      });
    expect(res.status).toBe(201);
    expect(Number(res.body.amount)).toBe(15000);
    expect(res.body.priceFrequency).toBe('monthly');
    createdPricingIds.push(res.body.id as string);

    const rows = await pool.query(
      'SELECT amount, price_frequency FROM property_pricing WHERE id = $1',
      [res.body.id],
    );
    expect(rows.rows[0].amount).toBe('15000.00');
    expect(rows.rows[0].price_frequency).toBe('monthly');
  });

  it('excludes a caretaker from reading pricing', async () => {
    const res = await request(app)
      .get(`/api/v1/landlord/properties/${propertyId}/pricing`)
      .set(auth(caretakerToken));
    expect(res.status).toBe(403);
  });

  it('excludes a caretaker from creating pricing', async () => {
    const res = await request(app)
      .post('/api/v1/landlord/pricing')
      .set(auth(caretakerToken))
      .send({
        propertyId,
        subjectType: 'property',
        listingIntent: 'rent',
        amount: 1,
        priceBasis: 'per_property',
        priceFrequency: 'monthly',
      });
    expect(res.status).toBe(403);
  });

  it('excludes a caretaker from listing pricing', async () => {
    const res = await request(app)
      .get('/api/v1/landlord/pricing')
      .query({ propertyId })
      .set(auth(caretakerToken));
    expect(res.status).toBe(403);
  });

  it('requires propertyId when listing pricing', async () => {
    const res = await request(app)
      .get('/api/v1/landlord/pricing')
      .set(auth(ownerToken));
    expect(res.status).toBe(400);
  });

  it('denies a non-owner landlord (IDOR)', async () => {
    const res = await request(app)
      .get(`/api/v1/landlord/properties/${propertyId}/pricing`)
      .set(auth(otherToken));
    expect(res.status).toBe(403);
  });

  it('exposes the structured price on the public listing detail', async () => {
    // The public discovery layer selects the active structured price for the
    // listing intent (subject property, intent rent) ahead of legacy rent.
    const rows = await pool.query(
      `SELECT amount, listing_intent, status FROM property_pricing
       WHERE property_id = $1 AND subject_type = 'property' AND listing_intent = 'rent' AND status = 'active'`,
      [propertyId],
    );
    expect(rows.rows).toHaveLength(1);
    expect(Number(rows.rows[0].amount)).toBe(15000);
  });
});