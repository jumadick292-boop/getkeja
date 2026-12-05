// Task 14.19 — customer moving marketplace billing & payments.
// Real API + DB. A fake payment provider is registered into the existing
// PROVIDERS registry so the real callback/verification/finalize pipeline runs
// without network access.
import { describe, expect, it, beforeEach, afterAll, vi } from 'vitest';
vi.setConfig({ testTimeout: 20000 });
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { PROVIDERS, initiateMovingInvoicePayment, processProviderCallback } from '../payments/payment.service.js';
import type { PaymentProviderAdapter } from '../payments/payment.provider.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';

const fake: PaymentProviderAdapter = {
  provider: 'pesapal',
  displayName: 'Test',
  async initiatePayment({ amount: _amount }) {
    return { providerTransactionId: `T-${Date.now()}-${Math.floor(Math.random() * 1e6)}`, status: 'pending' };
  },
  async queryTransactionStatus({ providerTransactionId }) {
    return { successful: true, transactionReceipt: `R-${providerTransactionId}` };
  },
  async handleCallback(body) {
    const b = body as { providerTransactionId: string; successful: boolean; receipt?: string; amount?: number };
    return { providerTransactionId: b.providerTransactionId, successful: b.successful, providerReceipt: b.receipt ?? `R-${b.providerTransactionId}`, amount: b.amount, rawPayload: b as Record<string, unknown> };
  },
};
PROVIDERS.set('pesapal', fake);

const app = createApp({ nodeEnv: 'test' });
const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const moveDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();

beforeEach(async () => {
  await pool.query(`DELETE FROM tax_rates`);
});

interface Session { id: string; token: string }
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

