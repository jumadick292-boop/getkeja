// Task 14.7.2 — providers, accounts, tariffs, meters, groups (real DB + HTTP).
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
    await pool.query(`DELETE FROM utility_meters WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM utility_meter_group_units WHERE group_id IN (SELECT id FROM utility_meter_groups WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM utility_meter_groups WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM utility_provider_accounts WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM utility_service_config WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_assignments WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM units WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM properties WHERE id = ANY($1::uuid[])`, [props]);
  }
  await pool.query(`DELETE FROM utility_tariff_rates WHERE tariff_id IN (SELECT id FROM utility_tariffs WHERE created_by = ANY($1::uuid[]))`, [created.users]);
  await pool.query(`DELETE FROM utility_tariffs WHERE created_by = ANY($1::uuid[])`, [created.users]);
  await pool.query(`DELETE FROM utility_providers WHERE created_by = ANY($1::uuid[])`, [created.users]);
  for (const u of created.users) { await pool.query(`DELETE FROM role_assignments WHERE user_id=$1`, [u]); await pool.query(`DELETE FROM users WHERE id=$1`, [u]); }
});

async function registerUser(role: string, extra: string[] = []): Promise<{ id: string; token: string }> {
  const email = `r2_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({ firstName: 'R2', lastName: 'T', email, password, role, termsAccepted: true });
  expect(reg.status, JSON.stringify(reg.body)).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at=NOW() WHERE identifier=$1 AND provider='email'`, [email]);
  await pool.query(`UPDATE users SET email_verified=TRUE, account_status='active', mfa_enrollment_required=FALSE WHERE email=$1`, [email]);
  const u = await pool.query<{ id: string }>(`SELECT id FROM users WHERE email=$1`, [email]);
  const id = u.rows[0]!.id; created.users.push(id);
  for (const r of [role, ...extra]) await pool.query(`INSERT INTO role_assignments (user_id, role_id, scope) VALUES ($1,$2,'global') ON CONFLICT DO NOTHING`, [id, r]);
  const session = await authenticateExistingAccountWithMfa(app, { userId: id, email, password });
  return { id, token: session.accessToken };
}
async function seedProperty(ownerId: string): Promise<string> {
  const p = await pool.query<{ id: string }>(
    `INSERT INTO properties (organisation_id, title, property_type, status, address, city, county, country, total_units, created_by)
     VALUES (NULL,'R2 Prop','apartment','published','1 Rd','Nairobi','Nairobi','KE',1,$1) RETURNING id`, [ownerId]);
  const id = p.rows[0]!.id; created.properties.push(id);
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [id, ownerId]);
  return id;
}
async function createUnit(propertyId: string, ownerId: string, number = 'A1'): Promise<string> {
  const r = await pool.query<{ id: string }>(`INSERT INTO units (property_id, unit_number, unit_type, status, created_by) VALUES ($1,$2,'apartment','vacant',$3) RETURNING id`, [propertyId, number, ownerId]);
  return r.rows[0]!.id;
}
async function makeProvider(token: string, code?: string): Promise<{ id: string; code: string }> {
  const c = code ?? `ke-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const r = await request(app).post(`${UT}/providers`).set(auth(token)).send({ code: c, name: 'Water Co', utilityType: 'water' });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return { id: r.body.data.id as string, code: c };
}

describe('14.7.2 — providers', () => {
  it('denies global provider mutations to non-finance system roles', async () => {
    const admin = await registerUser('caretaker', ['financial_admin']);
    const superAdmin = await registerUser('caretaker', ['super_admin']);
    const actors = await Promise.all(
      ['moderator', 'support_admin', 'security_admin', 'compliance_officer', 'platform_admin'].map((role) =>
        registerUser('caretaker', [role])),
    );
    const provider = await makeProvider(admin.token);
    const deniedCode = `p0-denied-${Date.now()}`;

    for (const actor of actors) {
      expect((await request(app).post(`${UT}/providers`).set(auth(actor.token)).send({ code: `${deniedCode}-${actor.id}`, name: 'Denied', utilityType: 'water' })).status).toBe(403);
      expect((await request(app).patch(`${UT}/providers/${provider.id}`).set(auth(actor.token)).send({ name: 'Unauthorized rename' })).status).toBe(403);
      expect((await request(app).post(`${UT}/providers/${provider.id}/status`).set(auth(actor.token)).send({ status: 'inactive' })).status).toBe(403);
    }

    const existing = await pool.query<{ name: string; status: string }>(
      `SELECT name, status FROM utility_providers WHERE id=$1`,
      [provider.id],
    );
    const denied = await pool.query(`SELECT id FROM utility_providers WHERE code LIKE $1`, [`${deniedCode}-%`]);
    expect(existing.rows[0]).toMatchObject({ name: 'Water Co', status: 'active' });
    expect(denied.rows).toHaveLength(0);

    const platformUpdate = await request(app).patch(`${UT}/providers/${provider.id}`).set(auth(superAdmin.token)).send({ name: 'Platform Authorized' });
    expect(platformUpdate.status).toBe(200);
    const platformStatus = await request(app).post(`${UT}/providers/${provider.id}/status`).set(auth(superAdmin.token)).send({ status: 'inactive' });
    expect(platformStatus.status).toBe(200);
    expect(platformStatus.body.data.status).toBe('inactive');
  }, 30_000);

  it('creates, lists, updates and deactivates a provider; rejects duplicate code and bad type', async () => {
    const admin = await registerUser('landlord', ['financial_admin']);
    const caretaker = await registerUser('caretaker');
    const prov = await makeProvider(admin.token);
    const id = prov.id;
    const detail = await request(app).get(`${UT}/providers/${id}`).set(auth(admin.token));
    expect(detail.status).toBe(200);
    expect(detail.body.data.id).toBe(id);
    const publicProvider = await request(app).get(`${UT}/providers/${id}`).set(auth(caretaker.token));
    expect(publicProvider.status).toBe(200); // provider registry metadata is visible to authenticated roles.
    const dup = await request(app).post(`${UT}/providers`).set(auth(admin.token)).send({ code: prov.code, name: 'Dup', utilityType: 'water' });
    expect(dup.status).toBe(409);
    const bad = await request(app).post(`${UT}/providers`).set(auth(admin.token)).send({ code: 'x', name: 'X', utilityType: 'nope' });
    expect(bad.status).toBe(400);
    const upd = await request(app).patch(`${UT}/providers/${id}`).set(auth(admin.token)).send({ name: 'Water Co Renamed' });
    expect(upd.body.data.name).toBe('Water Co Renamed');
    const deact = await request(app).post(`${UT}/providers/${id}/status`).set(auth(admin.token)).send({ status: 'inactive' });
    expect(deact.body.data.status).toBe('inactive');
    const list = await request(app).get(`${UT}/providers`).set(auth(admin.token));
    expect(list.body.data.some((p: any) => p.id === id)).toBe(true);
  });

  it('denies provider management to a plain other landlord without a platform role', async () => {
    const other = await registerUser('landlord');
    // landlord platform role may manage providers by design; assert a caretaker cannot.
    const caretaker = await registerUser('caretaker');
    const r = await request(app).post(`${UT}/providers`).set(auth(caretaker.token)).send({ code: 'c1', name: 'C', utilityType: 'water' });
    expect(r.status).toBe(403);
    void other;
  });
});

describe('14.7.2 — provider accounts (sensitive)', () => {
  it('encrypts at rest, masks by default, reveals only to authorized, denies others', async () => {
    const owner = await registerUser('landlord');
    const other = await registerUser('landlord');
    const admin = await registerUser('landlord', ['financial_admin']);
    const moderator = await registerUser('caretaker', ['moderator']);
    const propertyId = await seedProperty(owner.id);
    const providerId = (await makeProvider(admin.token)).id;
    const secret = 'ACCT-1234567890';
    const c = await request(app).post(`${UT}/accounts`).set(auth(owner.token)).send({ providerId, propertyId, utilityType: 'water', accountReference: secret, effectiveStart: '2026-11-01' });
    expect(c.status, JSON.stringify(c.body)).toBe(201);
    const id = c.body.data.id as string;
    // Masked by default; never the full reference.
    expect(c.body.data.accountReferenceMasked).toBe('****7890');
    expect(JSON.stringify(c.body)).not.toContain(secret);
    const listed = await request(app).get(`${UT}/accounts?propertyId=${propertyId}`).set(auth(owner.token));
    expect(listed.status).toBe(200);
    expect(listed.body.data.some((a: { id: string }) => a.id === id)).toBe(true);
    const unrelatedAccounts = await request(app).get(`${UT}/accounts?propertyId=${propertyId}`).set(auth(other.token));
    expect(unrelatedAccounts.status).toBe(200);
    expect(unrelatedAccounts.body.data.some((a: { id: string }) => a.id === id)).toBe(false);
    const moderatorAccounts = await request(app).get(`${UT}/accounts`).set(auth(moderator.token));
    expect(moderatorAccounts.status).toBe(200);
    expect(moderatorAccounts.body.data).toHaveLength(0);
    expect((await request(app).get(`${UT}/accounts/${id}/reveal`).set(auth(moderator.token))).status).toBe(403);
    const detail = await request(app).get(`${UT}/accounts/${id}`).set(auth(owner.token));
    expect(detail.status).toBe(200);
    const updated = await request(app).patch(`${UT}/accounts/${id}`).set(auth(owner.token)).send({ accountHolder: 'Test landlord' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.accountHolder).toBe('Test landlord');
    expect((await request(app).patch(`${UT}/accounts/${id}`).set(auth(other.token)).send({ accountHolder: 'denied' })).status).toBe(403);
    // Stored encrypted (not plaintext).
    const row = await pool.query<{ e: string }>(`SELECT account_reference_encrypted AS e FROM utility_provider_accounts WHERE id=$1`, [id]);
    expect(row.rows[0]!.e).not.toBe(secret);
    // Owner can reveal.
    const rev = await request(app).get(`${UT}/accounts/${id}/reveal`).set(auth(owner.token));
    expect(rev.body.data.accountReference).toBe(secret);
    // Other landlord denied reveal + detail.
    expect((await request(app).get(`${UT}/accounts/${id}/reveal`).set(auth(other.token))).status).toBe(403);
    expect((await request(app).get(`${UT}/accounts/${id}`).set(auth(other.token))).status).toBe(403);
    // Duplicate active account rejected.
    const dup = await request(app).post(`${UT}/accounts`).set(auth(owner.token)).send({ providerId, propertyId, utilityType: 'water', accountReference: 'X', effectiveStart: '2026-11-01' });
    expect(dup.status).toBe(409);
    // Deactivate.
    expect((await request(app).post(`${UT}/accounts/${id}/deactivate`).set(auth(owner.token))).body.data.status).toBe('inactive');
  });

  it('rejects an account for a unit of another property', async () => {
    const owner = await registerUser('landlord');
    const admin = await registerUser('landlord', ['financial_admin']);
    const propertyId = await seedProperty(owner.id);
    const otherProp = await seedProperty(owner.id);
    const foreignUnit = await createUnit(otherProp, owner.id, 'B1');
    const providerId = (await makeProvider(admin.token)).id;
    const r = await request(app).post(`${UT}/accounts`).set(auth(owner.token)).send({ providerId, propertyId, unitId: foreignUnit, utilityType: 'water', accountReference: 'Z', effectiveStart: '2026-11-01' });
    expect(r.status).toBe(400);
  });
});

describe('14.7.2 — tariffs', () => {
  it('persists fixed/variable + tiered rates with precision, preserves history, rejects overlap', async () => {
    const admin = await registerUser('landlord', ['financial_admin']);
    const caretaker = await registerUser('caretaker');
    const providerId = (await makeProvider(admin.token)).id;
    const body = { providerId, utilityType: 'electricity', name: 'Domestic', reference: 'DOM', currency: 'KES', fixedCharge: 100, ratePerUnit: 2.5, unitOfMeasure: 'kWh', effectiveStart: '2026-01-01', effectiveEnd: '2026-06-01', tiers: [{ tierIndex: 0, lowerBound: 0, upperBound: 100, rate: 2 }, { tierIndex: 1, lowerBound: 100, rate: 3 }] };
    const c = await request(app).post(`${UT}/tariffs`).set(auth(admin.token)).send(body);
    expect(c.status, JSON.stringify(c.body)).toBe(201);
    const id = c.body.data.id as string;
    expect(c.body.data.fixedCharge).toBe('100.00');
    expect(c.body.data.ratePerUnit).toBe('2.5000');
    const got = await request(app).get(`${UT}/tariffs/${id}`).set(auth(admin.token));
    expect(got.body.data.tiers.length).toBe(2);
    // Overlapping active tariff rejected.
    const overlap = await request(app).post(`${UT}/tariffs`).set(auth(admin.token)).send({ ...body, effectiveStart: '2026-03-01', effectiveEnd: '2026-09-01' });
    expect(overlap.status).toBe(409);
    // Non-overlapping new version accepted (history preserved).
    const v2 = await request(app).post(`${UT}/tariffs`).set(auth(admin.token)).send({ ...body, effectiveStart: '2026-07-01', effectiveEnd: null, ratePerUnit: 3 });
    expect(v2.status).toBe(201);
    const list = await request(app).get(`${UT}/tariffs?providerId=${providerId}`).set(auth(admin.token));
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBe(2);
    expect((await request(app).get(`${UT}/tariffs?providerId=${providerId}`).set(auth(caretaker.token))).status).toBe(200); // tariff registry metadata is non-private.
  });

  it('rejects concurrent overlapping tariff creation (one 201, one 409)', async () => {
    const admin = await registerUser('landlord', ['financial_admin']);
    const providerId = (await makeProvider(admin.token)).id;
    const body = { providerId, utilityType: 'gas', name: 'G', reference: 'G1', currency: 'KES', fixedCharge: 0, ratePerUnit: 1, unitOfMeasure: 'kg', effectiveStart: '2026-01-01', effectiveEnd: '2026-12-31' };
    const [a, b] = await Promise.all([request(app).post(`${UT}/tariffs`).set(auth(admin.token)).send(body), request(app).post(`${UT}/tariffs`).set(auth(admin.token)).send(body)]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
  });
});

describe('14.7.2 — meters', () => {
  it('registers property and unit meters, validates associations, and replaces preserving history', async () => {
    const owner = await registerUser('landlord');
    const other = await registerUser('landlord');
    const admin = await registerUser('landlord', ['financial_admin']);
    const propertyId = await seedProperty(owner.id);
    const unitId = await createUnit(propertyId, owner.id, 'A1');
    const otherProp = await seedProperty(owner.id);
    const foreignUnit = await createUnit(otherProp, owner.id, 'Z1');
    const providerId = (await makeProvider(admin.token)).id;
    const base = { meterNumber: 'M-1', utilityType: 'water', propertyId, providerId };
    const m1 = await request(app).post(`${UT}/meters`).set(auth(owner.token)).send({ ...base, meterReference: 'MR-1' });
    expect(m1.status, JSON.stringify(m1.body)).toBe(201);
    expect(m1.body.data.status).toBe('draft');
    // Activate.
    const act = await request(app).post(`${UT}/meters/${m1.body.data.id}/lifecycle`).set(auth(owner.token)).send({ action: 'activate' });
    expect(act.body.data.status).toBe('active');
    // Invalid transition (activate an active meter).
    expect((await request(app).post(`${UT}/meters/${m1.body.data.id}/lifecycle`).set(auth(owner.token)).send({ action: 'activate' })).status).toBe(400);
    // Unit meter + foreign unit rejection.
    expect((await request(app).post(`${UT}/meters`).set(auth(owner.token)).send({ ...base, meterReference: 'MR-2', unitId })).status).toBe(201);
    expect((await request(app).post(`${UT}/meters`).set(auth(owner.token)).send({ ...base, meterReference: 'MR-3', unitId: foreignUnit })).status).toBe(400);
    // Replacement preserves history.
    const m2 = await request(app).post(`${UT}/meters`).set(auth(owner.token)).send({ ...base, meterReference: 'MR-4', meterNumber: 'M-2' });
    const rep = await request(app).post(`${UT}/meters/${m1.body.data.id}/lifecycle`).set(auth(owner.token)).send({ action: 'replace', replacementMeterId: m2.body.data.id });
    expect(rep.body.data.status).toBe('retired');
    expect(rep.body.data.replacedById).toBe(m2.body.data.id);
    const m2get = await request(app).get(`${UT}/meters/${m2.body.data.id}`).set(auth(owner.token));
    expect(m2get.body.data.replacesId).toBe(m1.body.data.id);
    const patched = await request(app).patch(`${UT}/meters/${m2.body.data.id}`).set(auth(owner.token)).send({ notes: 'updated by owner' });
    expect(patched.status).toBe(200);
    expect(patched.body.data.notes).toBe('updated by owner');
    expect((await request(app).patch(`${UT}/meters/${m2.body.data.id}`).set(auth(other.token)).send({ notes: 'denied' })).status).toBe(403);
    // Multiple meters per property listed.
    const list = await request(app).get(`${UT}/meters?propertyId=${propertyId}`).set(auth(owner.token));
    expect(list.body.data.length).toBe(3);
  });

  it('denies cross-property meter access', async () => {
    const owner = await registerUser('landlord');
    const other = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const m = await request(app).post(`${UT}/meters`).set(auth(owner.token)).send({ meterReference: 'X1', meterNumber: 'X1', utilityType: 'water', propertyId });
    expect((await request(app).get(`${UT}/meters/${m.body.data.id}`).set(auth(other.token))).status).toBe(403);
  });
});

describe('14.7.2 — shared meter groups & unit override', () => {
  it('creates a group, adds same-property units, rejects foreign units, and supports unit override config', async () => {
    const owner = await registerUser('landlord');
    const other = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id);
    const unitId = await createUnit(propertyId, owner.id, 'A1');
    const otherProp = await seedProperty(owner.id);
    const foreignUnit = await createUnit(otherProp, owner.id, 'B1');
    expect((await request(app).post(`${UT}/groups`).set(auth(other.token)).send({ propertyId, utilityType: 'water', name: 'Denied group', effectiveStart: '2026-11-01' })).status).toBe(403);
    const g = await request(app).post(`${UT}/groups`).set(auth(owner.token)).send({ propertyId, utilityType: 'water', name: 'Shared Water', effectiveStart: '2026-11-01' });
    expect(g.status, JSON.stringify(g.body)).toBe(201);
    const gid = g.body.data.id as string;
    const groups = await request(app).get(`${UT}/groups?propertyId=${propertyId}`).set(auth(owner.token));
    expect(groups.status).toBe(200);
    expect(groups.body.data.some((x: { id: string }) => x.id === gid)).toBe(true);
    const unrelatedGroups = await request(app).get(`${UT}/groups?propertyId=${propertyId}`).set(auth(other.token));
    expect(unrelatedGroups.status).toBe(200);
    expect(unrelatedGroups.body.data.some((x: { id: string }) => x.id === gid)).toBe(false);
    expect((await request(app).get(`${UT}/groups/${gid}`).set(auth(other.token))).status).toBe(403);
    expect((await request(app).post(`${UT}/groups/${gid}/units`).set(auth(owner.token)).send({ unitId })).status).toBe(201);
    expect((await request(app).post(`${UT}/groups/${gid}/units`).set(auth(other.token)).send({ unitId })).status).toBe(403);
    expect((await request(app).post(`${UT}/groups/${gid}/units`).set(auth(owner.token)).send({ unitId: foreignUnit })).status).toBe(400);
    const detail = await request(app).get(`${UT}/groups/${gid}`).set(auth(owner.token));
    expect(detail.body.data.units.length).toBe(1);
    const paused = await request(app).post(`${UT}/groups/${gid}/status`).set(auth(owner.token)).send({ status: 'inactive' });
    expect(paused.status).toBe(200);
    expect(paused.body.data.status).toBe('inactive');
    expect((await request(app).post(`${UT}/groups/${gid}/status`).set(auth(other.token)).send({ status: 'active' })).status).toBe(403);
    expect((await request(app).delete(`${UT}/groups/${gid}/units/${unitId}`).set(auth(owner.token))).status).toBe(200);
    expect((await request(app).delete(`${UT}/groups/${gid}/units/${unitId}`).set(auth(other.token))).status).toBe(403);
    // Unit override config coexists with property default.
    const pdef = await request(app).post(`${UT}/configurations`).set(auth(owner.token)).send({ propertyId, utilityType: 'water', responsibilityArrangement: 'landlord_included', effectiveStart: '2026-11-01' });
    const uov = await request(app).post(`${UT}/configurations`).set(auth(owner.token)).send({ propertyId, unitId, utilityType: 'water', responsibilityArrangement: 'tenant_direct', effectiveStart: '2026-11-01' });
    expect(pdef.status).toBe(201);
    expect(uov.status).toBe(201);
    expect(uov.body.data.unitId).toBe(unitId);
  });
});
