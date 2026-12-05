// Task 16.8 — publication requirements matrix, transactional publish, moderation
// workflow (submit/approve/reject/resubmit), authorization/IDOR, concurrency and
// public-visibility enforcement (no draft/pending/rejected leak).
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import * as authz from '../auth/authorization.service.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });
const SEARCH = '/api/v1/house-seeker/listings';
const MAP = '/api/v1/house-seeker/listings/map';
const DETAIL = (id: string) => `/api/v1/house-seeker/listings/${id}`;

let ownerToken: string;
let ownerId: string;
let otherToken: string;
let seekerToken: string;
let caretakerToken: string;
let caretakerId: string;
let moderatorToken: string;
let seq = 0;
const propertyIds: string[] = [];
const userIds: string[] = [];

async function registerAndLogin(role: string): Promise<{ id: string; token: string }> {
  const account = await createMfaAuthenticatedAccount(app, {
    legacyRole: role,
    provisionedRoles: [role],
  });
  userIds.push(account.id);
  return { id: account.id, token: account.accessToken };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

interface CreateOpts {
  category?: string | null;
  typeKey?: string | null;
  propertyType?: string;
  intent?: string | null;
  city?: string | null;
  county?: string | null;
  rent?: number | null;
  status?: string;
  roomStatus?: string; // when set, creates a student room + listing bound to it
}

async function createDraft(opts: CreateOpts = {}): Promise<string> {
  seq += 1;
  const prop = await pool.query(
    `INSERT INTO properties (organisation_id, title, description, property_type, status, address, city, county, country, total_units, latitude, longitude, listing_intent, market_category, property_type_key, intended_audience, created_by)
     VALUES (NULL, $1, 'd', $8, 'published', 'addr', $2, $3, 'KE', 1, -1.29, 36.82, $4, $5, $6, 'general', $7)
     RETURNING id`,
    [`P${seq}`, opts.city === undefined ? 'Nairobi' : opts.city, opts.county === undefined ? 'Nairobi' : opts.county,
      opts.intent === undefined ? 'rent' : opts.intent, opts.category === undefined ? 'residential' : opts.category,
      opts.typeKey === undefined ? 'one_bedroom_apartment' : opts.typeKey, ownerId,
      opts.propertyType ?? 'apartment'],
  );
  const propertyId = prop.rows[0].id as string;
  propertyIds.push(propertyId);
  await pool.query(
    `INSERT INTO property_ownerships (property_id, owner_type, user_id, ownership_share, status, created_by)
     VALUES ($1, 'individual', $2, 100.00, 'active', $2)`,
    [propertyId, ownerId],
  );

  let roomId: string | null = null;
  if (opts.roomStatus) {
    const unit = await pool.query(
      `INSERT INTO units (property_id, unit_number, unit_type, bedrooms, bathrooms, rent_amount, deposit_amount, status, created_by)
       VALUES ($1, 'STUDENT-1', 'one_bedroom', 1, 1, 45000, 0, 'vacant', $2) RETURNING id`,
      [propertyId, ownerId],
    );
    const inventory = await pool.query(
      `INSERT INTO property_inventory_units
         (property_id, rms_unit_id, category, label, status, created_by)
       VALUES ($1, $2, 'student', 'R', 'active', $3) RETURNING id`,
      [propertyId, unit.rows[0]!.id, ownerId],
    );
    const room = await pool.query(
      `INSERT INTO student_rooms (property_id, room_number, status, created_by)
       VALUES ($1, 'R', $2, $3) RETURNING id`,
      [propertyId, opts.roomStatus, ownerId],
    );
    roomId = room.rows[0].id as string;
    await pool.query(
      'UPDATE student_rooms SET unit_id = $2, inventory_unit_id = $3 WHERE id = $1',
      [roomId, unit.rows[0]!.id, inventory.rows[0]!.id],
    );
  }

  await pool.query(
    `INSERT INTO property_listings (property_id, student_room_id, title, description, status, rent_amount, deposit_amount, furnished, images, created_by)
     VALUES ($1, $2, 'L', 'd', $3, $4, 0, false, '["https://example.test/property-1.jpg","https://example.test/property-2.jpg"]'::jsonb, $5)`,
    [propertyId, roomId, opts.status ?? 'draft', opts.rent === undefined ? 45000 : opts.rent, ownerId],
  );
  return propertyId;
}

async function listingIdOf(propertyId: string): Promise<string> {
  const r = await pool.query('SELECT id FROM property_listings WHERE property_id = $1', [propertyId]);
  return r.rows[0].id as string;
}

beforeAll(async () => {
  const owner = await registerAndLogin('landlord');
  ownerToken = owner.token; ownerId = owner.id;
  const other = await registerAndLogin('landlord');
  otherToken = other.token;
  const seeker = await registerAndLogin('house_seeker');
  seekerToken = seeker.token;
  const caretaker = await registerAndLogin('caretaker');
  caretakerToken = caretaker.token; caretakerId = caretaker.id;
  const mod = await registerAndLogin('landlord');
  // The `moderator` platform role is not self-registerable; grant it directly.
  await pool.query(
    `INSERT INTO role_assignments (user_id, role_id, scope) VALUES ($1, 'moderator', 'global') ON CONFLICT DO NOTHING`,
    [mod.id],
  );
  await authz.invalidateUserPermissionCache(mod.id);
  moderatorToken = mod.token;
});

afterAll(async () => {
  const preserved = await pool.query<{ user_id: string }>(
    `SELECT DISTINCT user_id
       FROM (
         SELECT p.created_by AS user_id
           FROM properties p
           JOIN property_listings pl ON pl.property_id = p.id
           JOIN listing_moderation_reviews r ON r.listing_id = pl.id
          WHERE p.id = ANY($1::uuid[])
         UNION
         SELECT r.reviewer_id AS user_id
           FROM listing_moderation_reviews r
           JOIN property_listings pl ON pl.id = r.listing_id
          WHERE pl.property_id = ANY($1::uuid[])
       ) retained`,
    [propertyIds],
  );
  const retainedUsers = new Set(preserved.rows.map((row) => row.user_id));
  const disposableUsers = userIds.filter((id) => !retainedUsers.has(id));
  await pool.query(
    `DELETE FROM property_listings pl
      WHERE pl.property_id = ANY($1::uuid[])
        AND NOT EXISTS (
          SELECT 1 FROM listing_moderation_reviews r WHERE r.listing_id = pl.id
        )`,
    [propertyIds],
  );
  await pool.query(
    `DELETE FROM student_rooms sr
      WHERE sr.property_id = ANY($1::uuid[])
        AND NOT EXISTS (
          SELECT 1 FROM property_listings pl WHERE pl.student_room_id = sr.id
        )`,
    [propertyIds],
  );
  await pool.query('DELETE FROM property_assignments WHERE property_id = ANY($1::uuid[])', [propertyIds]);
  await pool.query(
    `DELETE FROM property_ownerships po
      WHERE po.property_id = ANY($1::uuid[])
        AND NOT EXISTS (SELECT 1 FROM property_listings pl WHERE pl.property_id = po.property_id)`,
    [propertyIds],
  );
  await pool.query(
    `DELETE FROM properties p
      WHERE p.id = ANY($1::uuid[])
        AND NOT EXISTS (SELECT 1 FROM property_listings pl WHERE pl.property_id = p.id)`,
    [propertyIds],
  );
  await pool.query('DELETE FROM role_assignments WHERE user_id = ANY($1::uuid[])', [disposableUsers]);
  await pool.query('DELETE FROM user_roles WHERE user_id = ANY($1::uuid[])', [disposableUsers]);
  await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [disposableUsers]);
});

