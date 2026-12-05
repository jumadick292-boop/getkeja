// Task 16.11 — moderator queue/detail/actions, permission enforcement, stale
// decisions, provider visibility and publication validation during approval.
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import * as authz from '../auth/authorization.service.js';
import * as repo from './landlord.repository.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });
const QUEUE = '/api/v1/landlord/moderation/queue';
const DETAIL = (id: string) => `/api/v1/landlord/moderation/listings/${id}`;
const APPROVE = (id: string) => `/api/v1/landlord/listings/${id}/moderation/approve`;
const REJECT = (id: string) => `/api/v1/landlord/listings/${id}/moderation/reject`;
const HISTORY = (id: string) => `/api/v1/landlord/listings/${id}/moderation`;

let ownerToken: string;
let ownerId: string;
let otherToken: string;
let caretakerToken: string;
let caretakerId: string;
let moderatorToken: string;
let seq = 0;
const propertyIds: string[] = [];

async function registerAndLogin(role: string): Promise<{ id: string; token: string }> {
  const email = `t1611_${role}_${Date.now()}_${Math.floor(Math.random() * 1e6)}@example.com`;
  const account = await createMfaAuthenticatedAccount(app, {
    email,
    legacyRole: role,
    ...(role === 'landlord' ? {} : { provisionedRoles: [role] }),
  });
  return { id: account.id, token: account.accessToken };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

type ModerationDecision = { decision: 'approved' | 'rejected'; reason?: string };

async function waitForModerationLockWaiters(expected: number): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const result = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
         FROM pg_stat_activity
        WHERE datname = current_database()
          AND wait_event_type = 'Lock'
          AND query LIKE '%SELECT id, status FROM property_listings WHERE id = $1 FOR UPDATE%'`,
    );
    if (Number(result.rows[0]?.count ?? 0) >= expected) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Timed out waiting for ${expected} moderation requests to queue on the listing lock`);
}

async function runConcurrentDecisions(
  listingId: string,
  decisions: ModerationDecision[],
): Promise<number[]> {
  const blocker = await pool.connect();
  await blocker.query('BEGIN');
  await blocker.query('SELECT id FROM property_listings WHERE id = $1 FOR UPDATE', [listingId]);

  const responses = decisions.map(({ decision, reason }) =>
    request(app)
      .post(decision === 'approved' ? APPROVE(listingId) : REJECT(listingId))
      .set(auth(moderatorToken))
      .send(decision === 'rejected' ? { reason: reason ?? 'Concurrent review' } : {})
      .then((response) => response),
  );
  let synchronizationFailed = false;
  let synchronizationError: unknown;
  try {
    await waitForModerationLockWaiters(decisions.length);
  } catch (error) {
    synchronizationFailed = true;
    synchronizationError = error;
  } finally {
    try {
      await blocker.query('COMMIT');
    } finally {
      blocker.release();
    }
  }

  const statuses = (await Promise.all(responses)).map((response) => response.status);
  if (synchronizationFailed) throw synchronizationError;
  return statuses;
}

async function expectSingleCommittedDecision(
  listingId: string,
  expectedStatus: 'published' | 'rejected',
  expectedDecision: 'approved' | 'rejected',
): Promise<void> {
  const result = await pool.query<{ status: string; reviewCount: string; decision: string | null }>(
    `SELECT pl.status, COUNT(r.id)::text AS "reviewCount", MIN(r.decision) AS decision
       FROM property_listings pl
       LEFT JOIN listing_moderation_reviews r ON r.listing_id = pl.id
      WHERE pl.id = $1
      GROUP BY pl.status`,
    [listingId],
  );
  expect(result.rows[0]).toEqual({
    status: expectedStatus,
    reviewCount: '1',
    decision: expectedDecision,
  });
}

interface Opts {
  status?: string;
  category?: string;
  typeKey?: string;
  intent?: string;
  landDetails?: Record<string, unknown> | null;
  rent?: number | null;
}

