// Task 15.6 — unified property inventory: single-unit, multi-unit and
// mixed-use buildings; sections/floors/blocks; RMS unit linkage; category
// compatibility; duplicate-identifier prevention; cross-property authz; safe
// archive; student/short-stay compatibility; property- and unit-level published
// discovery; RMS/tenancy preservation. Real API + DB.
import { describe, expect, it, afterAll, vi } from 'vitest';
vi.setConfig({ testTimeout: 20000 });
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { authenticateExistingAccountWithMfa } from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });

interface Session { id: string; token: string }
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

async function registerUser(role: string): Promise<Session> {
  const email = `s156_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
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
    // Inventory rows cascade on property delete; ownership explicit.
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
  title: 'Inventory Test Building',
  address: '1 Inventory Ave',
  city: 'Nairobi',
  county: 'Nairobi',
  propertyType: 'apartment',
};

async function createProperty(s: Session, body: Record<string, unknown>) {
  const res = await request(app).post('/api/v1/landlord/properties').set(auth(s.token)).send(body);
  if (res.body?.id) created.properties.push(res.body.id);
  return res;
}

async function createRmsUnit(s: Session, propertyId: string, unitNumber: string) {
  return request(app).post('/api/v1/landlord/units').set(auth(s.token)).send({
    propertyId, unitNumber, unitType: 'one_bedroom', bedrooms: 1, bathrooms: 1, rentAmount: 15000, depositAmount: 15000, status: 'available',
  });
}

async function addPublicationPhotos(propertyId: string, uploadedBy: string) {
  for (const [index, url] of [
    'https://example.com/inventory-photo-1.jpg',
    'https://example.com/inventory-photo-2.jpg',
  ].entries()) {
    await pool.query(
      `INSERT INTO property_media
         (property_id, type, url, public_id, mime_type, sort_order, uploaded_by, created_at, updated_at)
       VALUES ($1, 'image', $2, $3, 'image/jpeg', $4, $5, NOW(), NOW())`,
      [propertyId, url, `inventory-photo-${propertyId}-${index}`, index, uploadedBy],
    );
  }
}

describe('Task 15.6 property inventory schema + migration', () => {
  it('has the inventory tables and columns', async () => {
    const tables = await pool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_name IN ('property_inventory_sections','property_inventory_units')`,
    );
    expect(tables.rows.map((r) => r.table_name).sort()).toEqual(['property_inventory_sections', 'property_inventory_units']);
    const cols = await pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'properties' AND column_name = 'is_mixed_use'`,
    );
    expect(cols.rows.length).toBe(1);
    const linkCols = await pool.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name FROM information_schema.columns WHERE column_name = 'inventory_unit_id' AND table_name IN ('student_rooms','short_stay_availability')`,
    );
    expect(linkCols.rows.length).toBe(2);
  });
});

describe('Task 15.6 single-unit property', () => {
  it('creates a single-unit property with no inventory required', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, listingIntent: 'rent', marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    expect(p.status, JSON.stringify(p.body)).toBe(201);
    const inv = await request(app).get(`/api/v1/landlord/properties/${p.body.id}/inventory`).set(auth(s.token));
    expect(inv.status, JSON.stringify(inv.body)).toBe(200);
    expect(inv.body.units.length).toBe(0);
    expect(inv.body.sections.length).toBe(0);
    expect(inv.body.counts.total).toBe(0);
  });
});