describe('Publication requirements matrix', () => {
  const cases: { name: string; opts: CreateOpts }[] = [
    { name: 'residential rental', opts: { category: 'residential', typeKey: 'one_bedroom_apartment', intent: 'rent' } },
    { name: 'commercial rental', opts: { category: 'commercial', typeKey: 'office', intent: 'rent' } },
    { name: 'student accommodation', opts: { category: 'student', typeKey: 'student_hostel', intent: 'rent', roomStatus: 'available' } },
    { name: 'short-stay', opts: { category: 'short_stay', typeKey: 'holiday_home', intent: 'short_stay' } },
    { name: 'sale', opts: { category: 'residential', typeKey: 'one_bedroom_apartment', intent: 'sale' } },
  ];
  for (const c of cases) {
    it(`publishes ${c.name}`, async () => {
      const pid = await createDraft(c.opts);
      const id = await listingIdOf(pid);
      const res = await request(app).post(`/api/v1/landlord/listings/${id}/publish`).set(auth(ownerToken)).send({});
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('published');
    });
  }

  it('rejects missing classification with structured details', async () => {
    const pid = await createDraft({ intent: 'rent', category: null, typeKey: null });
    const id = await listingIdOf(pid);
    const res = await request(app).post(`/api/v1/landlord/listings/${id}/publish`).set(auth(ownerToken)).send({});
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('PUBLICATION_VALIDATION_FAILED');
    expect((res.body.details as { code: string }[]).some((d) => d.code === 'CLASSIFICATION_INCOMPLETE')).toBe(true);
  });

  it('rejects invalid category/intent combination', async () => {
    const pid = await createDraft({ category: 'student', typeKey: 'one_bedroom_apartment', intent: 'rent' });
    const id = await listingIdOf(pid);
    const res = await request(app).post(`/api/v1/landlord/listings/${id}/publish`).set(auth(ownerToken)).send({});
    expect(res.status).toBe(422);
    expect((res.body.details as { code: string }[]).some((d) => d.code === 'CLASSIFICATION_INVALID')).toBe(true);
  });

  it('rejects unavailable inventory', async () => {
    const pid = await createDraft({ category: 'student', typeKey: 'student_hostel', intent: 'rent', roomStatus: 'occupied' });
    const id = await listingIdOf(pid);
    const res = await request(app).post(`/api/v1/landlord/listings/${id}/publish`).set(auth(ownerToken)).send({});
    expect(res.status).toBe(422);
    expect((res.body.details as { code: string }[]).some((d) => d.code === 'INVENTORY_UNAVAILABLE')).toBe(true);
  });

  it('rejects missing price', async () => {
    const pid = await createDraft({ rent: null });
    const id = await listingIdOf(pid);
    const res = await request(app).post(`/api/v1/landlord/listings/${id}/publish`).set(auth(ownerToken)).send({});
    expect(res.status).toBe(422);
    expect((res.body.details as { code: string }[]).some((d) => d.code === 'PRICE_MISSING')).toBe(true);
  });

  it('requires 2 managed photos and rejects 6 managed photos', async () => {
    const onePid = await createDraft();
    const oneId = await listingIdOf(onePid);
    await pool.query(
      `INSERT INTO property_media (property_id, type, url, public_id, mime_type, sort_order, uploaded_by)
       VALUES ($1, 'image', 'https://example.test/one.jpg', 'test-one', 'image/jpeg', 0, $2)`,
      [onePid, ownerId],
    );
    await pool.query(
      `UPDATE property_listings SET images = '[]'::jsonb WHERE id = $1`,
      [oneId],
    );
    const oneResult = await request(app)
      .post(`/api/v1/landlord/listings/${oneId}/publish`)
      .set(auth(ownerToken))
      .send({});
    expect(oneResult.status).toBe(422);
    expect(
      (oneResult.body.details as { code: string }[]).some(
        (detail) => detail.code === 'PHOTOGRAPHS_REQUIRED',
      ),
    ).toBe(true);

    const fivePid = await createDraft();
    const fiveId = await listingIdOf(fivePid);
    await pool.query(
      `UPDATE property_listings SET images = '[]'::jsonb WHERE id = $1`,
      [fiveId],
    );
    for (let index = 0; index < 5; index += 1) {
      await pool.query(
        `INSERT INTO property_media (property_id, type, url, public_id, mime_type, sort_order, uploaded_by)
         VALUES ($1, 'image', $2, $3, 'image/jpeg', $4, $5)`,
        [
          fivePid,
          `https://example.test/five-${index}.jpg`,
          `test-five-${index}`,
          index,
          ownerId,
        ],
      );
    }
    const fiveResult = await request(app)
      .post(`/api/v1/landlord/listings/${fiveId}/publish`)
      .set(auth(ownerToken))
      .send({});
    expect(fiveResult.status).toBe(200);

    const sixPid = await createDraft();
    const sixId = await listingIdOf(sixPid);
    await pool.query(
      `UPDATE property_listings SET images = '[]'::jsonb WHERE id = $1`,
      [sixId],
    );
    for (let index = 0; index < 6; index += 1) {
      await pool.query(
        `INSERT INTO property_media (property_id, type, url, public_id, mime_type, sort_order, uploaded_by)
         VALUES ($1, 'image', $2, $3, 'image/jpeg', $4, $5)`,
        [
          sixPid,
          `https://example.test/six-${index}.jpg`,
          `test-six-${index}`,
          index,
          ownerId,
        ],
      );
    }
    const sixResult = await request(app)
      .post(`/api/v1/landlord/listings/${sixId}/publish`)
      .set(auth(ownerToken))
      .send({});
    expect(sixResult.status).toBe(422);
    expect(
      (sixResult.body.details as { code: string }[]).some(
        (detail) => detail.code === 'TOO_MANY_PHOTOGRAPHS',
      ),
    ).toBe(true);
  });
});