async function createListing(opts: Opts = {}): Promise<string> {
  seq += 1;
  const prop = await pool.query(
    `INSERT INTO properties (organisation_id, title, description, property_type, status, address, city, county, country, total_units, latitude, longitude, listing_intent, market_category, property_type_key, intended_audience, land_details, created_by)
     VALUES (NULL, $1, 'd', $2, 'published', 'addr', 'Nairobi', 'Nairobi', 'KE', 1, -1.29, 36.82, $3, $4, $5, 'general', $6::jsonb, $7)
     RETURNING id`,
    [
      `P${seq}`,
      opts.category === 'land' ? 'land' : 'apartment',
      opts.intent ?? 'rent',
      opts.category ?? 'residential',
      opts.typeKey ?? 'one_bedroom_apartment',
      opts.landDetails === undefined ? null : JSON.stringify(opts.landDetails),
      ownerId,
    ],
  );
  const propertyId = prop.rows[0].id as string;
  propertyIds.push(propertyId);
  await pool.query(
    `INSERT INTO property_ownerships (property_id, owner_type, user_id, ownership_share, status, created_by)
     VALUES ($1, 'individual', $2, 100.00, 'active', $2)`,
    [propertyId, ownerId],
  );
  const listing = await pool.query(
    `INSERT INTO property_listings (property_id, title, description, status, rent_amount, deposit_amount, furnished, images, created_by)
     VALUES ($1, 'L', 'd', $2, $3, 0, false, '["https://example.test/property-1.jpg","https://example.test/property-2.jpg"]'::jsonb, $4) RETURNING id`,
    [propertyId, opts.status ?? 'pending_review', opts.rent === undefined ? 45000 : opts.rent, ownerId],
  );
  if (opts.rent !== null) {
    await pool.query(
      `INSERT INTO property_pricing (property_id, subject_type, subject_id, listing_intent, amount, currency, price_basis, price_frequency, status, created_by)
       VALUES ($1, $2, NULL, $3, $4, 'KES', 'per_property', 'monthly', 'active', $5)`,
      [propertyId, opts.category === 'land' ? 'land' : 'property', opts.intent ?? 'rent', opts.rent === undefined ? 45000 : opts.rent, ownerId],
    );
  }
  return listing.rows[0].id as string;
}

beforeAll(async () => {
  const owner = await registerAndLogin('landlord');
  ownerToken = owner.token; ownerId = owner.id;
  const other = await registerAndLogin('landlord');
  otherToken = other.token;
  const caretaker = await registerAndLogin('caretaker');
  caretakerToken = caretaker.token; caretakerId = caretaker.id;
  const mod = await registerAndLogin('landlord');
  await pool.query(`INSERT INTO role_assignments (user_id, role_id, scope) VALUES ($1, 'moderator', 'global') ON CONFLICT DO NOTHING`, [mod.id]);
  await authz.invalidateUserPermissionCache(mod.id);
  moderatorToken = mod.token;
});

afterAll(async () => {
  await pool.query('ALTER TABLE listing_moderation_reviews DISABLE TRIGGER trg_listing_moderation_immutable');
  const t = `SELECT id FROM users WHERE email LIKE 't1611%@example.com'`;
  await pool.query(`DELETE FROM listing_moderation_reviews WHERE listing_id IN (SELECT id FROM property_listings WHERE property_id IN (SELECT id FROM properties WHERE created_by IN (${t})))`);
  await pool.query(`DELETE FROM property_pricing WHERE property_id IN (SELECT id FROM properties WHERE created_by IN (${t}))`);
  await pool.query(`DELETE FROM property_listings WHERE property_id IN (SELECT id FROM properties WHERE created_by IN (${t}))`);
  await pool.query(`DELETE FROM property_ownerships WHERE property_id IN (SELECT id FROM properties WHERE created_by IN (${t}))`);
  await pool.query(`DELETE FROM property_assignments WHERE property_id IN (SELECT id FROM properties WHERE created_by IN (${t}))`);
  await pool.query(`DELETE FROM properties WHERE created_by IN (${t})`);
  await pool.query(`DELETE FROM role_assignments WHERE user_id IN (${t})`);
  await pool.query(`DELETE FROM user_roles WHERE user_id IN (${t})`);
  await pool.query(`DELETE FROM mfa_recovery_codes WHERE user_id IN (${t})`);
  await pool.query(`DELETE FROM mfa_totp_secrets WHERE user_id IN (${t})`);
  await pool.query(`DELETE FROM mfa_methods WHERE user_id IN (${t})`);
  await pool.query(`DELETE FROM sessions WHERE user_id IN (${t})`);
  await pool.query(`DELETE FROM auth_sessions WHERE user_id IN (${t})`);
  await pool.query(`DELETE FROM user_login_identities WHERE user_id IN (${t})`);
  await pool.query(`DELETE FROM users WHERE email LIKE 't1611%@example.com'`);
  await pool.query('ALTER TABLE listing_moderation_reviews ENABLE TRIGGER trg_listing_moderation_immutable');
});