describe('Task 15.6 multi-unit building + sections', () => {
  it('creates sections (floors/blocks) and units under them', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, listingIntent: 'rent', marketCategory: 'residential', propertyTypeKey: 'two_bedroom_apartment', isMixedUse: false });
    expect(p.status).toBe(201);

    const floor = await request(app).post('/api/v1/landlord/inventory-sections').set(auth(s.token)).send({
      propertyId: p.body.id, sectionType: 'floor', name: 'Ground Floor', floorNumber: 0,
    });
    expect(floor.status, JSON.stringify(floor.body)).toBe(201);
    const block = await request(app).post('/api/v1/landlord/inventory-sections').set(auth(s.token)).send({
      propertyId: p.body.id, sectionType: 'block', name: 'Block A',
    });
    expect(block.status).toBe(201);

    const u1 = await request(app).post('/api/v1/landlord/inventory-units').set(auth(s.token)).send({
      propertyId: p.body.id, sectionId: floor.body.id, category: 'residential', unitType: 'two_bedroom_apartment', label: 'Apt 1A', floorNumber: 0,
    });
    expect(u1.status, JSON.stringify(u1.body)).toBe(201);
    const u2 = await request(app).post('/api/v1/landlord/inventory-units').set(auth(s.token)).send({
      propertyId: p.body.id, sectionId: floor.body.id, category: 'residential', unitType: 'one_bedroom_apartment', label: 'Apt 1B', floorNumber: 0,
    });
    expect(u2.status).toBe(201);

    const overview = await request(app).get(`/api/v1/landlord/properties/${p.body.id}/inventory`).set(auth(s.token));
    expect(overview.body.sections.length).toBe(2);
    expect(overview.body.units.length).toBe(2);
    expect(overview.body.counts.byCategory.residential).toBe(2);
  });

  it('rejects a section that does not belong to the property (cross-property)', async () => {
    const owner = await newLandlord();
    const other = await newLandlord();
    const p1 = await createProperty(owner, { ...base, marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    const p2 = await createProperty(other, { ...base, marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    const sec = await request(app).post('/api/v1/landlord/inventory-sections').set(auth(other.token)).send({
      propertyId: p2.body.id, sectionType: 'floor', name: 'First Floor',
    });
    expect(sec.status).toBe(201);
    // Owner of p1 tries to create a unit in p1 referencing other's section.
    const bad = await request(app).post('/api/v1/landlord/inventory-units').set(auth(owner.token)).send({
      propertyId: p1.body.id, sectionId: sec.body.id, category: 'residential', label: 'X1',
    });
    expect(bad.status).toBe(400);
  });

  it('prevents duplicate active unit labels within the same property+section', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, marketCategory: 'residential', propertyTypeKey: 'one_bedroom_apartment' });
    const sec = await request(app).post('/api/v1/landlord/inventory-sections').set(auth(s.token)).send({
      propertyId: p.body.id, sectionType: 'block', name: 'Block B',
    });
    const first = await request(app).post('/api/v1/landlord/inventory-units').set(auth(s.token)).send({
      propertyId: p.body.id, sectionId: sec.body.id, category: 'residential', label: 'Shop G02',
    });
    expect(first.status).toBe(201);
    const dup = await request(app).post('/api/v1/landlord/inventory-units').set(auth(s.token)).send({
      propertyId: p.body.id, sectionId: sec.body.id, category: 'residential', label: 'Shop G02',
    });
    expect(dup.status).toBe(409);
  });

  it('rejects an invalid parent-child (section from another property) at DB level too', async () => {
    const owner = await newLandlord();
    const other = await newLandlord();
    const p1 = await createProperty(owner, { ...base, marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    const p2 = await createProperty(other, { ...base, marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    const sec2 = await request(app).post('/api/v1/landlord/inventory-sections').set(auth(other.token)).send({
      propertyId: p2.body.id, sectionType: 'floor', name: 'Second Floor',
    });
    // Direct DB insert bypassing controller validation must also be rejected.
    await expect(
      pool.query(
        `INSERT INTO property_inventory_units (property_id, section_id, category, label, created_by)
         VALUES ($1, $2, 'residential', 'DB Bad', $3)`,
        [p1.body.id, sec2.body.id, owner.id],
      ),
    ).rejects.toThrow();
  });
});

describe('Task 15.6 mixed-use building', () => {
  it('supports different categories of units in one property', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, {
      ...base, listingIntent: 'rent', marketCategory: 'commercial', propertyTypeKey: 'commercial_building', isMixedUse: true,
    });
    expect(p.status).toBe(201);
    expect(p.body.isMixedUse).toBe(true);

    const shop = await request(app).post('/api/v1/landlord/inventory-units').set(auth(s.token)).send({
      propertyId: p.body.id, category: 'commercial', unitType: 'shop', label: 'Shop G01',
    });
    expect(shop.status, JSON.stringify(shop.body)).toBe(201);
    const office = await request(app).post('/api/v1/landlord/inventory-units').set(auth(s.token)).send({
      propertyId: p.body.id, category: 'commercial', unitType: 'office', label: 'Office 301',
    });
    expect(office.status).toBe(201);
    const apt = await request(app).post('/api/v1/landlord/inventory-units').set(auth(s.token)).send({
      propertyId: p.body.id, category: 'residential', unitType: 'two_bedroom_apartment', label: 'Apt 5A',
    });
    expect(apt.status).toBe(201);

    const overview = await request(app).get(`/api/v1/landlord/properties/${p.body.id}/inventory`).set(auth(s.token));
    expect(overview.body.counts.byCategory.commercial).toBe(2);
    expect(overview.body.counts.byCategory.residential).toBe(1);
  });
});

describe('Task 15.6 RMS unit linkage', () => {
  it('links an inventory unit to an existing RMS unit without duplicating it', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, marketCategory: 'residential', propertyTypeKey: 'one_bedroom_apartment' });
    const rms = await createRmsUnit(s, p.body.id, 'A1');
    expect(rms.status, JSON.stringify(rms.body)).toBe(201);
    const rmsUnitId = rms.body.id;

    const inv = await request(app).post('/api/v1/landlord/inventory-units').set(auth(s.token)).send({
      propertyId: p.body.id, rmsUnitId, category: 'residential', unitType: 'one_bedroom_apartment', label: 'Apt A1',
    });
    expect(inv.status, JSON.stringify(inv.body)).toBe(201);
    expect(inv.body.rmsUnitId).toBe(rmsUnitId);

    // Only one active inventory row may point at the same RMS unit.
    const dup = await request(app).post('/api/v1/landlord/inventory-units').set(auth(s.token)).send({
      propertyId: p.body.id, rmsUnitId, category: 'residential', label: 'Apt A1 dup',
    });
    expect(dup.status).toBe(409);

    // The RMS unit still exists and is unchanged (no duplicate RMS system).
    const units = await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM units WHERE property_id = $1', [p.body.id]);
    expect(units.rows[0]!.count).toBe('1');
  });

  it('rejects linking an RMS unit from another property', async () => {
    const owner = await newLandlord();
    const other = await newLandlord();
    const p1 = await createProperty(owner, { ...base, marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    const p2 = await createProperty(other, { ...base, marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    const rms2 = await createRmsUnit(other, p2.body.id, 'B1');
    const bad = await request(app).post('/api/v1/landlord/inventory-units').set(auth(owner.token)).send({
      propertyId: p1.body.id, rmsUnitId: rms2.body.id, category: 'residential', label: 'Bad',
    });
    expect(bad.status).toBe(400);
  });
});

describe('Task 15.6 authorization', () => {
  it('denies inventory access to a non-owner landlord (IDOR)', async () => {
    const owner = await newLandlord();
    const other = await newLandlord();
    const p = await createProperty(owner, { ...base, marketCategory: 'residential', propertyTypeKey: 'bedsitter' });
    const inv = await request(app).get(`/api/v1/landlord/properties/${p.body.id}/inventory`).set(auth(other.token));
    expect(inv.status).toBe(403);
    const create = await request(app).post('/api/v1/landlord/inventory-units').set(auth(other.token)).send({
      propertyId: p.body.id, category: 'residential', label: 'Nope',
    });
    expect(create.status).toBe(403);
  });
});

describe('Task 15.6 safe archive / deactivation', () => {
  it('archives a unit so it no longer counts as active and frees the label', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, marketCategory: 'residential', propertyTypeKey: 'one_bedroom_apartment' });
    const u = await request(app).post('/api/v1/landlord/inventory-units').set(auth(s.token)).send({
      propertyId: p.body.id, category: 'residential', label: 'Apt 9',
    });
    expect(u.status).toBe(201);
    const arch = await request(app).patch(`/api/v1/landlord/inventory-units/${u.body.id}`).set(auth(s.token)).send({ status: 'archived' });
    expect(arch.status, JSON.stringify(arch.body)).toBe(200);
    expect(arch.body.status).toBe('archived');
    // Label can be reused after archive (partial unique index only covers active).
    const reuse = await request(app).post('/api/v1/landlord/inventory-units').set(auth(s.token)).send({
      propertyId: p.body.id, category: 'residential', label: 'Apt 9',
    });
    expect(reuse.status).toBe(201);
  });

  it('deleting a section does not destroy its units (ON DELETE SET NULL)', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, marketCategory: 'residential', propertyTypeKey: 'one_bedroom_apartment' });
    const sec = await request(app).post('/api/v1/landlord/inventory-sections').set(auth(s.token)).send({
      propertyId: p.body.id, sectionType: 'floor', name: 'First Floor',
    });
    const u = await request(app).post('/api/v1/landlord/inventory-units').set(auth(s.token)).send({
      propertyId: p.body.id, sectionId: sec.body.id, category: 'residential', label: 'Apt 2',
    });
    expect(u.status).toBe(201);
    const del = await request(app).delete(`/api/v1/landlord/inventory-sections/${sec.body.id}`).set(auth(s.token));
    expect(del.status).toBe(204);
    const still = await request(app).get(`/api/v1/landlord/inventory-units/${u.body.id}`).set(auth(s.token));
    expect(still.status).toBe(200);
    expect(still.body.sectionId).toBeNull();
  });
});