async function registerUser(role: string): Promise<Session> {
  const account = await createMfaAuthenticatedAccount(app, {
    legacyRole: role,
    provisionedRoles: role === 'house_seeker' ? [] : [role],
  });
  return { id: account.id, token: account.accessToken };
}
async function createApprovedProfile(userId: string): Promise<string> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO specialized_profiles (user_id, profile_category, business_name, verification_status)
     VALUES ($1, 'moving_service_provider'::profile_category, $2, 'approved') RETURNING id`,
    [userId, `Biz ${userId}`],
  );
  return r.rows[0]!.id;
}

const created = { users: [] as string[], profiles: [] as string[], invoices: [] as string[] };
afterAll(async () => {
  await pool.query(`DELETE FROM payment_callback_audit WHERE provider = 'pesapal'`);
  await pool.query(`DELETE FROM payment_allocations WHERE payment_transaction_id IN (SELECT id FROM payment_transactions WHERE invoice_id = ANY($1::uuid[]))`, [created.invoices]).catch(() => undefined);
  await pool.query(`DELETE FROM receipts WHERE invoice_id = ANY($1::uuid[])`, [created.invoices]).catch(() => undefined);
  await pool.query(`DELETE FROM payment_transactions WHERE invoice_id = ANY($1::uuid[])`, [created.invoices]).catch(() => undefined);
  await pool.query(`DELETE FROM payment_transactions WHERE created_by = ANY($1::uuid[])`, [created.users]).catch(() => undefined);
  await pool.query(`DELETE FROM invoice_items WHERE invoice_id = ANY($1::uuid[])`, [created.invoices]).catch(() => undefined);
  await pool.query(`DELETE FROM tax_confirmation_history WHERE invoice_id = ANY($1::uuid[])`, [created.invoices]).catch(() => undefined);
  await pool.query(`DELETE FROM invoices WHERE id = ANY($1::uuid[])`, [created.invoices]).catch(() => undefined);
  await pool.query(`DELETE FROM moving_jobs WHERE provider_profile_id = ANY($1::uuid[]) OR customer_user_id = ANY($2::uuid[])`, [created.profiles, created.users]);
  await pool.query(`DELETE FROM marketplace_operations_handoffs WHERE provider_profile_id = ANY($1::uuid[])`, [created.profiles]);
  await pool.query(`DELETE FROM tax_rates`);
  for (const p of created.profiles) {
    await pool.query(`DELETE FROM provider_service_offerings WHERE specialized_profile_id = $1`, [p]);
    await pool.query(`DELETE FROM specialized_profiles WHERE id = $1`, [p]);
  }
  for (const u of created.users) {
    await pool.query(`DELETE FROM service_request_history WHERE changed_by = $1`, [u]);
    await pool.query(`DELETE FROM service_requests WHERE customer_user_id = $1`, [u]);
    await pool.query(`DELETE FROM role_assignments WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM user_roles WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM user_login_identities WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM auth_sessions WHERE user_id = $1`, [u]);
    await pool.query(`DELETE FROM users WHERE id = $1`, [u]);
  }
});

async function newProvider(): Promise<Session & { profileId: string }> {
  const { id, token } = await registerUser('moving_company');
  created.users.push(id);
  const profileId = await createApprovedProfile(id);
  created.profiles.push(profileId);
  await request(app).post('/api/v1/provider/services').set(auth(token)).send({ profileId, domain: 'moving', categoryId: 'moving_household', title: 'House move', status: 'active' });
  await request(app).post('/api/v1/moving/marketplace/company/profile').set(auth(token)).send({ profileId, displayName: 'Acme' });
  await request(app).post('/api/v1/moving/marketplace/company/profile/publish').set(auth(token)).send({ profileId, action: 'publish' });
  await pool.query(`INSERT INTO provider_service_areas (specialized_profile_id, country, county, city, latitude, longitude, radius_km, is_active) VALUES ($1,'Kenya','Nairobi','Nairobi',-1.2864,36.8172,30,TRUE)`, [profileId]);
  return { id, token, profileId };
}
async function newCustomer(): Promise<Session & { savedLocationId: string }> {
  const { id, token } = await registerUser('tenant');
  created.users.push(id);
  const location = await request(app)
    .post('/api/v1/profile/locations')
    .set(auth(token))
    .send({
      locationType: 'personal_residential',
      latitude: -1.2864,
      longitude: 36.8172,
      formattedAddress: 'Test Home, Nairobi',
      county: 'Nairobi',
      city: 'Nairobi',
      locationSource: 'manual_map_pin',
    });
  expect(location.status, JSON.stringify(location.body)).toBe(200);
  return { id, token, savedLocationId: location.body.data.id as string };
}
async function createRequest(customer: Session & { savedLocationId: string }, destCounty = 'Nairobi') {
  const r = await request(app).post('/api/v1/marketplace/requests').set(auth(customer.token)).send({
    categoryId: 'moving_household', savedLocationId: customer.savedLocationId,
    description: 'Move a house', serviceCounty: 'Nairobi',
    serviceLatitude: -1.2864, serviceLongitude: 36.8172,
    details: { rooms: 2, destinationCounty: destCounty, destinationLatitude: -1.3, destinationLongitude: 36.85 },
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data.id as string;
}
async function submitQuotation(provider: Session & { profileId: string }, requestId: string, total = 20000) {
  const q = await request(app).post(`/api/v1/marketplace/provider/requests/${requestId}/quotations`).set(auth(provider.token)).send({
    profileId: provider.profileId,
    items: [{ description: 'Transport', quantity: 1, unitPrice: total, amount: total }, { description: 'Loading', quantity: 1, unitPrice: 0, amount: 0 }].filter((i) => i.amount > 0),
    subtotalAmount: total, totalAmount: total, validUntil: future,
  });
  expect(q.status, JSON.stringify(q.body)).toBe(201);
  const list = q.body.data.quotations as { id: string }[];
  return list[list.length - 1]!.id as string;
}
async function book(provider: Session & { profileId: string }, customer: Session & { savedLocationId: string }, total = 20000) {
  const requestId = await createRequest(customer);
  const quotationId = await submitQuotation(provider, requestId, total);
  const r = await request(app).post(`/api/v1/moving/marketplace/requests/${requestId}/accept-and-book`).set(auth(customer.token)).send({ quotationId, originAddress: 'A', destinationAddress: 'B', agreedMoveDate: moveDate });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const jobId = r.body.data.id as string;
  const inv = await pool.query<{ id: string }>(`SELECT id FROM invoices WHERE moving_job_id = $1`, [jobId]);
  const invoiceId = inv.rows[0]!.id;
  created.invoices.push(invoiceId);
  return { requestId, jobId, invoiceId };
}

describe('Task 14.19 moving billing & payments', () => {
  it('21-23. accepted quotation creates one itemised invoice; duplicate generation prevented', async () => {
    const provider = await newProvider();
    const customer = await newCustomer();
    const { invoiceId } = await book(provider, customer, 20000);
    const detail = await request(app).get(`/api/v1/moving/marketplace/invoices/${invoiceId}`).set(auth(customer.token));
    expect(detail.status).toBe(200);
    expect(Number(detail.body.data.totalAmount)).toBe(20000);
    expect(detail.body.data.taxStatus).toBe('tax_unconfirmed');
    expect((detail.body.data.items as unknown[]).length).toBeGreaterThanOrEqual(1);
    // Idempotent: no second invoice for the same job event.
    const count = await pool.query<{ count: string }>(`SELECT count(*)::text AS count FROM invoices WHERE moving_job_id = (SELECT moving_job_id FROM invoices WHERE id = $1)`, [invoiceId]);
    expect(Number(count.rows[0]!.count)).toBe(1);
  });

  it('24-25. configured tax is applied; unconfigured tax stays confirmation-required', async () => {
    const provider = await newProvider();
    const customer = await newCustomer();
    // No tax rate yet → tax 0, flagged not configured.
    const a = await book(provider, customer, 20000);
    const invA = await pool.query<{ tax_amount: string; tax_breakdown: unknown[] }>(`SELECT tax_amount, tax_breakdown FROM invoices WHERE id = $1`, [a.invoiceId]);
    expect(Number(invA.rows[0]!.tax_amount)).toBe(0);
    // Configure a 16% exclusive tax rate.
    await pool.query(`INSERT INTO tax_rates (name, jurisdiction, category, percentage, is_inclusive, effective_from, is_active) VALUES ('VAT 16','KE','moving_service',16,false,CURRENT_DATE,true)`);
    const b = await book(provider, customer, 20000);
    const invB = await pool.query<{ tax_amount: string; total_amount: string; tax_status: string }>(`SELECT tax_amount, total_amount, tax_status::text AS tax_status FROM invoices WHERE id = $1`, [b.invoiceId]);
    expect(Number(invB.rows[0]!.tax_amount)).toBe(3200);
    expect(Number(invB.rows[0]!.total_amount)).toBe(23200);
    expect(invB.rows[0]!.tax_status).toBe('tax_final');
    await pool.query(`DELETE FROM tax_rates WHERE name = 'VAT 16'`);
  });

  it('27-33. payment initiate + verified callback; duplicate/forged/overpayment/partial', async () => {
    const provider = await newProvider();
    const customer = await newCustomer();
    // Configure tax so the invoice is final/payable.
    await pool.query(`INSERT INTO tax_rates (name, jurisdiction, category, percentage, is_inclusive, effective_from, is_active) VALUES ('VAT 16','KE','moving_service',16,false,CURRENT_DATE,true)`);
    const { invoiceId } = await book(provider, customer, 20000);
    await pool.query(`DELETE FROM tax_rates WHERE name = 'VAT 16'`);

    // Overpayment rejected.
    await expect(initiateMovingInvoicePayment({ invoiceId, amount: 99999, idempotencyKey: 'k-over', createdBy: customer.id, provider: 'pesapal' })).rejects.toThrow();

    // Cross-customer payment denied.
    const other = await newCustomer();
    await expect(initiateMovingInvoicePayment({ invoiceId, amount: 100, idempotencyKey: 'k-x', createdBy: other.id, provider: 'pesapal' })).rejects.toThrow();

    // Partial payment (10000) then callback success.
    const init = await initiateMovingInvoicePayment({ invoiceId, amount: 10000, idempotencyKey: 'k-1', createdBy: customer.id, provider: 'pesapal' });
    const cb = await processProviderCallback({ providerTransactionId: init.providerTransactionId, successful: true, amount: 10000 }, 'pesapal');
    expect(cb.status).toBe('processed');
    let inv = await pool.query<{ amount_paid: string; amount_outstanding: string; status: string }>(`SELECT amount_paid, amount_outstanding, status FROM invoices WHERE id = $1`, [invoiceId]);
    expect(Number(inv.rows[0]!.amount_paid)).toBe(10000);
    expect(Number(inv.rows[0]!.amount_outstanding)).toBe(13200);
    expect(inv.rows[0]!.status).toBe('partially_paid');

    // Duplicate callback → already_processed, no double credit.
    const dup = await processProviderCallback({ providerTransactionId: init.providerTransactionId, successful: true, amount: 10000 }, 'pesapal');
    expect(dup.status).toBe('already_processed');
    inv = await pool.query(`SELECT amount_paid FROM invoices WHERE id = $1`, [invoiceId]);
    expect(Number(inv.rows[0]!.amount_paid)).toBe(10000);

    // Forged (successful=false) callback for a new attempt → invoice not marked paid.
    const init2 = await initiateMovingInvoicePayment({ invoiceId, amount: 10000, idempotencyKey: 'k-2', createdBy: customer.id, provider: 'pesapal' });
    await processProviderCallback({ providerTransactionId: init2.providerTransactionId, successful: false, amount: 10000 }, 'pesapal');
    inv = await pool.query(`SELECT amount_paid, status FROM invoices WHERE id = $1`, [invoiceId]);
    expect(Number(inv.rows[0]!.amount_paid)).toBe(10000);
    expect(inv.rows[0]!.status).toBe('partially_paid');

    // Second partial (10000) → outstanding 3200.
    const init2b = await initiateMovingInvoicePayment({ invoiceId, amount: 10000, idempotencyKey: 'k-2b', createdBy: customer.id, provider: 'pesapal' });
    await processProviderCallback({ providerTransactionId: init2b.providerTransactionId, successful: true, amount: 10000 }, 'pesapal');
    inv = await pool.query(`SELECT amount_outstanding FROM invoices WHERE id = $1`, [invoiceId]);
    expect(Number(inv.rows[0]!.amount_outstanding)).toBe(3200);

    // Final payment settles the balance; receipts exist (3 successful).
    const init3 = await initiateMovingInvoicePayment({ invoiceId, amount: 3200, idempotencyKey: 'k-3', createdBy: customer.id, provider: 'pesapal' });
    await processProviderCallback({ providerTransactionId: init3.providerTransactionId, successful: true, amount: 3200 }, 'pesapal');
    inv = await pool.query(`SELECT amount_outstanding, status FROM invoices WHERE id = $1`, [invoiceId]);
    expect(Number(inv.rows[0]!.amount_outstanding)).toBe(0);
    expect(inv.rows[0]!.status).toBe('paid');
    const receipts = await pool.query<{ count: string }>(`SELECT count(*)::text AS count FROM receipts WHERE invoice_id = $1`, [invoiceId]);
    expect(Number(receipts.rows[0]!.count)).toBe(3);
  });

  it('35-37. tax-unconfirmed invoice blocks payment until confirmed; only financial admin may confirm', async () => {
    const provider = await newProvider();
    const customer = await newCustomer();
    const { invoiceId } = await book(provider, customer, 20000);

    // Unconfirmed tax → payment blocked (even provisional without flag).
    await expect(initiateMovingInvoicePayment({ invoiceId, amount: 5000, idempotencyKey: 'tax-1', createdBy: customer.id, provider: 'pesapal' }))
      .rejects.toThrow(/tax is unconfirmed/i);

    // Non-admin cannot confirm.
    const denied = await request(app).post(`/api/v1/moving/marketplace/invoices/${invoiceId}/confirm-tax`).set(auth(customer.token)).send({ status: 'tax_final' });
    expect([401, 403]).toContain(denied.status);

    // Financial admin confirms → becomes payable.
    const admin = await registerUser('tenant');
    created.users.push(admin.id);
    await pool.query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1, 'financial_admin') ON CONFLICT DO NOTHING`, [admin.id]);
    const confirm = await request(app).post(`/api/v1/moving/marketplace/invoices/${invoiceId}/confirm-tax`).set(auth(admin.token)).send({ status: 'tax_final', reason: 'manual' });
    expect(confirm.status, JSON.stringify(confirm.body)).toBe(200);
    expect(confirm.body.data.taxStatus).toBe('tax_final');

    // Payment now allowed.
    const ok = await initiateMovingInvoicePayment({ invoiceId, amount: 5000, idempotencyKey: 'tax-2', createdBy: customer.id, provider: 'pesapal' });
    expect(ok.amount).toBe(5000);
  });

  it('34. cross-customer invoice access denied', async () => {
    const provider = await newProvider();
    const customer = await newCustomer();
    const other = await newCustomer();
    const { invoiceId } = await book(provider, customer, 20000);
    const denied = await request(app).get(`/api/v1/moving/marketplace/invoices/${invoiceId}`).set(auth(other.token));
    expect(denied.status).toBe(404);
    const list = await request(app).get('/api/v1/moving/marketplace/invoices').set(auth(other.token));
    expect((list.body.data as unknown[]).length).toBe(0);
  });
});