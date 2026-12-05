// Task 14.9 — role identity synchronization, revocation, multi-role, and dashboard context.
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import * as authz from './authorization.service.js';
import * as repo from './auth.repository.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const created = { users: [] as string[], properties: [] as string[] };

afterAll(async () => {
  const props = created.properties;
  if (props.length) {
    await pool.query(`DELETE FROM property_assignments WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM units WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM properties WHERE id = ANY($1::uuid[])`, [props]);
  }
  for (const u of created.users) {
    await pool.query(`DELETE FROM role_assignments WHERE user_id=$1`, [u]);
    await pool.query(`DELETE FROM user_roles WHERE user_id=$1`, [u]);
    await pool.query(`DELETE FROM user_profiles WHERE user_id=$1`, [u]);
    await pool.query(`DELETE FROM role_assignments WHERE assigned_by=$1`, [u]);
    await pool.query(`DELETE FROM users WHERE id=$1`, [u]);
  }
});

async function register(role: string, grantRoleForFixture = true): Promise<{ id: string; token: string; refreshToken: string }> {
  // Provision a requested role out-of-band only for tests whose intent is an
  // already-authorized role. The fixture then establishes a real MFA proof
  // through the production login and verification endpoints.
  const fixture = await createMfaAuthenticatedAccount(app, {
    legacyRole: role,
    provisionedRoles: grantRoleForFixture && role !== 'house_seeker' ? [role] : [],
  });
  created.users.push(fixture.id);
  await authz.invalidateUserPermissionCache(fixture.id);
  return { id: fixture.id, token: fixture.accessToken, refreshToken: fixture.refreshToken };
}

describe('Phase 7 — legacy role assignability and primary account roles', () => {
  it('keeps legacy tenant/provider roles non-public while preserving canonical primary roles', async () => {
    const legacy = await pool.query<{ id: string; public: boolean }>(
      `SELECT id, is_publicly_assignable AS public FROM roles
       WHERE id IN ('tenant','moving_company','individual_mover','garbage_provider','laundry_provider')`,
    );
    expect(legacy.rows.every((role) => role.public === false)).toBe(true);

    const canonical = await pool.query<{ id: string }>(
      `SELECT id FROM roles
       WHERE id IN ('house_seeker','landlord','property_manager','letting_agent','service_provider')`,
    );
    expect(canonical.rows.map((role) => role.id).sort()).toEqual([
      'house_seeker', 'landlord', 'letting_agent', 'property_manager', 'service_provider',
    ]);
  });
});

describe('Phase 7 — public registration does not grant privileged roles', () => {
  it('stores provider intent while retaining only baseline seeker permissions', async () => {
    const { id, token } = await register('landlord', false);
    const ur = await pool.query(`SELECT 1 FROM user_roles WHERE user_id=$1 AND role_id='landlord'`, [id]);
    const ra = await pool.query(`SELECT 1 FROM role_assignments WHERE user_id=$1 AND role_id='landlord' AND scope='global' AND revoked_at IS NULL`, [id]);
    expect(ur.rowCount).toBe(0);
    expect(ra.rowCount).toBe(0);
    const account = await pool.query(`SELECT registration_type FROM users WHERE id=$1`, [id]);
    expect(account.rows[0]?.registration_type).toBe('service_provider');
    expect(await authz.hasPlatformRole(id, 'landlord')).toBe(false);
    void token;
  });
});

describe('14.9 — revocation removes access and mirror', () => {
  it('revoked global role loses permission and is removed from user_roles when unused', async () => {
    const { id, token } = await register('landlord');
    // Authoritative permission resolution sees the role before revocation.
    expect(await authz.hasPlatformRole(id, 'landlord')).toBe(true);
    // Revoke the global assignment directly, then invalidate cache.
    await pool.query(`UPDATE role_assignments SET revoked_at=NOW() WHERE user_id=$1 AND role_id='landlord' AND scope='global'`, [id]);
    await authz.invalidateUserPermissionCache(id);
    // Permission no longer resolves.
    const ids = await repo.getUserGlobalRoleIds(id);
    expect(ids).not.toContain('landlord');
    expect(await authz.hasPlatformRole(id, 'landlord')).toBe(false);
    // Mirror cleanup helper removes user_roles when no active global assignment remains.
    await repo.removeUserRoleMirrorIfUnused(id, 'landlord');
    const ur = await pool.query(`SELECT 1 FROM user_roles WHERE user_id=$1 AND role_id='landlord'`, [id]);
    expect(ur.rowCount).toBe(0);
    void token;
  });

  it('reactivation restores access and mirror', async () => {
    const { id, token } = await register('caretaker');
    await pool.query(`UPDATE role_assignments SET revoked_at=NOW() WHERE user_id=$1 AND role_id='caretaker'`, [id]);
    await authz.invalidateUserPermissionCache(id);
    expect(await repo.getUserGlobalRoleIds(id)).not.toContain('caretaker');
    // Re-activate (new assignment) + mirror.
    await repo.ensureGlobalRoleAssignment(id, 'caretaker', null);
    await repo.mirrorUserRole(id, 'caretaker', null);
    await authz.invalidateUserPermissionCache(id);
    expect(await repo.getUserGlobalRoleIds(id)).toContain('caretaker');
    const ur = await pool.query(`SELECT 1 FROM user_roles WHERE user_id=$1 AND role_id='caretaker'`, [id]);
    expect(ur.rowCount).toBe(1);
    void token;
  });
});

