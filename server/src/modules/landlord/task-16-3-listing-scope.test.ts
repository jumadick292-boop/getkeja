// Task 16.3 — provider listing scope integration: create/update/publish for
// whole-property, unit, student-room and student-bed scopes, plus cross-property
// rejection, mutual-exclusivity, publish eligibility and IDOR/authorization.
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });

let ownerToken: string;
let ownerId: string;
let otherToken: string;
let caretakerToken: string;
let caretakerId: string;
let propertyA: string;
let propertyB: string;
let unitA: string;
let roomA: string;
let bedA: string;
let roomB: string;

const createdListingIds: string[] = [];

async function registerAndLogin(role: string): Promise<{ id: string; token: string }> {
  const account = await createMfaAuthenticatedAccount(app, {
    legacyRole: role,
    provisionedRoles: role === 'landlord' ? ['landlord'] : [role],
  });
  return { id: account.id, token: account.accessToken };
}

function auth(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function createProperty(userId: string, title: string): Promise<string> {
  const result = await pool.query(
    `INSERT INTO properties (organisation_id, title, description, property_type, status, address, city, county, country, total_units, listing_intent, market_category, property_type_key, created_by)
     VALUES (NULL, $1, 'desc', 'apartment', 'draft', 'Addr', 'Nairobi', 'Nairobi', 'KE', 2, 'rent', 'residential', 'one_bedroom_apartment', $2)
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

async function createUnit(propertyId: string, userId: string): Promise<string> {
  const result = await pool.query(
    `INSERT INTO units (property_id, unit_number, unit_type, bedrooms, bathrooms, rent_amount, deposit_amount, status, created_by)
     VALUES ($1, 'A-101', 'one_bedroom', 1, 1, 50000, 100000, 'vacant', $2)
     RETURNING id`,
    [propertyId, userId],
  );
  return result.rows[0].id as string;
}

async function createRoom(propertyId: string, userId: string, status = 'available'): Promise<string> {
  const result = await pool.query(
    `INSERT INTO student_rooms (property_id, room_number, block, occupancy_type, max_occupancy, total_beds, available_beds, occupied_beds, reserved_beds, price_per_bed, price_unit, price_frequency, status, created_by)
     VALUES ($1, 'R-1', 'North', 'single', 1, 1, 1, 0, 0, 4500, 'per_bed', 'monthly', $2, $3)
     RETURNING id`,
    [propertyId, status, userId],
  );
  return result.rows[0].id as string;
}

async function createBed(roomId: string, propertyId: string, userId: string, status = 'available'): Promise<string> {
  const result = await pool.query(
    `INSERT INTO student_beds (room_id, property_id, label, bed_type, status, price, price_unit, created_by)
     VALUES ($1, $2, 'Bed 1', 'single', $3, 4500, 'per_bed', $4)
     RETURNING id`,
    [roomId, propertyId, status, userId],
  );
  return result.rows[0].id as string;
}

async function createListing(body: Record<string, unknown>, token = ownerToken) {
  const res = await request(app)
    .post('/api/v1/landlord/listings')
    .set(auth(token))
    .send(body);
  if (res.status === 201 && res.body?.listing?.id) {
    createdListingIds.push(res.body.id);
  }
  return res;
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

  propertyA = await createProperty(ownerId, 'Property A');
  propertyB = await createProperty(ownerId, 'Property B');
  unitA = await createUnit(propertyA, ownerId);
  roomA = await createRoom(propertyA, ownerId);
  const roomInventory = await pool.query(
    `INSERT INTO property_inventory_units
       (property_id, rms_unit_id, category, label, status, created_by)
     VALUES ($1, $2, 'student', 'R-1', 'active', $3)
     RETURNING id`,
    [propertyA, unitA, ownerId],
  );
  await pool.query(
    `UPDATE student_rooms SET unit_id = $2, inventory_unit_id = $3 WHERE id = $1`,
    [roomA, unitA, roomInventory.rows[0]!.id],
  );
  bedA = await createBed(roomA, propertyA, ownerId);
  roomB = await createRoom(propertyB, ownerId);

  // Caretaker has an active assignment (basic property visibility) but must not
  // be able to manage listings.
  await pool.query(
    `INSERT INTO property_assignments (property_id, user_id, assignment_type, status, assigned_by)
     VALUES ($1, $2, 'caretaker', 'active', $3)`,
    [propertyA, caretakerId, ownerId],
  );
});

afterAll(async () => {
  for (const id of createdListingIds) {
    await pool.query('DELETE FROM property_listings WHERE id = $1', [id]);
  }
  await pool.query('DELETE FROM student_beds WHERE property_id = ANY($1)', [[propertyA, propertyB]]);
  await pool.query('DELETE FROM student_rooms WHERE property_id = ANY($1)', [[propertyA, propertyB]]);
  await pool.query('DELETE FROM property_inventory_units WHERE property_id = ANY($1)', [[propertyA, propertyB]]);
  await pool.query('DELETE FROM units WHERE property_id = ANY($1)', [[propertyA, propertyB]]);
  await pool.query('DELETE FROM property_ownerships WHERE property_id = ANY($1)', [[propertyA, propertyB]]);
  await pool.query('DELETE FROM properties WHERE id = ANY($1)', [[propertyA, propertyB]]);
  await pool.query('DELETE FROM users WHERE id = ANY($1)', [[ownerId, caretakerId]]);
});

describe('Task 16.3 listing scope — create', () => {
  it('creates a whole-property listing (no inventory reference)', async () => {
    const res = await createListing({
      propertyId: propertyA,
      title: 'Whole property',
      rentAmount: 12000,
    });
    expect(res.status).toBe(201);
    expect(res.body.unitId ?? null).toBeNull();
    expect(res.body.studentRoomId ?? null).toBeNull();
    expect(res.body.studentBedId ?? null).toBeNull();
  });

  it('creates a unit listing', async () => {
    const res = await createListing({
      propertyId: propertyA,
      title: 'Unit listing',
      rentAmount: 50000,
      unitId: unitA,
    });
    expect(res.status).toBe(201);
    expect(res.body.unitId).toBe(unitA);
  });

  it('creates a student-room listing', async () => {
    const res = await createListing({
      propertyId: propertyA,
      title: 'Room listing',
      rentAmount: 4500,
      studentRoomId: roomA,
    });
    expect(res.status).toBe(201);
    expect(res.body.studentRoomId).toBe(roomA);
    expect(res.body.unitId ?? null).toBeNull();
  });

  it('creates a student-bed listing', async () => {
    const res = await createListing({
      propertyId: propertyA,
      title: 'Bed listing',
      rentAmount: 4500,
      studentBedId: bedA,
    });
    expect(res.status).toBe(201);
    expect(res.body.studentBedId).toBe(bedA);
  });
});

describe('Task 16.3 listing scope — update', () => {
  it('switches a whole-property listing to a room listing', async () => {
    const created = await createListing({
      propertyId: propertyA,
      title: 'To become room',
      rentAmount: 4500,
    });
    const id = created.body.id as string;
    const res = await request(app)
      .patch(`/api/v1/landlord/listings/${id}`)
      .set(auth(ownerToken))
      .send({ studentRoomId: roomA, title: 'Now a room' });
    expect(res.status).toBe(200);
    expect(res.body.studentRoomId).toBe(roomA);
    expect(res.body.title).toBe('Now a room');
  });

  it('switches a room listing to a bed listing and clears the room', async () => {
    const created = await createListing({
      propertyId: propertyA,
      title: 'Room to bed',
      rentAmount: 4500,
      studentRoomId: roomA,
    });
    const id = created.body.id as string;
    const res = await request(app)
      .patch(`/api/v1/landlord/listings/${id}`)
      .set(auth(ownerToken))
      .send({ studentBedId: bedA, studentRoomId: null });
    expect(res.status).toBe(200);
    expect(res.body.studentBedId).toBe(bedA);
    expect(res.body.studentRoomId ?? null).toBeNull();
  });

  it('preserves unrelated fields when only scope changes', async () => {
    const created = await createListing({
      propertyId: propertyA,
      title: 'Preserve me',
      rentAmount: 4500,
      description: 'keep this',
      furnished: true,
    });
    const id = created.body.id as string;
    const res = await request(app)
      .patch(`/api/v1/landlord/listings/${id}`)
      .set(auth(ownerToken))
      .send({ studentRoomId: roomA });
    expect(res.status).toBe(200);
    expect(res.body.description).toBe('keep this');
    expect(res.body.furnished).toBe(true);
    expect(res.body.rentAmount).toBe(4500);
  });
});

describe('Task 16.3 listing scope — publish eligibility', () => {
  it('publishes an eligible room listing', async () => {
    const created = await createListing({
      propertyId: propertyA,
      title: 'Publishable room',
      rentAmount: 4500,
      studentRoomId: roomA,
      images: {
        primary: 'https://example.test/room-1.jpg',
        gallery: 'https://example.test/room-2.jpg',
      },
    });
    const id = created.body.id as string;
    const res = await request(app)
      .post(`/api/v1/landlord/listings/${id}/publish`)
      .set(auth(ownerToken))
      .send({});
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.status).toBe('published');
  });

  it('rejects publishing a room that is no longer available', async () => {
    const unavailableRoom = await createRoom(propertyA, ownerId, 'occupied');
    const created = await createListing({
      propertyId: propertyA,
      title: 'Unavailable room',
      rentAmount: 4500,
      studentRoomId: unavailableRoom,
    });
    const id = created.body.id as string;
    const res = await request(app)
      .post(`/api/v1/landlord/listings/${id}/publish`)
      .set(auth(ownerToken))
      .send({});
    expect(res.status).toBe(422);
    // Draft is preserved (still a draft, not published).
    const fetched = await request(app)
      .get(`/api/v1/landlord/listings/${id}`)
      .set(auth(ownerToken));
    expect(fetched.body.status).toBe('draft');
    await pool.query('DELETE FROM student_rooms WHERE id = $1', [unavailableRoom]);
  });

  it('rejects publishing an occupied regular unit', async () => {
    await pool.query('UPDATE units SET status = $2 WHERE id = $1', [unitA, 'occupied']);
    const created = await createListing({
      propertyId: propertyA,
      title: 'Occupied unit',
      rentAmount: 50000,
      unitId: unitA,
    });
    const id = created.body.id as string;
    const res = await request(app)
      .post(`/api/v1/landlord/listings/${id}/publish`)
      .set(auth(ownerToken))
      .send({});
    expect(res.status).toBe(422);
    await pool.query('UPDATE units SET status = $2 WHERE id = $1', [unitA, 'vacant']);
  });

  it('rejects publishing a reserved regular unit', async () => {
    await pool.query('UPDATE units SET status = $2 WHERE id = $1', [unitA, 'reserved']);
    const created = await createListing({
      propertyId: propertyA,
      title: 'Reserved unit',
      rentAmount: 50000,
      unitId: unitA,
    });
    const id = created.body.id as string;
    const res = await request(app)
      .post(`/api/v1/landlord/listings/${id}/publish`)
      .set(auth(ownerToken))
      .send({});
    expect(res.status).toBe(422);
    await pool.query('UPDATE units SET status = $2 WHERE id = $1', [unitA, 'vacant']);
  });
});

describe('Task 16.3 listing scope — validation & security', () => {
  it('rejects a cross-property room reference', async () => {
    const res = await createListing({
      propertyId: propertyA,
      title: 'Cross property',
      rentAmount: 4500,
      studentRoomId: roomB,
    });
    expect(res.status).toBe(422);
  });

  it('rejects mutually conflicting inventory references', async () => {
    const res = await createListing({
      propertyId: propertyA,
      title: 'Conflicting',
      rentAmount: 4500,
      unitId: unitA,
      studentRoomId: roomA,
    });
    expect(res.status).toBe(400);
  });

  it('rejects a cross-property unit reference', async () => {
    const otherUnit = await createUnit(propertyB, ownerId);
    const res = await createListing({
      propertyId: propertyA,
      title: 'Cross unit',
      rentAmount: 50000,
      unitId: otherUnit,
    });
    expect(res.status).toBe(422);
    await pool.query('DELETE FROM units WHERE id = $1', [otherUnit]);
  });

  it('forbids an unrelated landlord from updating a listing (IDOR)', async () => {
    const created = await createListing({
      propertyId: propertyA,
      title: 'Owned',
      rentAmount: 4500,
      studentRoomId: roomA,
    });
    const id = created.body.id as string;
    const res = await request(app)
      .patch(`/api/v1/landlord/listings/${id}`)
      .set(auth(otherToken))
      .send({ title: 'hijacked' });
    expect([403, 404]).toContain(res.status);
  });

  it('forbids an unrelated landlord from publishing a listing (IDOR)', async () => {
    const created = await createListing({
      propertyId: propertyA,
      title: 'Owned publish',
      rentAmount: 4500,
      studentRoomId: roomA,
    });
    const id = created.body.id as string;
    const res = await request(app)
      .post(`/api/v1/landlord/listings/${id}/publish`)
      .set(auth(otherToken))
      .send({});
    expect([403, 404]).toContain(res.status);
  });

  it('forbids a caretaker (with property access) from creating a listing', async () => {
    const res = await createListing(
      {
        propertyId: propertyA,
        title: 'Caretaker attempt',
        rentAmount: 4500,
        studentRoomId: roomA,
      },
      caretakerToken,
    );
    expect(res.status).toBe(403);
  });

  it('forbids an assigned caretaker from changing or deleting the property itself', async () => {
    const before = await pool.query<{ title: string }>(
      `SELECT title FROM properties WHERE id = $1`,
      [propertyA],
    );
    const update = await request(app)
      .patch(`/api/v1/landlord/properties/${propertyA}`)
      .set(auth(caretakerToken))
      .send({ title: 'Unauthorized caretaker edit' });
    expect(update.status).toBe(403);

    const remove = await request(app)
      .delete(`/api/v1/landlord/properties/${propertyA}`)
      .set(auth(caretakerToken));
    expect(remove.status).toBe(403);
    const after = await pool.query<{ title: string }>(
      `SELECT title FROM properties WHERE id = $1`,
      [propertyA],
    );
    expect(after.rows[0]?.title).toBe(before.rows[0]?.title);
  });

  it('allows the recorded property owner to update the property', async () => {
    const update = await request(app)
      .patch(`/api/v1/landlord/properties/${propertyA}`)
      .set(auth(ownerToken))
      .send({ title: 'Owner authorized update' });
    expect(update.status).toBe(200);
    expect(update.body.title).toBe('Owner authorized update');
  });

  it('requires listing-management authority for structural unit changes', async () => {
    const before = await pool.query<{ rent_amount: string }>(
      `SELECT rent_amount::text FROM units WHERE id = $1`,
      [unitA],
    );
    const caretakerUpdate = await request(app)
      .patch(`/api/v1/landlord/units/${unitA}`)
      .set(auth(caretakerToken))
      .send({ rentAmount: 1 });
    expect(caretakerUpdate.status).toBe(403);
    const afterDeniedUpdate = await pool.query<{ rent_amount: string }>(
      `SELECT rent_amount::text FROM units WHERE id = $1`,
      [unitA],
    );
    expect(afterDeniedUpdate.rows[0]?.rent_amount).toBe(before.rows[0]?.rent_amount);

    const ownerUpdate = await request(app)
      .patch(`/api/v1/landlord/units/${unitA}`)
      .set(auth(ownerToken))
      .send({ rentAmount: 51000 });
    expect(ownerUpdate.status).toBe(200);
  });

  it('forbids a caretaker from publishing a listing', async () => {
    const created = await createListing({
      propertyId: propertyA,
      title: 'Caretaker publish',
      rentAmount: 4500,
      studentRoomId: roomA,
    });
    const id = created.body.id as string;
    const res = await request(app)
      .post(`/api/v1/landlord/listings/${id}/publish`)
      .set(auth(caretakerToken))
      .send({});
    expect(res.status).toBe(403);
  });
});
