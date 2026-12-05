import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const created = { users: [] as string[], organisations: [] as string[], properties: [] as string[] };

afterAll(async () => {
  await pool.query(`TRUNCATE wallet_ledger_entries RESTART IDENTITY CASCADE`);
  await pool.query(`TRUNCATE wallet_accounts RESTART IDENTITY CASCADE`);
  await pool.query(`DELETE FROM specialized_profiles WHERE user_id=ANY($1::uuid[])`, [created.users]);
  await pool.query(`DELETE FROM property_assignments WHERE property_id=ANY($1::uuid[])`, [created.properties]);
  await pool.query(`DELETE FROM property_ownerships WHERE property_id=ANY($1::uuid[])`, [created.properties]);
  await pool.query(`DELETE FROM role_assignments WHERE user_id=ANY($1::uuid[]) OR organization_id=ANY($2::uuid[])`, [created.users, created.organisations]);
  await pool.query(`DELETE FROM organisation_members WHERE user_id=ANY($1::uuid[]) OR organisation_id=ANY($2::uuid[])`, [created.users, created.organisations]);
  await pool.query(`DELETE FROM properties WHERE id=ANY($1::uuid[])`, [created.properties]);
  await pool.query(`DELETE FROM organisations WHERE id=ANY($1::uuid[])`, [created.organisations]);
  for (const userId of created.users) {
    await pool.query(`DELETE FROM user_roles WHERE user_id=$1`, [userId]);
  }
  await pool.query(`DELETE FROM users WHERE id=ANY($1::uuid[])`, [created.users]);
});

async function account(role: string, provisionedRoles: string[] = []) {
  const fixture = await createMfaAuthenticatedAccount(app, {
    legacyRole: role,
    provisionedRoles,
  });
  created.users.push(fixture.id);
  return fixture;
}

async function makeProperty(ownerId: string) {
  const property = await pool.query<{ id: string }>(
    `INSERT INTO properties (title, property_type, address, city, county, created_by)
     VALUES ('Wallet HTTP Test','apartment','1 HTTP Rd','Nairobi','Nairobi',$1) RETURNING id`,
    [ownerId],
  );
  const propertyId = property.rows[0]!.id;
  created.properties.push(propertyId);
  return propertyId;
}

async function makeOrganisation(name: string) {
  const org = await pool.query<{ id: string }>(
    `INSERT INTO organisations (name, slug, type, is_verified)
     VALUES ($1,$2,'moving_company',TRUE) RETURNING id`,
    [name, `${name}-${Date.now()}-${Math.random().toString(36).slice(2)}`.toLowerCase()],
  );
  const orgId = org.rows[0]!.id;
  created.organisations.push(orgId);
  return orgId;
}