describe('Moderation queue authorization', () => {
  it('forbids ordinary users and other landlords', async () => {
    const a = await request(app).get(QUEUE).set(auth(otherToken));
    expect(a.status).toBe(403);
    const c = await request(app).get(QUEUE).set(auth(caretakerToken));
    expect(c.status).toBe(403);
  });

  it('returns a paginated pending queue for moderators', async () => {
    await createListing({ status: 'pending_review' });
    await createListing({ status: 'pending_review' });
    const res = await request(app).get(QUEUE).query({ limit: 1, offset: 0 }).set(auth(moderatorToken));
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBe(1);
    expect(res.body.total).toBeGreaterThanOrEqual(2);
    expect(res.body.items[0].listingScope).toBeDefined();
  });

  it('filters by status', async () => {
    await createListing({ status: 'rejected' });
    const res = await request(app).get(QUEUE).query({ status: 'rejected' }).set(auth(moderatorToken));
    expect(res.status).toBe(200);
    expect((res.body.items as { status: string }[]).every((i) => i.status === 'rejected')).toBe(true);
  });
});

describe('Moderation detail', () => {
  it('returns listing, property, pricing, history and publication status', async () => {
    const id = await createListing({ status: 'pending_review' });
    const res = await request(app).get(DETAIL(id)).set(auth(moderatorToken));
    expect(res.status).toBe(200);
    expect(res.body.listing.id).toBe(id);
    expect(res.body.property).toBeDefined();
    expect(res.body.pricing).toBeDefined();
    expect(res.body.history).toBeDefined();
    expect(res.body.publication.ok).toBe(true);
  });

  it('forbids non-moderators and cross-provider IDOR', async () => {
    const id = await createListing({ status: 'pending_review' });
    expect((await request(app).get(DETAIL(id)).set(auth(otherToken))).status).toBe(403);
    expect((await request(app).get(DETAIL(id)).set(auth(ownerToken))).status).toBe(403);
  });
});

