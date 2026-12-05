// Task 14.7.1 — utilities domain foundation & property configuration (real DB + HTTP).
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { authenticateExistingAccountWithMfa } from '../../../test-fixtures/mfa-authenticated-account.js';
import { createApp } from '../../../app.js';
import { pool } from '../../../db/pool.js';

const app = createApp({ nodeEnv: 'test' });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const UT = '/api/v1/rms/utilities';

const created = { users: [] as string[], properties: [] as string[] };
afterAll(async () => {
  const props = created.properties;
  if (props.length) {
    await pool.query(`DELETE FROM utility_service_config WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_assignments WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM units WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM properties WHERE id = ANY($1::uuid[])`, [props]);
  }
  for (const u of created.users) { await pool.query(`DELETE FROM role_assignments WHERE user_id=$1`, [u]); await pool.query(`DELETE FROM users WHERE id=$1`, [u]); }
});

async function registerUser(role: string, extra: string[] = []): Promise<{ id: string; token: string }> {
  const email = `ut_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({ firstName: 'Ut', lastName: 'T', email, password, role, termsAccepted: true });
  expect(reg.status, JSON.stringify(reg.body)).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at=NOW() WHERE identifier=$1 AND provider='email'`, [email]);
  await pool.query(`UPDATE users SET email_verified=TRUE, account_status='active', mfa_enrollment_required=FALSE WHERE email=$1`, [email]);
  const u = await pool.query<{ id: string }>(`SELECT id FROM users WHERE email=$1`, [email]);
  const id = u.rows[0]!.id; created.users.push(id);
  for (const r of [role, ...extra]) await pool.query(`INSERT INTO role_assignments (user_id, role_id, scope) VALUES ($1,$2,'global') ON CONFLICT DO NOTHING`, [id, r]);
  const session = await authenticateExistingAccountWithMfa(app, { userId: id, email, password });
  return { id, token: session.accessToken };
}
async function seedProperty(ownerId: string, organisationId: string | null = null): Promise<string> {
  const p = await pool.query<{ id: string }>(
    `INSERT INTO properties (organisation_id, title, property_type, status, address, city, county, country, total_units, created_by)
     VALUES ($1,'Ut Prop','apartment','published','1 Rd','Nairobi','Nairobi','KE',1,$2) RETURNING id`, [organisationId, ownerId]);
  const id = p.rows[0]!.id; created.properties.push(id);
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [id, ownerId]);
  return id;
}
async function createUnit(propertyId: string, ownerId: string, number = 'A1'): Promise<string> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO units (property_id, unit_number, unit_type, status, created_by) VALUES ($1,$2,'apartment','vacant',$3) RETURNING id`,
    [propertyId, number, ownerId]);
  return r.rows[0]!.id;
}
async function createOrg(name: string): Promise<string> {
  const o = await pool.query<{ id: string }>(`INSERT INTO organisations (name, slug, type) VALUES ($1,$2,'property_management') RETURNING id`, [name, `u-${Date.now()}-${Math.random().toString(36).slice(2)}`]);
  return o.rows[0]!.id;
}
async function addOrgMember(orgId: string, userId: string, status = 'active') {
  await pool.query(`INSERT INTO organisation_members (organisation_id, user_id, role, status) VALUES ($1,$2,'admin',$3)`, [orgId, userId, status]);
  await pool.query(
    `INSERT INTO role_assignments (user_id, role_id, scope, organization_id)
     VALUES ($1, 'organization_admin', 'organization', $2)`,
    [userId, orgId],
  );
}
async function assign(propertyId: string, userId: string, assignedBy: string, type = 'property_manager', status = 'active') {
  await pool.query(`INSERT INTO property_assignments (property_id, assignment_type, user_id, status, assigned_by) VALUES ($1,$2,$3,$4,$5)`,
    [propertyId, type, userId, status, assignedBy]);
}

const base = (propertyId: string, extra: Record<string, unknown> = {}) => ({
  scope: undefined, propertyId, utilityType: 'water', responsibilityArrangement: 'landlord_included',
  effectiveStart: '2026-11-01', ...extra,
});
const post = (token: string, body: unknown) => request(app).post(`${UT}/configurations`).set(auth(token)).send(body as object);

describe('14.7.1 — responsibility arrangements', () => {
  it('does not expose global utility configurations to non-finance system roles', async () => {
    const owner = await registerUser('landlord');
    const financialAdmin = await registerUser('caretaker', ['financial_admin']);
    const actors = await Promise.all(
      ['moderator', 'support_admin', 'security_admin', 'compliance_officer', 'platform_admin'].map((role) =>
        registerUser('caretaker', [role])),
    );
    const propertyId = await seedProperty(owner.id);
    const createdConfig = await post(owner.token, base(propertyId));
    expect(createdConfig.status, JSON.stringify(createdConfig.body)).toBe(201);
    const configId = createdConfig.body.data.id as string;

    const adminList = await request(app).get(`${UT}/configurations`).set(auth(financialAdmin.token));
    expect(adminList.status).toBe(200);
    expect(adminList.body.data.some((configuration: { id: string }) => configuration.id === configId)).toBe(true);

    for (const actor of actors) {
      const list = await request(app).get(`${UT}/configurations`).set(auth(actor.token));
      expect(list.status).toBe(200);
      expect(list.body.data.some((configuration: { id: string }) => configuration.id === configId)).toBe(false);
    }
  });

  it('creates each supported arrangement with consistent flags', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const cases: Array<[string, Record<string, boolean>]> = [
      ['landlord_included', { includedInRent: true, separatelyCharged: false, landlordPaysProvider: true, tenantPaysProvider: false, sharedAcrossUnits: false }],
      ['landlord_recharge', { includedInRent: false, separatelyCharged: true, landlordPaysProvider: true, tenantPaysProvider: false, sharedAcrossUnits: false }],
      ['tenant_direct', { includedInRent: false, separatelyCharged: false, landlordPaysProvider: false, tenantPaysProvider: true, sharedAcrossUnits: false }],
      ['shared_allocated', { includedInRent: false, separatelyCharged: true, landlordPaysProvider: true, tenantPaysProvider: false, sharedAcrossUnits: true }],
      ['property_specific', { includedInRent: false, separatelyCharged: true, landlordPaysProvider: true, tenantPaysProvider: false, sharedAcrossUnits: false }],
    ];
    const types = ['water', 'electricity', 'gas', 'internet', 'garbage'];
    for (let i = 0; i < cases.length; i++) {
      const [arr, flags] = cases[i]!;
      const r = await post(owner.token, base(propertyId, { utilityType: types[i], responsibilityArrangement: arr, ...(arr === 'property_specific' ? flags : {}) }));
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      for (const [k, v] of Object.entries(flags)) expect((r.body.data as Record<string, unknown>)[k]).toBe(v);
    }
  });
});

describe('14.7.1 — duplicate & concurrency', () => {
  it('prevents a duplicate active configuration for the same property/type', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    expect((await post(owner.token, base(propertyId))).status).toBe(201);
    const dup = await post(owner.token, base(propertyId));
    expect(dup.status).toBe(409);
  });

  it('serializes concurrent duplicate creation (one 201, one 409)', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const [a, b] = await Promise.all([post(owner.token, base(propertyId)), post(owner.token, base(propertyId))]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
  });

  it('allows the same utility type at property level and unit level', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const unitId = await createUnit(propertyId, owner.id);
    expect((await post(owner.token, base(propertyId))).status).toBe(201);
    expect((await post(owner.token, base(propertyId, { unitId }))).status).toBe(201);
  });
});

describe('14.7.1 — update & deactivate', () => {
  it('updates permitted fields and preserves history on deactivation', async () => {
    const owner = await registerUser('landlord');
    const other = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const c = (await post(owner.token, base(propertyId))).body.data;
    const id = c.id as string;
    const upd = await request(app).patch(`${UT}/configurations/${id}`).set(auth(owner.token)).send({ enabled: false, responsibilityArrangement: 'landlord_recharge' });
    expect(upd.status).toBe(200);
    expect(upd.body.data.enabled).toBe(false);
    expect(upd.body.data.responsibilityArrangement).toBe('landlord_recharge');
    expect(upd.body.data.separatelyCharged).toBe(true);
    expect(upd.body.data.updatedBy).toBe(owner.id);
    const deact = await request(app).post(`${UT}/configurations/${id}/deactivate`).set(auth(owner.token)).send({});
    expect(deact.status).toBe(200);
    expect(deact.body.data.status).toBe('inactive');
    // Historical row still retrievable.
    const got = await request(app).get(`${UT}/configurations/${id}`).set(auth(owner.token));
    expect(got.body.data.status).toBe('inactive');
    expect((await request(app).get(`${UT}/configurations/${id}`).set(auth(other.token))).status).toBe(403);
    // Reactivation is not allowed via update; a new config can be created after deactivation.
    expect((await post(owner.token, base(propertyId))).status).toBe(201);
  });
});

describe('14.7.1 — validation', () => {
  it('rejects contradictory property_specific flags', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const r = await post(owner.token, base(propertyId, { responsibilityArrangement: 'property_specific', includedInRent: true, separatelyCharged: true }));
    expect(r.status).toBe(400);
  });

  it('rejects invalid effective dates and unknown utility type', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    expect((await post(owner.token, base(propertyId, { effectiveEnd: '2026-11-01' }))).status).toBe(400);
    expect((await post(owner.token, base(propertyId, { utilityType: 'nonsense' }))).status).toBe(400);
  });

  it('rejects a unit that does not belong to the property', async () => {
    const owner = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const otherProp = await seedProperty(owner.id);
    const foreignUnit = await createUnit(otherProp, owner.id, 'B1');
    expect((await post(owner.token, base(propertyId, { unitId: foreignUnit }))).status).toBe(400);
  });
});

describe('14.7.1 — authorization', () => {
  it('denies non-owners and caretakers; allows owner', async () => {
    const owner = await registerUser('landlord');
    const other = await registerUser('landlord');
    const caretaker = await registerUser('caretaker');
    const propertyId = await seedProperty(owner.id);
    await assign(propertyId, caretaker.id, owner.id, 'caretaker');
    expect((await post(other.token, base(propertyId))).status).toBe(403);
    expect((await post(caretaker.token, base(propertyId))).status).toBe(403);
    // Caretaker can read the overview but not create.
    expect((await request(app).get(`${UT}/properties/${propertyId}/configurations`).set(auth(caretaker.token))).status).toBe(200);
    expect((await post(owner.token, base(propertyId))).status).toBe(201);
  });

  it('honors property-manager assignment and revoked assignment', async () => {
    const owner = await registerUser('landlord');
    const manager = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    await assign(propertyId, manager.id, owner.id, 'property_manager');
    expect((await post(manager.token, base(propertyId))).status).toBe(201);
    await pool.query(`UPDATE property_assignments SET status='revoked' WHERE property_id=$1 AND user_id=$2`, [propertyId, manager.id]);
    const otherProp = await seedProperty(owner.id);
    expect((await post(manager.token, base(otherProp))).status).toBe(403);
  });

  it('denies cross-organization access and revoked membership', async () => {
    const owner = await registerUser('landlord');
    const orgA = await createOrg('UtOrgA');
    const admin = await registerUser('landlord', ['financial_admin']);
    const propertyId = await seedProperty(owner.id, orgA);
    // Not a member yet -> read denied.
    expect((await request(app).get(`${UT}/properties/${propertyId}/configurations`).set(auth(admin.token))).status).toBe(403);
    await addOrgMember(orgA, admin.id);
    expect((await request(app).get(`${UT}/properties/${propertyId}/configurations`).set(auth(admin.token))).status).toBe(200);
    await pool.query(`UPDATE organisation_members SET status='revoked' WHERE organisation_id=$1 AND user_id=$2`, [orgA, admin.id]);
    expect((await request(app).get(`${UT}/properties/${propertyId}/configurations`).set(auth(admin.token))).status).toBe(403);
  });

  it('lists property configurations and utility types', async () => {
    const owner = await registerUser('landlord');
    const other = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    await post(owner.token, base(propertyId));
    const allConfigs = await request(app).get(`${UT}/configurations?propertyId=${propertyId}`).set(auth(owner.token));
    expect(allConfigs.status).toBe(200);
    expect(allConfigs.body.data.length).toBe(1);
    const unrelatedConfigs = await request(app).get(`${UT}/configurations?propertyId=${propertyId}`).set(auth(other.token));
    expect(unrelatedConfigs.status).toBe(200);
    expect(unrelatedConfigs.body.data).toHaveLength(0);
    const list = await request(app).get(`${UT}/properties/${propertyId}/configurations`).set(auth(owner.token));
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBe(1);
    const types = await request(app).get(`${UT}/utility-types`).set(auth(owner.token));
    expect(types.status).toBe(200);
    expect(types.body.data.map((t: any) => t.code)).toContain('water');
    const unitId = await createUnit(propertyId, owner.id, 'LIST-1');
    const units = await request(app).get(`${UT}/properties/${propertyId}/units`).set(auth(owner.token));
    expect(units.status).toBe(200);
    expect(units.body.data.some((u: { id: string }) => u.id === unitId)).toBe(true);
    expect((await request(app).get(`${UT}/properties/${propertyId}/units`).set(auth(other.token))).status).toBe(403);
  });
});