describe('wallet HTTP authorization', () => {
  it('gives Customer A only their own customer wallet', async () => {
    const customerA = await account('tenant');
    const customerB = await account('tenant');

    const own = await request(app)
      .get('/api/v1/wallets/customer/summary')
      .set(auth(customerA.accessToken));
    expect(own.status).toBe(200);
    expect(own.body.data.account.ownerUserId).toBe(customerA.id);

    const crossSupplied = await request(app)
      .get('/api/v1/wallets/customer/summary')
      .set(auth(customerA.accessToken))
      .query({ userId: customerB.id, ownerUserId: customerB.id });
    expect(crossSupplied.status).toBe(200);
    expect(crossSupplied.body.data.account.ownerUserId).toBe(customerA.id);
  });

  it('derives an organisation-owned provider wallet and blocks ordinary members', async () => {
    const owner = await account('moving_company', ['moving_company']);
    const ordinary = await account('house_seeker');
    const orgId = await makeOrganisation('Provider Acceptance Org');

    await pool.query(
      `INSERT INTO organisation_members (organisation_id,user_id,role,status)
       VALUES ($1,$2,'owner','active'),($1,$3,'member','active')`,
      [orgId, owner.id, ordinary.id],
    );
    await pool.query(
      `INSERT INTO role_assignments (user_id,role_id,scope,organization_id,assigned_by)
       VALUES ($1,'organization_owner','organization',$2,$1),
              ($3,'organization_member','organization',$2,$1)`,
      [owner.id, orgId, ordinary.id],
    );
    await pool.query(
      `INSERT INTO specialized_profiles (user_id,organisation_id,profile_category,verification_status)
       VALUES ($1,$2,'moving_service_provider','approved')`,
      [owner.id, orgId],
    );

    const permitted = await request(app)
      .get('/api/v1/wallets/provider/summary')
      .set(auth(owner.accessToken));
    expect(permitted.status).toBe(200);
    expect(permitted.body.data.account.ownerType).toBe('organisation');
    expect(permitted.body.data.account.ownerOrganisationId).toBe(orgId);

    const denied = await request(app)
      .get('/api/v1/wallets/provider/summary')
      .set(auth(ordinary.accessToken));
    expect(denied.status).toBe(403);
  });

  it('rejects property managers and other landlords while owner access succeeds', async () => {
    const owner = await account('landlord', ['landlord']);
    const manager = await account('property_manager', ['property_manager']);
    const outsider = await account('landlord', ['landlord']);
    const propertyId = await makeProperty(owner.id);

    await pool.query(
      `INSERT INTO property_ownerships (property_id,owner_type,user_id,ownership_share,status,is_verified,created_by)
       VALUES ($1,'individual',$2,100,'active',TRUE,$2)`,
      [propertyId, owner.id],
    );
    await pool.query(
      `INSERT INTO property_assignments (property_id,assignment_type,user_id,status,assigned_by)
       VALUES ($1,'property_manager',$2,'active',$3)`,
      [propertyId, manager.id, owner.id],
    );

    const allowed = await request(app)
      .get(`/api/v1/wallets/properties/${propertyId}/summary`)
      .set(auth(owner.accessToken));
    expect(allowed.status, JSON.stringify(allowed.body)).toBe(200);
    expect(allowed.body.data.account.ownerUserId).toBe(owner.id);

    const byManager = await request(app)
      .get(`/api/v1/wallets/properties/${propertyId}/summary`)
      .set(auth(manager.accessToken));
    expect(byManager.status).toBe(403);

    const byOutsider = await request(app)
      .get(`/api/v1/wallets/properties/${propertyId}/summary`)
      .set(auth(outsider.accessToken));
    expect(byOutsider.status).toBe(403);
  });

  it('fails closed for joint ownership', async () => {
    const owner = await account('landlord', ['landlord']);
    const propertyId = await makeProperty(owner.id);
    await pool.query(
      `INSERT INTO property_ownerships (property_id,owner_type,user_id,ownership_share,status,is_verified,created_by)
       VALUES ($1,'joint',$2,50,'active',TRUE,$2)`,
      [propertyId, owner.id],
    );
    const response = await request(app)
      .get(`/api/v1/wallets/properties/${propertyId}/summary`)
      .set(auth(owner.accessToken));
    expect(response.status).toBe(409);
  });

  it('blocks moderator and ordinary users while allowing appropriately permissioned admin oversight', async () => {
    const customer = await account('tenant');
    await request(app).get('/api/v1/wallets/customer/summary').set(auth(customer.accessToken));

    const moderator = await account('house_seeker', ['moderator']);
    const deniedModerator = await request(app)
      .get('/api/v1/wallets/admin/accounts')
      .set(auth(moderator.accessToken));
    expect(deniedModerator.status).toBe(403);
    const deniedModeratorTransactions = await request(app)
      .get('/api/v1/wallets/admin/accounts/00000000-0000-4000-8000-000000000001/transactions')
      .set(auth(moderator.accessToken));
    expect(deniedModeratorTransactions.status).toBe(403);

    const financialAdmin = await account('tenant', ['financial_admin']);
    const allowedAdmin = await request(app)
      .get('/api/v1/wallets/admin/accounts')
      .set(auth(financialAdmin.accessToken));
    expect(allowedAdmin.status).toBe(200);

    const platformAdmin = await account('house_seeker', ['platform_admin']);
    const deniedLegacyAdmin = await request(app)
      .get('/api/v1/wallets/admin/accounts')
      .set(auth(platformAdmin.accessToken));
    expect(deniedLegacyAdmin.status).toBe(403);

    const superAdmin = await account('house_seeker', ['super_admin']);
    const allowedPlatformAdmin = await request(app)
      .get('/api/v1/wallets/admin/accounts')
      .set(auth(superAdmin.accessToken));
    expect(allowedPlatformAdmin.status).toBe(200);
  });
});
