import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { authenticateExistingAccountWithMfa } from '../../test-fixtures/mfa-authenticated-account.js';

// Mock the private storage provider so upload tests do not require live S3.
const putSpy = vi.fn().mockResolvedValue(undefined);
const deleteSpy = vi.fn().mockResolvedValue(undefined);
vi.mock('../profile/private-document-storage.service.js', () => ({
  putPrivateDocument: (key: string, body: Buffer, type: string) => putSpy(key, body, type),
  deletePrivateDocument: (key: string) => deleteSpy(key),
  signedPrivateDocumentUrl: vi.fn(),
}));

import * as tenantRepo from './tenant.repository.js';

const app = createApp({ nodeEnv: 'test' });
const fixtureUserIds: string[] = [];
const fixturePropertyIds: string[] = [];

let tenantUserId: string;
let accessToken: string;
let landlordUserId: string;
let propertyId: string;
let unitId: string;
let tenancyId: string;
let tenantRecordId: string;
let participantRowId: string;

async function registerAndLogin(role: string): Promise<{ id: string; token: string }> {
  const email = `tl${Date.now()}${Math.floor(Math.random() * 100000)}@example.com`;
  const reg = await request(app).post('/api/auth/register/email').send({
    firstName: 'Test', lastName: 'User', email, password: 'password123', role, termsAccepted: true,
  });
  expect(reg.status).toBe(201);
  await pool.query(
    `UPDATE user_login_identities SET verified_at = NOW() WHERE identifier = $1 AND provider = 'email'`,
    [email],
  );
  await pool.query(
    `UPDATE users SET email_verified = TRUE, account_status = 'active', mfa_enrollment_required = FALSE WHERE email = $1`,
    [email],
  );
  const user = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  const userId = user.rows[0].id;
  fixtureUserIds.push(userId);
  await pool.query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, 'tenant') ON CONFLICT DO NOTHING`, [userId]);
  const session = await authenticateExistingAccountWithMfa(app, {
    userId,
    email,
    password: 'password123',
    provisionedRoles: ['tenant'],
  });
  return { id: userId, token: session.accessToken };
}

function auth(token: string) { return { Authorization: `Bearer ${token}` }; }

async function createTenancyFor(landlordId: string, tenantId: string): Promise<{ propertyId: string; unitId: string; tenancyId: string; participantRowId: string }> {
  const prop = await pool.query(
    `INSERT INTO properties (organisation_id, title, description, property_type, status, address, city, county, country, total_units, created_by)
     VALUES (NULL, 'P', 'D', 'apartment', 'published', 'A', 'Nairobi', 'Nairobi', 'KE', 1, $1) RETURNING id`,
    [landlordId],
  );
  const pid = prop.rows[0].id;
  fixturePropertyIds.push(pid);
  await pool.query(
    `INSERT INTO property_ownerships (property_id, owner_type, user_id, ownership_share, status, created_by)
     VALUES ($1, 'individual', $2, 100, 'active', $2)`, [pid, landlordId],
  );
  const u = await pool.query(
    `INSERT INTO units (property_id, unit_number, unit_type, bedrooms, bathrooms, rent_amount, deposit_amount, status, created_by)
     VALUES ($1, 'A-1', 'one_bedroom', 1, 1, 50000, 100000, 'occupied', $2) RETURNING id`, [pid, landlordId],
  );
  const uid = u.rows[0].id;
  const t = await pool.query(
    `INSERT INTO tenancies (property_id, unit_id, tenancy_type, status, start_date, rent_amount, deposit_amount, rent_due_day, created_by)
     VALUES ($1, $2, 'residential', 'active', $3, 50000, 100000, 1, $4) RETURNING id`,
    [pid, uid, new Date(Date.now() + 86400000).toISOString(), landlordId],
  );
  const tid = t.rows[0].id;
  await pool.query(
    `INSERT INTO tenants (property_id, unit_id, tenancy_id, user_id, full_name, phone, status, created_by)
     VALUES ($1, $2, $3, $4, 'T', '+254700000000', 'active', $4)`, [pid, uid, tid, tenantId],
  );
  const part = await pool.query(
    `INSERT INTO tenancy_participants (tenancy_id, user_id, role, is_primary, status, added_by)
     VALUES ($1, $2, 'primary_tenant', TRUE, 'active', $3) RETURNING id`, [tid, tenantId, landlordId],
  );
  return { propertyId: pid, unitId: uid, tenancyId: tid, participantRowId: part.rows[0].id };
}

async function cleanup(): Promise<void> {
  if (fixtureUserIds.length === 0) return;
  const userIds = [...fixtureUserIds];
  const propertyIds = [...fixturePropertyIds];
  await pool.query('DELETE FROM notification_outbox');
  await pool.query('DELETE FROM tenant_lifecycle_request_history');
  await pool.query('DELETE FROM tenant_lifecycle_requests');
  await pool.query('DELETE FROM property_issue_comments');
  await pool.query('DELETE FROM property_issue_status_history');
  await pool.query('DELETE FROM property_documents');
  await pool.query(
    `DELETE FROM payment_allocations
     WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id = ANY($1::uuid[]))`,
    [propertyIds],
  );
  await pool.query('DELETE FROM invoice_items');
  await pool.query('DELETE FROM payment_transactions WHERE property_id = ANY($1::uuid[])', [propertyIds]);
  await pool.query('DELETE FROM invoices WHERE property_id = ANY($1::uuid[])', [propertyIds]);
  await pool.query('DELETE FROM message_read_states');
  await pool.query('DELETE FROM message_attachments');
  await pool.query('DELETE FROM messages');
  await pool.query('DELETE FROM conversation_participants');
  await pool.query('DELETE FROM conversations');
  await pool.query('DELETE FROM property_issues');
  await pool.query(
    `DELETE FROM utility_billing_allocations
     WHERE tenant_id IN (SELECT id FROM tenants WHERE property_id = ANY($1::uuid[]))`,
    [propertyIds],
  );
  await pool.query(
    `DELETE FROM tenancy_participants
     WHERE tenancy_id IN (SELECT id FROM tenancies WHERE property_id = ANY($1::uuid[]))`,
    [propertyIds],
  );
  await pool.query('DELETE FROM tenants WHERE property_id = ANY($1::uuid[])', [propertyIds]);
  await pool.query('DELETE FROM tenancies WHERE property_id = ANY($1::uuid[])', [propertyIds]);
  await pool.query('DELETE FROM units WHERE property_id = ANY($1::uuid[])', [propertyIds]);
  await pool.query('DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])', [propertyIds]);
  await pool.query('DELETE FROM properties WHERE id = ANY($1::uuid[])', [propertyIds]);
  await pool.query('DELETE FROM user_roles WHERE user_id = ANY($1::uuid[])', [userIds]);
  await pool.query('DELETE FROM user_login_identities WHERE user_id = ANY($1::uuid[])', [userIds]);
  await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [userIds]);
  fixtureUserIds.length = 0;
  fixturePropertyIds.length = 0;
  propertyId = '';
}

beforeEach(async () => {
  await cleanup();
  putSpy.mockClear();
  deleteSpy.mockClear();
  const { id, token } = await registerAndLogin('tenant');
  tenantUserId = id;
  accessToken = token;
  const landlord = await registerAndLogin('landlord');
  landlordUserId = landlord.id;
  const ctx = await createTenancyFor(landlordUserId, tenantUserId);
  propertyId = ctx.propertyId;
  unitId = ctx.unitId;
  tenancyId = ctx.tenancyId;
  participantRowId = ctx.participantRowId;
  const tr = await pool.query(`SELECT id FROM tenants WHERE user_id = $1 AND status = 'active' LIMIT 1`, [tenantUserId]);
  tenantRecordId = tr.rows[0].id;
});

afterEach(async () => { await cleanup(); });

// A tiny valid PNG (1x1) used for upload tests.
const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('Tenant lifecycle requests', () => {
  it('tenant submits a renewal request without terminating the tenancy', async () => {
    const res = await request(app)
      .post('/api/v1/tenant/lifecycle-requests')
      .set(auth(accessToken))
      .send({ requestType: 'renewal', message: 'Please renew' });
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('submitted');
    expect(res.body.data.requestType).toBe('renewal');

    const tenancy = await pool.query('SELECT status FROM tenancies WHERE id = $1', [tenancyId]);
    expect(tenancy.rows[0].status).toBe('active');

    const history = await pool.query(
      'SELECT new_status FROM tenant_lifecycle_request_history WHERE request_id = $1', [res.body.data.id],
    );
    expect(history.rows.length).toBe(1);
  });

  it('handles duplicate active requests safely with 409', async () => {
    const first = await request(app).post('/api/v1/tenant/lifecycle-requests')
      .set(auth(accessToken)).send({ requestType: 'notice_to_vacate', proposedMoveOutDate: '2027-01-01' });
    expect(first.status).toBe(201);
    const dup = await request(app).post('/api/v1/tenant/lifecycle-requests')
      .set(auth(accessToken)).send({ requestType: 'notice_to_vacate', proposedMoveOutDate: '2027-02-01' });
    expect(dup.status).toBe(409);
  });

  it('denies a user without a tenancy from submitting a request', async () => {
    const seeker = await registerAndLogin('house_seeker');
    const res = await request(app).post('/api/v1/tenant/lifecycle-requests')
      .set(auth(seeker.token)).send({ requestType: 'renewal' });
    expect([403, 404]).toContain(res.status);
  });

  it('tenant can withdraw a pending request and view status history', async () => {
    const created = await request(app).post('/api/v1/tenant/lifecycle-requests')
      .set(auth(accessToken)).send({ requestType: 'move_out_inspection', preferredInspectionDate: '2027-03-01' });
    const id = created.body.data.id;
    const wd = await request(app).post(`/api/v1/tenant/lifecycle-requests/${id}/withdraw`).set(auth(accessToken));
    expect(wd.status).toBe(200);
    expect(wd.body.data.status).toBe('withdrawn');
    const detail = await request(app).get(`/api/v1/tenant/lifecycle-requests/${id}`).set(auth(accessToken));
    expect(detail.body.data.history.length).toBe(2);
  });

  it('exposes permitted deposit settlement information', async () => {
    const res = await request(app).get('/api/v1/tenant/deposit-settlement').set(auth(accessToken));
    expect(res.status).toBe(200);
    expect(Number(res.body.data.depositAmount)).toBe(100000);
  });
});

describe('Tenant maintenance completion', () => {
  async function createIssue(): Promise<string> {
    const r = await request(app).post('/api/v1/tenant/maintenance-requests').set(auth(accessToken))
      .send({ unitId, title: 'Broken tap', category: 'plumbing', priority: 'high', description: 'Tap is broken badly.' });
    return r.body.data.id;
  }

  it('tenant views detail with comments and status timeline', async () => {
    const id = await createIssue();
    const res = await request(app).get(`/api/v1/tenant/maintenance-requests/${id}`).set(auth(accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data.issue.id).toBe(id);
    expect(Array.isArray(res.body.data.comments)).toBe(true);
    expect(Array.isArray(res.body.data.history)).toBe(true);
  });

  it('tenant adds additional information recorded in history', async () => {
    const id = await createIssue();
    const res = await request(app).post(`/api/v1/tenant/maintenance-requests/${id}/comments`)
      .set(auth(accessToken)).send({ content: 'The leak is getting worse.' });
    expect(res.status).toBe(201);
    expect(res.body.data.commentType).toBe('additional_info');
  });

  it('tenant cannot access another tenant\'s maintenance request', async () => {
    const id = await createIssue();
    const other = await registerAndLogin('tenant');
    await pool.query(`UPDATE tenants SET user_id = $1 WHERE id = $2`, [other.id, tenantRecordId]);
    const res = await request(app).get(`/api/v1/tenant/maintenance-requests/${id}`).set(auth(other.token));
    expect([403, 404]).toContain(res.status);
    await pool.query('DELETE FROM users WHERE id = $1', [other.id]);
    await pool.query('DELETE FROM user_roles WHERE user_id = $1', [other.id]);
  });

  it('tenant resolution feedback is recorded without changing status', async () => {
    const id = await createIssue();
    const res = await request(app).post(`/api/v1/tenant/maintenance-requests/${id}/resolution-feedback`)
      .set(auth(accessToken)).send({ outcome: 'unresolved', comment: 'Still leaking' });
    expect(res.status).toBe(201);
    expect(res.body.data.commentType).toBe('reopen_request');
    const issue = await pool.query('SELECT status FROM property_issues WHERE id = $1', [id]);
    expect(issue.rows[0].status).toBe('new');
  });

  it('caretaker progress is visible in the status timeline', async () => {
    const id = await createIssue();
    // Simulate a caretaker/landlord status transition (the trigger records history).
    await pool.query(`UPDATE property_issues SET status = 'in_progress' WHERE id = $1`, [id]);
    const res = await request(app).get(`/api/v1/tenant/maintenance-requests/${id}`).set(auth(accessToken));
    const statuses = res.body.data.history.map((h: { newStatus: string }) => h.newStatus);
    expect(statuses).toContain('in_progress');
  });
});

describe('Tenant document upload', () => {
  it('authorized tenant upload succeeds (storage mocked)', async () => {
    const res = await request(app).post('/api/v1/tenant/documents')
      .set(auth(accessToken))
      .field('title', 'My ID')
      .field('category', 'tenant_id')
      .attach('file', Buffer.from(PNG_BASE64, 'base64'), { filename: 'id.png', contentType: 'image/png' });
    expect(res.status).toBe(201);
    expect(res.body.data.visibility).toBe('tenant');
    expect(res.body.data.category).toBe('tenant_id');
    expect(putSpy).toHaveBeenCalledTimes(1);
    const rows = await pool.query('SELECT id FROM property_documents WHERE id = $1', [res.body.data.id]);
    expect(rows.rows.length).toBe(1);
  });

  it('rejects an invalid file type', async () => {
    const res = await request(app).post('/api/v1/tenant/documents')
      .set(auth(accessToken))
      .attach('file', Buffer.from('not-an-image'), { filename: 'x.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
    expect(putSpy).not.toHaveBeenCalled();
  });

  it('denies upload into a landlord-private category', async () => {
    const res = await request(app).post('/api/v1/tenant/documents')
      .set(auth(accessToken))
      .field('category', 'title_deed')
      .attach('file', Buffer.from(PNG_BASE64, 'base64'), { filename: 'd.png', contentType: 'image/png' });
    // Rejected either by schema validation (400) or controller guard (403).
    expect([400, 403]).toContain(res.status);
    expect(putSpy).not.toHaveBeenCalled();
  });

  it('denies upload for a user without a tenancy', async () => {
    const seeker = await registerAndLogin('house_seeker');
    const res = await request(app).post('/api/v1/tenant/documents')
      .set(auth(seeker.token))
      .attach('file', Buffer.from(PNG_BASE64, 'base64'), { filename: 'd.png', contentType: 'image/png' });
    expect([403, 404]).toContain(res.status);
  });

  it('cleans up stored object when DB persistence fails', async () => {
    const spy = vi.spyOn(tenantRepo, 'createTenantDocument')
      .mockRejectedValueOnce(new Error('db down'));
    const res = await request(app).post('/api/v1/tenant/documents')
      .set(auth(accessToken))
      .attach('file', Buffer.from(PNG_BASE64, 'base64'), { filename: 'd.png', contentType: 'image/png' });
    expect(res.status).toBe(500);
    expect(putSpy).toHaveBeenCalledTimes(1);
    expect(deleteSpy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

describe('Tenant participant authorization', () => {
  it('active participant can access tenancy participants', async () => {
    const res = await request(app).get(`/api/v1/tenant/tenancies/${tenancyId}/participants`).set(auth(accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].isSelf).toBe(true);
  });

  it('revoked participant loses tenancy access', async () => {
    await pool.query(`UPDATE tenancy_participants SET status = 'removed' WHERE id = $1`, [participantRowId]);
    const res = await request(app).get(`/api/v1/tenant/tenancies/${tenancyId}/participants`).set(auth(accessToken));
    expect(res.status).toBe(403);
  });

  it('cross-tenancy access is denied', async () => {
    const other = await registerAndLogin('tenant');
    const ctx = await createTenancyFor(landlordUserId, other.id);
    const res = await request(app).get(`/api/v1/tenant/tenancies/${ctx.tenancyId}/participants`).set(auth(accessToken));
    expect(res.status).toBe(403);
  });
});

describe('Tenant utilities (authoritative, read-only)', () => {
  it('tenant sees only their authorized utility charges', async () => {
    const inv = await pool.query(
      `INSERT INTO invoices (invoice_number, property_id, unit_id, tenant_id, tenancy_id, status, currency, billing_period_start, billing_period_end, due_date, total_amount, amount_paid, amount_outstanding, created_by)
       VALUES ('INV-U1', $1, $2, $3, $4, 'issued', 'KES', CURRENT_DATE, CURRENT_DATE, CURRENT_DATE, 3000, 0, 3000, $5)
       RETURNING id`, [propertyId, unitId, tenantRecordId, tenancyId, landlordUserId],
    );
    await pool.query(
      `INSERT INTO invoice_items (invoice_id, charge_type, description, amount, currency)
       VALUES ($1, 'utility_charge', 'Water', 3000, 'KES')`, [inv.rows[0].id],
    );
    const res = await request(app).get('/api/v1/tenant/utilities').set(auth(accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data.charges.length).toBe(1);
    expect(Number(res.body.data.charges[0].amount)).toBe(3000);
  });

  it('tenant receives correction credits scoped to their tenant and active property', async () => {
    const creditsSpy = vi.spyOn(tenantRepo, 'listUtilityCredits').mockResolvedValue([
      {
        id: 'credit-1',
        adjustmentId: 'adjustment-1',
        amount: '25.00',
        amountApplied: '10.00',
        amountAvailable: '15.00',
        currency: 'KES',
        createdAt: new Date().toISOString(),
      },
    ]);

    try {
      const res = await request(app).get('/api/v1/tenant/utilities').set(auth(accessToken));
      expect(res.status).toBe(200);
      expect(creditsSpy).toHaveBeenCalledWith(tenantRecordId, propertyId);
      expect(res.body.data.credits).toEqual([
        expect.objectContaining({
          amount: '25.00',
          amountApplied: '10.00',
          amountAvailable: '15.00',
          currency: 'KES',
        }),
      ]);
    } finally {
      creditsSpy.mockRestore();
    }
  });

  it('tenant cannot see another tenancy\'s utility charges', async () => {
    const other = await registerAndLogin('tenant');
    const ctx = await createTenancyFor(landlordUserId, other.id);
    const otherTenant = await pool.query(`SELECT id FROM tenants WHERE user_id = $1 LIMIT 1`, [other.id]);
    const inv = await pool.query(
      `INSERT INTO invoices (invoice_number, property_id, unit_id, tenant_id, tenancy_id, status, currency, billing_period_start, billing_period_end, due_date, total_amount, amount_paid, amount_outstanding, created_by)
       VALUES ('INV-OTHER', $1, $2, $3, $4, 'issued', 'KES', CURRENT_DATE, CURRENT_DATE, CURRENT_DATE, 5000, 0, 5000, $5)
       RETURNING id`, [ctx.propertyId, ctx.unitId, otherTenant.rows[0].id, ctx.tenancyId, landlordUserId],
    );
    await pool.query(
      `INSERT INTO invoice_items (invoice_id, charge_type, description, amount, currency)
       VALUES ($1, 'utility_charge', 'Water', 5000, 'KES')`, [inv.rows[0].id],
    );
    const res = await request(app).get('/api/v1/tenant/utilities').set(auth(accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data.charges.length).toBe(0);
  });
});

describe('Tenant financial statement reconciliation', () => {
  it('statement totals reconcile with the authoritative ledger and exclude expenses', async () => {
    const inv = await pool.query(
      `INSERT INTO invoices (invoice_number, property_id, unit_id, tenant_id, tenancy_id, status, currency, billing_period_start, billing_period_end, due_date, total_amount, amount_paid, amount_outstanding, created_by)
       VALUES ('INV-STAT', $1, $2, $3, $4, 'partially_paid', 'KES', CURRENT_DATE - 5, CURRENT_DATE, CURRENT_DATE, 10000, 4000, 6000, $5)
       RETURNING id`, [propertyId, unitId, tenantRecordId, tenancyId, landlordUserId],
    );
    await pool.query(
      `INSERT INTO payment_transactions (transaction_reference, invoice_id, tenant_id, property_id, amount, currency, provider, status, payment_date, created_by)
       VALUES ('TXN-STAT', $1, $2, $3, 4000, 'KES', 'manual', 'completed', NOW(), $4)`,
      [inv.rows[0].id, tenantRecordId, propertyId, landlordUserId],
    );
    const res = await request(app)
      .get('/api/v1/payments/statement')
      .query({ fromDate: new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10), toDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10) })
      .set(auth(accessToken));
    expect(res.status).toBe(200);
    expect(Number(res.body.data.totalCharges)).toBe(10000);
    expect(Number(res.body.data.totalPaid)).toBe(4000);
    expect(Number(res.body.data.closingBalance)).toBe(6000);
  });
});

describe('Tenant messaging authorization', () => {
  it('tenant can start and access a tenancy conversation with the manager', async () => {
    const start = await request(app).post('/api/v1/messaging/conversations')
      .set(auth(accessToken)).send({ tenancyId, subject: 'Lease question' });
    expect([200, 201]).toContain(start.status);
    const convId = start.body.conversation.id;
    const list = await request(app).get('/api/v1/messaging/conversations').set(auth(accessToken));
    expect(list.status).toBe(200);
    expect(convId).toBeDefined();
  });

  it('cross-tenant conversation access is denied', async () => {
    const start = await request(app).post('/api/v1/messaging/conversations')
      .set(auth(accessToken)).send({ tenancyId, subject: 'Private' });
    const convId = start.body.conversation.id;
    const other = await registerAndLogin('tenant');
    const res = await request(app).get(`/api/v1/messaging/conversations/${convId}`).set(auth(other.token));
    expect(res.status).toBe(403);
  });
});