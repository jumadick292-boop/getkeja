import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';
import { resolveUserPermissions } from './authorization.service.js';
import pino from 'pino';

const app = createApp({ nodeEnv: 'test', logger: pino({ level: 'error' }) });
const createdUsers: string[] = [];
const createdOrganizations: string[] = [];
const createdProperties: string[] = [];
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function account(label: string, options: { role?: string; globalRoles?: string[] } = {}) {
  const result = await createMfaAuthenticatedAccount(app, {
    email: `task1c-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.invalid`,
    legacyRole: options.role,
    provisionedRoles: options.globalRoles,
  });
  createdUsers.push(result.id);
  return result;
}

async function property(ownerId: string, label: string) {
  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO properties (title, property_type, address, city, county, created_by)
     VALUES ($1,'apartment',$2,'Nairobi','Nairobi',$3) RETURNING id`,
    [`Task 1C ${label}`, `${label} Rd`, ownerId],
  );
  const propertyId = inserted.rows[0]!.id;
  createdProperties.push(propertyId);
  await pool.query(
    `INSERT INTO property_ownerships (property_id,user_id,owner_type,status,created_by)
     VALUES ($1,$2,'individual','active',$2)`,
    [propertyId, ownerId],
  );
  const unit = await pool.query<{ id: string }>(
    `INSERT INTO units (property_id,unit_number,unit_type,rent_amount,created_by)
     VALUES ($1,$2,'1_bedroom',10000,$3) RETURNING id`,
    [propertyId, `U-${label}`, ownerId],
  );
  return { propertyId, unitId: unit.rows[0]!.id };
}

async function tenancy(input: { propertyId: string; unitId: string; ownerId: string; tenantId: string; label: string }) {
  const tenancyRow = await pool.query<{ id: string }>(
    `INSERT INTO tenancies (property_id,unit_id,status,start_date,rent_amount,rent_due_day,managed_by_user_id,created_by)
     VALUES ($1,$2,'active','2026-01-01',10000,1,$3,$3) RETURNING id`,
    [input.propertyId, input.unitId, input.ownerId],
  );
  const tenancyId = tenancyRow.rows[0]!.id;
  const tenantRow = await pool.query<{ id: string }>(
    `INSERT INTO tenants (user_id,property_id,unit_id,tenancy_id,full_name,phone,status,created_by)
     VALUES ($1,$2,$3,$4,$5,'0711000000','active',$6) RETURNING id`,
    [input.tenantId, input.propertyId, input.unitId, tenancyId, `Tenant ${input.label}`, input.ownerId],
  );
  const tenantRecordId = tenantRow.rows[0]!.id;
  await pool.query(
    `INSERT INTO tenancy_participants (tenancy_id,user_id,role,is_primary,status,added_by)
     VALUES ($1,$2,'primary_tenant',TRUE,'active',$3)`,
    [tenancyId, input.tenantId, input.ownerId],
  );
  return { tenancyId, tenantRecordId };
}

async function invoice(input: {
  propertyId: string; unitId: string; tenantRecordId: string; tenancyId?: string | null; ownerId: string; label: string;
}) {
  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO invoices (invoice_number,property_id,unit_id,tenant_id,tenancy_id,source,status,currency,
       billing_period_start,billing_period_end,due_date,subtotal,tax_amount,total_amount,amount_paid,amount_outstanding,created_by)
     VALUES ($1,$2,$3,$4,$5,'manual','issued','KES','2026-01-01','2026-01-31','2026-01-01',10000,0,10000,0,10000,$6)
     RETURNING id`,
    [`T1C-${input.label}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, input.propertyId, input.unitId,
      input.tenantRecordId, input.tenancyId ?? null, input.ownerId],
  );
  return inserted.rows[0]!.id;
}

async function payment(input: { propertyId: string; tenantRecordId: string; invoiceId: string; ownerId: string; label: string }) {
  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO payment_transactions (transaction_reference,invoice_id,tenant_id,property_id,amount,currency,provider,status,created_by)
     VALUES ($1,$2,$3,$4,6000,'KES','mpesa','completed',$5) RETURNING id`,
    [`T1CPAY-${input.label}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, input.invoiceId,
      input.tenantRecordId, input.propertyId, input.ownerId],
  );
  return inserted.rows[0]!.id;
}

async function organization(ownerToken: string, label: string) {
  const res = await request(app).post('/api/v1/auth/organisations').set(auth(ownerToken)).send({
    name: `Task 1C ${label}`, slug: `task-1c-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`, type: 'property_management', country: 'KE',
  });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  const id = res.body.organisation.id as string;
  createdOrganizations.push(id);
  return id;
}

afterAll(async () => {
  // These tests use a dedicated disposable database; delete explicitly created
  // records where possible, while the test container remains the final boundary.
  if (createdProperties.length) {
    await pool.query(`DELETE FROM allocation_reversals WHERE allocation_id IN (SELECT id FROM payment_allocations WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[])))`, [createdProperties]).catch(() => {});
    await pool.query(`DELETE FROM payment_allocations WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[]))`, [createdProperties]).catch(() => {});
    await pool.query(`DELETE FROM invoice_items WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[]))`, [createdProperties]).catch(() => {});
    await pool.query(`DELETE FROM rent_ledger_entries WHERE property_id = ANY($1::uuid[])`, [createdProperties]).catch(() => {});
    await pool.query(`DELETE FROM receipts WHERE property_id = ANY($1::uuid[])`, [createdProperties]).catch(() => {});
    await pool.query(`DELETE FROM payment_transactions WHERE property_id = ANY($1::uuid[])`, [createdProperties]).catch(() => {});
    await pool.query(`DELETE FROM invoices WHERE property_id = ANY($1::uuid[])`, [createdProperties]).catch(() => {});
    await pool.query(`DELETE FROM tenancy_participants WHERE tenancy_id IN (SELECT id FROM tenancies WHERE property_id = ANY($1::uuid[]))`, [createdProperties]).catch(() => {});
    await pool.query(`DELETE FROM tenants WHERE property_id = ANY($1::uuid[])`, [createdProperties]).catch(() => {});
    await pool.query(`DELETE FROM tenancies WHERE property_id = ANY($1::uuid[])`, [createdProperties]).catch(() => {});
    await pool.query(`DELETE FROM units WHERE property_id = ANY($1::uuid[])`, [createdProperties]).catch(() => {});
    await pool.query(`DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])`, [createdProperties]).catch(() => {});
    await pool.query(`DELETE FROM property_assignments WHERE property_id = ANY($1::uuid[])`, [createdProperties]).catch(() => {});
    await pool.query(`DELETE FROM properties WHERE id = ANY($1::uuid[])`, [createdProperties]).catch(() => {});
  }
  if (createdOrganizations.length) {
    await pool.query(`DELETE FROM authorization_audit WHERE organization_id = ANY($1::uuid[])`, [createdOrganizations]).catch(() => {});
    await pool.query(`DELETE FROM organisation_invitations WHERE organisation_id = ANY($1::uuid[])`, [createdOrganizations]).catch(() => {});
    await pool.query(`DELETE FROM role_assignments WHERE organization_id = ANY($1::uuid[])`, [createdOrganizations]).catch(() => {});
    await pool.query(`DELETE FROM organisation_members WHERE organisation_id = ANY($1::uuid[])`, [createdOrganizations]).catch(() => {});
    await pool.query(`DELETE FROM organisations WHERE id = ANY($1::uuid[])`, [createdOrganizations]).catch(() => {});
  }
  for (const id of createdUsers) {
    await pool.query('DELETE FROM authorization_audit WHERE user_id = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM security_events WHERE user_id = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM role_assignments WHERE user_id = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM user_roles WHERE user_id = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM mfa_recovery_codes WHERE user_id = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM mfa_totp_secrets WHERE user_id = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM mfa_methods WHERE user_id = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM sessions WHERE user_id = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM auth_sessions WHERE user_id = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM user_login_identities WHERE user_id = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM users WHERE id = $1', [id]).catch(() => {});
  }
  await pool.query("DELETE FROM role_permissions WHERE role_id='taskc_probe'").catch(() => {});
  await pool.query("DELETE FROM roles WHERE id='taskc_probe'").catch(() => {});
  await pool.query("DELETE FROM role_permissions WHERE permission_id='taskc.probe'").catch(() => {});
  await pool.query("DELETE FROM permissions WHERE id='taskc.probe'").catch(() => {});
});

describe('Task 1C MFA-backed finance and billing HTTP authorization', () => {
  it('resolves listing moderation for canonical super_admin through effective permissions', async () => {
    const admin = await account('effective-super-admin-moderation', {
      globalRoles: ['super_admin'],
    });
    const resolved = await resolveUserPermissions(admin.id);

    expect(resolved.globalRoles).toContain('super_admin');
    expect(resolved.permissions.has('property.moderate')).toBe(true);

    const queue = await request(app)
      .get('/api/v1/landlord/moderation/queue')
      .set(auth(admin.accessToken));
    expect(queue.status, JSON.stringify(queue.body)).toBe(200);
  });

  it('scopes balances, invoice and payment reads, allocations, and ledger to authorized actors', async () => {
    const owner = await account('owner', { role: 'landlord' });
    const otherOwner = await account('other-owner', { role: 'landlord' });
    const tenant = await account('tenant', { role: 'tenant' });
    const outsider = await account('outsider');
    const manager = await account('manager');
    const expiredManager = await account('expired-manager');
    const financialAdmin = await account('financial-admin', { globalRoles: ['financial_admin'] });
    const orgOwner = await account('organization-owner');
    const propA = await property(owner.id, 'A');
    const propB = await property(otherOwner.id, 'B');
    const tenantA = await tenancy({ ...propA, ownerId: owner.id, tenantId: tenant.id, label: 'A' });
    const invA = await invoice({ ...propA, ...tenantA, ownerId: owner.id, label: 'A' });
    const payA = await payment({ propertyId: propA.propertyId, tenantRecordId: tenantA.tenantRecordId, invoiceId: invA, ownerId: owner.id, label: 'A' });

    await pool.query(
      `INSERT INTO property_assignments (property_id,assignment_type,user_id,status,effective_from,effective_to,assigned_by)
       VALUES ($1,'property_manager',$2,'active',NOW() - INTERVAL '1 day',NOW() + INTERVAL '1 day',$3),
              ($1,'property_manager',$4,'active',NOW() - INTERVAL '3 days',NOW() - INTERVAL '1 day',$3)`,
      [propA.propertyId, manager.id, owner.id, expiredManager.id],
    );

    const ownerBalance = await request(app).get(`/api/v1/rms/finance/unapplied?propertyId=${propA.propertyId}`).set(auth(owner.accessToken));
    expect(ownerBalance.status, JSON.stringify(ownerBalance.body)).toBe(200);
    const managerBalance = await request(app).get(`/api/v1/rms/finance/unapplied?propertyId=${propA.propertyId}`).set(auth(manager.accessToken));
    expect(managerBalance.status).toBe(200);
    const noScope = await request(app).get('/api/v1/rms/finance/unapplied').set(auth(owner.accessToken));
    expect(noScope.status).toBe(403);
    const otherProperty = await request(app).get(`/api/v1/rms/finance/unapplied?propertyId=${propB.propertyId}`).set(auth(owner.accessToken));
    expect(otherProperty.status).toBe(403);
    const expired = await request(app).get(`/api/v1/rms/finance/unapplied?propertyId=${propA.propertyId}`).set(auth(expiredManager.accessToken));
    expect(expired.status).toBe(403);
    expect((await request(app).get(`/api/v1/rms/finance/unapplied?propertyId=${propA.propertyId}`).set(auth(outsider.accessToken))).status).toBe(403);

    const ownerInvoice = await request(app).get(`/api/v1/rms/billing/invoices/${invA}`).set(auth(owner.accessToken));
    expect(ownerInvoice.status).toBe(200);
    expect(ownerInvoice.body.data.id).toBe(invA);
    expect((await request(app).get(`/api/v1/rms/billing/invoices/${invA}`).set(auth(outsider.accessToken))).status).toBe(403);
    const tenantSummary = await request(app).get(`/api/v1/rms/finance/invoices/${invA}/summary`).set(auth(tenant.accessToken));
    expect(tenantSummary.status).toBe(200);
    expect((await request(app).get(`/api/v1/rms/finance/invoices/${invA}/summary`).set(auth(outsider.accessToken))).status).toBe(403);
    expect((await request(app).get(`/api/v1/rms/finance/transactions/${payA}`).set(auth(tenant.accessToken))).status).toBe(200);
    expect((await request(app).get(`/api/v1/rms/finance/transactions/${payA}`).set(auth(outsider.accessToken))).status).toBe(403);

    const allocateAuto = await request(app).post('/api/v1/rms/finance/allocate-auto').set(auth(owner.accessToken)).send({ paymentId: payA });
    expect(allocateAuto.status, JSON.stringify(allocateAuto.body)).toBe(200);
    expect(allocateAuto.body.data.allocations).toBe(1);
    const invManual = await invoice({ ...propA, ...tenantA, ownerId: owner.id, label: 'Manual' });
    const payManual = await payment({ propertyId: propA.propertyId, tenantRecordId: tenantA.tenantRecordId, invoiceId: invManual, ownerId: owner.id, label: 'Manual' });
    const manualPositive = await request(app).post('/api/v1/rms/finance/allocate').set(auth(owner.accessToken))
      .send({ paymentId: payManual, invoiceId: invManual, amount: 1000 });
    expect(manualPositive.status, JSON.stringify(manualPositive.body)).toBe(201);
    expect(manualPositive.body.data.created).toBe(true);
    const payB = await payment({ propertyId: propA.propertyId, tenantRecordId: tenantA.tenantRecordId, invoiceId: invA, ownerId: owner.id, label: 'B' });
    const blockedAuto = await request(app).post('/api/v1/rms/finance/allocate-auto').set(auth(otherOwner.accessToken)).send({ paymentId: payB });
    expect(blockedAuto.status).toBe(403);

    const otherTenant = await account('other-tenant', { role: 'tenant' });
    const unitA2 = await pool.query<{ id: string }>(
      `INSERT INTO units (property_id,unit_number,unit_type,rent_amount,created_by) VALUES ($1,'U-A2','1_bedroom',10000,$2) RETURNING id`,
      [propA.propertyId, owner.id],
    );
    const otherTenantA = await tenancy({ propertyId: propA.propertyId, unitId: unitA2.rows[0]!.id, ownerId: owner.id, tenantId: otherTenant.id, label: 'A-other-tenant' });
    const invoiceOtherTenantA = await invoice({ propertyId: propA.propertyId, unitId: unitA2.rows[0]!.id, ...otherTenantA, ownerId: owner.id, label: 'A-other-tenant' });
    const crossTenantManual = await request(app).post('/api/v1/rms/finance/allocate').set(auth(owner.accessToken))
      .send({ paymentId: payManual, invoiceId: invoiceOtherTenantA, amount: 1000 });
    expect(crossTenantManual.status).toBe(403);
    const tenancyB = await tenancy({ ...propB, ownerId: otherOwner.id, tenantId: otherTenant.id, label: 'B' });
    const invB = await invoice({ ...propB, ...tenancyB, ownerId: otherOwner.id, label: 'B' });
    const crossPaymentBefore = await pool.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM payment_allocations WHERE payment_transaction_id=$1 AND invoice_id=$2', [payA, invB]);
    const crossManual = await request(app).post('/api/v1/rms/finance/allocate').set(auth(otherOwner.accessToken)).send({ paymentId: payA, invoiceId: invB, amount: 1000 });
    expect(crossManual.status).toBe(403);
    const crossPaymentAfter = await pool.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM payment_allocations WHERE payment_transaction_id=$1 AND invoice_id=$2', [payA, invB]);
    expect(crossPaymentAfter.rows[0]!.count).toBe(crossPaymentBefore.rows[0]!.count);

    const ordinaryLedger = await request(app).get('/api/v1/rms/finance/ledger').set(auth(owner.accessToken));
    expect(ordinaryLedger.status).toBe(403);
    const financeLedger = await request(app).get('/api/v1/rms/finance/ledger').set(auth(financialAdmin.accessToken));
    expect(financeLedger.status).toBe(200);
    const orgId = await organization(orgOwner.accessToken, 'Ledger Scope');
    expect(createdOrganizations).toContain(orgId);
    const orgScopedLedger = await request(app).get('/api/v1/rms/finance/ledger').set(auth(orgOwner.accessToken));
    expect(orgScopedLedger.status).toBe(403);
    const lineEntry = await pool.query<{ id: string }>(`SELECT id FROM journal_entries ORDER BY posted_at DESC LIMIT 1`);
    expect(lineEntry.rows[0]).toBeDefined();
    expect((await request(app).get(`/api/v1/rms/finance/ledger/${lineEntry.rows[0]!.id}/lines`).set(auth(owner.accessToken))).status).toBe(403);
    expect((await request(app).get(`/api/v1/rms/finance/ledger/${lineEntry.rows[0]!.id}/lines`).set(auth(financialAdmin.accessToken))).status).toBe(200);
  }, 120_000);

  it('blocks a suspended session from continuing privileged access and persists account-status audit events', async () => {
    const admin = await account('suspender', { globalRoles: ['super_admin'] });
    const target = await account('suspended-target');
    const denied = await request(app).patch(`/api/v1/auth/admin/users/${target.id}/status`)
      .set(auth(target.accessToken)).send({ action: 'suspend', reason: 'unauthorized test' });
    expect(denied.status).toBe(403);
    const noDeniedActionEvent = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM security_events WHERE user_id=$1 AND event_type='admin_account_status_changed'`, [target.id],
    );
    expect(Number(noDeniedActionEvent.rows[0]!.count)).toBe(0);

    const suspended = await request(app).patch(`/api/v1/auth/admin/users/${target.id}/status`)
      .set(auth(admin.accessToken)).send({ action: 'suspend', reason: 'Task 1C disposable verification' });
    expect(suspended.status, JSON.stringify(suspended.body)).toBe(200);
    const event = await pool.query<{ metadata: Record<string, unknown> }>(
      `SELECT metadata FROM security_events WHERE user_id=$1 AND event_type='admin_account_status_changed' ORDER BY created_at DESC LIMIT 1`,
      [target.id],
    );
    expect(event.rows[0]?.metadata.actorUserId).toBe(admin.id);
    expect(event.rows[0]?.metadata.action).toBe('suspend');
    const revokedSessionRequest = await request(app).get('/api/v1/auth/mfa/status').set(auth(target.accessToken));
    expect([401, 403]).toContain(revokedSessionRequest.status);

    const reinstated = await request(app).patch(`/api/v1/auth/admin/users/${target.id}/status`)
      .set(auth(admin.accessToken)).send({ action: 'reinstate', reason: 'Task 1C disposable restoration' });
    expect(reinstated.status).toBe(200);
    const events = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM security_events WHERE user_id=$1 AND event_type='admin_account_status_changed'`, [target.id],
    );
    expect(Number(events.rows[0]!.count)).toBe(2);
  }, 120_000);

  it('authorizes role administration and audit access only for platform administrators and persists role state', async () => {
    const admin = await account('role-admin', { globalRoles: ['super_admin'] });
    const securityAdmin = await account('role-security-admin', { globalRoles: ['security_admin'] });
    const ordinary = await account('role-ordinary');
    const moderator = await account('role-moderator', { globalRoles: ['moderator'] });
    const financial = await account('role-financial', { globalRoles: ['financial_admin'] });
    const target = await account('role-target');

    expect((await request(app).get('/api/v1/auth/admin/roles').set(auth(admin.accessToken))).status).toBe(200);
    for (const actor of [ordinary, moderator, financial]) {
      expect((await request(app).get('/api/v1/auth/admin/roles').set(auth(actor.accessToken))).status).toBe(403);
    }
    expect((await request(app).get('/api/v1/auth/admin/audit').set(auth(admin.accessToken))).status).toBe(200);
    expect((await request(app).get('/api/v1/auth/admin/audit').set(auth(securityAdmin.accessToken))).status).toBe(403);
    expect((await request(app).get('/api/v1/auth/admin/roles').set(auth(securityAdmin.accessToken))).status).toBe(403);
    expect((await request(app).get('/api/v1/auth/admin/audit').set(auth(ordinary.accessToken))).status).toBe(403);
    expect((await request(app).get('/api/v1/auth/admin/audit').set(auth(moderator.accessToken))).status).toBe(403);

    const assigned = await request(app).post(`/api/v1/auth/admin/users/${target.id}/roles`)
      .set(auth(admin.accessToken)).send({ roleId: 'landlord', scope: 'global' });
    expect(assigned.status, JSON.stringify(assigned.body)).toBe(201);
    const assignmentId = assigned.body.assignment.id as string;
    const persisted = await pool.query<{ assigned_by: string; revoked_at: Date | null }>(
      'SELECT assigned_by, revoked_at FROM role_assignments WHERE id=$1', [assignmentId],
    );
    expect(persisted.rows[0]?.assigned_by).toBe(admin.id);
    expect(persisted.rows[0]?.revoked_at).toBeNull();
    const roleAudit = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM authorization_audit WHERE user_id=$1 AND permission_id='admin.roles.manage' AND decision='allow'`, [admin.id],
    );
    expect(Number(roleAudit.rows[0]!.count)).toBeGreaterThan(0);

    const removed = await request(app).delete(`/api/v1/auth/admin/users/${target.id}/roles/${assignmentId}`).set(auth(admin.accessToken));
    expect(removed.status).toBe(200);
    const revoked = await pool.query<{ revoked_by: string | null; revoked_at: Date | null }>(
      'SELECT revoked_by, revoked_at FROM role_assignments WHERE id=$1', [assignmentId],
    );
    expect(revoked.rows[0]?.revoked_by).toBe(admin.id);
    expect(revoked.rows[0]?.revoked_at).toBeTruthy();
    const roleActionEvents = await pool.query<{ action: string }>(
      `SELECT metadata->>'action' AS action FROM authorization_audit
        WHERE user_id=$1 AND resource_id=$2 AND metadata->>'action' IN ('role_assigned_to_user','role_removed_from_user') ORDER BY created_at`,
      [admin.id, assignmentId],
    );
    expect(roleActionEvents.rows.map((r) => r.action).sort()).toEqual(['role_assigned_to_user', 'role_removed_from_user']);
    const persistedAuditApi = await request(app)
      .get(`/api/v1/auth/admin/audit?userId=${admin.id}&permissionId=admin.roles.manage`)
      .set(auth(admin.accessToken));
    expect(persistedAuditApi.status).toBe(200);
    expect(persistedAuditApi.body.events.some((event: { metadata: { action?: string } }) => event.metadata.action === 'role_assigned_to_user')).toBe(true);

    const createdPermission = await request(app).post('/api/v1/auth/admin/permissions').set(auth(admin.accessToken)).send({
      id: 'taskc.probe', name: 'Task 1C Probe', category: 'property', description: 'Disposable permission audit test', isSystem: false,
    });
    expect(createdPermission.status, JSON.stringify(createdPermission.body)).toBe(201);
    const createdRole = await request(app).post('/api/v1/auth/admin/roles').set(auth(admin.accessToken)).send({
      id: 'taskc_probe', name: 'Task 1C Probe Role', description: 'Disposable role audit test', isSystem: false, isPubliclyAssignable: false,
    });
    expect(createdRole.status, JSON.stringify(createdRole.body)).toBe(201);
    const permissionAssigned = await request(app).post('/api/v1/auth/admin/roles/taskc_probe/permissions/taskc.probe').set(auth(admin.accessToken));
    expect(permissionAssigned.status).toBe(200);
    expect((await pool.query('SELECT 1 FROM role_permissions WHERE role_id=$1 AND permission_id=$2', ['taskc_probe', 'taskc.probe'])).rowCount).toBe(1);
    const permissionRemoved = await request(app).delete('/api/v1/auth/admin/roles/taskc_probe/permissions/taskc.probe').set(auth(admin.accessToken));
    expect(permissionRemoved.status).toBe(200);
    const permissionAudit = await pool.query<{ action: string }>(
      `SELECT metadata->>'action' AS action FROM authorization_audit WHERE user_id=$1 AND metadata->>'permissionId'='taskc.probe' ORDER BY created_at`, [admin.id],
    );
    expect(permissionAudit.rows.map((r) => r.action)).toEqual([
      'permission_created', 'permission_assigned_to_role', 'permission_removed_from_role',
    ]);
    const permissionAdminDenied = await request(app).post('/api/v1/auth/admin/permissions').set(auth(ordinary.accessToken)).send({
      id: 'task1c.denied', name: 'Denied', category: 'admin', isSystem: false,
    });
    expect(permissionAdminDenied.status).toBe(403);
  }, 120_000);

  it('keeps complaint administration platform-scoped while moderators retain listing moderation only', async () => {
    const admin = await account('complaint-admin', { globalRoles: ['super_admin'] });
    const moderator = await account('complaint-moderator', { globalRoles: ['moderator'] });
    const financial = await account('complaint-financial', { globalRoles: ['financial_admin'] });
    const ordinary = await account('complaint-ordinary');
    expect((await request(app).get('/api/v1/complaints/admin/queue').set(auth(admin.accessToken))).status).toBe(200);
    for (const actor of [moderator, financial, ordinary]) {
      expect((await request(app).get('/api/v1/complaints/admin/queue').set(auth(actor.accessToken))).status).toBe(403);
    }
    expect((await request(app).get('/api/v1/landlord/moderation/queue').set(auth(moderator.accessToken))).status).toBe(200);
    expect((await request(app).get('/api/v1/landlord/moderation/queue').set(auth(ordinary.accessToken))).status).toBe(403);
  }, 120_000);

  it('preserves organization scope through HTTP and rejects organization grants at global admin routes', async () => {
    const ownerA = await account('org-a-owner');
    const ownerB = await account('org-b-owner');
    const member = await account('org-member');
    const orgA = await organization(ownerA.accessToken, 'A');
    const orgB = await organization(ownerB.accessToken, 'B');
    const invitation = await request(app).post(`/api/v1/auth/organisations/${orgA}/invitations`)
      .set(auth(ownerA.accessToken)).send({ email: member.email, role: 'admin' });
    expect(invitation.status, JSON.stringify(invitation.body)).toBe(201);
    const accepted = await request(app).post(`/api/v1/auth/organisations/${orgA}/invitations/accept`)
      .set(auth(member.accessToken)).send({ token: invitation.body.invitation.token });
    expect(accepted.status).toBe(200);
    const crossOrganization = await request(app).post(`/api/v1/auth/organisations/${orgB}/invitations`)
      .set(auth(member.accessToken)).send({ email: 'task1c-cross-org@example.invalid', role: 'member' });
    expect(crossOrganization.status).toBe(403);
    const memberRoleAdmin = await request(app).get('/api/v1/auth/admin/roles').set(auth(member.accessToken));
    expect(memberRoleAdmin.status).toBe(403);
    const ownerRoleAdmin = await request(app).get('/api/v1/auth/admin/roles').set(auth(ownerA.accessToken));
    expect(ownerRoleAdmin.status).toBe(403);
  }, 120_000);
});

