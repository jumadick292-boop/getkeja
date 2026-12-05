import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });
const createdUsers: string[] = [];
const createdOrganizations: string[] = [];
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function account(label: string) {
  const email = `org-audit-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.invalid`;
  const result = await createMfaAuthenticatedAccount(app, { email });
  createdUsers.push(result.id);
  return result;
}

async function createOrganization(ownerToken: string, suffix: string) {
  const result = await request(app).post('/api/v1/auth/organisations').set(auth(ownerToken)).send({
    name: `Audit Organization ${suffix}`,
    slug: `audit-organization-${suffix}-${Date.now()}`,
    type: 'property_management',
    country: 'KE',
  });
  expect(result.status, JSON.stringify(result.body)).toBe(201);
  const id = result.body.organisation.id as string;
  createdOrganizations.push(id);
  return id;
}

afterAll(async () => {
  if (createdOrganizations.length) {
    await pool.query('DELETE FROM authorization_audit WHERE resource_id = ANY($1::uuid[])', [createdOrganizations]).catch(() => {});
    await pool.query('DELETE FROM organisation_invitations WHERE organisation_id = ANY($1::uuid[])', [createdOrganizations]);
    await pool.query('DELETE FROM role_assignments WHERE organization_id = ANY($1::uuid[])', [createdOrganizations]);
    await pool.query('DELETE FROM organisation_members WHERE organisation_id = ANY($1::uuid[])', [createdOrganizations]);
    await pool.query('DELETE FROM organisations WHERE id = ANY($1::uuid[])', [createdOrganizations]);
  }
  for (const userId of createdUsers) {
    await pool.query('DELETE FROM role_assignments WHERE user_id = $1', [userId]);
    await pool.query('DELETE FROM user_roles WHERE user_id = $1', [userId]);
    await pool.query('DELETE FROM user_login_identities WHERE user_id = $1', [userId]);
    await pool.query('DELETE FROM mfa_recovery_codes WHERE user_id = $1', [userId]);
    await pool.query('DELETE FROM mfa_totp_secrets WHERE user_id = $1', [userId]);
    await pool.query('DELETE FROM mfa_methods WHERE user_id = $1', [userId]);
    await pool.query('DELETE FROM auth_sessions WHERE user_id = $1', [userId]);
    await pool.query('DELETE FROM users WHERE id = $1', [userId]);
  }
});

describe('organization endpoint authorization', () => {
  it('scopes invitation and organization administration to active authorized membership', async () => {
    const owner = await account('owner');
    const member = await account('member');
    const outsider = await account('outsider');
    const orgA = await createOrganization(owner.accessToken, 'a');
    const orgB = await createOrganization(outsider.accessToken, 'b');

    const pending = await request(app)
      .post(`/api/v1/auth/organisations/${orgA}/invitations`)
      .set(auth(owner.accessToken))
      .send({ email: member.email, role: 'member' });
    expect(pending.status).toBe(201);
    const invitationToken = pending.body.invitation.token as string;

    const beforeAccept = await request(app).get(`/api/v1/auth/organisations/${orgA}`).set(auth(member.accessToken));
    expect(beforeAccept.status).toBe(403);
    const accepted = await request(app)
      .post(`/api/v1/auth/organisations/${orgA}/invitations/accept`)
      .set(auth(member.accessToken))
      .send({ token: invitationToken });
    expect(accepted.status).toBe(200);

    const memberUpdate = await request(app)
      .patch(`/api/v1/auth/organisations/${orgA}`)
      .set(auth(member.accessToken))
      .send({ name: 'Unauthorized change' });
    expect(memberUpdate.status).toBe(403);
    const memberInvite = await request(app)
      .post(`/api/v1/auth/organisations/${orgA}/invitations`)
      .set(auth(member.accessToken))
      .send({ email: 'unauthorized-invite@example.invalid', role: 'admin' });
    expect(memberInvite.status).toBe(403);

    const crossOrg = await request(app)
      .post(`/api/v1/auth/organisations/${orgB}/invitations`)
      .set(auth(owner.accessToken))
      .send({ email: member.email, role: 'admin' });
    expect(crossOrg.status).toBe(403);

    const ownerCanInviteAdmin = await request(app)
      .post(`/api/v1/auth/organisations/${orgA}/invitations`)
      .set(auth(owner.accessToken))
      .send({ email: 'admin-candidate@example.invalid', role: 'admin' });
    expect(ownerCanInviteAdmin.status).toBe(201);
  });

  it('revoked membership immediately loses organization access despite a retained role assignment', async () => {
    const owner = await account('revoke-owner');
    const member = await account('revoke-member');
    const org = await createOrganization(owner.accessToken, 'revoke');
    const invitation = await request(app)
      .post(`/api/v1/auth/organisations/${org}/invitations`)
      .set(auth(owner.accessToken))
      .send({ email: member.email, role: 'admin' });
    expect(invitation.status).toBe(201);
    const accepted = await request(app)
      .post(`/api/v1/auth/organisations/${org}/invitations/accept`)
      .set(auth(member.accessToken))
      .send({ token: invitation.body.invitation.token });
    expect(accepted.status).toBe(200);
    const memberId = accepted.body.member.id as string;

    const suspended = await request(app)
      .patch(`/api/v1/auth/organisations/${org}/members/${memberId}`)
      .set(auth(owner.accessToken))
      .send({ status: 'suspended' });
    expect(suspended.status).toBe(200);
    const denied = await request(app).get(`/api/v1/auth/organisations/${org}`).set(auth(member.accessToken));
    expect(denied.status).toBe(403);
  });

  it('role changes revoke the old organization grant and do not leak it globally', async () => {
    const owner = await account('role-change-owner');
    const member = await account('role-change-member');
    const org = await createOrganization(owner.accessToken, 'role-change');
    const invitation = await request(app)
      .post(`/api/v1/auth/organisations/${org}/invitations`)
      .set(auth(owner.accessToken))
      .send({ email: member.email, role: 'admin' });
    expect(invitation.status).toBe(201);
    const accepted = await request(app)
      .post(`/api/v1/auth/organisations/${org}/invitations/accept`)
      .set(auth(member.accessToken))
      .send({ token: invitation.body.invitation.token });
    expect(accepted.status).toBe(200);
    const memberId = accepted.body.member.id as string;

    const downgraded = await request(app)
      .patch(`/api/v1/auth/organisations/${org}/members/${memberId}`)
      .set(auth(owner.accessToken))
      .send({ role: 'member' });
    expect(downgraded.status).toBe(200);
    const roleRows = await pool.query<{ role_id: string; revoked_at: Date | null }>(
      `SELECT role_id, revoked_at FROM role_assignments WHERE user_id=$1 AND organization_id=$2 ORDER BY assigned_at`,
      [member.id, org],
    );
    expect(roleRows.rows.some((r) => r.role_id === 'organization_admin' && r.revoked_at)).toBe(true);
    expect(roleRows.rows.some((r) => r.role_id === 'organization_member' && !r.revoked_at)).toBe(true);

    const escalatedInvitation = await request(app)
      .post(`/api/v1/auth/organisations/${org}/invitations`)
      .set(auth(member.accessToken))
      .send({ email: 'task1c-role-escalation@example.invalid', role: 'admin' });
    expect(escalatedInvitation.status).toBe(403);
    const globalAdminAttempt = await request(app).get('/api/v1/auth/admin/roles').set(auth(member.accessToken));
    expect(globalAdminAttempt.status).toBe(403);
  });
});
