// Task 15.4 — student accommodation: classification, structured
// student_details, real room + bed-space inventory, capacity/price validation,
// facilities persistence, ownership/delegated access, public discovery, duplicate
// occupancy prevention and RMS/legacy compatibility. Real API + DB.
import { describe, expect, it, afterAll, vi } from 'vitest';
vi.setConfig({ testTimeout: 20000 });
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { authenticateExistingAccountWithMfa } from '../../test-fixtures/mfa-authenticated-account.js';
import {
  STUDENT_FACILITIES,
  PRICE_UNITS,
  BED_STATUSES,
  applicableRoomCharacteristics,
  isStudentType,
  validateStudentDetails,
  validateRoomInventory,
  validateBedInventory,
} from './student.js';
import { PROPERTY_TYPES, validateClassification } from './classification.js';

const app = createApp({ nodeEnv: 'test' });

interface Session { id: string; token: string }
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

async function registerUser(role: string): Promise<Session> {
  const email = `s154_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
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
    // student_beds/rooms cascade on property delete; media/ownership explicit.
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
  title: 'Student Hostel Test',
  address: '1 Campus Rd',
  city: 'Nairobi',
  county: 'Nairobi',
  propertyType: 'apartment',
  listingIntent: 'rent',
  marketCategory: 'student',
  intendedAudience: 'students',
};

async function createProperty(s: Session, body: Record<string, unknown>) {
  return request(app).post('/api/v1/landlord/properties').set(auth(s.token)).send(body);
}

describe('Task 15.4 student taxonomy', () => {
  it('classification supports the student accommodation types', () => {
    const keys = PROPERTY_TYPES.filter((t) => t.category === 'student').map((t) => t.key);
    expect(keys).toEqual(expect.arrayContaining([
      'student_hostel', 'student_residence', 'single_student_room',
      'shared_student_room', 'student_studio', 'student_bedsitter',
      'student_apartment', 'student_bed_space',
    ]));
    // A hostel is a student type, not residential.
    expect(isStudentType('student_hostel')).toBe(true);
    expect(isStudentType('bedsitter')).toBe(false);
    expect(validateClassification({ listingIntent: 'rent', marketCategory: 'student', propertyTypeKey: 'student_hostel' }).valid).toBe(true);
    // A residential type under the student category is rejected.
    expect(validateClassification({ listingIntent: 'rent', marketCategory: 'student', propertyTypeKey: 'bedsitter' }).valid).toBe(false);
  });

  it('exposes a structured student facilities taxonomy and price units', () => {
    expect(STUDENT_FACILITIES.length).toBeGreaterThanOrEqual(20);
    expect(STUDENT_FACILITIES.map((f) => f.key)).toEqual(expect.arrayContaining([
      'study_room', 'wifi', 'backup_power', 'hot_showers', 'cctv', 'fire_safety',
    ]));
    expect(PRICE_UNITS.map((p) => p.key)).toEqual(expect.arrayContaining(['per_room', 'per_bed', 'per_property', 'per_person']));
    expect(BED_STATUSES.map((b) => b.key)).toContain('occupied');
  });

  it('applicableRoomCharacteristics varies by student type', () => {
    expect(applicableRoomCharacteristics('student_hostel')).toContain('totalBeds');
    expect(applicableRoomCharacteristics('student_hostel')).toContain('sharedKitchen');
    expect(applicableRoomCharacteristics('single_student_room')).toContain('studyDesk');
    expect(applicableRoomCharacteristics('bedsitter')).toEqual([]);
  });

  it('validates student details and rejects non-student types / unknown facilities', () => {
    expect(validateStudentDetails({ facilities: ['teleporter'] }, 'student_hostel').valid).toBe(false);
    expect(validateStudentDetails({ genderPolicy: 'any' }, 'bedsitter').valid).toBe(false);
    expect(validateStudentDetails({ advertisedPrice: 12000 }, 'student_hostel').valid).toBe(false); // missing priceUnit
    expect(validateStudentDetails({ advertisedPrice: 12000, priceUnit: 'per_room', priceFrequency: 'monthly' }, 'student_hostel').valid).toBe(true);
  });

  it('validates room inventory capacity and price unit', () => {
    const ok = validateRoomInventory({ occupancyType: 'shared', maxOccupancy: 4, totalBeds: 4, availableBeds: 2, occupiedBeds: 2, reservedBeds: 0, priceUnit: 'per_room', priceFrequency: 'monthly', pricePerRoom: 12000 });
    expect(ok.valid).toBe(true);
    // available + occupied + reserved > total
    const over = validateRoomInventory({ occupancyType: 'shared', maxOccupancy: 4, totalBeds: 4, availableBeds: 3, occupiedBeds: 2, reservedBeds: 0, priceUnit: 'per_room', priceFrequency: 'monthly', pricePerRoom: 12000 });
    expect(over.valid).toBe(false);
    // per-bed price requires pricePerBed
    const perBedMissing = validateRoomInventory({ occupancyType: 'shared', maxOccupancy: 4, totalBeds: 4, availableBeds: 4, occupiedBeds: 0, reservedBeds: 0, priceUnit: 'per_bed', priceFrequency: 'monthly' });
    expect(perBedMissing.valid).toBe(false);
    // maxOccupancy > totalBeds
    const badOcc = validateRoomInventory({ occupancyType: 'single', maxOccupancy: 5, totalBeds: 4, availableBeds: 4, occupiedBeds: 0, reservedBeds: 0, priceUnit: 'per_room', priceFrequency: 'monthly', pricePerRoom: 9000 });
    expect(badOcc.valid).toBe(false);
  });

  it('validates bed inventory occupant rules', () => {
    expect(validateBedInventory({ status: 'occupied' }).valid).toBe(false);
    expect(validateBedInventory({ status: 'available', occupantRef: '00000000-0000-0000-0000-000000000001' }).valid).toBe(false);
    expect(validateBedInventory({ status: 'occupied', occupantRef: '00000000-0000-0000-0000-000000000001' }).valid).toBe(true);
  });
});

describe('Task 15.4 student property API + inventory', () => {
  it('creates a hostel with structured student details and persists them', async () => {
    const s = await newLandlord();
    const r = await createProperty(s, {
      ...base,
      propertyTypeKey: 'student_hostel',
      studentDetails: {
        name: 'Acacia Hostel',
        genderPolicy: 'female',
        furnishedStatus: 'furnished',
        condition: 'good',
        availabilityStatus: 'available',
        minStay: 1,
        maxStay: 12,
        stayUnit: 'monthly',
        institutionName: 'University of Nairobi',
        campusName: 'Main Campus',
        distanceToCampus: 1.2,
        distanceUnit: 'km',
        facilities: ['study_room', 'wifi', 'backup_power', 'hot_showers', 'cctv'],
        advertisedPrice: 15000,
        priceUnit: 'per_bed',
        priceFrequency: 'monthly',
        currency: 'KES',
      },
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    created.properties.push(r.body.id);
    expect(r.body.studentDetails.name).toBe('Acacia Hostel');
    expect(r.body.studentDetails.facilities).toContain('wifi');
    // Residential/commercial details remain null.
    expect(r.body.residentialDetails ?? null).toBeNull();
    expect(r.body.commercialDetails ?? null).toBeNull();

    const get = await request(app).get(`/api/v1/landlord/properties/${r.body.id}`).set(auth(s.token));
    expect(get.status).toBe(200);
    expect(get.body.studentDetails.distanceToCampus).toBe(1.2);
  });

  it('rejects a student listing whose type is residential', async () => {
    const s = await newLandlord();
    const r = await createProperty(s, { ...base, propertyTypeKey: 'bedsitter', studentDetails: { genderPolicy: 'any' } });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('student');
  });

  it('creates rooms and bed spaces and reflects capacity in the inventory summary', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, propertyTypeKey: 'student_hostel', studentDetails: { name: 'Inventory Hostel' } });
    expect(p.status).toBe(201);
    created.properties.push(p.body.id);
    const propertyId = p.body.id;

    const room = await request(app).post('/api/v1/landlord/student-rooms').set(auth(s.token)).send({
      propertyId, roomNumber: 'A1', block: 'A', floorNumber: 1,
      occupancyType: 'shared', maxOccupancy: 4, totalBeds: 4,
      availableBeds: 3, occupiedBeds: 1, reservedBeds: 0,
      priceUnit: 'per_room', priceFrequency: 'monthly', pricePerRoom: 12000,
    });
    expect(room.status, JSON.stringify(room.body)).toBe(201);
    const roomId = room.body.id;
    expect(room.body.availableBeds).toBe(3);

    // Add individual beds (one occupied referencing an occupant).
    const bed1 = await request(app).post(`/api/v1/landlord/student-rooms/${roomId}/beds`).set(auth(s.token)).send({ label: 'A1-1', status: 'occupied', occupantRef: '00000000-0000-0000-0000-0000000000aa' });
    expect(bed1.status, JSON.stringify(bed1.body)).toBe(201);
    const bed2 = await request(app).post(`/api/v1/landlord/student-rooms/${roomId}/beds`).set(auth(s.token)).send({ label: 'A1-2', status: 'available' });
    expect(bed2.status).toBe(201);

    const inv = await request(app).get(`/api/v1/landlord/properties/${propertyId}/student-inventory`).set(auth(s.token));
    expect(inv.status, JSON.stringify(inv.body)).toBe(200);
    expect(inv.body.summary.totalBeds).toBe(4);
    expect(inv.body.summary.availableBeds).toBe(3);
    expect(inv.body.rooms.length).toBe(1);
  });

  it('rejects capacity overflow at the API layer', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, propertyTypeKey: 'student_hostel' });
    created.properties.push(p.body.id);
    const r = await request(app).post('/api/v1/landlord/student-rooms').set(auth(s.token)).send({
      propertyId: p.body.id, occupancyType: 'shared', maxOccupancy: 4, totalBeds: 4,
      availableBeds: 3, occupiedBeds: 2, reservedBeds: 0,
      priceUnit: 'per_room', priceFrequency: 'monthly', pricePerRoom: 12000,
    });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('exceed');
  });

  it('distinguishes price per room from price per bed', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, propertyTypeKey: 'student_hostel' });
    created.properties.push(p.body.id);
    const perRoom = await request(app).post('/api/v1/landlord/student-rooms').set(auth(s.token)).send({
      propertyId: p.body.id, roomNumber: 'R1', occupancyType: 'shared', maxOccupancy: 4, totalBeds: 4,
      availableBeds: 4, occupiedBeds: 0, reservedBeds: 0,
      priceUnit: 'per_room', priceFrequency: 'monthly', pricePerRoom: 12000,
    });
    expect(perRoom.status).toBe(201);
    expect(perRoom.body.priceUnit).toBe('per_room');
    expect(Number(perRoom.body.pricePerRoom)).toBe(12000);
    expect(perRoom.body.pricePerBed ?? null).toBeNull();

    const perBed = await request(app).post('/api/v1/landlord/student-rooms').set(auth(s.token)).send({
      propertyId: p.body.id, roomNumber: 'R2', occupancyType: 'shared', maxOccupancy: 4, totalBeds: 4,
      availableBeds: 4, occupiedBeds: 0, reservedBeds: 0,
      priceUnit: 'per_bed', priceFrequency: 'monthly', pricePerBed: 3000,
    });
    expect(perBed.status).toBe(201);
    expect(perBed.body.priceUnit).toBe('per_bed');
    expect(Number(perBed.body.pricePerBed)).toBe(3000);
  });

  it('prevents the same occupant being assigned to two active beds', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, propertyTypeKey: 'student_hostel' });
    created.properties.push(p.body.id);
    const room = await request(app).post('/api/v1/landlord/student-rooms').set(auth(s.token)).send({
      propertyId: p.body.id, occupancyType: 'shared', maxOccupancy: 2, totalBeds: 2,
      availableBeds: 2, occupiedBeds: 0, reservedBeds: 0,
      priceUnit: 'per_bed', priceFrequency: 'monthly', pricePerBed: 3000,
    });
    const roomId = room.body.id;
    const occ = '00000000-0000-0000-0000-0000000000bb';
    const b1 = await request(app).post(`/api/v1/landlord/student-rooms/${roomId}/beds`).set(auth(s.token)).send({ label: 'B1', status: 'occupied', occupantRef: occ });
    expect(b1.status).toBe(201);
    const b2 = await request(app).post(`/api/v1/landlord/student-rooms/${roomId}/beds`).set(auth(s.token)).send({ label: 'B2', status: 'occupied', occupantRef: occ });
    expect(b2.status).toBe(409);
  });

  it('denies cross-property inventory access to another landlord', async () => {
    const owner = await newLandlord();
    const other = await newLandlord();
    const p = await createProperty(owner, { ...base, propertyTypeKey: 'student_hostel' });
    created.properties.push(p.body.id);
    const room = await request(app).post('/api/v1/landlord/student-rooms').set(auth(owner.token)).send({
      propertyId: p.body.id, occupancyType: 'single', maxOccupancy: 1, totalBeds: 1,
      availableBeds: 1, occupiedBeds: 0, reservedBeds: 0,
      priceUnit: 'per_room', priceFrequency: 'monthly', pricePerRoom: 9000,
    });
    const roomId = room.body.id;
    // Other landlord cannot read the room.
    const get = await request(app).get(`/api/v1/landlord/student-rooms/${roomId}`).set(auth(other.token));
    expect(get.status).toBe(403);
    // Other landlord cannot add a bed to it.
    const add = await request(app).post(`/api/v1/landlord/student-rooms/${roomId}/beds`).set(auth(other.token)).send({ status: 'available' });
    expect(add.status).toBe(403);
  });

  it('exposes available bed spaces and price unit in public discovery', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, propertyTypeKey: 'student_hostel', studentDetails: { name: 'Discoverable Hostel', priceUnit: 'per_bed' } });
    created.properties.push(p.body.id);
    const room = await request(app).post('/api/v1/landlord/student-rooms').set(auth(s.token)).send({
      propertyId: p.body.id, occupancyType: 'shared', maxOccupancy: 4, totalBeds: 4,
      availableBeds: 3, occupiedBeds: 1, reservedBeds: 0,
      priceUnit: 'per_bed', priceFrequency: 'monthly', pricePerBed: 3500,
    });
    expect(room.status).toBe(201);
    const listing = await request(app).post('/api/v1/landlord/listings').set(auth(s.token)).send({
      propertyId: p.body.id, title: 'Bed space near campus', rentAmount: 3500, pricingFrequency: 'monthly', availabilityStatus: 'available',
    });
    expect(listing.status, JSON.stringify(listing.body)).toBe(201);
    created.listings.push(listing.body.id);
    for (let index = 0; index < 2; index += 1) {
      await pool.query(
        `INSERT INTO property_media (property_id, type, url, public_id, mime_type, sort_order, uploaded_by)
         VALUES ($1, 'image', $2, $3, 'image/jpeg', $4, $5)`,
        [p.body.id, `https://example.test/student-${index}.jpg`, `student-photo-${p.body.id}-${index}`, index, s.id],
      );
    }
    const pub = await request(app).post(`/api/v1/landlord/listings/${listing.body.id}/publish`).set(auth(s.token)).send({});
    expect(pub.status, JSON.stringify(pub.body)).toBe(200);

    // House seeker (any authenticated user) retrieves the public detail.
    const seeker = await registerUser('house_seeker');
    created.users.push(seeker.id);
    const detail = await request(app).get(`/api/v1/house-seeker/listings/${listing.body.id}`).set(auth(seeker.token));
    expect(detail.status, JSON.stringify(detail.body)).toBe(200);
    expect(detail.body.availableBeds).toBe(3);
    expect(detail.body.studentPriceUnit).toBe('per_bed');
    expect(detail.body.studentDetails.name).toBe('Discoverable Hostel');
  });

  it('preserves RMS property identity and legacy rows (no units altered)', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, propertyTypeKey: 'student_residence', studentDetails: { name: 'RMS Safe' } });
    created.properties.push(p.body.id);
    // Property id is a stable UUID; no units were created for the student property.
    const units = await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM units WHERE property_id = $1', [p.body.id]);
    expect(units.rows[0]!.count).toBe('0');
    // The property_type legacy column is preserved (apartment) alongside the new key.
    const row = await pool.query<{ property_type: string; property_type_key: string }>('SELECT property_type, property_type_key FROM properties WHERE id = $1', [p.body.id]);
    expect(row.rows[0]!.property_type).toBe('apartment');
    expect(row.rows[0]!.property_type_key).toBe('student_residence');
  });
});