describe('Task 15.6 student + short-stay compatibility', () => {
  it('student rooms and short-stay availability remain valid alongside inventory', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, listingIntent: 'rent', marketCategory: 'student', propertyTypeKey: 'student_hostel', studentDetails: { name: 'Hostel' } });
    expect(p.status, JSON.stringify(p.body)).toBe(201);
    // Student room still creatable (existing 15.4 flow unaffected).
    const room = await request(app).post('/api/v1/landlord/student-rooms').set(auth(s.token)).send({
      propertyId: p.body.id, occupancyType: 'single', maxOccupancy: 1, totalBeds: 1, availableBeds: 1,
      pricePerBed: 5000, priceUnit: 'per_bed', priceFrequency: 'monthly', currency: 'KES', status: 'available',
    });
    expect(room.status, JSON.stringify(room.body)).toBe(201);

    // Short-stay property + availability still valid (15.5 flow unaffected).
    const ss = await createProperty(s, { ...base, listingIntent: 'short_stay', marketCategory: 'short_stay', propertyTypeKey: 'serviced_apartment', shortStayDetails: { name: 'SA', furnishedStatus: 'furnished', priceUnit: 'per_property', priceFrequency: 'nightly', advertisedPrice: 8000 } });
    expect(ss.status).toBe(201);
    const avail = await request(app).post('/api/v1/landlord/short-stay-availability').set(auth(s.token)).send({
      propertyId: ss.body.id, startDate: '2026-12-01', endDate: '2026-12-05', status: 'available',
    });
    expect(avail.status, JSON.stringify(avail.body)).toBe(201);

    // Inventory can coexist on the short-stay property too.
    const inv = await request(app).post('/api/v1/landlord/inventory-units').set(auth(s.token)).send({
      propertyId: ss.body.id, category: 'short_stay', unitType: 'serviced_apartment', label: 'Unit 1',
    });
    expect(inv.status).toBe(201);
  });
});