describe('14.9 — scopes are preserved (no broadening)', () => {
  it('organization-scoped role is not mirrored into user_roles', async () => {
    const { id } = await register('service_provider');
    const org = await pool.query<{ id: string }>(
      `INSERT INTO organisations (name, slug, type, contact_email) VALUES ('R9 Org','r9-org-${Date.now()}','business','o@example.com') RETURNING id`);
    const orgId = org.rows[0]!.id;
    // Create an org-scoped assignment (org still exists for FK).
    await repo.createRoleAssignment({ userId: id, roleId: 'organization_admin', scope: 'organization', organizationId: orgId, resourceType: null, resourceId: null, assignedBy: null, expiresAt: null });
    const ur = await pool.query(`SELECT 1 FROM user_roles WHERE user_id=$1 AND role_id='organization_admin'`, [id]);
    expect(ur.rowCount).toBe(0);
    // Not a global role.
    expect(await repo.getUserGlobalRoleIds(id)).not.toContain('organization_admin');
    // Cleanup org (cascades the assignment).
    await pool.query(`DELETE FROM organisations WHERE id=$1`, [orgId]);
  });

  it('property-scoped assignment retains resource scope and is not global', async () => {
    const { id } = await register('service_provider');
    // Resource-scoped letting_agent assignment (account role is service_provider, not letting_agent).
    await repo.createRoleAssignment({ userId: id, roleId: 'letting_agent', scope: 'resource', organizationId: null, resourceType: 'property', resourceId: '00000000-0000-0000-0000-000000000001', assignedBy: null, expiresAt: null });
    // Resource scope must NOT appear as a global role, nor be mirrored to user_roles.
    expect(await repo.getUserGlobalRoleIds(id)).not.toContain('letting_agent');
    const ur = await pool.query(`SELECT 1 FROM user_roles WHERE user_id=$1 AND role_id='letting_agent'`, [id]);
    expect(ur.rowCount).toBe(0);
  });
});

