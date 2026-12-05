import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });
const createdUserIds: string[] = [];
const createdProfileIds: string[] = [];
const createdOrganizationIds: string[] = [];

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

afterAll(async () => {
  if (createdProfileIds.length) {
    await pool.query('DELETE FROM provider_service_offerings WHERE specialized_profile_id = ANY($1::uuid[])', [createdProfileIds]);
    await pool.query('DELETE FROM specialized_profiles WHERE id = ANY($1::uuid[])', [createdProfileIds]);
  }
  if (createdUserIds.length) {
    await pool.query('DELETE FROM role_assignments WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
    await pool.query('DELETE FROM user_roles WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
    await pool.query('DELETE FROM user_login_identities WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
    await pool.query('DELETE FROM mfa_recovery_codes WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
    await pool.query('DELETE FROM mfa_totp_secrets WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
    await pool.query('DELETE FROM mfa_methods WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
    await pool.query('DELETE FROM auth_sessions WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
    await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
  }
  if (createdOrganizationIds.length) {
    await pool.query('DELETE FROM organisation_members WHERE organisation_id = ANY($1::uuid[])', [createdOrganizationIds]);
    await pool.query('DELETE FROM organisations WHERE id = ANY($1::uuid[])', [createdOrganizationIds]);
  }
});

describe('Eligible provider catalogue', () => {
  it('rejects unauthenticated requests', async () => {
    const response = await request(app).get('/api/v1/provider/services/eligible-catalogue');
    expect(response.status).toBe(401);
  });

  it('returns only moving categories for an approved moving profile', async () => {
    const account = await createMfaAuthenticatedAccount(app, {
      legacyRole: 'moving_company',
      provisionedRoles: ['moving_company'],
    });
    createdUserIds.push(account.id);

    const profile = await pool.query<{ id: string }>(
      `INSERT INTO specialized_profiles (
         user_id, profile_category, business_name, verification_status
       ) VALUES ($1, 'moving_service_provider', 'Moving Test', 'approved')
       RETURNING id`,
      [account.id],
    );
    createdProfileIds.push(profile.rows[0]!.id);

    const response = await request(app)
      .get('/api/v1/provider/services/eligible-catalogue')
      .set(auth(account.accessToken));

    expect(response.status).toBe(200);
    expect(response.body.data.categories.length).toBeGreaterThan(0);
    expect(
      response.body.data.categories.every(
        (category: { domain: string }) => category.domain === 'moving',
      ),
    ).toBe(true);
  });

  it('returns an empty catalogue when no approved provider profile exists', async () => {
    const account = await createMfaAuthenticatedAccount(app, {
      legacyRole: 'house_seeker',
      provisionedRoles: [],
    });
    createdUserIds.push(account.id);

    const response = await request(app)
      .get('/api/v1/provider/services/eligible-catalogue')
      .set(auth(account.accessToken));

    expect(response.status).toBe(200);
    expect(response.body.data.categories).toEqual([]);
    expect(response.body.data.capabilities).toEqual([]);
  });

  it('returns garbage and laundry categories only for approved matching profiles', async () => {
    const garbage = await createMfaAuthenticatedAccount(app, {
      legacyRole: 'garbage_provider',
      provisionedRoles: ['garbage_provider'],
    });
    createdUserIds.push(garbage.id);
    const garbageProfile = await pool.query<{ id: string }>(
      `INSERT INTO specialized_profiles (
         user_id, profile_category, business_name, verification_status
       ) VALUES ($1, 'garbage_collection_provider', 'Garbage Test', 'approved')
       RETURNING id`,
      [garbage.id],
    );
    createdProfileIds.push(garbageProfile.rows[0]!.id);

    const garbageResponse = await request(app)
      .get('/api/v1/provider/services/eligible-catalogue')
      .set(auth(garbage.accessToken));
    expect(garbageResponse.status).toBe(200);
    expect(
      garbageResponse.body.data.categories.every(
        (category: { domain: string }) => category.domain === 'garbage',
      ),
    ).toBe(true);

    const laundry = await createMfaAuthenticatedAccount(app, {
      legacyRole: 'laundry_provider',
      provisionedRoles: ['laundry_provider'],
    });
    createdUserIds.push(laundry.id);
    const laundryProfile = await pool.query<{ id: string }>(
      `INSERT INTO specialized_profiles (
         user_id, profile_category, business_name, verification_status
       ) VALUES ($1, 'laundry_service_provider', 'Laundry Test', 'approved')
       RETURNING id`,
      [laundry.id],
    );
    createdProfileIds.push(laundryProfile.rows[0]!.id);

    const laundryResponse = await request(app)
      .get('/api/v1/provider/services/eligible-catalogue')
      .set(auth(laundry.accessToken));
    expect(laundryResponse.status).toBe(200);
    expect(
      laundryResponse.body.data.categories.every(
        (category: { domain: string }) => category.domain === 'laundry',
      ),
    ).toBe(true);
  });

  it('returns no categories for a submitted or suspended profile', async () => {
    for (const verificationStatus of ['submitted', 'suspended']) {
      const account = await createMfaAuthenticatedAccount(app, {
        legacyRole: 'moving_company',
        provisionedRoles: ['moving_company'],
      });
      createdUserIds.push(account.id);
      const profile = await pool.query<{ id: string }>(
        `INSERT INTO specialized_profiles (
           user_id, profile_category, business_name, verification_status
         ) VALUES ($1, 'moving_service_provider', 'Pending Test', $2::profile_verification_status)
         RETURNING id`,
        [account.id, verificationStatus],
      );
      createdProfileIds.push(profile.rows[0]!.id);

      const response = await request(app)
        .get('/api/v1/provider/services/eligible-catalogue')
        .set(auth(account.accessToken));
      expect(response.status).toBe(200);
      expect(response.body.data.categories).toEqual([]);
      expect(response.body.data.capabilities).toEqual([]);
    }
  });

  it('supports organization-owned approved moving profiles', async () => {
    const account = await createMfaAuthenticatedAccount(app, {
      legacyRole: 'moving_company',
      provisionedRoles: ['moving_company'],
    });
    createdUserIds.push(account.id);

    const organization = await pool.query<{ id: string }>(
      `INSERT INTO organisations (name, slug, type, is_active)
       VALUES ('Phase 7B1 Org', $1, 'moving_company', TRUE)
       RETURNING id`,
      [`phase-7b1-${Date.now()}-${Math.random().toString(36).slice(2)}`],
    );
    const organizationId = organization.rows[0]!.id;
    createdOrganizationIds.push(organizationId);

    await pool.query(
      `INSERT INTO organisation_members (
         organisation_id, user_id, role, status, joined_at
       ) VALUES ($1, $2, 'owner', 'active', NOW())`,
      [organizationId, account.id],
    );

    const profile = await pool.query<{ id: string }>(
      `INSERT INTO specialized_profiles (
         user_id, organisation_id, profile_category, business_name, verification_status
       ) VALUES ($1, $2, 'moving_service_provider', 'Org Moving', 'approved')
       RETURNING id`,
      [account.id, organizationId],
    );
    createdProfileIds.push(profile.rows[0]!.id);

    const response = await request(app)
      .get('/api/v1/provider/services/eligible-catalogue')
      .query({ organizationId })
      .set(auth(account.accessToken));

    expect(response.status).toBe(200);
    expect(response.body.data.categories.length).toBeGreaterThan(0);
    expect(
      response.body.data.categories.every(
        (category: { domain: string }) => category.domain === 'moving',
      ),
    ).toBe(true);
  });
});