describe('Task 15.6 discovery (property-level + unit-level, published-only)', () => {
  it('publishes property-level and unit-level listings; only published are public', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, listingIntent: 'rent', marketCategory: 'residential', propertyTypeKey: 'one_bedroom_apartment' });
    const rms = await createRmsUnit(s, p.body.id, 'A1');
    expect(rms.status).toBe(201);

    // Property-level listing (whole building).
    const whole = await request(app).post('/api/v1/landlord/listings').set(auth(s.token)).send({
      propertyId: p.body.id, title: 'Whole building', rentAmount: 50000, pricingFrequency: 'monthly', availabilityStatus: 'available',
    });
    expect(whole.status, JSON.stringify(whole.body)).toBe(201);
    created.listings.push(whole.body.id);

    // Unit-level listing (single unit).
    const unit = await request(app).post('/api/v1/landlord/listings').set(auth(s.token)).send({
      propertyId: p.body.id, unitId: rms.body.id, title: 'Apt A1', rentAmount: 15000, pricingFrequency: 'monthly', availabilityStatus: 'available',
    });
    expect(unit.status, JSON.stringify(unit.body)).toBe(201);
    created.listings.push(unit.body.id);

    await addPublicationPhotos(p.body.id, s.id);
    // Publication and discovery still use the legacy RMS value for available units.
    await pool.query(`UPDATE units SET status = 'vacant' WHERE id = $1`, [rms.body.id]);
    const seeker = await registerUser('house_seeker');
    created.users.push(seeker.id);

    // Unpublished → not visible.
    const hidden = await request(app).get(`/api/v1/house-seeker/listings/${whole.body.id}`).set(auth(seeker.token));
    expect(hidden.status).toBe(404);

    const wholePublish = await request(app).post(`/api/v1/landlord/listings/${whole.body.id}/publish`).set(auth(s.token)).send({});
    expect(wholePublish.status, JSON.stringify(wholePublish.body)).toBe(200);
    const unitPublish = await request(app).post(`/api/v1/landlord/listings/${unit.body.id}/publish`).set(auth(s.token)).send({});
    expect(unitPublish.status, JSON.stringify(unitPublish.body)).toBe(200);

    const w = await request(app).get(`/api/v1/house-seeker/listings/${whole.body.id}`).set(auth(seeker.token));
    expect(w.status).toBe(200);
    expect(w.body.unitId).toBeNull();
    const u = await request(app).get(`/api/v1/house-seeker/listings/${unit.body.id}`).set(auth(seeker.token));
    expect(u.status).toBe(200);
    expect(u.body.unitId).toBe(rms.body.id);
    expect(u.body.unitNumber).toBe('A1');
  });

  it('does not duplicate the same listing across search paths', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, listingIntent: 'rent', marketCategory: 'residential', propertyTypeKey: 'one_bedroom_apartment' });
    const listing = await request(app).post('/api/v1/landlord/listings').set(auth(s.token)).send({
      propertyId: p.body.id, title: 'Dedup test', rentAmount: 12000, pricingFrequency: 'monthly', availabilityStatus: 'available',
    });
    expect(listing.status, JSON.stringify(listing.body)).toBe(201);
    created.listings.push(listing.body.id);
    await addPublicationPhotos(p.body.id, s.id);
    const pub = await request(app).post(`/api/v1/landlord/listings/${listing.body.id}/publish`).set(auth(s.token)).send({});
    expect(pub.status, JSON.stringify(pub.body)).toBe(200);
    const row = await pool.query<{ status: string }>('SELECT status FROM property_listings WHERE id = $1', [listing.body.id]);
    expect(row.rows[0]!.status).toBe('published');
    const seeker = await registerUser('house_seeker');
    created.users.push(seeker.id);
    const search = await request(app).get('/api/v1/house-seeker/listings').query({ q: 'Dedup test' }).set(auth(seeker.token));
    expect(search.status).toBe(200);
    const dbCount = await pool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM property_listings pl JOIN properties p ON p.id = pl.property_id WHERE pl.status = 'published' AND pl.title ILIKE '%Dedup test%'`,
    );
    expect(dbCount.rows[0]!.count).toBe('1');
    expect(search.body.total, `body=${JSON.stringify(search.body)}`).toBeGreaterThanOrEqual(1);
    const items = search.body.items as Array<{ listingId: string }>;
    expect(items.length, `items=${JSON.stringify(items.map((i) => i.listingId))}`).toBe(search.body.total);
    const ids = items.map((x) => x.listingId);
    const filtered = ids.filter((id) => id === listing.body.id);
    expect(filtered.length).toBe(1);
  });
});

describe('Task 15.6 RMS / tenancy preservation', () => {
  it('does not alter existing units or create tenancies from inventory', async () => {
    const s = await newLandlord();
    const p = await createProperty(s, { ...base, marketCategory: 'residential', propertyTypeKey: 'one_bedroom_apartment' });
    const rms = await createRmsUnit(s, p.body.id, 'A1');
    const before = await pool.query<{ rent_amount: string; status: string }>('SELECT rent_amount, status FROM units WHERE id = $1', [rms.body.id]);
    await request(app).post('/api/v1/landlord/inventory-units').set(auth(s.token)).send({
      propertyId: p.body.id, rmsUnitId: rms.body.id, category: 'residential', label: 'Apt A1',
    });
    const after = await pool.query<{ rent_amount: string; status: string }>('SELECT rent_amount, status FROM units WHERE id = $1', [rms.body.id]);
    expect(after.rows[0]).toEqual(before.rows[0]);
    const tenancies = await pool.query<{ count: string }>('SELECT count(*)::text AS count FROM tenancies WHERE unit_id = $1', [rms.body.id]);
    expect(tenancies.rows[0]!.count).toBe('0');
  });
});