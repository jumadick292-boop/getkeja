import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const createdUserIds: string[] = [];
const createdPropertyIds: string[] = [];
const createdOrganizationIds: string[] = [];
const createdListingIds: string[] = [];
const createdInvoiceIds: string[] = [];

let ownerAToken: string;
let ownerBToken: string;
let memberToken: string;
let managerToken: string;
let propertyA: string;
let propertyB: string;
let organizationId: string;
let invoiceA: string;

async function account(label: string) {
  const account = await createMfaAuthenticatedAccount(app, {
    email: `landlord-auth-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.invalid`,
  });
  createdUserIds.push(account.id);
  return account;
}

beforeAll(async () => {
  const ownerA = await account('owner-a');
  const ownerB = await account('owner-b');
  const member = await account('ordinary-member');
  const manager = await account('property-manager');
  ownerAToken = ownerA.accessToken;
  ownerBToken = ownerB.accessToken;
  memberToken = member.accessToken;
  managerToken = manager.accessToken;

  const org = await pool.query<{ id: string }>(
    `INSERT INTO organisations (name, slug, type, country)
     VALUES ('Phase 6C4 Org', $1, 'property_management', 'KE')
     RETURNING id`,
    [`phase6c4-org-${Date.now()}`],
  );
  organizationId = org.rows[0]!.id;
  createdOrganizationIds.push(organizationId);
  await pool.query(
    `INSERT INTO organisation_members (organisation_id, user_id, role, status, joined_at)
     VALUES ($1, $2, 'owner', 'active', NOW())`,
    [organizationId, ownerA.id],
  );
  await pool.query(
    `INSERT INTO organisation_members (organisation_id, user_id, role, status, joined_at)
     VALUES ($1, $2, 'member', 'active', NOW())`,
    [organizationId, member.id],
  );
  await pool.query(
    `INSERT INTO role_assignments (
       user_id, role_id, scope, organization_id, assigned_by
     ) VALUES ($1, 'organization_owner', 'organization', $2, $1)`,
    [ownerA.id, organizationId],
  );
  await pool.query(
    `INSERT INTO role_assignments (
       user_id, role_id, scope, organization_id, assigned_by
     ) VALUES ($1, 'organization_member', 'organization', $2, $3)`,
    [member.id, organizationId, ownerA.id],
  );
  await pool.query(
    `INSERT INTO user_roles (user_id, role_id) VALUES ($1, 'landlord') ON CONFLICT DO NOTHING`,
    [ownerB.id],
  );
  await pool.query(
    `INSERT INTO user_roles (user_id, role_id) VALUES ($1, 'property_manager') ON CONFLICT DO NOTHING`,
    [manager.id],
  );

  const a = await pool.query<{ id: string }>(
    `INSERT INTO properties (
       organisation_id, title, property_type, status, address, city, county, country, created_by
     ) VALUES ($1, 'Property A', 'apartment', 'draft', 'A Address', 'Nairobi', 'Nairobi', 'KE', $2)
     RETURNING id`,
    [organizationId, ownerA.id],
  );
  propertyA = a.rows[0]!.id;
  createdPropertyIds.push(propertyA);
  await pool.query(
    `INSERT INTO property_ownerships (
       property_id, owner_type, organisation_id, ownership_share, status, created_by
     ) VALUES ($1, 'corporate', $2, 100, 'active', $3)`,
    [propertyA, organizationId, ownerA.id],
  );

  const b = await pool.query<{ id: string }>(
    `INSERT INTO properties (
       title, property_type, status, address, city, county, country, created_by
     ) VALUES ('Property B', 'apartment', 'draft', 'B Address', 'Nairobi', 'Nairobi', 'KE', $1)
     RETURNING id`,
    [ownerB.id],
  );
  propertyB = b.rows[0]!.id;
  createdPropertyIds.push(propertyB);
  await pool.query(
    `INSERT INTO property_ownerships (
       property_id, owner_type, user_id, ownership_share, status, created_by
     ) VALUES ($1, 'individual', $2, 100, 'active', $2)`,
    [propertyB, ownerB.id],
  );

  await pool.query(
    `INSERT INTO property_assignments (
       property_id, user_id, assignment_type, status, assigned_by
     ) VALUES ($1, $2, 'property_manager', 'active', $3)`,
    [propertyA, manager.id, ownerA.id],
  );
  await pool.query(
    `INSERT INTO role_assignments (
       user_id, role_id, scope, organization_id, resource_type, resource_id, assigned_by
     ) VALUES ($1, 'property_manager', 'resource', NULL, 'property', $2, $3)`,
    [manager.id, propertyA, ownerA.id],
  );

  const listingA = await pool.query<{ id: string }>(
    `INSERT INTO property_listings (
       property_id, title, status, rent_amount, deposit_amount, created_by
     ) VALUES ($1, 'Listing A', 'draft', 50000, 100000, $2)
     RETURNING id`,
    [propertyA, ownerA.id],
  );
  createdListingIds.push(listingA.rows[0]!.id);
  const listingB = await pool.query<{ id: string }>(
    `INSERT INTO property_listings (
       property_id, title, status, rent_amount, deposit_amount, created_by
     ) VALUES ($1, 'Listing B', 'draft', 60000, 120000, $2)
     RETURNING id`,
    [propertyB, ownerB.id],
  );
  createdListingIds.push(listingB.rows[0]!.id);
  const invoice = await pool.query<{ id: string }>(
    `INSERT INTO invoices (
       invoice_number, property_id, unit_id, tenant_id, tenancy_id,
       billing_period_start, billing_period_end, due_date,
       subtotal, tax_amount, total_amount, amount_paid, amount_outstanding,
       status, currency, created_by
     ) VALUES (
       $1, $2, NULL, NULL, NULL,
       CURRENT_DATE, CURRENT_DATE, CURRENT_DATE + INTERVAL '30 days',
       50000, 0, 50000, 0, 50000,
       'issued', 'KES', $3
     )
     RETURNING id`,
    [`INV-P6C4-${Date.now()}`, propertyA, ownerA.id],
  );
  invoiceA = invoice.rows[0]!.id;
  createdInvoiceIds.push(invoiceA);
});