describe('Task 1C auth alias and rate-limit HTTP equivalence', () => {
  it('uses MFA-authenticated sessions identically and shares the login IP limit across auth aliases', async () => {
    const baseApp = app;
    const target = await account('alias-rate-limit');
    const versionedStatus = await request(baseApp).get('/api/v1/auth/mfa/status').set(auth(target.accessToken));
    const legacyStatus = await request(baseApp).get('/api/auth/mfa/status').set(auth(target.accessToken));
    expect(versionedStatus.status).toBe(200);
    expect(legacyStatus.status).toBe(versionedStatus.status);
    expect(legacyStatus.body).toEqual(versionedStatus.body);
    const versionedProfile = await request(baseApp).get('/api/v1/profile/profile/personal').set(auth(target.accessToken));
    const legacyProfile = await request(baseApp).get('/api/profile/profile/personal').set(auth(target.accessToken));
    expect(versionedProfile.status).toBe(200);
    expect(legacyProfile.status).toBe(versionedProfile.status);
    expect(legacyProfile.body).toEqual(versionedProfile.body);
    expect((await request(baseApp).get('/api/v1/profile/profile/personal')).status).toBe(401);
    expect((await request(baseApp).get('/api/profile/profile/personal')).status).toBe(401);

    // The places limiter has an explicit 30/minute setting in the router. The
    // invalid query stops at validation after consuming the limiter slot, so
    // no provider API or external network call is made.
    let lastProfileStatus = 0;
    for (let i = 0; i < 31; i += 1) {
      const path = i % 2 === 0 ? '/api/v1/profile/places/autocomplete' : '/api/profile/places/autocomplete';
      const response = await request(baseApp).get(path).query({ input: 'x' }).set(auth(target.accessToken));
      lastProfileStatus = response.status;
      if (i < 30) expect(response.status).toBe(400);
    }
    expect(lastProfileStatus).toBe(429);

    // The base fixture's password and MFA challenge requests consumed slots 1
    // and 2; legacy alias request 3 is allowed and the equivalent versioned
    // request 4 must be rejected by the shared key.
    const oldIpLimit = process.env.LOGIN_IP_RATE_LIMIT_MAX;
    const oldEmailLimit = process.env.LOGIN_EMAIL_RATE_LIMIT_MAX;
    process.env.LOGIN_IP_RATE_LIMIT_MAX = '3';
    process.env.LOGIN_EMAIL_RATE_LIMIT_MAX = '3';
    try {
      const limitedApp = createApp({ nodeEnv: 'test' });
      const allowed = await request(limitedApp).post('/api/auth/login/email').send({ email: target.email, password: 'wrong-password' });
      expect(allowed.status).not.toBe(429);
      expect(allowed.headers['x-ratelimit-limit']).toBe('3');
      const limited = await request(limitedApp).post('/api/v1/auth/login/email').send({ email: target.email, password: 'wrong-password' });
      expect(limited.status).toBe(429);
      expect(limited.headers['retry-after']).toBeDefined();
    } finally {
      if (oldIpLimit === undefined) delete process.env.LOGIN_IP_RATE_LIMIT_MAX;
      else process.env.LOGIN_IP_RATE_LIMIT_MAX = oldIpLimit;
      if (oldEmailLimit === undefined) delete process.env.LOGIN_EMAIL_RATE_LIMIT_MAX;
      else process.env.LOGIN_EMAIL_RATE_LIMIT_MAX = oldEmailLimit;
    }
  }, 120_000);
});