describe('14.9 — context selection', () => {
  it('lists contexts and validates selection; rejects unauthorized role', async () => {
    const { token } = await register('landlord');
    const ctx = await request(app).get('/api/v1/auth/contexts').set(auth(token));
    expect(ctx.status).toBe(200);
    expect(ctx.body.data.roles).toContain('landlord');
    expect(ctx.body.data.contexts.some((c: any) => c.role === 'landlord' && c.available === true)).toBe(true);
    // Valid selection.
    const ok = await request(app).post('/api/v1/auth/context').set(auth(token)).send({ role: 'landlord' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.activeContext).toBe('landlord');
    // Unauthorized role rejected.
    const bad = await request(app).post('/api/v1/auth/context').set(auth(token)).send({ role: 'super_admin' });
    expect(bad.status).toBe(403);
  });

  it('multi-role account can switch between authorized contexts', async () => {
    const { id, token } = await register('landlord');
    // Add a second global role (house_seeker) via the sync helpers.
    await repo.ensureGlobalRoleAssignment(id, 'house_seeker', null);
    await repo.mirrorUserRole(id, 'house_seeker', null);
    const ctx = await request(app).get('/api/v1/auth/contexts').set(auth(token));
    expect(ctx.body.data.roles).toEqual(expect.arrayContaining(['landlord', 'house_seeker']));
    const switchCtx = await request(app).post('/api/v1/auth/context').set(auth(token)).send({ role: 'house_seeker' });
    expect(switchCtx.body.data.activeContext).toBe('house_seeker');
  });

  it('exposes provider dashboard only for an approved capability and removes it when suspended', async () => {
    const { id, token, refreshToken } = await register('house_seeker', false);
    const createdProfile = await request(app)
      .post('/api/v1/profile/profiles')
      .set(auth(token))
      .send({ profileCategory: 'moving_service_provider', fullName: 'MFA Fixture Mover' });
    expect(createdProfile.status).toBe(201);
    const profileId = createdProfile.body.data.id as string;

    const beforeApproval = await request(app).get('/api/v1/auth/contexts').set(auth(token));
    expect(beforeApproval.body.data.contexts.some((c: any) => c.role === 'provider_profile')).toBe(false);
    const denied = await request(app).post('/api/v1/auth/context').set(auth(token)).send({ role: 'provider_profile' });
    expect(denied.status).toBe(403);

    // Test fixture sets only lifecycle state; it does not create a role or permission.
    await pool.query(`UPDATE specialized_profiles SET verification_status='approved' WHERE id=$1`, [profileId]);
    const available = await request(app).get('/api/v1/auth/contexts').set(auth(token));
    expect(available.body.data.contexts.some((c: any) => c.role === 'provider_profile' && c.available)).toBe(true);
    const selected = await request(app).post('/api/v1/auth/context').set(auth(token)).send({ role: 'provider_profile' });
    expect(selected.status).toBe(200);
    expect(selected.body.data.activeContext).toBe('provider_profile');

    const second = await request(app)
      .post('/api/v1/profile/profiles')
      .set(auth(token))
      .send({ profileCategory: 'garbage_collection_provider', fullName: 'MFA Fixture Waste Collector' });
    expect(second.status).toBe(201);
    await pool.query(`UPDATE specialized_profiles SET verification_status='approved' WHERE id=$1`, [second.body.data.id]);

    const refreshed = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(refreshed.status).toBe(200);
    const refreshedToken = refreshed.body.data.accessToken as string;
    const restored = await request(app).get('/api/v1/auth/me').set(auth(refreshedToken));
    expect(restored.status).toBe(200);
    expect(restored.body.data.user.activeContext).toBe('provider_profile');

    // Removing one approved provider profile must leave the unrelated approved capability active.
    await pool.query(`UPDATE specialized_profiles SET verification_status='suspended' WHERE id=$1`, [profileId]);
    const oneCapabilityRemains = await request(app).get('/api/v1/auth/contexts').set(auth(refreshedToken));
    expect(oneCapabilityRemains.body.data.contexts.some((c: any) => c.role === 'provider_profile')).toBe(true);

    await pool.query(`UPDATE specialized_profiles SET verification_status='suspended' WHERE id=$1`, [second.body.data.id]);
    const afterAllSuspended = await request(app).get('/api/v1/auth/me').set(auth(refreshedToken));
    expect(afterAllSuspended.status).toBe(200);
    expect(afterAllSuspended.body.data.user.contexts.some((c: any) => c.role === 'provider_profile')).toBe(false);
    expect(afterAllSuspended.body.data.user.activeContext).not.toBe('provider_profile');
    const refreshedAfterRevocation = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: refreshed.body.data.refreshToken,
    });
    expect(refreshedAfterRevocation.status).toBe(200);
    const restoredAfterRevocation = await request(app)
      .get('/api/v1/auth/contexts')
      .set(auth(refreshedAfterRevocation.body.data.accessToken));
    expect(restoredAfterRevocation.body.data.contexts.some((c: any) => c.role === 'provider_profile')).toBe(false);
    const seekerContext = await request(app)
      .post('/api/v1/auth/context')
      .set(auth(refreshedAfterRevocation.body.data.accessToken))
      .send({ role: 'house_seeker' });
    expect(seekerContext.status).toBe(200);
    expect(seekerContext.body.data.activeContext).toBe('house_seeker');
  });
});

describe('14.9 — session restore reflects revocation', () => {
  it('/me no longer advertises a revoked role', async () => {
    const { id, token } = await register('landlord');
    await pool.query(`UPDATE role_assignments SET revoked_at=NOW() WHERE user_id=$1 AND role_id='landlord'`, [id]);
    await authz.invalidateUserPermissionCache(id);
    const me = await request(app).get('/api/v1/auth/me').set(auth(token));
    expect(me.status).toBe(200);
    // roles in /me come from user_roles (mirror still present until cleanup), but activeContext must reset.
    expect(me.body.data.user.activeContext).not.toBe('landlord');
    // After mirror cleanup, roles no longer include landlord.
    await repo.removeUserRoleMirrorIfUnused(id, 'landlord');
    const me2 = await request(app).get('/api/v1/auth/me').set(auth(token));
    expect(me2.body.data.user.roles).not.toContain('landlord');
    expect(me2.body.data.user.contexts.find((c: any) => c.role === 'landlord')).toBeUndefined();
  });
});

describe('14.9 — concurrent assignment is idempotent', () => {
  it('two concurrent ensureGlobalRoleAssignment calls yield one active assignment', async () => {
    const { id } = await register('service_provider');
    await Promise.all([
      repo.ensureGlobalRoleAssignment(id, 'service_provider', null),
      repo.ensureGlobalRoleAssignment(id, 'service_provider', null),
    ]);
    const r = await pool.query(`SELECT COUNT(*)::int AS c FROM role_assignments WHERE user_id=$1 AND role_id='service_provider' AND scope='global' AND revoked_at IS NULL`, [id]);
    expect(r.rows[0]!.c).toBe(1);
  });
});