afterAll(async () => {
  if (createdInvoiceIds.length) {
    await pool.query(
      `DELETE FROM journal_entries
       WHERE source_type = 'manual'
         AND source_event_id IN (
           SELECT id::text FROM payment_transactions
           WHERE invoice_id = ANY($1::uuid[])
         )`,
      [createdInvoiceIds],
    ).catch(() => {});
    await pool.query(
      `DELETE FROM payment_allocations WHERE invoice_id = ANY($1::uuid[])`,
      [createdInvoiceIds],
    );
    await pool.query(
      `DELETE FROM payment_transactions WHERE invoice_id = ANY($1::uuid[])`,
      [createdInvoiceIds],
    );
    await pool.query('DELETE FROM invoices WHERE id = ANY($1::uuid[])', [createdInvoiceIds]);
  }
  if (createdListingIds.length) {
    await pool.query('DELETE FROM property_listings WHERE id = ANY($1::uuid[])', [createdListingIds]);
  }
  if (createdPropertyIds.length) {
    await pool.query('DELETE FROM property_assignments WHERE property_id = ANY($1::uuid[])', [createdPropertyIds]);
    await pool.query('DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])', [createdPropertyIds]);
    await pool.query('DELETE FROM properties WHERE id = ANY($1::uuid[])', [createdPropertyIds]);
  }
  if (createdOrganizationIds.length) {
    await pool.query('DELETE FROM organisation_members WHERE organisation_id = ANY($1::uuid[])', [createdOrganizationIds]);
    await pool.query('DELETE FROM organisations WHERE id = ANY($1::uuid[])', [createdOrganizationIds]);
  }
  if (createdUserIds.length) {
    await pool.query('DELETE FROM role_assignments WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
    await pool.query('DELETE FROM user_roles WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
    await pool.query('DELETE FROM user_login_identities WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
    await pool.query('DELETE FROM mfa_recovery_codes WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
    await pool.query('DELETE FROM mfa_totp_secrets WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
    await pool.query('DELETE FROM mfa_methods WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
    await pool.query('DELETE FROM auth_sessions WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
    await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
  }
});

describe('Landlord organization and assignment isolation', () => {
  it('ordinary organization member cannot list organization property records', async () => {
    const response = await request(app)
      .get('/api/v1/landlord/listings')
      .set(auth(memberToken));
    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it('organization owner/admin policy excludes ordinary member property filter', async () => {
    const response = await request(app)
      .get(`/api/v1/landlord/listings?propertyId=${propertyA}`)
      .set(auth(memberToken));
    expect(response.status).toBe(403);
  });

  it('Landlord A sees only A listings and cannot filter to B', async () => {
    const listA = await request(app)
      .get('/api/v1/landlord/listings')
      .set(auth(ownerAToken));
    expect(listA.status).toBe(200);
    expect(listA.body.every((listing: { propertyId: string }) => listing.propertyId === propertyA)).toBe(true);

    const cross = await request(app)
      .get(`/api/v1/landlord/listings?propertyId=${propertyB}`)
      .set(auth(ownerAToken));
    expect(cross.status).toBe(403);
  });

  it('property manager sees only assigned property listings', async () => {
    const response = await request(app)
      .get('/api/v1/landlord/listings')
      .set(auth(managerToken));
    expect(response.status).toBe(200);
    expect(response.body.every((listing: { propertyId: string }) => listing.propertyId === propertyA)).toBe(true);

    const cross = await request(app)
      .get(`/api/v1/landlord/listings?propertyId=${propertyB}`)
      .set(auth(managerToken));
    expect(cross.status).toBe(403);
  });

  it('Landlord B cannot see A listings', async () => {
    const response = await request(app)
      .get(`/api/v1/landlord/listings?propertyId=${propertyA}`)
      .set(auth(ownerBToken));
    expect(response.status).toBe(403);
  });

  it('ordinary member cannot list or read organization invoices', async () => {
    const list = await request(app)
      .get('/api/v1/landlord/invoices')
      .set(auth(memberToken));
    expect(list.status).toBe(200);
    expect(list.body).toEqual([]);

    const detail = await request(app)
      .get(`/api/v1/landlord/invoices/${invoiceA}`)
      .set(auth(memberToken));
    expect(detail.status).toBe(403);
  });

  it('manual payment enforces source, precision, idempotency and invoice ownership', async () => {
    const providerClaim = await request(app)
      .post('/api/v1/landlord/payments')
      .set(auth(ownerAToken))
      .send({
        invoiceId: invoiceA,
        amount: 1000,
        provider: 'mpesa',
        source: 'provider_confirmed',
        status: 'completed',
        providerTransactionId: 'forged',
      });
    expect(providerClaim.status).toBe(400);

    const precision = await request(app)
      .post('/api/v1/landlord/payments')
      .set(auth(ownerAToken))
      .send({
        invoiceId: invoiceA,
        amount: 10.001,
        provider: 'cash',
        source: 'manual',
        status: 'completed',
      });
    expect(precision.status, JSON.stringify(precision.body)).toBe(400);

    const first = await request(app)
      .post('/api/v1/landlord/payments')
      .set(auth(ownerAToken))
      .send({
        invoiceId: invoiceA,
        amount: 1000,
        provider: 'cash',
        source: 'manual',
        status: 'completed',
        idempotencyKey: 'phase6c4-manual-payment',
      });
    expect(first.status, JSON.stringify(first.body)).toBe(201);

    const duplicate = await request(app)
      .post('/api/v1/landlord/payments')
      .set(auth(ownerAToken))
      .send({
        invoiceId: invoiceA,
        amount: 1000,
        provider: 'cash',
        source: 'manual',
        status: 'completed',
        idempotencyKey: 'phase6c4-manual-payment',
      });
    expect(duplicate.status).toBe(201);
    expect(duplicate.body.id).toBe(first.body.id);

    const conflict = await request(app)
      .post('/api/v1/landlord/payments')
      .set(auth(ownerAToken))
      .send({
        invoiceId: invoiceA,
        amount: 2000,
        provider: 'cash',
        source: 'manual',
        status: 'completed',
        idempotencyKey: 'phase6c4-manual-payment',
      });
    expect(conflict.status).toBe(409);
  });
});
