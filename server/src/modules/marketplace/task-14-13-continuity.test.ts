// Task 14.13 — Tenant marketplace continuity & service ordering integration.
// Verifies that a single authenticated account can (A) search House Seeker
// listings, (B) cannot create an unscoped tenant marketplace request,
// (C) discover service providers, and (D) cannot read another customer's
// service request.
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });

interface Session {
  id: string;
  token: string;
}

function auth(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function registerUser(role: string): Promise<Session> {
  const account = await createMfaAuthenticatedAccount(app, {
    legacyRole: role,
    provisionedRoles: role === 'house_seeker' ? [] : [role],
  });
  if (role === 'house_seeker') {
    await pool.query(
      `INSERT INTO user_roles (user_id, role_id) VALUES ($1, 'house_seeker') ON CONFLICT DO NOTHING`,
      [account.id],
    );
  }
  return { id: account.id, token: account.accessToken };
}

const created = {
  users: [] as string[],
  profiles: [] as string[],
  locations: [] as string[],
};

afterAll(async () => {
  for (const p of created.profiles) {
    await pool.query(`DELETE FROM provider_service_areas WHERE specialized_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM specialized_profiles WHERE id = $1`, [p]);
  }
  // Remove tenancy/participant rows for every user first so units/properties
  // can be deleted regardless of which user created the tenancy.
  for (const u of created.users) {
    await pool.query(`DELETE FROM service_requests WHERE customer_user_id = $1`, [u]);
    await pool.query(`DELETE FROM tenancy_participants WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM tenants WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM tenancies WHERE created_by = $1`, [u]);
  }
  for (const locationId of created.locations) {
    await pool.query('DELETE FROM saved_locations WHERE id = $1', [locationId]);
  }
  for (const u of created.users) {
    await pool.query(`DELETE FROM property_listings WHERE created_by = $1`, [u]);
    await pool.query(`DELETE FROM units WHERE created_by = $1`, [u]);
    await pool.query(`DELETE FROM property_ownerships WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM properties WHERE created_by = $1`, [u]);
    await pool.query(`DELETE FROM user_roles WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM users WHERE id = $1`, [u]);
  }
});

async function createPublishedPropertyAndListing(
  ownerId: string,
): Promise<{ propertyId: string; unitId: string; listingId: string }> {
  const prop = await pool.query(
    `INSERT INTO properties (organisation_id, title, description, property_type, status, address, city, county, country, total_units, latitude, longitude, amenities, images, created_by, published_at)
     VALUES (NULL, $1, $2, 'apartment', 'published', '1 Continuity Way', 'Nairobi', 'Nairobi', 'KE', 1, -1.2921, 36.8219, '[]'::jsonb, '[]'::jsonb, $3, NOW())
     RETURNING id`,
    ['Continuity Apartments', 'A home for continuity tests', ownerId],
  );
  const propertyId = prop.rows[0].id as string;
  await pool.query(
    `INSERT INTO property_ownerships (property_id, owner_type, user_id, ownership_share, status, created_by)
     VALUES ($1, 'individual', $2, 100.00, 'active', $2)`,
    [propertyId, ownerId],
  );
  const unit = await pool.query(
    `INSERT INTO units (property_id, unit_number, unit_type, bedrooms, bathrooms, rent_amount, deposit_amount, status, amenities, created_by)
     VALUES ($1, 'C-1', 'one_bedroom', 1, 1, 40000, 80000, 'vacant', '[]'::jsonb, $2)
     RETURNING id`,
    [propertyId, ownerId],
  );
  const unitId = unit.rows[0].id as string;
  const listing = await pool.query(
    `INSERT INTO property_listings (property_id, unit_id, title, description, status, rent_amount, deposit_amount, available_from, furnished, images, published_at, created_by)
     VALUES ($1, $2, 'Cosy 1BR Continuity', 'Bright and airy', 'published', 40000, 80000, '2026-12-01', TRUE, '[]'::jsonb, NOW(), $3)
     RETURNING id`,
    [propertyId, unitId, ownerId],
  );
  for (let index = 0; index < 2; index += 1) {
    await pool.query(
      `INSERT INTO property_media (property_id, type, url, public_id, mime_type, sort_order, uploaded_by)
       VALUES ($1, 'image', $2, $3, 'image/jpeg', $4, $5)`,
      [propertyId, `https://example.test/continuity-${index}.jpg`, `continuity-${propertyId}-${index}`, index, ownerId],
    );
  }
  return { propertyId, unitId, listingId: listing.rows[0].id as string };
}

async function createPersonalLocation(userId: string): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO saved_locations
       (user_id, location_type, latitude, longitude, location_source, is_confirmed, formatted_address)
     VALUES ($1, 'personal_residential', -1.2864, 36.8172, 'text_entry', TRUE, 'Nairobi')
     RETURNING id`,
    [userId],
  );
  const id = result.rows[0]!.id;
  created.locations.push(id);
  return id;
}

async function createActiveTenancy(
  propertyId: string,
  unitId: string,
  tenantUserId: string,
): Promise<string> {
  const t = await pool.query(
    `INSERT INTO tenancies (property_id, unit_id, tenancy_type, status, start_date, rent_amount, deposit_amount, rent_due_day, created_by)
     VALUES ($1, $2, 'residential', 'active', $3, 40000, 80000, 1, $4) RETURNING id`,
    [propertyId, unitId, new Date(Date.now() + 86400000).toISOString(), tenantUserId],
  );
  const tenancyId = t.rows[0].id as string;
  await pool.query(
    `INSERT INTO tenants (property_id, unit_id, tenancy_id, user_id, full_name, phone, status, created_by)
     VALUES ($1, $2, $3, $4, 'Continuity Tenant', '+254700000000', 'active', $4)`,
    [propertyId, unitId, tenancyId, tenantUserId],
  );
  await pool.query(
    `INSERT INTO tenancy_participants (tenancy_id, user_id, role, is_primary, status, added_by)
     VALUES ($1, $2, 'primary_tenant', TRUE, 'active', $2)`,
    [tenancyId, tenantUserId],
  );
  return tenancyId;
}

async function createApprovedProvider(userId: string, category: string): Promise<string> {
  const p = await pool.query<{ id: string }>(
    `INSERT INTO specialized_profiles (user_id, profile_category, business_name, verification_status)
     VALUES ($1, $2::profile_category, $3, 'approved') RETURNING id`,
    [userId, category, `Biz ${category}`],
  );
  const profileId = p.rows[0]!.id;
  created.profiles.push(profileId);
  await pool.query(
    `INSERT INTO provider_service_areas (specialized_profile_id, country, county, city, latitude, longitude, radius_km, is_active)
     VALUES ($1, 'KE', 'Nairobi', 'Nairobi', -1.2921, 36.8219, 25, TRUE)`,
    [profileId],
  );
  return profileId;
}

describe('Task 14.13 tenant marketplace continuity', () => {
  it('A. active tenant can search House Seeker listings under the same account', async () => {
    const landlord = await registerUser('landlord');
    created.users.push(landlord.id);
    const tenant = await registerUser('tenant');
    created.users.push(tenant.id);
    const { propertyId, unitId, listingId } = await createPublishedPropertyAndListing(landlord.id);
    await createActiveTenancy(propertyId, unitId, tenant.id);

    const res = await request(app)
      .get('/api/v1/house-seeker/listings?county=Nairobi')
      .set(auth(tenant.token));
    expect(res.status).toBe(200);
    const ids = (res.body.items as Array<{ listingId: string }>).map((l) => l.listingId);
    expect(ids).toContain(listingId);
  });

  it('B. active tenancy is not enough without a marketplace property context', async () => {
    const landlord = await registerUser('landlord');
    created.users.push(landlord.id);
    const tenant = await registerUser('tenant');
    created.users.push(tenant.id);
    const { propertyId, unitId } = await createPublishedPropertyAndListing(landlord.id);
    const tenancyId = await createActiveTenancy(propertyId, unitId, tenant.id);

    const before = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM tenancy_participants WHERE user_id = $1`,
      [tenant.id],
    );

    const res = await request(app)
      .post('/api/v1/marketplace/requests')
      .set(auth(tenant.token))
      .send({
        categoryId: 'clean_home',
        title: 'Fix a leaking tap',
        description: 'The kitchen tap keeps dripping and needs a repair',
        details: { rooms: 1 },
        serviceCounty: 'Nairobi',
        serviceCity: 'Nairobi',
      });
    expect(res.status).toBe(403);

    const after = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM tenancy_participants WHERE user_id = $1`,
      [tenant.id],
    );
    expect(after.rows[0]!.count).toBe(before.rows[0]!.count);

    // The original tenancy is still the only active one for this user.
    const tenancies = await pool.query<{ tenancy_id: string }>(
      `SELECT tenancy_id FROM tenancy_participants WHERE user_id = $1`,
      [tenant.id],
    );
    expect(tenancies.rows.map((r) => r.tenancy_id)).toContain(tenancyId);
    expect(tenancies.rows.length).toBe(1);
  });

  it('C. tenant can discover service providers (county) and is rejected without a location', async () => {
    const provider = await registerUser('service_provider');
    created.users.push(provider.id);
    await createApprovedProvider(provider.id, 'moving_service_provider');
    const tenant = await registerUser('tenant');
    created.users.push(tenant.id);

    const ok = await request(app)
      .get('/api/v1/provider/discovery?county=Nairobi&category=moving_service_provider')
      .set(auth(tenant.token));
    expect(ok.status).toBe(200);
    expect(Array.isArray(ok.body.data)).toBe(true);
    expect(ok.body.data.length).toBeGreaterThanOrEqual(1);

    const bad = await request(app)
      .get('/api/v1/provider/discovery?category=moving_service_provider')
      .set(auth(tenant.token));
    expect(bad.status).toBe(400);
  });

  it('D. a tenant cannot read another tenant\'s service request', async () => {
    const owner = await registerUser('house_seeker');
    created.users.push(owner.id);
    const savedLocationId = await createPersonalLocation(owner.id);
    const other = await registerUser('tenant');
    created.users.push(other.id);

    const created1 = await request(app)
      .post('/api/v1/marketplace/requests')
      .set(auth(owner.token))
      .send({
        categoryId: 'clean_home',
        title: 'Private request',
        description: 'This request belongs to the owner tenant only',
        details: { rooms: 1 },
        savedLocationId,
      });
    expect(created1.status).toBe(201);
    const requestId = created1.body.data.id as string;

    const res = await request(app)
      .get(`/api/v1/marketplace/requests/${requestId}`)
      .set(auth(other.token));
    expect([403, 404]).toContain(res.status);
  });
});