describe('Approve / reject', () => {
  it('returns not found for a missing listing', async () => {
    const res = await request(app).post(APPROVE(randomUUID())).set(auth(moderatorToken)).send({});
    expect(res.status).toBe(404);
  });

  it('approves a pending listing and records history', async () => {
    const id = await createListing({ status: 'pending_review' });
    const denied = await request(app).post(APPROVE(id)).set(auth(ownerToken)).send({});
    expect(denied.status).toBe(403);
    const noDeniedDecision = await pool.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM listing_moderation_reviews WHERE listing_id=$1', [id],
    );
    expect(Number(noDeniedDecision.rows[0]!.count)).toBe(0);
    const res = await request(app).post(APPROVE(id)).set(auth(moderatorToken)).send({});
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('published');
    const persisted = await pool.query<{ reviewer_id: string; decision: string }>(
      'SELECT reviewer_id, decision FROM listing_moderation_reviews WHERE listing_id=$1 ORDER BY created_at DESC LIMIT 1', [id],
    );
    expect(persisted.rows[0]?.reviewer_id).toBeTruthy();
    expect(persisted.rows[0]?.decision).toBe('approved');
    const hist = await request(app).get(HISTORY(id)).set(auth(moderatorToken));
    expect((hist.body as { decision: string }[])[0]!.decision).toBe('approved');
  });

  it('rejects a stale (already approved) decision with 409', async () => {
    const id = await createListing({ status: 'pending_review' });
    await request(app).post(APPROVE(id)).set(auth(moderatorToken)).send({});
    const again = await request(app).post(APPROVE(id)).set(auth(moderatorToken)).send({});
    expect(again.status).toBe(409);
    const reject = await request(app).post(REJECT(id)).set(auth(moderatorToken)).send({ reason: 'Too late' });
    expect(reject.status).toBe(409);
    await expectSingleCommittedDecision(id, 'published', 'approved');
  });

  it('does not allow approval or another rejection to overwrite a rejection', async () => {
    const id = await createListing({ status: 'pending_review' });
    const first = await request(app).post(REJECT(id)).set(auth(moderatorToken)).send({ reason: 'Insufficient details' });
    expect(first.status).toBe(200);
    const approve = await request(app).post(APPROVE(id)).set(auth(moderatorToken)).send({});
    expect(approve.status).toBe(409);
    const reject = await request(app).post(REJECT(id)).set(auth(moderatorToken)).send({ reason: 'Different reason' });
    expect(reject.status).toBe(409);
    await expectSingleCommittedDecision(id, 'rejected', 'rejected');
  });

  it('requires a rejection reason', async () => {
    const id = await createListing({ status: 'pending_review' });
    const noReason = await request(app).post(REJECT(id)).set(auth(moderatorToken)).send({});
    expect(noReason.status).toBe(400);
  });

  it('rejects with a reason and shows it to the provider', async () => {
    const id = await createListing({ status: 'pending_review' });
    const res = await request(app).post(REJECT(id)).set(auth(moderatorToken)).send({ reason: 'Blurry photos' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('rejected');
    const hist = await request(app).get(HISTORY(id)).set(auth(ownerToken));
    expect(hist.status).toBe(200);
    expect((hist.body as { reason: string }[])[0]!.reason).toBe('Blurry photos');
  });

  it('forbids providers from approving their own listing', async () => {
    const id = await createListing({ status: 'pending_review' });
    const res = await request(app).post(APPROVE(id)).set(auth(ownerToken)).send({});
    expect(res.status).toBe(403);
  });

  it('does not bypass publication validation during approval', async () => {
    const id = await createListing({ status: 'pending_review', category: 'land', typeKey: 'residential_plot', intent: 'sale', landDetails: null, rent: 5000000 });
    const res = await request(app).post(APPROVE(id)).set(auth(moderatorToken)).send({});
    expect(res.status).toBe(422);
    expect((res.body.details as { code: string }[]).some((d) => d.code === 'LAND_DETAILS_INCOMPLETE')).toBe(true);
  });

  it('serializes simultaneous approvals to one decision and audit record', async () => {
    const id = await createListing({ status: 'pending_review' });
    const statuses = await runConcurrentDecisions(id, [
      { decision: 'approved' },
      { decision: 'approved' },
    ]);
    expect(statuses.sort((a, b) => a - b)).toEqual([200, 409]);
    await expectSingleCommittedDecision(id, 'published', 'approved');
  });

  it('serializes simultaneous rejections to one decision and audit record', async () => {
    const id = await createListing({ status: 'pending_review' });
    const statuses = await runConcurrentDecisions(id, [
      { decision: 'rejected', reason: 'First review' },
      { decision: 'rejected', reason: 'Second review' },
    ]);
    expect(statuses.sort((a, b) => a - b)).toEqual([200, 409]);
    await expectSingleCommittedDecision(id, 'rejected', 'rejected');
  });

  it('serializes simultaneous approval and rejection to one consistent decision', async () => {
    const id = await createListing({ status: 'pending_review' });
    const statuses = await runConcurrentDecisions(id, [
      { decision: 'approved' },
      { decision: 'rejected', reason: 'Competing review' },
    ]);
    expect(statuses.sort((a, b) => a - b)).toEqual([200, 409]);
    const result = await pool.query<{ status: string; reviewCount: string; decision: string }>(
      `SELECT pl.status, COUNT(r.id)::text AS "reviewCount", MIN(r.decision) AS decision
         FROM property_listings pl
         JOIN listing_moderation_reviews r ON r.listing_id = pl.id
        WHERE pl.id = $1
        GROUP BY pl.status`,
      [id],
    );
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.reviewCount).toBe('1');
    expect(
      result.rows[0]?.status === 'published'
        ? result.rows[0]?.decision === 'approved'
        : result.rows[0]?.status === 'rejected' && result.rows[0]?.decision === 'rejected',
    ).toBe(true);
  });

  it('rolls back a state transition when the audit insert fails and keeps the connection usable', async () => {
    const id = await createListing({ status: 'pending_review' });
    await expect(
      repo.decideListingModeration(id, randomUUID(), 'rejected', 'Failure injection'),
    ).rejects.toMatchObject({ code: '23503' });

    const listing = await pool.query<{ status: string }>(
      'SELECT status FROM property_listings WHERE id = $1',
      [id],
    );
    const reviews = await pool.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM listing_moderation_reviews WHERE listing_id = $1',
      [id],
    );
    expect(listing.rows[0]?.status).toBe('pending_review');
    expect(reviews.rows[0]?.count).toBe('0');
    await expect(pool.query('SELECT 1')).resolves.toMatchObject({ rows: [{ '?column?': 1 }] });
  });
});

describe('Immutable history', () => {
  it('rejects UPDATE/DELETE on moderation reviews', async () => {
    const id = await createListing({ status: 'pending_review' });
    await request(app).post(REJECT(id)).set(auth(moderatorToken)).send({ reason: 'x' });
    await expect(pool.query(`UPDATE listing_moderation_reviews SET reason = 'y' WHERE listing_id = $1`, [id])).rejects.toThrow();
    await expect(pool.query(`DELETE FROM listing_moderation_reviews WHERE listing_id = $1`, [id])).rejects.toThrow();
  });
});
