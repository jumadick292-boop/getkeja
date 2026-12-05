import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';
import * as authz from '../auth/authorization.service.js';

const app = createApp({ nodeEnv: 'test' });
const createdUsers: string[] = [];
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

afterAll(async () => {
  if (createdUsers.length) {
    await pool.query('DELETE FROM role_assignments WHERE user_id = ANY($1::uuid[])', [createdUsers]);
    await pool.query('DELETE FROM user_roles WHERE user_id = ANY($1::uuid[])', [createdUsers]);
    await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUsers]);
  }
});

describe('verified profile capability activation', () => {
  it('limits all verification endpoints to the canonical super_admin role', async () => {
    const securityAdmin = await createMfaAuthenticatedAccount(app, {
      legacyRole: 'house_seeker',
      provisionedRoles: ['security_admin'],
    });
    const superAdmin = await createMfaAuthenticatedAccount(app, {
      legacyRole: 'house_seeker',
      provisionedRoles: ['super_admin'],
    });
    const supportAdmin = await createMfaAuthenticatedAccount(app, {
      legacyRole: 'house_seeker',
      provisionedRoles: ['support_admin'],
    });
    createdUsers.push(securityAdmin.id, superAdmin.id, supportAdmin.id);
    const deniedAdmins = [supportAdmin, securityAdmin];
    for (const role of ['moderator', 'financial_admin', 'compliance_officer', 'platform_admin']) {
      const account = await createMfaAuthenticatedAccount(app, {
        legacyRole: 'house_seeker',
        provisionedRoles: [role],
      });
      createdUsers.push(account.id);
      deniedAdmins.push(account);
    }

    for (const admin of [superAdmin]) {
      const queue = await request(app)
        .get('/api/v1/profile/admin/verification-queue')
        .set(bearer(admin.accessToken));
      expect(queue.status, JSON.stringify(queue.body)).toBe(200);
    }

    for (const admin of deniedAdmins) {
      const queue = await request(app)
        .get('/api/v1/profile/admin/verification-queue')
        .set(bearer(admin.accessToken));
      expect(queue.status, JSON.stringify(queue.body)).toBe(403);
    }

    const profileId = '00000000-0000-4000-8000-000000000001';
    const organizationId = '00000000-0000-4000-8000-000000000002';
    const documentId = '00000000-0000-4000-8000-000000000003';
    const denied = await Promise.all([
      request(app).get('/api/v1/profile/admin/verification-queue').set(bearer(supportAdmin.accessToken)),
      request(app).get(`/api/v1/profile/admin/profiles/${profileId}/verification-documents`).set(bearer(supportAdmin.accessToken)),
      request(app).get(`/api/v1/profile/admin/verification-documents/${documentId}/download-url`).set(bearer(supportAdmin.accessToken)),
      request(app).post(`/api/v1/profile/admin/profiles/${profileId}/review`).set(bearer(supportAdmin.accessToken)),
      request(app).get('/api/v1/profile/admin/organization-verification-queue').set(bearer(supportAdmin.accessToken)),
      request(app).get(`/api/v1/profile/admin/organizations/${organizationId}/verification-documents`).set(bearer(supportAdmin.accessToken)),
      request(app).post(`/api/v1/profile/admin/organizations/${organizationId}/review`).set(bearer(supportAdmin.accessToken)),
    ]);
    expect(denied.map((response) => response.status)).toEqual([403, 403, 403, 403, 403, 403, 403]);
  });

  it('activates a profile-sourced role only after admin approval and revokes it on suspension', async () => {
    const provider = await createMfaAuthenticatedAccount(app, { legacyRole: 'landlord' });
    const unrelated = await createMfaAuthenticatedAccount(app, {
      legacyRole: 'house_seeker',
      provisionedRoles: ['landlord'],
    });
    const expiring = await createMfaAuthenticatedAccount(app, {
      legacyRole: 'house_seeker',
      provisionedRoles: ['landlord'],
    });
    const admin = await createMfaAuthenticatedAccount(app, {
      legacyRole: 'house_seeker',
      provisionedRoles: ['super_admin'],
    });
    createdUsers.push(provider.id, unrelated.id, expiring.id, admin.id);

    expect(await authz.hasPlatformRole(provider.id, 'landlord')).toBe(false);
    const deniedBeforeApproval = await request(app)
      .post('/api/v1/auth/context')
      .set(bearer(provider.accessToken))
      .send({ role: 'landlord' });
    expect(deniedBeforeApproval.status).toBe(403);

    const created = await request(app)
      .post('/api/v1/provider/profile')
      .set(bearer(provider.accessToken))
      .send({ profileCategory: 'landlord', fullName: 'Verified Property Owner' });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const profileId = created.body.data.id as string;

    const submit = await request(app)
      .post(`/api/v1/profile/profiles/${profileId}/submit`)
      .set(bearer(provider.accessToken));
    expect(submit.status, JSON.stringify(submit.body)).toBe(200);

    const approved = await request(app)
      .post(`/api/v1/profile/admin/profiles/${profileId}/review`)
      .set(bearer(admin.accessToken))
      .send({ decision: 'approved', reviewNotes: 'Disposable integration approval' });
    expect(approved.status, JSON.stringify(approved.body)).toBe(200);
    expect(await authz.hasPlatformRole(provider.id, 'landlord')).toBe(true);
    const sourced = await pool.query(
      `SELECT 1 FROM role_assignments
        WHERE user_id = $1 AND role_id = 'landlord' AND specialized_profile_id = $2
          AND revoked_at IS NULL`,
      [provider.id, profileId],
    );
    expect(sourced.rowCount).toBe(1);

    const activeContext = await request(app)
      .post('/api/v1/auth/context')
      .set(bearer(provider.accessToken))
      .send({ role: 'landlord' });
    expect(activeContext.status, JSON.stringify(activeContext.body)).toBe(200);
    const beforeSuspension = await request(app)
      .get('/api/v1/auth/me')
      .set(bearer(provider.accessToken));
    expect(beforeSuspension.status).toBe(200);
    expect(beforeSuspension.body.data.user.permissions).toContain('property.create');
    expect(beforeSuspension.body.data.user.contexts).toEqual(
      expect.arrayContaining([expect.objectContaining({ role: 'landlord' })]),
    );

    const suspended = await request(app)
      .post(`/api/v1/profile/admin/profiles/${profileId}/review`)
      .set(bearer(admin.accessToken))
      .send({ decision: 'suspended', reviewNotes: 'Disposable suspension check' });
    expect(suspended.status, JSON.stringify(suspended.body)).toBe(200);
    expect(await authz.hasPlatformRole(provider.id, 'landlord')).toBe(false);
    const revoked = await pool.query(
      `SELECT 1 FROM role_assignments
        WHERE user_id = $1 AND role_id = 'landlord' AND specialized_profile_id = $2
          AND revoked_at IS NOT NULL`,
      [provider.id, profileId],
    );
    expect(revoked.rowCount).toBe(1);

    const staleMirrorContext = await request(app)
      .post('/api/v1/auth/context')
      .set(bearer(provider.accessToken))
      .send({ role: 'landlord' });
    expect(staleMirrorContext.status).toBe(403);
    const mirror = await pool.query(
      `SELECT 1 FROM user_roles WHERE user_id = $1 AND role_id = 'landlord'`,
      [provider.id],
    );
    expect(mirror.rowCount).toBe(0);

    await pool.query(
      `INSERT INTO user_roles (user_id, role_id) VALUES ($1, 'landlord')
       ON CONFLICT (user_id, role_id) DO NOTHING`,
      [provider.id],
    );
    const staleMirrorDenied = await request(app)
      .post('/api/v1/auth/context')
      .set(bearer(provider.accessToken))
      .send({ role: 'landlord' });
    expect(staleMirrorDenied.status).toBe(403);
    const afterSuspension = await request(app)
      .get('/api/v1/auth/me')
      .set(bearer(provider.accessToken));
    expect(afterSuspension.status).toBe(200);
    expect(afterSuspension.body.data.user.permissions).not.toContain('property.create');
    expect(afterSuspension.body.data.user.contexts).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ role: 'landlord' })]),
    );

    const unrelatedContext = await request(app)
      .post('/api/v1/auth/context')
      .set(bearer(unrelated.accessToken))
      .send({ role: 'landlord' });
    expect(unrelatedContext.status).toBe(200);

    const expiringBefore = await request(app)
      .get('/api/v1/auth/me')
      .set(bearer(expiring.accessToken));
    expect(expiringBefore.body.data.user.permissions).toContain('property.create');
    const expiringContext = await request(app)
      .post('/api/v1/auth/context')
      .set(bearer(expiring.accessToken))
      .send({ role: 'landlord' });
    expect(expiringContext.status).toBe(200);
    await pool.query(
      `UPDATE role_assignments SET expires_at = NOW() - INTERVAL '1 second'
        WHERE user_id = $1 AND role_id = 'landlord'
          AND scope = 'global' AND revoked_at IS NULL`,
      [expiring.id],
    );
    const expiredContext = await request(app)
      .post('/api/v1/auth/context')
      .set(bearer(expiring.accessToken))
      .send({ role: 'landlord' });
    expect(expiredContext.status).toBe(403);
    const afterExpiry = await request(app)
      .get('/api/v1/auth/me')
      .set(bearer(expiring.accessToken));
    expect(afterExpiry.status).toBe(200);
    expect(afterExpiry.body.data.user.permissions).not.toContain('property.create');
  });

  it('revokes an account-suspended user session over HTTP without affecting another account', async () => {
    const target = await createMfaAuthenticatedAccount(app, {
      legacyRole: 'house_seeker',
      provisionedRoles: ['landlord'],
    });
    const unrelated = await createMfaAuthenticatedAccount(app, {
      legacyRole: 'house_seeker',
      provisionedRoles: ['landlord'],
    });
    const admin = await createMfaAuthenticatedAccount(app, {
      legacyRole: 'house_seeker',
      provisionedRoles: ['super_admin'],
    });
    createdUsers.push(target.id, unrelated.id, admin.id);

    const targetAccess = await request(app)
      .post('/api/v1/auth/context')
      .set(bearer(target.accessToken))
      .send({ role: 'landlord' });
    expect(targetAccess.status).toBe(200);
    const unrelatedAccess = await request(app)
      .post('/api/v1/auth/context')
      .set(bearer(unrelated.accessToken))
      .send({ role: 'landlord' });
    expect(unrelatedAccess.status).toBe(200);

    const suspension = await request(app)
      .patch(`/api/v1/auth/admin/users/${target.id}/status`)
      .set(bearer(admin.accessToken))
      .send({ action: 'suspend', reason: 'Disposable session revocation test' });
    expect(suspension.status, JSON.stringify(suspension.body)).toBe(200);

    const protectedRequest = await request(app)
      .get('/api/v1/auth/me')
      .set(bearer(target.accessToken));
    expect(protectedRequest.status).toBe(401);
    const session = await pool.query<{ revoked_at: Date | null; revoked_reason: string | null }>(
      'SELECT revoked_at, revoked_reason FROM sessions WHERE id = $1',
      [target.sessionId],
    );
    expect(session.rows[0]?.revoked_at).toBeInstanceOf(Date);
    expect(session.rows[0]?.revoked_reason).toBe('admin_suspend');
    expect(await authz.hasPlatformRole(target.id, 'landlord')).toBe(true);

    const unaffectedRequest = await request(app)
      .post('/api/v1/auth/context')
      .set(bearer(unrelated.accessToken))
      .send({ role: 'landlord' });
    expect(unaffectedRequest.status).toBe(200);
  });

  it('does not revoke an independently provisioned role when a profile grant is suspended', async () => {
    const provider = await createMfaAuthenticatedAccount(app, {
      legacyRole: 'landlord',
      provisionedRoles: ['landlord'],
    });
    const admin = await createMfaAuthenticatedAccount(app, {
      legacyRole: 'house_seeker',
      provisionedRoles: ['super_admin'],
    });
    createdUsers.push(provider.id, admin.id);

    const created = await request(app)
      .post('/api/v1/provider/profile')
      .set(bearer(provider.accessToken))
      .send({ profileCategory: 'landlord', fullName: 'Dual grant owner' });
    expect(created.status).toBe(201);
    const profileId = created.body.data.id as string;
    await request(app)
      .post(`/api/v1/profile/profiles/${profileId}/submit`)
      .set(bearer(provider.accessToken))
      .expect(200);
    await request(app)
      .post(`/api/v1/profile/admin/profiles/${profileId}/review`)
      .set(bearer(admin.accessToken))
      .send({ decision: 'approved' })
      .expect(200);
    await request(app)
      .post(`/api/v1/profile/admin/profiles/${profileId}/review`)
      .set(bearer(admin.accessToken))
      .send({ decision: 'suspended' })
      .expect(200);

    expect(await authz.hasPlatformRole(provider.id, 'landlord')).toBe(true);
    const mirror = await pool.query(
      `SELECT 1 FROM user_roles WHERE user_id = $1 AND role_id = 'landlord'`,
      [provider.id],
    );
    expect(mirror.rowCount).toBe(1);
  });
});