describe('Authorization', () => {
  it('forbids a non-owner landlord (IDOR)', async () => {
    const pid = await createDraft();
    const id = await listingIdOf(pid);
    const res = await request(app).post(`/api/v1/landlord/listings/${id}/publish`).set(auth(otherToken)).send({});
    expect(res.status).toBe(403);
  });
  it('forbids a caretaker', async () => {
    const pid = await createDraft();
    await pool.query(`INSERT INTO property_assignments (property_id, user_id, assignment_type, status, assigned_by) VALUES ($1,$2,'caretaker','active',$3)`, [pid, caretakerId, ownerId]);
    const id = await listingIdOf(pid);
    const res = await request(app).post(`/api/v1/landlord/listings/${id}/publish`).set(auth(caretakerToken)).send({});
    expect(res.status).toBe(403);
  });
});

describe('Moderation workflow', () => {
  it('submits, approves (moderator) and records history', async () => {
    const pid = await createDraft();
    const id = await listingIdOf(pid);
    const submit = await request(app).post(`/api/v1/landlord/listings/${id}/submit-review`).set(auth(ownerToken)).send({});
    expect(submit.status).toBe(200);
    expect(submit.body.status).toBe('pending_review');

    const approve = await request(app).post(`/api/v1/landlord/listings/${id}/moderation/approve`).set(auth(moderatorToken)).send({});
    expect(approve.status).toBe(200);
    expect(approve.body.status).toBe('published');

    const hist = await request(app).get(`/api/v1/landlord/listings/${id}/moderation`).set(auth(moderatorToken));
    expect(hist.status).toBe(200);
    expect((hist.body as { decision: string }[]).some((r) => r.decision === 'approved')).toBe(true);
  });

  it('rejects with a required reason and allows resubmission', async () => {
    const pid = await createDraft();
    const id = await listingIdOf(pid);
    await request(app).post(`/api/v1/landlord/listings/${id}/submit-review`).set(auth(ownerToken)).send({});

    const noReason = await request(app).post(`/api/v1/landlord/listings/${id}/moderation/reject`).set(auth(moderatorToken)).send({});
    expect(noReason.status).toBe(400);

    const reject = await request(app).post(`/api/v1/landlord/listings/${id}/moderation/reject`).set(auth(moderatorToken)).send({ reason: 'Blurry photos' });
    expect(reject.status).toBe(200);
    expect(reject.body.status).toBe('rejected');

    const hist = await request(app).get(`/api/v1/landlord/listings/${id}/moderation`).set(auth(moderatorToken));
    expect((hist.body as { reason: string }[]).some((r) => r.reason === 'Blurry photos')).toBe(true);

    const resubmit = await request(app).post(`/api/v1/landlord/listings/${id}/submit-review`).set(auth(ownerToken)).send({});
    expect(resubmit.status).toBe(200);
    expect(resubmit.body.status).toBe('pending_review');
  });

  it('forbids a provider from approving', async () => {
    const pid = await createDraft();
    const id = await listingIdOf(pid);
    await request(app).post(`/api/v1/landlord/listings/${id}/submit-review`).set(auth(ownerToken)).send({});
    const res = await request(app).post(`/api/v1/landlord/listings/${id}/moderation/approve`).set(auth(ownerToken)).send({});
    expect(res.status).toBe(403);
  });
});

