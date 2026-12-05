// Task 16.13 — bulk moderation: validation, per-item results, authorization,
// stale handling, independent history and immutability.
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { authenticateExistingAccountWithMfa } from '../../test-fixtures/mfa-authenticated-account.js';
import * as authz from '../auth/authorization.service.js';

const app = createApp({ nodeEnv: 'test' });
const APPROVE = '/api/v1/landlord/moderation/bulk/approve';
const REJECT = '/api/v1/landlord/moderation/bulk/reject';

let ownerToken: string;
let ownerId: string;
let otherToken: string;
let moderatorToken: string;
let seq = 0;

async function registerAndLogin(role: string): Promise<{ id: string; token: string }> {
  const email = `t1613_${role}_${Date.now()}_${Math.floor(Math.random() * 1e6)}@example.com`;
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

async function createPending(opts: { land?: boolean; landDetails?: Record<string, unknown> | null } = {}): Promise<string> {
  seq += 1;
  const prop = await pool.query(
    `INSERT INTO properties (organisation_id, title, description, property_type, status, address, city, county, country, total_units, latitude, longitude, listing_intent, market_category, property_type_key, intended_audience, land_details, created_by)
     VALUES (NULL, $1, 'd', $2, 'published', 'addr', 'Nairobi', 'Nairobi', 'KE', 1, -1.29, 36.82, $3, $4, $5, 'general', $6::jsonb, $7)
     RETURNING id`,
    [`P${seq}`, opts.land ? 'land' : 'apartment', opts.land ? 'sale' : 'rent',
      opts.land ? 'land' : 'residential', opts.land ? 'residential_plot' : 'one_bedroom_apartment',
      opts.landDetails === undefined ? null : JSON.stringify(opts.landDetails), ownerId],
  );
  const propertyId = prop.rows[0].id as string;
  await pool.query(
    `INSERT INTO property_ownerships (property_id, owner_type, user_id, ownership_share, status, created_by)
     VALUES ($1, 'individual', $2, 100.00, 'active', $2)`,
    [propertyId, ownerId],
  );
  const listing = await pool.query(
    `INSERT INTO property_listings (property_id, title, description, status, rent_amount, deposit_amount, furnished, images, created_by)
     VALUES ($1, 'L', 'd', 'pending_review', $2, 0, false, '[]'::jsonb, $3) RETURNING id`,
    [propertyId, opts.land ? 5000000 : 45000, ownerId],
  );
  await pool.query(
    `INSERT INTO property_pricing (property_id, subject_type, subject_id, listing_intent, amount, currency, price_basis, price_frequency, status, created_by)
     VALUES ($1, $2, NULL, $3, $4, 'KES', 'per_property', 'monthly', 'active', $5)`,
    [propertyId, opts.land ? 'land' : 'property', opts.land ? 'sale' : 'rent', opts.land ? 5000000 : 45000, ownerId],
  );
  for (let index = 0; index < 2; index += 1) {
    await pool.query(
      `INSERT INTO property_media (property_id, type, url, public_id, mime_type, sort_order, uploaded_by)
       VALUES ($1, 'image', $2, $3, 'image/jpeg', $4, $5)`,
      [propertyId, `https://example.test/bulk-${seq}-${index}.jpg`, `bulk-${seq}-${index}`, index, ownerId],
    );
  }
  return listing.rows[0].id as string;
}

beforeAll(async () => {
  const owner = await registerAndLogin('landlord');
  ownerToken = owner.token; ownerId = owner.id;
  otherToken = (await registerAndLogin('landlord')).token;
  const mod = await registerAndLogin('landlord');
  await pool.query(`INSERT INTO role_assignments (user_id, role_id, scope) VALUES ($1, 'moderator', 'global') ON CONFLICT DO NOTHING`, [mod.id]);
  await authz.invalidateUserPermissionCache(mod.id);
  moderatorToken = mod.token;
});

afterAll(async () => {
  await pool.query('ALTER TABLE listing_moderation_reviews DISABLE TRIGGER trg_listing_moderation_immutable');
  const t = `SELECT id FROM users WHERE email LIKE 't1613%@example.com'`;
  await pool.query(`DELETE FROM listing_moderation_reviews WHERE listing_id IN (SELECT id FROM property_listings WHERE property_id IN (SELECT id FROM properties WHERE created_by IN (${t})))`);
  await pool.query(`DELETE FROM property_pricing WHERE property_id IN (SELECT id FROM properties WHERE created_by IN (${t}))`);
  await pool.query(`DELETE FROM property_listings WHERE property_id IN (SELECT id FROM properties WHERE created_by IN (${t}))`);
  await pool.query(`DELETE FROM property_ownerships WHERE property_id IN (SELECT id FROM properties WHERE created_by IN (${t}))`);
  await pool.query(`DELETE FROM properties WHERE created_by IN (${t})`);
  await pool.query(`DELETE FROM role_assignments WHERE user_id IN (${t})`);
  await pool.query(`DELETE FROM user_roles WHERE user_id IN (${t})`);
  await pool.query(`DELETE FROM users WHERE email LIKE 't1613%@example.com'`);
  await pool.query('ALTER TABLE listing_moderation_reviews ENABLE TRIGGER trg_listing_moderation_immutable');
});

describe('bulk approve', () => {
  it('approves multiple valid listings with independent history', async () => {
    const a = await createPending();
    const b = await createPending();
    const res = await request(app).post(APPROVE).set(auth(moderatorToken)).send({ listingIds: [a, b] });
    expect(res.status).toBe(200);
    expect(res.body.approved).toBe(2);
    expect(res.body.failed).toBe(0);
    for (const id of [a, b]) {
      const hist = await request(app).get(`/api/v1/landlord/listings/${id}/moderation`).set(auth(moderatorToken));
      expect((hist.body as { decision: string }[])[0]!.decision).toBe('approved');
    }
  });

  it('reports per-item publication failure without approving', async () => {
    const bad = await createPending({ land: true, landDetails: null });
    const good = await createPending();
    const res = await request(app).post(APPROVE).set(auth(moderatorToken)).send({ listingIds: [bad, good] });
    expect(res.status).toBe(200);
    expect(res.body.approved).toBe(1);
    expect(res.body.failed).toBe(1);
    const badItem = (res.body.items as { listingId: string; code: string }[]).find((i) => i.listingId === bad)!;
    expect(badItem.code).toBe('PUBLICATION_VALIDATION_FAILED');
  });

  it('rejects stale/already-decided listings', async () => {
    const id = await createPending();
    await request(app).post(APPROVE).set(auth(moderatorToken)).send({ listingIds: [id] });
    const res = await request(app).post(APPROVE).set(auth(moderatorToken)).send({ listingIds: [id] });
    expect(res.body.failed).toBe(1);
    expect((res.body.items as { code: string }[])[0]!.code).toBe('STALE_STATE');
  });

  it('reports missing listing ids', async () => {
    const res = await request(app).post(APPROVE).set(auth(moderatorToken)).send({ listingIds: ['00000000-0000-0000-0000-000000000000'] });
    expect(res.body.failed).toBe(1);
    expect((res.body.items as { code: string }[])[0]!.code).toBe('NOT_FOUND');
  });
});

describe('bulk reject', () => {
  it('rejects multiple with a shared reason persisted per listing', async () => {
    const a = await createPending();
    const b = await createPending();
    const res = await request(app).post(REJECT).set(auth(moderatorToken)).send({ listingIds: [a, b], reason: 'Incomplete' });
    expect(res.status).toBe(200);
    expect(res.body.rejected).toBe(2);
    for (const id of [a, b]) {
      const hist = await request(app).get(`/api/v1/landlord/listings/${id}/moderation`).set(auth(moderatorToken));
      expect((hist.body as { reason: string }[])[0]!.reason).toBe('Incomplete');
    }
  });

  it('requires a reason', async () => {
    const id = await createPending();
    const res = await request(app).post(REJECT).set(auth(moderatorToken)).send({ listingIds: [id] });
    expect(res.status).toBe(400);
  });
});

describe('validation and authorization', () => {
  it('rejects empty and malformed id lists', async () => {
    expect((await request(app).post(APPROVE).set(auth(moderatorToken)).send({ listingIds: [] })).status).toBe(400);
    expect((await request(app).post(APPROVE).set(auth(moderatorToken)).send({ listingIds: ['nope'] })).status).toBe(400);
  });

  it('rejects duplicate ids', async () => {
    const id = await createPending();
    expect((await request(app).post(APPROVE).set(auth(moderatorToken)).send({ listingIds: [id, id] })).status).toBe(400);
  });

  it('enforces maximum batch size', async () => {
    const ids = Array.from({ length: 21 }, () => '00000000-0000-0000-0000-000000000001');
    expect((await request(app).post(APPROVE).set(auth(moderatorToken)).send({ listingIds: ids })).status).toBe(400);
  });

  it('forbids non-moderators and providers', async () => {
    const id = await createPending();
    expect((await request(app).post(APPROVE).set(auth(otherToken)).send({ listingIds: [id] })).status).toBe(403);
    expect((await request(app).post(REJECT).set(auth(ownerToken)).send({ listingIds: [id], reason: 'x' })).status).toBe(403);
  });
});

describe('immutable history', () => {
  it('remains append-only after bulk actions', async () => {
    const id = await createPending();
    await request(app).post(REJECT).set(auth(moderatorToken)).send({ listingIds: [id], reason: 'x' });
    await expect(pool.query(`DELETE FROM listing_moderation_reviews WHERE listing_id = $1`, [id])).rejects.toThrow();
  });
});