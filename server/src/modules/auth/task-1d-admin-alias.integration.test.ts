import { afterAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import pino from 'pino';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';
import * as authRepository from './auth.repository.js';

const app = createApp({ nodeEnv: 'test', logger: pino({ level: 'error' }) });
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const userIds: string[] = [];
const organizationIds: string[] = [];
const roleIds: string[] = [];
const permissionIds: string[] = [];

async function account(label: string, roles: string[] = []) {
  const user = await createMfaAuthenticatedAccount(app, {
    email: `task1d-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.invalid`,
    provisionedRoles: roles,
  });
  userIds.push(user.id);
  return user;
}

async function organizationScopedOwner(userId: string): Promise<string> {
  const row = await pool.query<{ id: string }>(
    `INSERT INTO organisations (name, slug, type) VALUES ('Task 1D alias org', $1, 'property_management') RETURNING id`,
    [`task1d-${Date.now()}-${Math.random().toString(36).slice(2)}`],
  );
  const organizationId = row.rows[0]!.id;
  organizationIds.push(organizationId);
  await pool.query(
    `INSERT INTO organisation_members (organisation_id,user_id,role,status) VALUES ($1,$2,'owner','active')`,
    [organizationId, userId],
  );
  await pool.query(
    `INSERT INTO role_assignments (user_id,role_id,scope,organization_id) VALUES ($1,'organization_owner','organization',$2)`,
    [userId, organizationId],
  );
  return organizationId;
}

afterAll(async () => {
  if (roleIds.length) {
    await pool.query(`DELETE FROM role_assignments WHERE role_id=ANY($1::varchar[])`, [roleIds]);
    await pool.query(`DELETE FROM role_permissions WHERE role_id=ANY($1::varchar[])`, [roleIds]);
    await pool.query(`DELETE FROM roles WHERE id=ANY($1::varchar[])`, [roleIds]);
  }
  if (permissionIds.length) {
    await pool.query(`DELETE FROM permissions WHERE id=ANY($1::varchar[])`, [permissionIds]);
  }
  if (organizationIds.length) {
    await pool.query(`DELETE FROM role_assignments WHERE organization_id=ANY($1::uuid[])`, [organizationIds]);
    await pool.query(`DELETE FROM organisation_members WHERE organisation_id=ANY($1::uuid[])`, [organizationIds]);
    await pool.query(`DELETE FROM organisations WHERE id=ANY($1::uuid[])`, [organizationIds]);
  }
  for (const userId of userIds) {
    await pool.query(`DELETE FROM role_assignments WHERE user_id=$1`, [userId]);
    await pool.query(`DELETE FROM user_roles WHERE user_id=$1`, [userId]);
    await pool.query(`DELETE FROM users WHERE id=$1`, [userId]);
  }
});

describe('Task 1D MFA-backed administrative mount equivalence', () => {
  it('applies the same administrator checks to reads, role/permission changes and account status on both mounts', async () => {
    const admin = await account('super-admin', ['super_admin']);
    const superAdmin = await account('second-super-admin', ['super_admin']);
    const legacyPlatformAdmin = await account('legacy-platform-admin', ['platform_admin']);
    const financialAdmin = await account('financial-admin', ['financial_admin']);
    const mixedFinancialSystemRole = await account('mixed-financial-system-role', ['financial_admin', 'support_admin']);
    const ordinary = await account('ordinary');
    const moderator = await account('moderator', ['moderator']);
    const supportAdmin = await account('support-admin', ['support_admin']);
    const securityAdmin = await account('security-admin', ['security_admin']);
    const complianceOfficer = await account('compliance-officer', ['compliance_officer']);
    const organizationOwner = await account('organization-owner');
    const organizationId = await organizationScopedOwner(organizationOwner.id);
    const target = await account('target');
    const suspendedAdmin = await account('suspended-super-admin', ['super_admin']);
    const scopedOnlyAdmin = await account('scoped-only-super-admin');
    const organizationScopedAdmin = await account('organization-scoped-super-admin');
    const expiredAdmin = await account('expired-super-admin');
    const revokedAdmin = await account('revoked-super-admin');
    const resourceId = '00000000-0000-4000-8000-000000000001';
    await pool.query(
      `INSERT INTO role_assignments (user_id, role_id, scope, resource_type, resource_id)
       VALUES ($1, 'super_admin', 'resource', 'property', $2)`,
      [scopedOnlyAdmin.id, resourceId],
    );
    await pool.query(
      `INSERT INTO role_assignments (user_id, role_id, scope, organization_id)
       VALUES ($1, 'super_admin', 'organization', $2)`,
      [organizationScopedAdmin.id, organizationId],
    );
    await pool.query(
      `INSERT INTO role_assignments (user_id, role_id, scope, expires_at)
       VALUES ($1, 'super_admin', 'global', NOW() - INTERVAL '1 minute')`,
      [expiredAdmin.id],
    );
    await pool.query(
      `INSERT INTO role_assignments (user_id, role_id, scope, revoked_at)
       VALUES ($1, 'super_admin', 'global', NOW())`,
      [revokedAdmin.id],
    );

    for (const path of ['/api/v1/auth/admin/roles', '/api/auth/admin/roles']) {
      const allowed = await request(app).get(path).set(auth(admin.accessToken));
      expect(allowed.status).toBe(200);
      expect(Array.isArray(allowed.body.roles)).toBe(true);
      for (const actor of [
        ordinary,
        financialAdmin,
        mixedFinancialSystemRole,
        moderator,
        supportAdmin,
        securityAdmin,
        complianceOfficer,
        legacyPlatformAdmin,
        organizationOwner,
        scopedOnlyAdmin,
        organizationScopedAdmin,
        expiredAdmin,
        revokedAdmin,
      ]) {
        expect((await request(app).get(path).set(auth(actor.accessToken))).status).toBe(403);
      }
    }
    for (const path of ['/api/v1/auth/admin/permissions', '/api/auth/admin/permissions']) {
      expect((await request(app).get(path).set(auth(admin.accessToken))).status).toBe(200);
      for (const actor of [
        ordinary,
        financialAdmin,
        mixedFinancialSystemRole,
        moderator,
        supportAdmin,
        securityAdmin,
        complianceOfficer,
        legacyPlatformAdmin,
        organizationOwner,
        scopedOnlyAdmin,
        organizationScopedAdmin,
        expiredAdmin,
        revokedAdmin,
      ]) {
        expect((await request(app).get(path).set(auth(actor.accessToken))).status).toBe(403);
      }
    }
    for (const path of ['/api/v1/auth/admin/audit', '/api/auth/admin/audit']) {
      const allowed = await request(app).get(path).set(auth(admin.accessToken));
      expect(allowed.status).toBe(200);
      expect(Array.isArray(allowed.body.events)).toBe(true);
      for (const actor of [
        ordinary,
        financialAdmin,
        mixedFinancialSystemRole,
        moderator,
        supportAdmin,
        securityAdmin,
        complianceOfficer,
        legacyPlatformAdmin,
        organizationOwner,
        scopedOnlyAdmin,
        organizationScopedAdmin,
        expiredAdmin,
        revokedAdmin,
      ]) {
        expect((await request(app).get(path).set(auth(actor.accessToken))).status).toBe(403);
      }
    }

    const superAdminProfile = await request(app).get('/api/v1/auth/me').set(auth(admin.accessToken));
    expect(superAdminProfile.status).toBe(200);
    expect(superAdminProfile.body.data.user.globalRoles).toContain('super_admin');
    expect(superAdminProfile.body.data.user.permissions).toEqual(
      expect.arrayContaining([
        'admin.roles.manage',
        'finance.overview.view',
        'rental.operations.view',
        'wallet.admin.view',
      ]),
    );
    const scopedAdminProfile = await request(app).get('/api/v1/auth/me').set(auth(scopedOnlyAdmin.accessToken));
    expect(scopedAdminProfile.status).toBe(200);
    expect(scopedAdminProfile.body.data.user.globalRoles).not.toContain('super_admin');
    const organizationScopedAdminProfile = await request(app).get('/api/v1/auth/me').set(auth(organizationScopedAdmin.accessToken));
    expect(organizationScopedAdminProfile.status).toBe(200);
    expect(organizationScopedAdminProfile.body.data.user.globalRoles).not.toContain('super_admin');

    for (const path of [
      '/api/v1/admin/finance/overview',
      '/api/v1/rental-admin/overview',
      '/api/v1/wallets/admin/accounts',
    ]) {
      expect((await request(app).get(path).set(auth(admin.accessToken))).status).toBe(200);
    }

    for (const actor of [
      legacyPlatformAdmin,
      moderator,
      supportAdmin,
      securityAdmin,
      complianceOfficer,
      ordinary,
    ]) {
      expect((await request(app).get('/api/v1/admin/finance/overview').set(auth(actor.accessToken))).status).toBe(403);
      expect((await request(app).get('/api/v1/rental-admin/overview').set(auth(actor.accessToken))).status).toBe(403);
      expect((await request(app).get('/api/v1/wallets/admin/accounts').set(auth(actor.accessToken))).status).toBe(403);
    }
    for (const actor of [financialAdmin, mixedFinancialSystemRole]) {
      expect((await request(app).get('/api/v1/auth/admin/roles').set(auth(actor.accessToken))).status).toBe(403);
      expect((await request(app).get('/api/v1/rental-admin/overview').set(auth(actor.accessToken))).status).toBe(403);
    }
    expect((await request(app).get('/api/v1/admin/finance/overview').set(auth(financialAdmin.accessToken))).status).toBe(200);
    expect((await request(app).get('/api/v1/wallets/admin/accounts').set(auth(financialAdmin.accessToken))).status).toBe(200);
    for (const actor of [scopedOnlyAdmin, expiredAdmin, revokedAdmin]) {
      expect((await request(app).get('/api/v1/admin/finance/overview').set(auth(actor.accessToken))).status).toBe(403);
      expect((await request(app).get('/api/v1/wallets/admin/accounts').set(auth(actor.accessToken))).status).toBe(403);
    }
    expect((await request(app).get('/api/v1/admin/finance/overview').set(auth(organizationScopedAdmin.accessToken))).status).toBe(403);
    expect((await request(app).get('/api/v1/wallets/admin/accounts').set(auth(organizationScopedAdmin.accessToken))).status).toBe(403);

    const invalidRoleBodies = await Promise.all([
      request(app).post('/api/v1/auth/admin/roles').set(auth(admin.accessToken)).send({ id: 'Bad-Role', name: 'Bad' }),
      request(app).post('/api/auth/admin/roles').set(auth(admin.accessToken)).send({ id: 'Bad-Role', name: 'Bad' }),
    ]);
    expect(invalidRoleBodies.map((r) => r.status)).toEqual([400, 400]);
    expect(invalidRoleBodies[0]!.body).toEqual(invalidRoleBodies[1]!.body);

    const roleId = 'taskone_alias_role';
    const createRole = await request(app).post('/api/auth/admin/roles').set(auth(admin.accessToken))
      .send({ id: roleId, name: 'Task 1D alias test role' });
    expect(createRole.status, JSON.stringify(createRole.body)).toBe(201);
    roleIds.push(roleId);
    const permissionId = 'taskone.alias.permission';
    const createPermission = await request(app).post('/api/v1/auth/admin/permissions').set(auth(admin.accessToken))
      .send({ id: permissionId, name: 'Task 1D alias test permission', category: 'task1d' });
    expect(createPermission.status, JSON.stringify(createPermission.body)).toBe(201);
    permissionIds.push(permissionId);
    const aliasPermissionId = 'taskone.alias.legacy';
    const createPermissionAlias = await request(app).post('/api/auth/admin/permissions').set(auth(admin.accessToken))
      .send({ id: aliasPermissionId, name: 'Task 1D legacy alias permission', category: 'task1d' });
    expect(createPermissionAlias.status, JSON.stringify(createPermissionAlias.body)).toBe(201);
    permissionIds.push(aliasPermissionId);
    expect((await request(app).post('/api/auth/admin/permissions').set(auth(ordinary.accessToken))
      .send({ id: 'taskone.denied.permission', name: 'Denied', category: 'task1d' })).status).toBe(403);

    const grantPermissionManagement = await request(app)
      .post(`/api/v1/auth/admin/roles/${roleId}/permissions/admin.permissions.manage`)
      .set(auth(admin.accessToken));
    expect(grantPermissionManagement.status).toBe(200);
    const permissionManager = await account('custom-permission-manager', [roleId]);
    const permissionManagerProfile = await request(app).get('/api/v1/auth/me').set(auth(permissionManager.accessToken));
    expect(permissionManagerProfile.body.data.user.permissions).toContain('admin.permissions.manage');
    const rootRolePermissionBefore = await pool.query(
      `SELECT 1 FROM role_permissions WHERE role_id='super_admin' AND permission_id=$1`,
      [permissionId],
    );
    const deniedSystemRoleMutation = await request(app)
      .post(`/api/v1/auth/admin/roles/super_admin/permissions/${permissionId}`)
      .set(auth(permissionManager.accessToken));
    expect(deniedSystemRoleMutation.status).toBe(403);
    const rootRolePermissionAfter = await pool.query(
      `SELECT 1 FROM role_permissions WHERE role_id='super_admin' AND permission_id=$1`,
      [permissionId],
    );
    expect(rootRolePermissionAfter.rowCount).toBe(rootRolePermissionBefore.rowCount);
    const removePermissionManagement = await request(app)
      .delete(`/api/v1/auth/admin/roles/${roleId}/permissions/admin.permissions.manage`)
      .set(auth(admin.accessToken));
    expect(removePermissionManagement.status).toBe(200);

    const patchedRoleAlias = await request(app).patch(`/api/auth/admin/roles/${roleId}`).set(auth(admin.accessToken))
      .send({ name: 'Task 1D alias role renamed' });
    expect(patchedRoleAlias.status).toBe(200);
    const patchedRoleVersioned = await request(app).patch(`/api/v1/auth/admin/roles/${roleId}`).set(auth(admin.accessToken))
      .send({ description: 'Updated through the versioned mount' });
    expect(patchedRoleVersioned.status).toBe(200);
    for (const base of ['/api/auth', '/api/v1/auth']) {
      expect((await request(app).patch(`${base}/admin/roles/${roleId}`).set(auth(ordinary.accessToken)).send({ name: 'Denied' })).status).toBe(403);
      expect((await request(app).get(`${base}/admin/roles/${roleId}/permissions`).set(auth(ordinary.accessToken))).status).toBe(403);
      expect((await request(app).put(`${base}/admin/roles/${roleId}/permissions`).set(auth(ordinary.accessToken)).send({ permissionIds: [] })).status).toBe(403);
      expect((await request(app).delete(`${base}/admin/roles/${roleId}`).set(auth(ordinary.accessToken))).status).toBe(403);
    }

    const permissionAssignment = await request(app).post(`/api/auth/admin/roles/${roleId}/permissions/${permissionId}`)
      .set(auth(admin.accessToken));
    expect(permissionAssignment.status, JSON.stringify(permissionAssignment.body)).toBe(200);
    expect((await pool.query(`SELECT 1 FROM role_permissions WHERE role_id=$1 AND permission_id=$2`, [roleId, permissionId])).rowCount).toBe(1);
    for (const base of ['/api/v1/auth', '/api/auth']) {
      const got = await request(app).get(`${base}/admin/roles/${roleId}/permissions`).set(auth(admin.accessToken));
      expect(got.status).toBe(200);
      expect(JSON.stringify(got.body)).toContain(permissionId);
    }
    const replacedVersioned = await request(app).put(`/api/v1/auth/admin/roles/${roleId}/permissions`).set(auth(admin.accessToken))
      .send({ permissionIds: [permissionId] });
    expect(replacedVersioned.status).toBe(200);
    const replacedAlias = await request(app).put(`/api/auth/admin/roles/${roleId}/permissions`).set(auth(admin.accessToken))
      .send({ permissionIds: [permissionId, aliasPermissionId] });
    expect(replacedAlias.status).toBe(200);
    expect((await pool.query(`SELECT COUNT(*)::int AS count FROM role_permissions WHERE role_id=$1`, [roleId])).rows[0]!.count).toBe(2);
    const permissionRemoval = await request(app).delete(`/api/v1/auth/admin/roles/${roleId}/permissions/${permissionId}`)
      .set(auth(admin.accessToken));
    expect(permissionRemoval.status).toBe(200);
    const permissionRemovalAlias = await request(app).delete(`/api/auth/admin/roles/${roleId}/permissions/${aliasPermissionId}`)
      .set(auth(admin.accessToken));
    expect(permissionRemovalAlias.status).toBe(200);
    expect((await pool.query(`SELECT 1 FROM role_permissions WHERE role_id=$1 AND permission_id=$2`, [roleId, permissionId])).rowCount).toBe(0);

    const assigned = await request(app).post(`/api/auth/admin/users/${target.id}/roles`).set(auth(admin.accessToken))
      .send({ roleId, scope: 'global' });
    expect(assigned.status, JSON.stringify(assigned.body)).toBe(201);
    const assignmentId = assigned.body.assignment?.id ?? assigned.body.data?.id;
    expect(assignmentId).toBeTruthy();
    const assignmentExists = await pool.query(
      `SELECT 1 FROM role_assignments WHERE id=$1 AND user_id=$2 AND role_id=$3`,
      [assignmentId, target.id, roleId],
    );
    expect(assignmentExists.rowCount).toBe(1);

    const cachePermissionAssignment = await request(app)
      .post(`/api/v1/auth/admin/roles/${roleId}/permissions/${permissionId}`)
      .set(auth(admin.accessToken));
    expect(cachePermissionAssignment.status).toBe(200);
    const targetPermissionsBeforeRemoval = await request(app).get('/api/v1/auth/me').set(auth(target.accessToken));
    expect(targetPermissionsBeforeRemoval.body.data.user.permissions).toContain(permissionId);
    const cachePermissionRemoval = await request(app)
      .delete(`/api/auth/admin/roles/${roleId}/permissions/${permissionId}`)
      .set(auth(admin.accessToken));
    expect(cachePermissionRemoval.status).toBe(200);
    const targetPermissionsAfterRemoval = await request(app).get('/api/v1/auth/me').set(auth(target.accessToken));
    expect(targetPermissionsAfterRemoval.body.data.user.permissions).not.toContain(permissionId);

    const rootAssignmentsBeforeDeniedGrants = await pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM role_assignments
       WHERE user_id = $1 AND role_id = 'super_admin' AND scope = 'global'
         AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW())`,
      [target.id],
    );
    for (const actor of [
      ordinary,
      financialAdmin,
      mixedFinancialSystemRole,
      moderator,
      supportAdmin,
      securityAdmin,
      complianceOfficer,
      legacyPlatformAdmin,
      scopedOnlyAdmin,
      organizationScopedAdmin,
      expiredAdmin,
      revokedAdmin,
    ]) {
      const deniedRootGrant = await request(app)
        .post(`/api/v1/auth/admin/users/${target.id}/roles`)
        .set(auth(actor.accessToken))
        .send({ roleId: 'super_admin', scope: 'global' });
      expect(deniedRootGrant.status).toBe(403);
    }
    const rootAssignmentsAfterDeniedGrants = await pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM role_assignments
       WHERE user_id = $1 AND role_id = 'super_admin' AND scope = 'global'
         AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW())`,
      [target.id],
    );
    expect(rootAssignmentsAfterDeniedGrants.rows[0]!.count).toBe(rootAssignmentsBeforeDeniedGrants.rows[0]!.count);
    const activeRootAssignment = await pool.query<{ id: string }>(
      `SELECT id FROM role_assignments
       WHERE user_id = $1 AND role_id = 'super_admin' AND scope = 'global'
         AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY assigned_at LIMIT 1`,
      [superAdmin.id],
    );
    expect(activeRootAssignment.rows).toHaveLength(1);
    for (const actor of [
      ordinary,
      financialAdmin,
      mixedFinancialSystemRole,
      moderator,
      supportAdmin,
      securityAdmin,
      complianceOfficer,
      legacyPlatformAdmin,
      scopedOnlyAdmin,
      organizationScopedAdmin,
      expiredAdmin,
      revokedAdmin,
    ]) {
      const deniedRootRevocation = await request(app)
        .delete(`/api/v1/auth/admin/users/${superAdmin.id}/roles/${activeRootAssignment.rows[0]!.id}`)
        .set(auth(actor.accessToken));
      expect(deniedRootRevocation.status).toBe(403);
    }
    expect((await pool.query(
      `SELECT 1 FROM role_assignments WHERE id = $1 AND revoked_at IS NULL`,
      [activeRootAssignment.rows[0]!.id],
    )).rowCount).toBe(1);

    const grantedRootRole = await request(app)
      .post(`/api/v1/auth/admin/users/${target.id}/roles`)
      .set(auth(admin.accessToken))
      .send({ roleId: 'super_admin', scope: 'global' });
    expect(grantedRootRole.status, JSON.stringify(grantedRootRole.body)).toBe(201);
    const grantedRootAssignmentId = grantedRootRole.body.assignment?.id as string;
    expect(grantedRootAssignmentId).toBeTruthy();
    const targetAfterRootGrant = await request(app).get('/api/v1/auth/me').set(auth(target.accessToken));
    expect(targetAfterRootGrant.body.data.user.globalRoles).toContain('super_admin');
    expect((await request(app).get('/api/v1/auth/admin/roles').set(auth(target.accessToken))).status).toBe(200);
    const revokedRootRole = await request(app)
      .delete(`/api/v1/auth/admin/users/${target.id}/roles/${grantedRootAssignmentId}`)
      .set(auth(superAdmin.accessToken));
    expect(revokedRootRole.status).toBe(200);
    const targetAfterRootRevocation = await request(app).get('/api/v1/auth/me').set(auth(target.accessToken));
    expect(targetAfterRootRevocation.body.data.user.globalRoles).not.toContain('super_admin');
    expect((await request(app).get('/api/v1/auth/admin/roles').set(auth(target.accessToken))).status).toBe(403);

    const beforeDeniedAssign = await pool.query(`SELECT COUNT(*)::int AS count FROM role_assignments WHERE user_id=$1`, [target.id]);
    for (const path of ['/api/v1/auth/admin/users', '/api/auth/admin/users']) {
      const denied = await request(app).post(`${path}/${target.id}/roles`).set(auth(ordinary.accessToken)).send({ roleId, scope: 'global' });
      expect(denied.status).toBe(403);
    }
    const afterDeniedAssign = await pool.query(`SELECT COUNT(*)::int AS count FROM role_assignments WHERE user_id=$1`, [target.id]);
    expect(afterDeniedAssign.rows[0]!.count).toBe(beforeDeniedAssign.rows[0]!.count);

    const removed = await request(app).delete(`/api/auth/admin/users/${target.id}/roles/${assignmentId}`).set(auth(admin.accessToken));
    expect(removed.status).toBe(200);
    expect((await pool.query(`SELECT 1 FROM role_assignments WHERE id=$1 AND revoked_at IS NOT NULL`, [assignmentId])).rowCount).toBe(1);

    const auditedVersioned = await request(app).get('/api/v1/auth/admin/audit').query({ userId: admin.id }).set(auth(admin.accessToken));
    const auditedAlias = await request(app).get('/api/auth/admin/audit').query({ userId: admin.id }).set(auth(admin.accessToken));
    expect(auditedVersioned.status).toBe(200);
    expect(auditedAlias.status).toBe(200);
    const mutationEvents = (body: { events: Array<Record<string, unknown>> }) => body.events
      .filter((event) => ['role', 'permission', 'role_assignment'].includes(String(event.resourceType)))
      .map((event) => ({ action: event.action, resourceType: event.resourceType, resourceId: event.resourceId, metadata: event.metadata }));
    expect(mutationEvents(auditedAlias.body)).toEqual(mutationEvents(auditedVersioned.body));
    expect(JSON.stringify(auditedAlias.body)).toContain('role_created');
    expect(JSON.stringify(auditedAlias.body)).toContain('permission_created');
    expect(JSON.stringify(auditedAlias.body)).toContain('permission_assigned_to_role');
    expect(JSON.stringify(auditedAlias.body)).toContain('permission_removed_from_role');
    expect(JSON.stringify(auditedAlias.body)).toContain('role_permissions_replaced');
    expect(JSON.stringify(auditedAlias.body)).toContain('role_assigned_to_user');
    expect(JSON.stringify(auditedAlias.body)).toContain('role_removed_from_user');

    const suspend = await request(app).patch(`/api/auth/admin/users/${suspendedAdmin.id}/status`).set(auth(admin.accessToken))
      .send({ action: 'suspend', reason: 'Task 1D alias revocation check' });
    expect(suspend.status).toBe(200);
    for (const path of ['/api/v1/auth/admin/roles', '/api/auth/admin/roles']) {
      expect([401, 403]).toContain((await request(app).get(path).set(auth(suspendedAdmin.accessToken))).status);
    }
    const reinstate = await request(app).patch(`/api/v1/auth/admin/users/${suspendedAdmin.id}/status`).set(auth(admin.accessToken))
      .send({ action: 'reinstate', reason: 'Task 1D alias restoration' });
    expect(reinstate.status).toBe(200);

    const deniedStatusBodies = await Promise.all([
      request(app).patch(`/api/v1/auth/admin/users/${target.id}/status`).set(auth(moderator.accessToken)).send({ action: 'suspend', reason: 'denied' }),
      request(app).patch(`/api/auth/admin/users/${target.id}/status`).set(auth(organizationOwner.accessToken)).send({ action: 'suspend', reason: 'denied' }),
    ]);
    expect(deniedStatusBodies.map((r) => r.status)).toEqual([403, 403]);
    for (const path of ['/api/v1/auth/admin/users', '/api/auth/admin/users']) {
      const deniedOrdinary = await request(app).patch(`${path}/${target.id}/status`).set(auth(ordinary.accessToken))
        .send({ action: 'suspend', reason: 'denied ordinary actor' });
      expect(deniedOrdinary.status).toBe(403);
    }
    const status = await pool.query<{ account_status: string }>(`SELECT account_status FROM users WHERE id=$1`, [target.id]);
    expect(status.rows[0]!.account_status).toBe('active');

    expect((await request(app).delete(`/api/v1/auth/admin/roles/${roleId}`).set(auth(admin.accessToken))).status).toBe(200);
    expect((await pool.query(`SELECT 1 FROM roles WHERE id=$1`, [roleId])).rowCount).toBe(0);
    const versionedDeleteRoleId = 'taskone_alias_role_two';
    const versionedDeleteRole = await request(app).post('/api/v1/auth/admin/roles').set(auth(admin.accessToken))
      .send({ id: versionedDeleteRoleId, name: 'Task 1D versioned delete role' });
    expect(versionedDeleteRole.status).toBe(201);
    roleIds.push(versionedDeleteRoleId);
    const deletedRole = await request(app).delete(`/api/v1/auth/admin/roles/${versionedDeleteRoleId}`).set(auth(superAdmin.accessToken));
    expect(deletedRole.status).toBe(200);
    expect((await pool.query(`SELECT 1 FROM roles WHERE id=$1`, [versionedDeleteRoleId])).rowCount).toBe(0);
    const aliasDeleteRoleId = 'taskone_alias_role_three';
    const aliasDeleteRole = await request(app).post('/api/auth/admin/roles').set(auth(admin.accessToken))
      .send({ id: aliasDeleteRoleId, name: 'Task 1D alias delete role' });
    expect(aliasDeleteRole.status).toBe(201);
    roleIds.push(aliasDeleteRoleId);
    const deletedThroughAlias = await request(app).delete(`/api/auth/admin/roles/${aliasDeleteRoleId}`).set(auth(superAdmin.accessToken));
    expect(deletedThroughAlias.status).toBe(200);
    expect((await pool.query(`SELECT 1 FROM roles WHERE id=$1`, [aliasDeleteRoleId])).rowCount).toBe(0);

    const adminAssignment = await pool.query<{ id: string }>(
      `SELECT id FROM role_assignments
       WHERE user_id = $1 AND role_id = 'super_admin' AND scope = 'global'
         AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY assigned_at LIMIT 1`,
      [admin.id],
    );
    expect(adminAssignment.rows).toHaveLength(1);
    const revokeAdminRole = await request(app)
      .delete(`/api/v1/auth/admin/users/${admin.id}/roles/${adminAssignment.rows[0]!.id}`)
      .set(auth(superAdmin.accessToken));
    expect(revokeAdminRole.status).toBe(200);
    const adminAfterRevocation = await request(app).get('/api/v1/auth/me').set(auth(admin.accessToken));
    expect(adminAfterRevocation.status).toBe(200);
    expect(adminAfterRevocation.body.data.user.globalRoles).not.toContain('super_admin');
    expect((await request(app).get('/api/v1/auth/admin/roles').set(auth(admin.accessToken))).status).toBe(403);

    const refreshedAdmin = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: admin.refreshToken });
    expect(refreshedAdmin.status).toBe(200);
    const refreshedAdminProfile = await request(app)
      .get('/api/v1/auth/me')
      .set(auth(refreshedAdmin.body.data.accessToken));
    expect(refreshedAdminProfile.status).toBe(200);
    expect(refreshedAdminProfile.body.data.user.globalRoles).not.toContain('super_admin');
    expect((await request(app).get('/api/v1/auth/admin/roles')
      .set(auth(refreshedAdmin.body.data.accessToken))).status).toBe(403);

    const adminStatuses = await pool.query<{
      id: string;
      account_status: string;
      is_active: boolean;
      is_suspended: boolean;
      is_locked: boolean;
      is_deactivated: boolean;
    }>(
      `SELECT DISTINCT u.id, u.account_status, u.is_active, u.is_suspended, u.is_locked, u.is_deactivated
       FROM users u
       JOIN role_assignments ra ON ra.user_id = u.id
       WHERE ra.role_id = 'super_admin' AND ra.scope = 'global'
         AND ra.revoked_at IS NULL AND (ra.expires_at IS NULL OR ra.expires_at > NOW())
         AND u.id <> $1`,
      [superAdmin.id],
    );
    try {
      for (const otherAdmin of adminStatuses.rows) {
        await pool.query(
          `UPDATE users
           SET account_status = 'suspended', is_active = FALSE, is_suspended = TRUE,
               is_locked = FALSE, is_deactivated = FALSE
           WHERE id = $1`,
          [otherAdmin.id],
        );
      }
      const finalAdminAssignment = await pool.query<{ id: string }>(
        `SELECT id FROM role_assignments
         WHERE user_id = $1 AND role_id = 'super_admin' AND scope = 'global'
           AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW())
         ORDER BY assigned_at LIMIT 1`,
        [superAdmin.id],
      );
      expect(finalAdminAssignment.rows).toHaveLength(1);
      const preventedLastAdminRemoval = await request(app)
        .delete(`/api/v1/auth/admin/users/${superAdmin.id}/roles/${finalAdminAssignment.rows[0]!.id}`)
        .set(auth(superAdmin.accessToken));
      expect(preventedLastAdminRemoval.status).toBe(409);
      expect((await pool.query(
        `SELECT 1 FROM role_assignments WHERE id = $1 AND revoked_at IS NULL`,
        [finalAdminAssignment.rows[0]!.id],
      )).rowCount).toBe(1);
    } finally {
      for (const otherAdmin of adminStatuses.rows) {
        await pool.query(
          `UPDATE users
           SET account_status = $2, is_active = $3, is_suspended = $4, is_locked = $5, is_deactivated = $6
           WHERE id = $1`,
          [
            otherAdmin.id,
            otherAdmin.account_status,
            otherAdmin.is_active,
            otherAdmin.is_suspended,
            otherAdmin.is_locked,
            otherAdmin.is_deactivated,
          ],
        );
      }
    }
  }, 120_000);

  it('rolls back role assignment and revocation when their audit event cannot be persisted', async () => {
    const admin = await account('audit-atomic-admin', ['super_admin']);
    const assignmentTarget = await account('audit-atomic-assignment-target');
    const revocationTarget = await account('audit-atomic-revocation-target');
    const missingActorId = randomUUID();

    await expect(authRepository.createRoleAssignment({
      userId: assignmentTarget.id,
      roleId: 'super_admin',
      scope: 'global',
      organizationId: null,
      resourceType: null,
      resourceId: null,
      assignedBy: admin.id,
      expiresAt: null,
    }, {
      actorId: missingActorId,
      sessionId: null,
      action: 'role_assigned_to_user',
      metadata: { targetUserId: assignmentTarget.id, roleId: 'super_admin' },
    })).rejects.toThrow();

    expect((await pool.query(
      `SELECT 1 FROM role_assignments WHERE user_id = $1 AND role_id = 'super_admin'`,
      [assignmentTarget.id],
    )).rowCount).toBe(0);
    expect((await pool.query(
      `SELECT 1 FROM user_roles WHERE user_id = $1 AND role_id = 'super_admin'`,
      [assignmentTarget.id],
    )).rowCount).toBe(0);

    const assignment = await authRepository.createRoleAssignment({
      userId: revocationTarget.id,
      roleId: 'super_admin',
      scope: 'global',
      organizationId: null,
      resourceType: null,
      resourceId: null,
      assignedBy: admin.id,
      expiresAt: null,
    });
    await expect(authRepository.revokeRoleAssignment(assignment.id, admin.id, 'test audit failure', {
      actorId: missingActorId,
      sessionId: null,
      action: 'role_removed_from_user',
      metadata: { targetUserId: revocationTarget.id, roleId: 'super_admin' },
    })).rejects.toThrow();

    expect((await pool.query(
      `SELECT 1 FROM role_assignments WHERE id = $1 AND revoked_at IS NULL`,
      [assignment.id],
    )).rowCount).toBe(1);
    expect((await pool.query(
      `SELECT 1 FROM user_roles WHERE user_id = $1 AND role_id = 'super_admin'`,
      [revocationTarget.id],
    )).rowCount).toBe(1);
  });
});
