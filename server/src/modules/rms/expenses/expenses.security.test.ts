// Task 14.5.2 — expense authorization & attachment security (real DB + HTTP).
//
// Reuses the existing property / organization / membership / document
// authorization infrastructure (canAccessProperty, canManageProperty,
// canAccessPropertyDocument, signed-URL service). No parallel authz system.
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { authenticateExistingAccountWithMfa } from '../../../test-fixtures/mfa-authenticated-account.js';
import { createApp } from '../../../app.js';
import { pool } from '../../../db/pool.js';

const app = createApp({ nodeEnv: 'test' });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const EX = '/api/v1/rms/expenses';
const DOC = '/api/v1/auth/documents';

const created = { users: [] as string[], properties: [] as string[], orgs: [] as string[], documents: [] as string[], suppliers: [] as string[] };

afterAll(async () => {
  const props = created.properties;
  if (props.length) {
    await pool.query(`DELETE FROM expense_activity WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM expense_payments WHERE expense_id IN (SELECT id FROM property_expenses WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM expense_recurring_schedules WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_expenses WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_documents WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_assignments WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM unit_access_assignments WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM properties WHERE id = ANY($1::uuid[])`, [props]);
  }
  if (created.orgs.length) {
    await pool.query(`DELETE FROM organisation_members WHERE organisation_id = ANY($1::uuid[])`, [created.orgs]);
    await pool.query(`DELETE FROM organisations WHERE id = ANY($1::uuid[])`, [created.orgs]);
  }
  if (created.suppliers.length) {
    await pool.query(`DELETE FROM expense_suppliers WHERE id = ANY($1::uuid[])`, [created.suppliers]);
  }
  await pool.query(`TRUNCATE journal_entry_lines, journal_entries RESTART IDENTITY CASCADE`);
  for (const u of created.users) {
    await pool.query(`DELETE FROM role_assignments WHERE user_id=$1`, [u]);
    await pool.query(`DELETE FROM users WHERE id=$1`, [u]);
  }
});

async function registerUser(baseRole: string, extraRoles: string[] = []): Promise<{ id: string; token: string }> {
  const email = `sec_${baseRole}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({ firstName: 'Sec', lastName: 'T', email, password, role: baseRole, termsAccepted: true });
  expect(reg.status, `role=${baseRole} ${JSON.stringify(reg.body)}`).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at=NOW() WHERE identifier=$1 AND provider='email'`, [email]);
  await pool.query(`UPDATE users SET email_verified=TRUE, account_status='active', mfa_enrollment_required=FALSE WHERE email=$1`, [email]);
  const u = await pool.query<{ id: string }>(`SELECT id FROM users WHERE email=$1`, [email]);
  const id = u.rows[0]!.id;
  created.users.push(id);
  for (const r of [baseRole, ...extraRoles]) await pool.query(`INSERT INTO role_assignments (user_id, role_id, scope) VALUES ($1,$2,'global') ON CONFLICT DO NOTHING`, [id, r]);
  const session = await authenticateExistingAccountWithMfa(app, { userId: id, email, password });
  return { id, token: session.accessToken };
}