describe('Concurrency', () => {
  it('handles concurrent publish attempts without error', async () => {
    const pid = await createDraft();
    const id = await listingIdOf(pid);
    const results = await Promise.all([
      request(app).post(`/api/v1/landlord/listings/${id}/publish`).set(auth(ownerToken)).send({}),
      request(app).post(`/api/v1/landlord/listings/${id}/publish`).set(auth(ownerToken)).send({}),
    ]);
    for (const r of results) expect([200, 409]).toContain(r.status);
  });
});

describe('Public visibility', () => {
  it('hides draft/pending/rejected from search, map and detail', async () => {
    const opts: CreateOpts = { propertyType: 'vis168' };
    const draftPid = await createDraft({ ...opts, status: 'draft' });
    const pendingPid = await createDraft({ ...opts, status: 'pending_review' });
    const rejectedPid = await createDraft({ ...opts, status: 'rejected' });
    const publishedPid = await createDraft({ ...opts, status: 'published' });
    const publishedId = await listingIdOf(publishedPid);

    const search = await request(app).get(SEARCH).query({ propertyType: 'vis168' }).set(auth(seekerToken));
    const ids = (search.body.items as { listingId: string }[]).map((i) => i.listingId);
    expect(ids).toContain(publishedId);
    expect(ids).not.toContain(await listingIdOf(draftPid));
    expect(ids).not.toContain(await listingIdOf(pendingPid));
    expect(ids).not.toContain(await listingIdOf(rejectedPid));

    const map = await request(app).get(MAP).query({ north: -1.2, south: -1.4, east: 36.9, west: 36.7, propertyType: 'vis168' }).set(auth(seekerToken));
    const mapIds = (map.body.items as { listingId: string }[]).map((i) => i.listingId);
    expect(mapIds).toContain(publishedId);
    expect(mapIds).not.toContain(await listingIdOf(pendingPid));

    const detail = await request(app).get(DETAIL(await listingIdOf(pendingPid))).set(auth(seekerToken));
    expect(detail.status).toBe(404);
  });

  it('hides published listings whose regular unit is occupied or reserved', async () => {
    for (const unitStatus of ['occupied', 'reserved']) {
      const seqProperty = await pool.query(
        `INSERT INTO properties (organisation_id, title, description, property_type, status, address, city, county, country, total_units, listing_intent, market_category, property_type_key, created_by)
         VALUES (NULL, $1, 'd', 'apartment', 'published', 'addr', 'Nairobi', 'Nairobi', 'KE', 1, 'rent', 'residential', 'one_bedroom_apartment', $2)
         RETURNING id`,
        [`Inventory ${unitStatus}`, ownerId],
      );
      const propertyId = seqProperty.rows[0].id as string;
      propertyIds.push(propertyId);
      await pool.query(
        `INSERT INTO property_ownerships (property_id, owner_type, user_id, ownership_share, status, created_by)
         VALUES ($1, 'individual', $2, 100.00, 'active', $2)`,
        [propertyId, ownerId],
      );
      const unit = await pool.query(
        `INSERT INTO units (property_id, unit_number, unit_type, bedrooms, bathrooms, rent_amount, deposit_amount, status, created_by)
         VALUES ($1, $2, 'one_bedroom', 1, 1, 45000, 90000, $3, $4)
         RETURNING id`,
        [propertyId, `U-${unitStatus}`, unitStatus, ownerId],
      );
      const listing = await pool.query(
        `INSERT INTO property_listings
           (property_id, unit_id, title, status, rent_amount, deposit_amount, furnished, created_by)
         VALUES ($1, $2, $3, 'published', 45000, 90000, false, $4)
         RETURNING id`,
        [propertyId, unit.rows[0].id, `Occupied ${unitStatus}`, ownerId],
      );
      const listingId = listing.rows[0].id as string;
      const search = await request(app).get(SEARCH).set(auth(seekerToken));
      expect(
        (search.body.items as { listingId: string }[]).some((item) => item.listingId === listingId),
      ).toBe(false);
      expect((await request(app).get(DETAIL(listingId)).set(auth(seekerToken))).status).toBe(404);
    }
  });
});