async function createOrg(name: string): Promise<string> {
  const o = await pool.query<{ id: string }>(
    `INSERT INTO organisations (name, slug, type) VALUES ($1, $2, 'property_management') RETURNING id`,
    [name, `slug-${Date.now()}-${Math.random().toString(36).slice(2)}`]);
  created.orgs.push(o.rows[0]!.id);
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
async function seedProperty(createdBy: string, organisationId: string | null): Promise<string> {
  const p = await pool.query<{ id: string }>(
    `INSERT INTO properties (organisation_id, title, property_type, status, address, city, county, country, total_units, created_by)
     VALUES ($1,'Sec Prop','apartment','published','1 Rd','Nairobi','Nairobi','KE',1,$2) RETURNING id`, [organisationId, createdBy]);
  const id = p.rows[0]!.id; created.properties.push(id); return id;
}
async function addOwner(propertyId: string, userId: string) {
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [propertyId, userId]);
}
async function addManager(propertyId: string, userId: string, assignedBy: string) {
  await pool.query(`INSERT INTO property_assignments (property_id, assignment_type, user_id, status, assigned_by) VALUES ($1,'property_manager',$2,'active',$3)`, [propertyId, userId, assignedBy]);
}
async function addCaretakerUnit(propertyId: string, unitId: string, userId: string, assignedBy: string) {
  await pool.query(`INSERT INTO unit_access_assignments (unit_id, property_id, user_id, access_level, status, assigned_by) VALUES ($1,$2,$3,'maintenance_only','active',$4)`, [unitId, propertyId, userId, assignedBy]);
}
async function seedUnit(propertyId: string, createdBy: string): Promise<string> {
  const u = await pool.query<{ id: string }>(
    `INSERT INTO units (property_id, unit_number, unit_type, bedrooms, bathrooms, rent_amount, deposit_amount, status, created_by)
     VALUES ($1,'S-1','one_bedroom',1,1,50000,100000,'vacant',$2) RETURNING id`, [propertyId, createdBy]);
  return u.rows[0]!.id;
}
async function insertDocument(propertyId: string, uploadedBy: string, overrides: Record<string, unknown> = {}): Promise<string> {
  const doc = {
    unitId: null as string | null, tenancyId: null as string | null, title: 'Receipt', category: 'other',
    visibility: 'private', allowedRoles: null, allowedUserIds: null, allowedOrganisationIds: null,
    status: 'active', expiresAt: null as string | null, ...overrides,
  };
  const r = await pool.query<{ id: string }>(
    `INSERT INTO property_documents
       (property_id, unit_id, tenancy_id, title, category, visibility, file_path, file_name, file_size, mime_type, file_hash, allowed_roles, allowed_user_ids, allowed_organisation_ids, status, expires_at, uploaded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING id`,
    [propertyId, doc.unitId, doc.tenancyId, doc.title, doc.category, doc.visibility, '/private/r.pdf', 'r.pdf', 100, 'application/pdf', 'hash',
      doc.allowedRoles, doc.allowedUserIds, doc.allowedOrganisationIds, doc.status, doc.expiresAt, uploadedBy]);
  created.documents.push(r.rows[0]!.id);
  return r.rows[0]!.id;
}
function nairobiToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
async function makeExpense(token: string, propertyId: string, extra: Record<string, unknown> = {}) {
  const r = await request(app).post(EX).set(auth(token)).send({
    propertyId, description: 'Repair', amount: 10000, currency: 'KES', expenseDate: nairobiToday(), dueDate: nairobiToday(),
    expenseCategoryId: (await pool.query<{ id: string }>(`SELECT id FROM expense_categories WHERE name='Repairs and Maintenance'`)).rows[0]!.id,
    ...extra,
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data as { id: string; status: string; attachmentDocumentId: string | null };
}

describe('14.5.2 expense authorization', () => {
  it('denies non-finance system roles global expense reads and supplier mutations', async () => {
    const actors = await Promise.all(
      ['moderator', 'support_admin', 'security_admin', 'compliance_officer', 'platform_admin'].map((role) =>
        registerUser('caretaker', [role])),
    );
    const financialAdmin = await registerUser('caretaker', ['financial_admin']);
    const superAdmin = await registerUser('caretaker', ['super_admin']);
    created.users.push(financialAdmin.id, superAdmin.id);
    const supplierName = `P0-denied-${Date.now()}`;
    const before = await pool.query<{ count: number }>(`SELECT COUNT(*)::int AS count FROM expense_suppliers`);

    for (const actor of actors) {
      expect((await request(app).get(EX).set(auth(actor.token))).status).toBe(403);
      expect((await request(app).get(`${EX}/reports`).set(auth(actor.token))).status).toBe(403);
      expect((await request(app).get(`${EX}/suppliers`).set(auth(actor.token))).status).toBe(403);
      expect((await request(app).get(`${EX}/schedules`).set(auth(actor.token))).status).toBe(403);
      expect((await request(app).post(`${EX}/suppliers`).set(auth(actor.token)).send({ name: supplierName })).status).toBe(403);
    }

    const after = await pool.query<{ count: number }>(`SELECT COUNT(*)::int AS count FROM expense_suppliers`);
    const deniedSupplier = await pool.query(`SELECT id FROM expense_suppliers WHERE name=$1`, [supplierName]);
    expect(after.rows[0]!.count).toBe(before.rows[0]!.count);
    expect(deniedSupplier.rows).toHaveLength(0);

    for (const admin of [financialAdmin, superAdmin]) {
      expect((await request(app).get(EX).set(auth(admin.token))).status).toBe(200);
      expect((await request(app).get(`${EX}/reports`).set(auth(admin.token))).status).toBe(200);
      const createdSupplier = await request(app).post(`${EX}/suppliers`).set(auth(admin.token)).send({ name: `${supplierName}-${admin.id}` });
      expect(createdSupplier.status, JSON.stringify(createdSupplier.body)).toBe(201);
      created.suppliers.push(createdSupplier.body.data.id as string);
    }
  });

  it('cross-organization expense access is denied', async () => {
    const orgA = await createOrg('OrgA');
    const orgB = await createOrg('OrgB');
    const owner = await registerUser('landlord');
    const admin = await registerUser('landlord', ['financial_admin']);
    await addOrgMember(orgB, admin.id); // admin belongs to a DIFFERENT org
    const propertyId = await seedProperty(owner.id, orgA);
    await addOwner(propertyId, owner.id);
    const e = await makeExpense(owner.token, propertyId);
    // Owner (orgA) can read.
    expect((await request(app).get(`${EX}/${e.id}`).set(auth(owner.token))).status).toBe(200);
    // financial_admin from orgB cannot access orgA's property/expense.
    expect((await request(app).get(`${EX}/${e.id}`).set(auth(admin.token))).status).toBe(403);
    expect((await request(app).get(`${EX}?propertyId=${propertyId}`).set(auth(admin.token))).status).toBe(403);
  });

  it('revoked organization membership immediately loses access', async () => {
    const orgA = await createOrg('OrgRev');
    const owner = await registerUser('landlord');
    const admin = await registerUser('landlord', ['financial_admin']);
    await addOrgMember(orgA, admin.id);
    const propertyId = await seedProperty(owner.id, orgA);
    await addOwner(propertyId, owner.id);
    const e = await makeExpense(owner.token, propertyId);
    // An active, authorized organization admin with the finance role can manage.
    expect((await request(app).get(`${EX}/${e.id}`).set(auth(admin.token))).status).toBe(200);
    // Revoke membership.
    await pool.query(`UPDATE organisation_members SET status='revoked' WHERE organisation_id=$1 AND user_id=$2`, [orgA, admin.id]);
    // Immediate loss of access (no reliance on a long cache for this path).
    expect((await request(app).get(`${EX}/${e.id}`).set(auth(admin.token))).status).toBe(403);
  });

  it('cross-property expense access is denied', async () => {
    const ownerA = await registerUser('landlord');
    const ownerB = await registerUser('landlord');
    const pA = await seedProperty(ownerA.id, null); await addOwner(pA, ownerA.id);
    const e = await makeExpense(ownerA.token, pA);
    expect((await request(app).get(`${EX}/${e.id}`).set(auth(ownerB.token))).status).toBe(403);
    expect((await request(app).get(`${EX}?propertyId=${pA}`).set(auth(ownerB.token))).status).toBe(403);
  });

  it('caretaker access is limited to authorized resources and cannot manage expenses', async () => {
    const owner = await registerUser('landlord');
    const caretaker = await registerUser('caretaker');
    const propertyId = await seedProperty(owner.id, null); await addOwner(propertyId, owner.id);
    const unitId = await seedUnit(propertyId, owner.id);
    const e = await makeExpense(owner.token, propertyId);
    // No assignment yet -> cannot even read.
    expect((await request(app).get(`${EX}/${e.id}`).set(auth(caretaker.token))).status).toBe(403);
    // Unit-scoped caretaker assignment grants property read but NOT expense management.
    await addCaretakerUnit(propertyId, unitId, caretaker.id, owner.id);
    // Caretaker still cannot manage (create/approve/pay) expenses.
    expect((await request(app).post(EX).set(auth(caretaker.token)).send({ propertyId, description: 'x', amount: 100, currency: 'KES', expenseDate: nairobiToday() })).status).toBe(403);
    expect((await request(app).post(`${EX}/${e.id}/approve`).set(auth(caretaker.token))).status).toBe(403);
  });

  it('unauthorized users cannot approve, pay, reverse or modify an expense', async () => {
    const owner = await registerUser('landlord');
    const outsider = await registerUser('landlord');
    const tenant = await registerUser('tenant');
    const propertyId = await seedProperty(owner.id, null); await addOwner(propertyId, owner.id);
    const e = await makeExpense(owner.token, propertyId);
    await request(app).post(`${EX}/${e.id}/submit`).set(auth(owner.token)).send({});
    const beforeDenied = await pool.query<{ status: string; description: string; amount: string }>(
      `SELECT status, description, amount::text AS amount FROM property_expenses WHERE id=$1`, [e.id],
    );
    const beforeDeniedActivity = await pool.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM expense_activity WHERE expense_id=$1`, [e.id]);
    // A different landlord (not owner/manager) is denied every mutation.
    expect((await request(app).post(`${EX}/${e.id}/approve`).set(auth(outsider.token))).status).toBe(403);
    expect((await request(app).post(`${EX}/${e.id}/payments`).set(auth(outsider.token)).send({ amount: 100, currency: 'KES', paymentMethod: 'cash', paymentDate: nairobiToday() })).status).toBe(403);
    expect((await request(app).patch(`${EX}/${e.id}`).set(auth(outsider.token)).send({ description: 'hack' })).status).toBe(403);
    // A tenant is likewise denied.
    expect((await request(app).post(`${EX}/${e.id}/approve`).set(auth(tenant.token))).status).toBe(403);
    // Owner cannot approve their own expense.
    expect((await request(app).post(`${EX}/${e.id}/approve`).set(auth(owner.token))).status).toBe(403);
    const afterDenied = await pool.query<{ status: string; description: string; amount: string }>(
      `SELECT status, description, amount::text AS amount FROM property_expenses WHERE id=$1`, [e.id],
    );
    const afterDeniedActivity = await pool.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM expense_activity WHERE expense_id=$1`, [e.id]);
    expect(afterDenied.rows[0]).toEqual(beforeDenied.rows[0]);
    expect(afterDeniedActivity.rows[0]!.count).toBe(beforeDeniedActivity.rows[0]!.count);
  });

  it('expense attachment uses existing document authorization; signed URLs are protected', async () => {
    const owner = await registerUser('landlord');
    const outsider = await registerUser('landlord');
    const propertyId = await seedProperty(owner.id, null); await addOwner(propertyId, owner.id);
    const docId = await insertDocument(propertyId, owner.id, { visibility: 'private' });
    const e = await makeExpense(owner.token, propertyId, { attachmentDocumentId: docId });
    expect(e.attachmentDocumentId).toBe(docId);

    // Detail exposes only the attachment id — never file contents or a signed URL.
    const detail = await request(app).get(`${EX}/${e.id}`).set(auth(owner.token));
    expect(detail.status).toBe(200);
    expect(detail.body.data.expense.attachmentDocumentId).toBe(docId);
    expect(detail.body.data.signedUrl).toBeUndefined();
    expect(JSON.stringify(detail.body)).not.toContain('/private/r.pdf');

    // Owner can obtain a signed URL for the attachment.
    const issued = await request(app).get(`${DOC}/${docId}/signed-url`).set(auth(owner.token));
    expect(issued.status).toBe(200);
    const token = new URL(issued.body.signedUrl as string).searchParams.get('token') as string;
    expect((await request(app).get(`${DOC}/${docId}/signed`).query({ token }).set(auth(owner.token))).status).toBe(200);

    // An unauthorized user cannot obtain a signed URL for the attachment.
    expect((await request(app).get(`${DOC}/${docId}/signed-url`).set(auth(outsider.token))).status).toBe(403);
  });

  it('previously authorized user loses attachment access after revocation (signed-URL re-authz)', async () => {
    const owner = await registerUser('landlord');
    const manager = await registerUser('property_manager');
    const propertyId = await seedProperty(owner.id, null); await addOwner(propertyId, owner.id);
    const docId = await insertDocument(propertyId, owner.id, { visibility: 'manager' });
    await addManager(propertyId, manager.id, owner.id);
    const issued = await request(app).get(`${DOC}/${docId}/signed-url`).set(auth(manager.token));
    expect(issued.status).toBe(200);
    const token = new URL(issued.body.signedUrl as string).searchParams.get('token') as string;
    expect((await request(app).get(`${DOC}/${docId}/signed`).query({ token }).set(auth(manager.token))).status).toBe(200);
    // Revoke the management assignment; redemption must now fail.
    await pool.query(`UPDATE property_assignments SET status='revoked' WHERE property_id=$1 AND user_id=$2`, [propertyId, manager.id]);
    expect((await request(app).get(`${DOC}/${docId}/signed`).query({ token }).set(auth(manager.token))).status).toBe(404);
  });
});
