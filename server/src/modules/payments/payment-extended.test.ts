// Extended payment integration tests covering Paybill C2B, Till, Pesapal,
// reversals, unmatched payments, and concurrency.
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { transaction } from '../../db/tx.js';
import { postJournal } from '../rms/finance/ledger.repository.js';
import { invalidateUserPermissionCache } from '../auth/authorization.service.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });
const testFixtures = {
  users: [] as string[],
  properties: [] as string[],
  invoices: [] as string[],
  callbackIds: [] as string[],
};

function trackCallbackId(id: string): void {
  if (!testFixtures.callbackIds.includes(id)) testFixtures.callbackIds.push(id);
}

// ---- Mock provider fetch (Daraja + Pesapal) ----
let pesapalToken = 'test_pesapal_token';
let pesapalOrders: Record<string, any> = {};

async function providerFetch(url: string, init?: any): Promise<any> {
  const u = String(url);
  const body = init?.body ? JSON.parse(init.body) : {};

  // ---- Daraja OAuth ----
  if (u.includes('/oauth/v1/generate')) {
    return {
      ok: true,
      status: 200,
      json: async () => ({ access_token: 'test_access_token', expires_in: 3590 }),
      text: async () => JSON.stringify({ access_token: 'test_access_token' }),
    } as any;
  }

  // ---- Daraja STK push initiation ----
  if (u.includes('/stkpush/v1/processrequest')) {
    const stkCheckoutRequestId = `ws_CO_${Math.floor(Math.random() * 100000000)}`;
    trackCallbackId(stkCheckoutRequestId);
    const stkBody = {
      MerchantRequestID: 'test_merchant_' + stkCheckoutRequestId,
      CheckoutRequestID: stkCheckoutRequestId,
      ResponseCode: '0',
      ResponseDescription: 'Success. Request accepted for processing',
      CustomerMessage: 'Success. Request accepted for processing',
    };
    return {
      ok: true,
      status: 200,
      json: async () => stkBody,
      text: async () => JSON.stringify(stkBody),
    } as any;
  }

  // ---- Daraja STK push query (used for verification + reconciliation) ----
  if (u.includes('/stkpushquery/v1/query')) {
    const body = init?.body ? JSON.parse(init.body) : {};
    return {
      ok: true,
      status: 200,
      json: async () => ({
        ResponseCode: '0',
        ResponseDescription: 'Success',
        MerchantRequestID: 'test_merchant',
        CheckoutRequestID: body.CheckoutRequestID,
        TransactionDate: '20261201120000',
        TransactionReceipt: 'MPL' + Math.floor(Math.random() * 100000000),
        Amount: body.amount || 45000,
        MSISDN: '254700000000',
      }),
      text: async () => JSON.stringify({}),
    } as any;
  }

  // ---- Pesapal Auth ----
  if (u.includes('/api/Authenticate/RequestToken')) {
    return {
      ok: true,
      status: 200,
      json: async () => ({ token: pesapalToken, expiryDate: new Date(Date.now() + 3600000).toISOString() }),
      text: async () => JSON.stringify({ token: pesapalToken }),
    } as any;
  }

  // ---- Pesapal SubmitOrderRequest ----
  if (u.includes('/api/Transactions/SubmitOrderRequest')) {
    const orderTrackingId = `ORDER_${Date.now()}`;
    trackCallbackId(orderTrackingId);
    pesapalOrders[orderTrackingId] = {
      order_tracking_id: orderTrackingId,
      order_merchand_reference: body.id,
      redirect_url: `https://pay.pesapal.com/v3/api/Transactions/SubmitOrderRequest?OrderTrackingId=${orderTrackingId}`,
      ...body,
    };
    return {
      ok: true,
      status: 200,
      json: async () => pesapalOrders[orderTrackingId],
      text: async () => JSON.stringify(pesapalOrders[orderTrackingId]),
    } as any;
  }

  // ---- Pesapal GetTransactionStatus ----
  if (u.includes('/api/Transactions/GetTransactionStatus')) {
    const orderTrackingId = new URL(u).searchParams.get('orderTrackingId');
    const order = pesapalOrders[orderTrackingId ?? ''];
    if (!order) {
      return {
        ok: false,
        status: 404,
        json: async () => ({ error: 'Order not found' }),
        text: async () => '{}',
      } as any;
    }
    const responseBody = {
      order_tracking_id: order.order_tracking_id,
      order_merchand_reference: order.order_merchand_reference,
      payment_status_code: order.payment_status_code ?? 'PENDING',
      payment_status_description: order.payment_status_code === 'COMPLETED' ? 'Completed' : 'Pending',
      payment_method: 'Mobile Money (M-Pesa)',
      payment_account: '254700000000',
      amount: order.amount,
      currency: order.currency,
      created_date: new Date().toISOString(),
      updated_date: new Date().toISOString(),
      confirmation_code: order.payment_status_code === 'COMPLETED' ? 'CONF' + Date.now() : undefined,
    };
    return {
      ok: true,
      status: 200,
      json: async () => responseBody,
      text: async () => JSON.stringify(responseBody),
    } as any;
  }

  // ---- Pesapal RegisterIPN ----
  if (u.includes('/api/SetupIPN/RegisterIPN')) {
    const ipnId = `IPN_${Date.now()}`;
    return {
      ok: true,
      status: 200,
      json: async () => ({ ipn_id: ipnId, url: body.url, ipn_notification_type: body.ipn_notification_type, status: '200' }),
      text: async () => JSON.stringify({ ipn_id: ipnId }),
    } as any;
  }

  return { ok: false, status: 404, json: async () => ({}), text: async () => '' } as any;
}

const originalFetch = globalThis.fetch;

beforeEach(async () => {
  (globalThis as any).fetch = providerFetch;
  pesapalToken = 'test_pesapal_token';
  pesapalOrders = {};
});

afterEach(async () => {
  (globalThis as any).fetch = originalFetch;
});

// ---- Helpers ----
async function registerAndLogin(role: string): Promise<{ id: string; token: string }> {
  const account = await createMfaAuthenticatedAccount(app, { legacyRole: role, provisionedRoles: [role] });
  testFixtures.users.push(account.id);
  await pool.query(
    `INSERT INTO user_profiles (user_id, phone_number) VALUES ($1, $2)
      ON CONFLICT (user_id) DO UPDATE SET phone_number = EXCLUDED.phone_number`,
    [account.id, `+2547${Math.floor(Math.random() * 100000000)}`],
  );
  return { id: account.id, token: account.accessToken };
}

function auth(token: string) { return { Authorization: `Bearer ${token}` }; }

async function createProperty(ownerId: string) {
  const prop = await pool.query(
    `INSERT INTO properties (organisation_id, title, description, property_type, status, address, city, county, country, total_units, created_by, published_at)
     VALUES (NULL, 'Riverside Apartments', 'Modern apartments', 'apartment', 'published', '12 Riverside Dr', 'Nairobi', 'Nairobi', 'KE', 3, $1, NOW()) RETURNING id`,
    [ownerId],
  );
  const propertyId = prop.rows[0].id;
  testFixtures.properties.push(propertyId);
  await pool.query(
    `INSERT INTO property_ownerships (property_id, owner_type, user_id, ownership_share, status, created_by)
     VALUES ($1, 'individual', $2, 100.00, 'active', $2)`,
    [propertyId, ownerId],
  );
  const unit = await pool.query(
    `INSERT INTO units (property_id, unit_number, unit_type, bedrooms, bathrooms, rent_amount, deposit_amount, status, created_by)
     VALUES ($1, 'A-101', 'one_bedroom', 1, 1, 45000, 90000, 'vacant', $2) RETURNING id`,
    [propertyId, ownerId],
  );
  const unitId = unit.rows[0].id;
  const listing = await pool.query(
    `INSERT INTO property_listings (property_id, unit_id, title, description, status, rent_amount, deposit_amount, available_from, created_by, published_at)
     VALUES ($1, $2, 'Cosy 1BR Riverside', 'Bright and airy', 'published', 45000, 90000, '2026-12-01', $3, NOW()) RETURNING id`,
    [propertyId, unitId, ownerId],
  );
  const listingId = listing.rows[0].id;
  return { propertyId, unitId, listingId };
}

async function createTenancyAndTenant(propertyId: string, unitId: string, landlordId: string, tenantUserId: string) {
  const tenancy = await pool.query(
    `INSERT INTO tenancies (property_id, unit_id, tenancy_type, status, start_date, rent_amount, deposit_amount, rent_due_day, created_by)
     VALUES ($1, $2, 'residential', 'active', NOW(), 45000, 90000, 1, $3) RETURNING id`,
    [propertyId, unitId, landlordId],
  );
  const tenancyId = tenancy.rows[0].id;
  await pool.query(
    `UPDATE units SET status = 'occupied' WHERE id = $1`, [unitId],
  );
  await pool.query(
    `INSERT INTO tenants (property_id, unit_id, tenancy_id, user_id, full_name, phone, status, created_by)
     VALUES ($1, $2, $3, $4, 'Test Tenant', '+254700000000', 'active', $4)`,
    [propertyId, unitId, tenancyId, tenantUserId],
  );
  await pool.query(
    `INSERT INTO tenancy_participants (tenancy_id, user_id, full_name, role, is_primary, status, added_by)
     VALUES ($1, $2, 'Test Tenant', 'primary_tenant', TRUE, 'active', $2)`,
    [tenancyId, tenantUserId],
  );
  return tenancyId;
}

async function createInvoice(tenancyId: string, propertyId: string, unitId: string, tenantId: string, amount: number, createdBy: string) {
  const inv = await pool.query(
    `INSERT INTO invoices (invoice_number, property_id, unit_id, tenant_id, tenancy_id, status, currency,
      billing_period_start, billing_period_end, due_date, subtotal, tax_amount, total_amount, amount_paid, amount_outstanding, created_by)
     VALUES ($1, $2, $3, $4, $5, 'issued', 'KES', '2026-12-01', '2026-12-31', '2027-01-05', $6, 0, $6, 0, $6, $7)
     RETURNING id, invoice_number as "invoiceNumber", amount_outstanding as "amountOutstanding"`,
    [`INV-TEST-${Date.now()}`, propertyId, unitId, tenantId, tenancyId, amount, createdBy],
  );
  testFixtures.invoices.push(inv.rows[0].id as string);
  return inv.rows[0];
}

async function cleanup() {
  const { users, properties, invoices, callbackIds } = testFixtures;
  await pool.query('DELETE FROM payment_callback_audit WHERE provider_transaction_id = ANY($1::text[])', [callbackIds]);
  await pool.query('DELETE FROM unmatched_payments WHERE provider_transaction_id = ANY($1::text[])', [callbackIds]);
  await pool.query(
    `DELETE FROM rent_ledger_entries
      WHERE property_id = ANY($1::uuid[]) OR created_by = ANY($2::uuid[]) OR invoice_id = ANY($3::uuid[])`,
    [properties, users, invoices],
  );
  await pool.query(
    `DELETE FROM payment_transactions
      WHERE property_id = ANY($1::uuid[]) OR created_by = ANY($2::uuid[]) OR invoice_id = ANY($3::uuid[])`,
    [properties, users, invoices],
  );
  await pool.query(
    `DELETE FROM deposit_transactions
      WHERE deposit_id IN (
        SELECT id FROM tenant_deposits
         WHERE property_id = ANY($1::uuid[]) OR created_by = ANY($2::uuid[])
      )`,
    [properties, users],
  );
  await pool.query(
    'DELETE FROM tenant_deposits WHERE property_id = ANY($1::uuid[]) OR created_by = ANY($2::uuid[])',
    [properties, users],
  );
  await pool.query(
    `DELETE FROM invoices
      WHERE id = ANY($1::uuid[]) OR property_id = ANY($2::uuid[]) OR created_by = ANY($3::uuid[])`,
    [invoices, properties, users],
  );
  await pool.query('DELETE FROM notification_outbox WHERE recipient_user_ids && $1::uuid[]', [users]);
  await pool.query(
    `DELETE FROM tenancy_participants
      WHERE user_id = ANY($1::uuid[])
         OR tenancy_id IN (SELECT id FROM tenancies WHERE property_id = ANY($2::uuid[]))`,
    [users, properties],
  );
  await pool.query('DELETE FROM tenants WHERE user_id = ANY($1::uuid[]) OR property_id = ANY($2::uuid[])', [users, properties]);
  await pool.query('DELETE FROM tenancies WHERE property_id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM property_assignments WHERE property_id = ANY($1::uuid[]) OR user_id = ANY($2::uuid[])', [properties, users]);
  await pool.query('DELETE FROM property_listings WHERE property_id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM units WHERE property_id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM properties WHERE id = ANY($1::uuid[])', [properties]);
  await pool.query('DELETE FROM role_assignments WHERE user_id = ANY($1::uuid[])', [users]);
  await pool.query('DELETE FROM user_roles WHERE user_id = ANY($1::uuid[])', [users]);
  await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [users]);
  users.length = 0;
  properties.length = 0;
  invoices.length = 0;
  callbackIds.length = 0;
}

beforeEach(async () => {
  await cleanup();
});

afterEach(async () => {
  await cleanup();
});

describe('M-Pesa Paybill C2B payment flow', () => {
  let landlordToken: string;
  let landlordId: string;
  let seekerToken: string;
  let seekerUserId: string;
  let propertyId: string;
  let unitId: string;
  let tenancyId: string;
  let tenantRecordId: string;

  beforeEach(async () => {
    process.env.MPESA_ENV = 'sandbox';
    process.env.MPESA_CONSUMER_KEY = 'test-consumer-key';
    process.env.MPESA_CONSUMER_SECRET = 'test-consumer-secret';
    process.env.MPESA_PASSKEY = 'test-passkey';
    process.env.MPESA_SHORTCODE = '123456';
    process.env.MPESA_CALLBACK_URL = 'http://localhost:4000/api/v1/payments/mpesa/callback';
    process.env.MPESA_CALLBACK_PATH = '/api/v1/payments/mpesa/callback';
    process.env.MPESA_BASE_URL = 'https://sandbox.safaricom.co.ke';
    process.env.PESAPAL_ENV = 'sandbox';
    process.env.PESAPAL_CONSUMER_KEY = 'test-consumer-key';
    process.env.PESAPAL_CONSUMER_SECRET = 'test-consumer-secret';
    process.env.PESAPAL_CALLBACK_PATH = '/api/v1/payments/pesapal/callback';
    process.env.PESAPAL_IPN_PATH = '/api/v1/payments/pesapal/ipn';
    process.env.PESAPAL_BASE_URL = 'https://cybqa.pesapal.com/pesapalpva';

    const landlord = await registerAndLogin('landlord');
    landlordToken = landlord.token;
    landlordId = landlord.id;
    const seeker = await registerAndLogin('tenant');
    seekerToken = seeker.token;
    seekerUserId = seeker.id;
    const p = await createProperty(landlordId);
    propertyId = p.propertyId;
    unitId = p.unitId;
    tenancyId = await createTenancyAndTenant(propertyId, unitId, landlordId, seekerUserId);
    const tenantRow = await pool.query(`SELECT id FROM tenants WHERE user_id = $1`, [seekerUserId]);
    tenantRecordId = tenantRow.rows[0].id;
  });

  it('initiates a Paybill payment (customer-initiated, no STK)', async () => {
    const invoice = await createInvoice(tenancyId, propertyId, unitId, tenantRecordId, 45000, seekerUserId);

    const res = await request(app)
      .post('/api/v1/payments/initiate')
      .set(auth(seekerToken))
      .send({
        invoiceId: invoice.id,
        amount: 45000,
        phoneNumber: '0700000000',
        provider: 'mpesa_paybill',
        idempotencyKey: `idem-${Date.now()}`,
        merchantReference: `PAYBILL-${Date.now()}`,
      });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('pending');
    expect(res.body.data.provider).toBe('mpesa_paybill');
    // Paybill is customer-initiated - no checkout URL
    expect(res.body.data.checkoutUrl).toBeNull();

    const pt = await pool.query(`SELECT provider, provider_transaction_id, status FROM payment_transactions WHERE id = $1`, [res.body.data.paymentTransactionId]);
    expect(pt.rows[0].provider).toBe('mpesa_paybill');
    expect(pt.rows[0].status).toBe('pending');
  });

  it('processes a successful Paybill C2B callback', async () => {
    const invoice = await createInvoice(tenancyId, propertyId, unitId, tenantRecordId, 45000, seekerUserId);
    const merchantRef = `PAYBILL-${Date.now()}`;

    const initiate = await request(app)
      .post('/api/v1/payments/initiate')
      .set(auth(seekerToken))
      .send({
        invoiceId: invoice.id,
        amount: 45000,
        phoneNumber: '0700000000',
        provider: 'mpesa_paybill',
        idempotencyKey: `idem-${Date.now()}`,
        merchantReference: merchantRef,
      });
    expect(initiate.status).toBe(201);
    const providerTxId = initiate.body.data.providerTransactionId;

    // Paybill C2B callback format (different from STK Push)
    const callback = {
      TransactionType: 'PayBill',
      TransID: providerTxId,
      TransTime: '20261201120000',
      TransAmount: 45000,
      BusinessShortCode: '123456',
      BillRefNumber: merchantRef,
      FirstName: 'Test',
      MiddleName: 'Tenant',
      LastName: 'User',
      MSISDN: '254700000000',
    };

    const cb = await request(app)
      .post('/api/v1/payments/paybill/callback')
      .send(callback);
    expect(cb.status).toBe(200);

    const pt = await pool.query(`SELECT id, status FROM payment_transactions WHERE provider_transaction_id = $1`, [providerTxId]);
    expect(pt.rows[0].status).toBe('completed');

    const inv = await pool.query(`SELECT status, amount_paid, amount_outstanding FROM invoices WHERE id = $1`, [invoice.id]);
    expect(inv.rows[0].status).toBe('paid');
    expect(Number(inv.rows[0].amount_paid)).toBe(45000);
    expect(Number(inv.rows[0].amount_outstanding)).toBe(0);

    const receipts = await pool.query(`SELECT id FROM receipts WHERE payment_transaction_id = $1`, [pt.rows[0].id]);
    expect(receipts.rows.length).toBe(1);
  });
});

describe('M-Pesa Buy Goods Till payment flow', () => {
  let landlordToken: string;
  let landlordId: string;
  let seekerToken: string;
  let seekerUserId: string;
  let propertyId: string;
  let unitId: string;
  let tenancyId: string;
  let tenantRecordId: string;

  beforeEach(async () => {
    process.env.MPESA_ENV = 'sandbox';
    process.env.MPESA_CONSUMER_KEY = 'test-consumer-key';
    process.env.MPESA_CONSUMER_SECRET = 'test-consumer-secret';
    process.env.MPESA_PASSKEY = 'test-passkey';
    process.env.MPESA_SHORTCODE = '123456';
    process.env.MPESA_CALLBACK_PATH = '/api/v1/payments/till/callback';
    process.env.MPESA_BASE_URL = 'https://sandbox.safaricom.co.ke';
    process.env.PESAPAL_ENV = 'sandbox';
    process.env.PESAPAL_CONSUMER_KEY = 'test-consumer-key';
    process.env.PESAPAL_CONSUMER_SECRET = 'test-consumer-secret';
    process.env.PESAPAL_BASE_URL = 'https://cybqa.pesapal.com/pesapalpva';

    const landlord = await registerAndLogin('landlord');
    landlordToken = landlord.token;
    landlordId = landlord.id;
    const seeker = await registerAndLogin('tenant');
    seekerToken = seeker.token;
    seekerUserId = seeker.id;
    const p = await createProperty(landlordId);
    propertyId = p.propertyId;
    unitId = p.unitId;
    tenancyId = await createTenancyAndTenant(propertyId, unitId, landlordId, seekerUserId);
    const tenantRow = await pool.query(`SELECT id FROM tenants WHERE user_id = $1`, [seekerUserId]);
    tenantRecordId = tenantRow.rows[0].id;
  });

  it('initiates a Till payment (customer-initiated)', async () => {
    const invoice = await createInvoice(tenancyId, propertyId, unitId, tenantRecordId, 45000, seekerUserId);

    const res = await request(app)
      .post('/api/v1/payments/initiate')
      .set(auth(seekerToken))
      .send({
        invoiceId: invoice.id,
        amount: 45000,
        phoneNumber: '0700000000',
        provider: 'mpesa_till',
        idempotencyKey: `idem-${Date.now()}`,
        merchantReference: `TILL-${Date.now()}`,
      });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('pending');
    expect(res.body.data.provider).toBe('mpesa_till');
    expect(res.body.data.checkoutUrl).toBeNull();

    const pt = await pool.query(`SELECT provider, status FROM payment_transactions WHERE id = $1`, [res.body.data.paymentTransactionId]);
    expect(pt.rows[0].provider).toBe('mpesa_till');
    expect(pt.rows[0].status).toBe('pending');
  });

  it('processes a successful Till callback', async () => {
    const invoice = await createInvoice(tenancyId, propertyId, unitId, tenantRecordId, 45000, seekerUserId);

    const initiate = await request(app)
      .post('/api/v1/payments/initiate')
      .set(auth(seekerToken))
      .send({
        invoiceId: invoice.id,
        amount: 45000,
        phoneNumber: '0700000000',
        provider: 'mpesa_till',
        idempotencyKey: `idem-${Date.now()}`,
        merchantReference: `TILL-${Date.now()}`,
      });
    expect(initiate.status).toBe(201);
    const providerTxId = initiate.body.data.providerTransactionId;

    // Till callback format (TransactionType: BuyGoods)
    const callback = {
      TransactionType: 'BuyGoods',
      TransID: providerTxId,
      TransTime: '20261201120000',
      TransAmount: 45000,
      BusinessShortCode: '123456',
      BillRefNumber: `TILL-${Date.now()}`,
      FirstName: 'Test',
      LastName: 'User',
      MSISDN: '254700000000',
    };

    const cb = await request(app)
      .post('/api/v1/payments/till/callback')
      .send(callback);
    expect(cb.status).toBe(200);

    const pt = await pool.query(`SELECT status FROM payment_transactions WHERE provider_transaction_id = $1`, [providerTxId]);
    expect(pt.rows[0].status).toBe('completed');

    const inv = await pool.query(`SELECT status FROM invoices WHERE id = $1`, [invoice.id]);
    expect(inv.rows[0].status).toBe('paid');
  });
});

describe('Pesapal payment flow', () => {
  let landlordToken: string;
  let landlordId: string;
  let seekerToken: string;
  let seekerUserId: string;
  let propertyId: string;
  let unitId: string;
  let tenancyId: string;
  let tenantRecordId: string;

  beforeEach(async () => {
    process.env.PESAPAL_ENV = 'sandbox';
    process.env.PESAPAL_CONSUMER_KEY = 'test-consumer-key';
    process.env.PESAPAL_CONSUMER_SECRET = 'test-consumer-secret';
    process.env.PESAPAL_CALLBACK_PATH = '/api/v1/payments/pesapal/callback';
    process.env.PESAPAL_IPN_PATH = '/api/v1/payments/pesapal/ipn';
    process.env.PESAPAL_BASE_URL = 'https://cybqa.pesapal.com/pesapalpva';

    const landlord = await registerAndLogin('landlord');
    landlordToken = landlord.token;
    landlordId = landlord.id;
    const seeker = await registerAndLogin('tenant');
    seekerToken = seeker.token;
    seekerUserId = seeker.id;
    const p = await createProperty(landlordId);
    propertyId = p.propertyId;
    unitId = p.unitId;
    tenancyId = await createTenancyAndTenant(propertyId, unitId, landlordId, seekerUserId);
    const tenantRow = await pool.query(`SELECT id FROM tenants WHERE user_id = $1`, [seekerUserId]);
    tenantRecordId = tenantRow.rows[0].id;
  });

  it('initiates a Pesapal payment and returns checkout URL', async () => {
    const invoice = await createInvoice(tenancyId, propertyId, unitId, tenantRecordId, 45000, seekerUserId);

    const res = await request(app)
      .post('/api/v1/payments/initiate')
      .set(auth(seekerToken))
      .send({
        invoiceId: invoice.id,
        amount: 45000,
        phoneNumber: '0700000000',
        provider: 'pesapal',
        idempotencyKey: `idem-${Date.now()}`,
        merchantReference: `PESAPAL-${Date.now()}`,
      });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('pending');
    expect(res.body.data.provider).toBe('pesapal');
    expect(res.body.data.checkoutUrl).toBeDefined();
    expect(res.body.data.checkoutUrl).toContain('pesapal');

    const pt = await pool.query(`SELECT provider, status, provider_transaction_id FROM payment_transactions WHERE id = $1`, [res.body.data.paymentTransactionId]);
    expect(pt.rows[0].provider).toBe('pesapal');
    expect(pt.rows[0].status).toBe('pending');
    expect(pt.rows[0].provider_transaction_id).toBeDefined();
  });

  it('processes a successful Pesapal callback with IPN verification', async () => {
    const invoice = await createInvoice(tenancyId, propertyId, unitId, tenantRecordId, 45000, seekerUserId);

    const initiate = await request(app)
      .post('/api/v1/payments/initiate')
      .set(auth(seekerToken))
      .send({
        invoiceId: invoice.id,
        amount: 45000,
        phoneNumber: '0700000000',
        provider: 'pesapal',
        idempotencyKey: `idem-${Date.now()}`,
        merchantReference: `PESAPAL-${Date.now()}`,
      });
    expect(initiate.status).toBe(201);
    const orderTrackingId = initiate.body.data.providerTransactionId;

    // Mark the Pesapal order as completed (simulating IPN notification)
    pesapalOrders[orderTrackingId]!.payment_status_code = 'COMPLETED';
    pesapalOrders[orderTrackingId]!.confirmation_code = 'CONF123456';

    // Pesapal callback
    const callback = {
      OrderTrackingId: orderTrackingId,
      OrderMerchantReference: `PESAPAL-${Date.now()}`,
      PaymentStatusCode: 'COMPLETED',
      PaymentStatusDescription: 'Completed',
      PaymentMethod: 'Mobile Money (M-Pesa)',
      PaymentAccount: '254700000000',
      Amount: 45000,
      Currency: 'KES',
      ConfirmationCode: 'CONF123456',
    };

    const cb = await request(app)
      .post('/api/v1/payments/pesapal/callback')
      .send(callback);
    expect(cb.status).toBe(200);

    const pt = await pool.query(`SELECT id, status FROM payment_transactions WHERE provider_transaction_id = $1`, [orderTrackingId]);
    expect(pt.rows[0].status).toBe('completed');

    const inv = await pool.query(`SELECT status FROM invoices WHERE id = $1`, [invoice.id]);
    expect(inv.rows[0].status).toBe('paid');

    const receipts = await pool.query(`SELECT id FROM receipts WHERE payment_transaction_id = $1`, [pt.rows[0].id]);
    expect(receipts.rows.length).toBe(1);
  });

  it('registers Pesapal IPN', async () => {
    const res = await request(app)
      .post('/api/v1/payments/pesapal/ipn')
      .send({
        url: 'https://api.getkeja.com/api/v1/payments/pesapal/ipn',
        ipn_notification_type: 'POST',
      });
    // IPN registration endpoint is implemented and accepts webhook payloads
    expect(res.status).toBe(200);
  });
});

describe('Rental deposit payment lifecycle', () => {
  let tenantToken: string;
  let tenantUserId: string;
  let propertyId: string;
  let unitId: string;
  let tenancyId: string;
  let tenantRecordId: string;
  let depositId: string;

  beforeEach(async () => {
    process.env.MPESA_ENV = 'sandbox';
    process.env.MPESA_CONSUMER_KEY = 'test-consumer-key';
    process.env.MPESA_CONSUMER_SECRET = 'test-consumer-secret';
    process.env.MPESA_PASSKEY = 'test-passkey';
    process.env.MPESA_SHORTCODE = '123456';
    process.env.MPESA_CALLBACK_PATH = '/api/v1/payments/mpesa/callback';
    process.env.MPESA_BASE_URL = 'https://sandbox.safaricom.co.ke';

    const tenant = await registerAndLogin('tenant');
    tenantToken = tenant.token;
    tenantUserId = tenant.id;
    const property = await createProperty(tenantUserId);
    propertyId = property.propertyId;
    unitId = property.unitId;
    tenancyId = await createTenancyAndTenant(propertyId, unitId, tenantUserId, tenantUserId);
    const tenantRow = await pool.query<{ id: string }>(
      `SELECT id FROM tenants WHERE user_id = $1 AND tenancy_id = $2`,
      [tenantUserId, tenancyId],
    );
    tenantRecordId = tenantRow.rows[0]!.id;
    const deposit = await pool.query<{ id: string }>(
      `INSERT INTO tenant_deposits
         (tenant_id, tenancy_id, property_id, unit_id, expected_amount,
          received_amount, outstanding_amount, currency, status, created_by)
       VALUES ($1, $2, $3, $4, 90000, 0, 90000, 'KES', 'expected', $5)
       RETURNING id`,
      [tenantRecordId, tenancyId, propertyId, unitId, tenantUserId],
    );
    depositId = deposit.rows[0]!.id;
  });

  it('only allocates a deposit after provider-confirmed payment and is idempotent', async () => {
    const idempotencyKey = `deposit-test-${Date.now()}`;
    const initiate = await request(app)
      .post(`/api/v1/payments/deposits/${depositId}/payments`)
      .set(auth(tenantToken))
      .send({
        amount: 45000,
        phoneNumber: '0700000000',
        idempotencyKey,
      });
    expect(initiate.status).toBe(201);
    expect(initiate.body.data.status).toBe('pending');
    const providerTransactionId = initiate.body.data.providerTransactionId;

    const retry = await request(app)
      .post(`/api/v1/payments/deposits/${depositId}/payments`)
      .set(auth(tenantToken))
      .send({
        amount: 45000,
        phoneNumber: '0700000000',
        idempotencyKey,
      });
    expect(retry.status).toBe(201);
    expect(retry.body.data.paymentTransactionId).toBe(
      initiate.body.data.paymentTransactionId,
    );

    const beforeConfirmation = await pool.query(
      `SELECT received_amount, outstanding_amount, status
         FROM tenant_deposits WHERE id = $1`,
      [depositId],
    );
    expect(Number(beforeConfirmation.rows[0]!.received_amount)).toBe(0);
    expect(beforeConfirmation.rows[0]!.status).toBe('expected');

    const callback = {
      MerchantRequestID: 'deposit-test-merchant',
      CheckoutRequestID: providerTransactionId,
      ResultCode: 0,
      ResultDesc: 'ok',
      CallbackMetadata: {
        Item: [
          { Name: 'Amount', Value: 45000 },
          { Name: 'MpesaReceiptNumber', Value: 'MPLDEP1' },
          { Name: 'TransactionDate', Value: '20261201120000' },
          { Name: 'PhoneNumber', Value: '254700000000' },
        ],
      },
    };
    const firstCallback = await request(app)
      .post('/api/v1/payments/mpesa/callback')
      .send(callback);
    expect(firstCallback.status).toBe(200);
    const duplicateCallback = await request(app)
      .post('/api/v1/payments/mpesa/callback')
      .send(callback);
    expect(duplicateCallback.body.status).toBe('already_processed');

    const afterConfirmation = await pool.query(
      `SELECT received_amount, outstanding_amount, status
         FROM tenant_deposits WHERE id = $1`,
      [depositId],
    );
    expect(Number(afterConfirmation.rows[0]!.received_amount)).toBe(45000);
    expect(Number(afterConfirmation.rows[0]!.outstanding_amount)).toBe(45000);
    expect(afterConfirmation.rows[0]!.status).toBe('partially_received');

    const completedRetry = await request(app)
      .post(`/api/v1/payments/deposits/${depositId}/payments`)
      .set(auth(tenantToken))
      .send({
        amount: 45000,
        phoneNumber: '0700000000',
        idempotencyKey,
      });
    expect(completedRetry.body.data.status).toBe('completed');
    expect(completedRetry.body.data.paymentTransactionId).toBe(
      initiate.body.data.paymentTransactionId,
    );

    const [depositTransaction, receipt, journal] = await Promise.all([
      pool.query(
        `SELECT count(*)::int AS count FROM deposit_transactions
          WHERE deposit_id = $1 AND payment_transaction_id = $2`,
        [depositId, initiate.body.data.paymentTransactionId],
      ),
      pool.query(
        `SELECT count(*)::int AS count FROM receipts
          WHERE payment_transaction_id = $1 AND invoice_id IS NULL`,
        [initiate.body.data.paymentTransactionId],
      ),
      pool.query(
        `SELECT count(*)::int AS count FROM journal_entries
          WHERE source_type = 'deposit_received' AND source_event_id = $1`,
        [initiate.body.data.paymentTransactionId],
      ),
    ]);
    expect(depositTransaction.rows[0]!.count).toBe(1);
    expect(receipt.rows[0]!.count).toBe(1);
    expect(journal.rows[0]!.count).toBe(1);

    const deposits = await request(app)
      .get('/api/v1/payments/deposits')
      .set(auth(tenantToken));
    expect(deposits.status).toBe(200);
    expect(Number(deposits.body.data.deposits[0].recordedBalance)).toBe(45000);
  });
});

describe('Deposit management and manual settlement', () => {
  let landlordToken: string;
  let landlordUserId: string;
  let tenantToken: string;
  let tenantUserId: string;
  let tenantRecordId: string;
  let propertyId: string;
  let unitId: string;
  let tenancyId: string;
  let depositId: string;
  let financeToken: string;

  async function seedReceivedDeposit(receivedAmount = 30000) {
    const deposit = await pool.query<{ id: string }>(
      `INSERT INTO tenant_deposits
         (tenant_id, tenancy_id, property_id, unit_id, expected_amount,
          received_amount, outstanding_amount, currency, status, created_by)
       VALUES ($1, $2, $3, $4, $5, $5, 0, 'KES', 'received', $6)
       RETURNING id`,
      [tenantRecordId, tenancyId, propertyId, unitId, receivedAmount, landlordUserId],
    );
    depositId = deposit.rows[0]!.id;

    const payment = await pool.query<{ id: string }>(
      `INSERT INTO payment_transactions
         (transaction_reference, deposit_id, tenant_id, property_id, amount,
          currency, provider, status, payment_date, created_by)
       VALUES ($1, $2, $3, $4, $5, 'KES', 'mpesa', 'completed', NOW(), $6)
       RETURNING id`,
      [`DEP-SEED-${depositId}`, depositId, tenantRecordId, propertyId, receivedAmount, landlordUserId],
    );
    await pool.query(
      `INSERT INTO deposit_transactions
         (deposit_id, transaction_type, amount, currency, reference, notes,
          created_by, payment_transaction_id, idempotency_key, authorized_by)
       VALUES ($1, 'received', $2, 'KES', $3, 'Test provider-confirmed deposit',
               $4, $5, $6, $4)`,
      [
        depositId,
        receivedAmount,
        `RECEIPT-${depositId}`,
        landlordUserId,
        payment.rows[0]!.id,
        `deposit-payment:${payment.rows[0]!.id}`,
      ],
    );
    await transaction((client) =>
      postJournal(client, {
        sourceType: 'deposit_received',
        sourceEventId: payment.rows[0]!.id,
        currency: 'KES',
        description: 'Test verified deposit receipt',
        postedBy: landlordUserId,
        lines: [
          { account: 'CASH', debit: receivedAmount },
          { account: 'DEPOSIT_LIABILITY', credit: receivedAmount },
        ],
      }),
    );
  }

  beforeEach(async () => {
    const landlord = await registerAndLogin('landlord');
    landlordToken = landlord.token;
    landlordUserId = landlord.id;
    const tenant = await registerAndLogin('tenant');
    tenantToken = tenant.token;
    tenantUserId = tenant.id;
    const property = await createProperty(landlordUserId);
    propertyId = property.propertyId;
    unitId = property.unitId;
    tenancyId = await createTenancyAndTenant(
      propertyId,
      unitId,
      landlordUserId,
      tenantUserId,
    );
    const tenantRow = await pool.query<{ id: string }>(
      'SELECT id FROM tenants WHERE user_id = $1 AND tenancy_id = $2',
      [tenantUserId, tenancyId],
    );
    tenantRecordId = tenantRow.rows[0]!.id;
    await seedReceivedDeposit();

    const reviewer = await registerAndLogin('landlord');
    financeToken = reviewer.token;
    await pool.query(
      `INSERT INTO user_roles (user_id, role_id)
       VALUES ($1, 'super_admin') ON CONFLICT DO NOTHING`,
      [reviewer.id],
    );
    await pool.query(
      `INSERT INTO role_assignments (id, role_id, user_id, scope)
       VALUES (gen_random_uuid(), 'super_admin', $1, 'global')
       ON CONFLICT DO NOTHING`,
      [reviewer.id],
    );
    await invalidateUserPermissionCache(reviewer.id);
  });

  it('scopes managed deposit records and enforces evidence-backed tenant-approved deductions', async () => {
    const listing = await request(app)
      .get(`/api/v1/payments/deposits/managed?propertyId=${propertyId}&status=received`)
      .set(auth(landlordToken));
    expect(listing.status).toBe(200);
    expect(listing.body.data.deposits).toHaveLength(1);
    expect(Number(listing.body.data.deposits[0].recordedBalance)).toBe(30000);

    const unrelated = await registerAndLogin('landlord');
    const deniedList = await request(app)
      .get(`/api/v1/payments/deposits/managed?propertyId=${propertyId}`)
      .set(auth(unrelated.token));
    expect(deniedList.status).toBe(403);

    const deniedDetail = await request(app)
      .get(`/api/v1/payments/deposits/${depositId}`)
      .set(auth(unrelated.token));
    expect(deniedDetail.status).toBe(403);

    const caretaker = await registerAndLogin('house_seeker');
    await pool.query(
      `INSERT INTO property_assignments
         (property_id, assignment_type, user_id, scope_description, status, assigned_by)
       VALUES ($1, 'caretaker', $2, 'Operational access only', 'active', $3)`,
      [propertyId, caretaker.id, landlordUserId],
    );
    const caretakerDetail = await request(app)
      .get(`/api/v1/payments/deposits/${depositId}`)
      .set(auth(caretaker.token));
    expect(caretakerDetail.status).toBe(403);

    const excessive = await request(app)
      .post(`/api/v1/payments/deposits/${depositId}/deductions`)
      .set(auth(landlordToken))
      .send({
        amount: 30001,
        currency: 'KES',
        reason: 'Repair',
        description: 'Evidence-backed repair',
        idempotencyKey: 'excessive-deduction',
      });
    expect(excessive.status).toBe(400);

    const payload = {
      amount: 12000,
      currency: 'KES',
      reason: 'Repair cost',
      description: 'Repair item documented at move-out',
      evidenceReference: 'evidence://inspection/item-1',
      idempotencyKey: 'deduction-once',
    };
    const proposed = await request(app)
      .post(`/api/v1/payments/deposits/${depositId}/deductions`)
      .set(auth(landlordToken))
      .send(payload);
    expect(proposed.status).toBe(201);
    expect(proposed.body.data.deduction.status).toBe('proposed');

    const duplicate = await request(app)
      .post(`/api/v1/payments/deposits/${depositId}/deductions`)
      .set(auth(landlordToken))
      .send(payload);
    expect(duplicate.status).toBe(201);
    expect(duplicate.body.data.deduction.id).toBe(proposed.body.data.deduction.id);

    const tenantDetail = await request(app)
      .get(`/api/v1/payments/deposits/${depositId}`)
      .set(auth(tenantToken));
    expect(tenantDetail.body.data.deposit.deductions[0].evidenceReference)
      .toBe('evidence://inspection/item-1');

    const response = await request(app)
      .post(`/api/v1/payments/deposits/deductions/${proposed.body.data.deduction.id}/respond`)
      .set(auth(tenantToken))
      .send({ decision: 'approve', response: 'Agreed' });
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('applied');

    const disputedProposal = await request(app)
      .post(`/api/v1/payments/deposits/${depositId}/deductions`)
      .set(auth(landlordToken))
      .send({
        amount: 5000,
        currency: 'KES',
        reason: 'Cleaning cost',
        description: 'Cleaning charge proposed at move-out',
        idempotencyKey: 'disputed-deduction',
      });
    const disputed = await request(app)
      .post(`/api/v1/payments/deposits/deductions/${disputedProposal.body.data.deduction.id}/respond`)
      .set(auth(tenantToken))
      .send({ decision: 'dispute', response: 'I disagree with this cost' });
    expect(disputed.status).toBe(200);
    expect(disputed.body.data.status).toBe('disputed');
    const review = await request(app)
      .post(`/api/v1/payments/deposits/deductions/${disputedProposal.body.data.deduction.id}/review`)
      .set(auth(financeToken))
      .send({ decision: 'reject', reason: 'Evidence does not support the charge' });
    expect(review.status, JSON.stringify(review.body)).toBe(200);
    expect(review.body.data.status).toBe('rejected');

    const competing = await Promise.all([0, 1].map((index) =>
      request(app)
        .post(`/api/v1/payments/deposits/${depositId}/deductions`)
        .set(auth(landlordToken))
        .send({
          amount: 10000,
          currency: 'KES',
          reason: `Competing proposal ${index}`,
          description: 'Concurrent deduction reservation',
          idempotencyKey: `competing-deduction-${index}`,
        }),
    ));
    expect(competing.map((result) => result.status).sort()).toEqual([201, 400]);

    const history = await pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM deposit_transactions
        WHERE deposit_id = $1 AND transaction_type = 'deducted'`,
      [depositId],
    );
    expect(history.rows[0]!.count).toBe(1);
    const reconciliation = await request(app)
      .get(`/api/v1/payments/deposits/managed/${depositId}/reconciliation`)
      .set(auth(landlordToken));
    expect(reconciliation.body.data.reconciled).toBe(true);
    expect(reconciliation.body.data.recordedBalance).toBe(18000);
  });

  it('requires termination and inspection, then records partial and full manual settlements', async () => {
    const early = await request(app)
      .get(`/api/v1/payments/deposits/${depositId}/eligibility`)
      .set(auth(landlordToken));
    expect(early.status).toBe(200);
    expect(early.body.data.eligible).toBe(false);
    expect(early.body.data.reason).toContain('terminated');

    const blocked = await request(app)
      .post(`/api/v1/payments/deposits/${depositId}/settlements`)
      .set(auth(landlordToken))
      .send({ amount: 10000, idempotencyKey: 'too-early' });
    expect(blocked.status).toBe(409);

    await pool.query(`UPDATE tenancies SET status = 'terminated' WHERE id = $1`, [tenancyId]);
    await pool.query(
      `INSERT INTO move_out_inspections
         (tenancy_id, tenant_id, unit_id, inspection_date, inspector_id,
          overall_condition, key_returned, cleaning_required)
       VALUES ($1, $2, $3, CURRENT_DATE, $4, 'good', TRUE, FALSE)`,
      [tenancyId, tenantRecordId, unitId, landlordUserId],
    );
    const invoice = await createInvoice(
      tenancyId,
      propertyId,
      unitId,
      tenantRecordId,
      5000,
      landlordUserId,
    );
    const rentBlocked = await request(app)
      .get(`/api/v1/payments/deposits/${depositId}/eligibility`)
      .set(auth(landlordToken));
    expect(rentBlocked.body.data.eligible).toBe(false);
    expect(rentBlocked.body.data.reason).toContain('Outstanding rent');
    await pool.query('DELETE FROM invoices WHERE id = $1', [invoice.id]);
    const eligible = await request(app)
      .get(`/api/v1/payments/deposits/${depositId}/eligibility`)
      .set(auth(landlordToken));
    expect(eligible.body.data.eligible).toBe(true);

    const failed = await request(app)
      .post(`/api/v1/payments/deposits/${depositId}/settlements`)
      .set(auth(landlordToken))
      .send({ amount: 5000, idempotencyKey: 'failed-settlement' });
    expect(failed.status).toBe(201);
    const failedResult = await request(app)
      .post(`/api/v1/payments/deposits/settlements/${failed.body.data.settlement.id}/fail`)
      .set(auth(financeToken))
      .send({ reason: 'Bank transfer was rejected' });
    expect(failedResult.status).toBe(200);
    expect(failedResult.body.data.status).toBe('failed');

    const partial = await request(app)
      .post(`/api/v1/payments/deposits/${depositId}/settlements`)
      .set(auth(landlordToken))
      .send({ amount: 10000, idempotencyKey: 'partial-settlement-1' });
    expect(partial.status).toBe(201);
    expect(partial.body.data.settlement.status).toBe('pending');
    expect(partial.body.data.settlement.method).toBe('manual');
    const retry = await request(app)
      .post(`/api/v1/payments/deposits/${depositId}/settlements`)
      .set(auth(landlordToken))
      .send({ amount: 10000, idempotencyKey: 'partial-settlement-1' });
    expect(retry.body.data.settlement.id).toBe(partial.body.data.settlement.id);

    const concurrent = await request(app)
      .post(`/api/v1/payments/deposits/${depositId}/settlements`)
      .set(auth(landlordToken))
      .send({ amount: 5000, idempotencyKey: 'duplicate-active-settlement' });
    expect(concurrent.status).toBe(409);
    const partialId = partial.body.data.settlement.id;
    const evidence = await request(app)
      .post(`/api/v1/payments/deposits/settlements/${partialId}/evidence`)
      .set(auth(landlordToken))
      .send({
        evidenceReference: 'evidence://bank-transfer/receipt-1',
        externalTransactionReference: 'BANK-REF-1',
      });
    expect(evidence.status).toBe(200);
    expect(evidence.body.data.status).toBe('processing');

    const unauthorized = await request(app)
      .post(`/api/v1/payments/deposits/settlements/${partialId}/confirm`)
      .set(auth(landlordToken));
    expect(unauthorized.status).toBe(403);
    const confirmed = await request(app)
      .post(`/api/v1/payments/deposits/settlements/${partialId}/confirm`)
      .set(auth(financeToken));
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.providerConfirmed).toBe(false);
    expect(confirmed.body.data.recordedBalanceAfter).toBe(20000);

    const full = await request(app)
      .post(`/api/v1/payments/deposits/${depositId}/settlements`)
      .set(auth(landlordToken))
      .send({ amount: 20000, idempotencyKey: 'final-settlement' });
    expect(full.status).toBe(201);
    const fullId = full.body.data.settlement.id;
    await request(app)
      .post(`/api/v1/payments/deposits/settlements/${fullId}/evidence`)
      .set(auth(landlordToken))
      .send({ evidenceReference: 'evidence://bank-transfer/receipt-2' });
    const finalConfirmation = await request(app)
      .post(`/api/v1/payments/deposits/settlements/${fullId}/confirm`)
      .set(auth(financeToken));
    expect(finalConfirmation.status).toBe(200);
    expect(finalConfirmation.body.data.recordedBalanceAfter).toBe(0);

    const record = await pool.query<{ status: string; refundAmount: string }>(
      `SELECT status, refund_amount::text AS "refundAmount"
         FROM tenant_deposits WHERE id = $1`,
      [depositId],
    );
    expect(record.rows[0]!.status).toBe('refunded');
    expect(Number(record.rows[0]!.refundAmount)).toBe(30000);
    const reconciliation = await request(app)
      .get(`/api/v1/payments/deposits/managed/${depositId}/reconciliation`)
      .set(auth(landlordToken));
    expect(reconciliation.body.data.reconciled).toBe(true);
    expect(reconciliation.body.data.journalLiability).toBe(0);
  });
});

describe('Payment reversals and refunds', () => {
  let seekerToken: string;
  let seekerUserId: string;
  let propertyId: string;
  let unitId: string;
  let tenancyId: string;
  let tenantRecordId: string;

  beforeEach(async () => {
    process.env.MPESA_ENV = 'sandbox';
    process.env.MPESA_CONSUMER_KEY = 'test-consumer-key';
    process.env.MPESA_CONSUMER_SECRET = 'test-consumer-secret';
    process.env.MPESA_PASSKEY = 'test-passkey';
    process.env.MPESA_SHORTCODE = '123456';
    process.env.MPESA_CALLBACK_PATH = '/api/v1/payments/mpesa/callback';
    process.env.MPESA_BASE_URL = 'https://sandbox.safaricom.co.ke';
    process.env.PESAPAL_ENV = 'sandbox';
    process.env.PESAPAL_CONSUMER_KEY = 'test-consumer-key';
    process.env.PESAPAL_CONSUMER_SECRET = 'test-consumer-secret';
    process.env.PESAPAL_BASE_URL = 'https://cybqa.pesapal.com/pesapalpva';

    const seeker = await registerAndLogin('tenant');
    seekerToken = seeker.token;
    seekerUserId = seeker.id;
    const p = await createProperty(seekerUserId);
    propertyId = p.propertyId;
    unitId = p.unitId;
    tenancyId = await createTenancyAndTenant(propertyId, unitId, seekerUserId, seekerUserId);
    const tenantRow = await pool.query(`SELECT id FROM tenants WHERE user_id = $1`, [seekerUserId]);
    tenantRecordId = tenantRow.rows[0].id;
  });

  it('records a reversal against a completed payment', async () => {
    const invoice = await createInvoice(tenancyId, propertyId, unitId, tenantRecordId, 45000, seekerUserId);

    const initiate = await request(app)
      .post('/api/v1/payments/mpesa/initiate')
      .set(auth(seekerToken))
      .send({ invoiceId: invoice.id, amount: 45000, phoneNumber: '0700000000', idempotencyKey: `idem-${Date.now()}` });
    const checkoutRequestId = initiate.body.data.checkoutRequestId;

    const callback = {
      MerchantRequestID: 'm',
      CheckoutRequestID: checkoutRequestId,
      ResultCode: 0,
      ResultDesc: 'ok',
      CallbackMetadata: { Item: [
        { Name: 'Amount', Value: 45000 },
        { Name: 'MpesaReceiptNumber', Value: 'MPLREV1' },
        { Name: 'TransactionDate', Value: '20261201120000' },
        { Name: 'PhoneNumber', Value: '254700000000' },
      ] },
    };
    await request(app).post('/api/v1/payments/mpesa/callback').send(callback);

    const pt = await pool.query(`SELECT id FROM payment_transactions WHERE provider_transaction_id = $1`, [checkoutRequestId]);
    const paymentId = pt.rows[0].id;

    // Record reversal - this requires financial admin permission, so it should be forbidden for a tenant
    const res = await request(app)
      .post('/api/v1/payments/reversals')
      .set(auth(seekerToken))
      .send({
        paymentTransactionId: paymentId,
        reversalReference: `REV-${Date.now()}`,
        amount: 10000,
        reason: 'Customer requested refund',
      });
    expect(res.status).toBe(403); // Tenant doesn't have finance.reversals.manage permission
  });
});

describe('Unmatched payments', () => {
  let seekerToken: string;
  let seekerUserId: string;
  let propertyId: string;

  beforeEach(async () => {
    process.env.MPESA_ENV = 'sandbox';
    process.env.MPESA_CONSUMER_KEY = 'test-consumer-key';
    process.env.MPESA_CONSUMER_SECRET = 'test-consumer-secret';
    process.env.MPESA_PASSKEY = 'test-passkey';
    process.env.MPESA_SHORTCODE = '123456';
    process.env.MPESA_CALLBACK_PATH = '/api/v1/payments/mpesa/callback';
    process.env.MPESA_BASE_URL = 'https://sandbox.safaricom.co.ke';

    const seeker = await registerAndLogin('tenant');
    seekerToken = seeker.token;
    seekerUserId = seeker.id;
    const p = await createProperty(seekerUserId);
    propertyId = p.propertyId;
  });

  it('denies unmatched payment access to non-financial-admin', async () => {
    const res = await request(app)
      .get('/api/v1/payments/unmatched')
      .set(auth(seekerToken));
    expect(res.status).toBe(403); // Tenant doesn't have finance.unmatched.manage permission
  });
});

describe('Concurrent payment attempts', () => {
  let seekerToken: string;
  let seekerUserId: string;
  let propertyId: string;
  let unitId: string;
  let tenancyId: string;
  let tenantRecordId: string;

  beforeEach(async () => {
    process.env.MPESA_ENV = 'sandbox';
    process.env.MPESA_CONSUMER_KEY = 'test-consumer-key';
    process.env.MPESA_CONSUMER_SECRET = 'test-consumer-secret';
    process.env.MPESA_PASSKEY = 'test-passkey';
    process.env.MPESA_SHORTCODE = '123456';
    process.env.MPESA_CALLBACK_PATH = '/api/v1/payments/mpesa/callback';
    process.env.MPESA_BASE_URL = 'https://sandbox.safaricom.co.ke';

    const seeker = await registerAndLogin('tenant');
    seekerToken = seeker.token;
    seekerUserId = seeker.id;
    const p = await createProperty(seekerUserId);
    propertyId = p.propertyId;
    unitId = p.unitId;
    tenancyId = await createTenancyAndTenant(propertyId, unitId, seekerUserId, seekerUserId);
    const tenantRow = await pool.query(`SELECT id FROM tenants WHERE user_id = $1`, [seekerUserId]);
    tenantRecordId = tenantRow.rows[0].id;
  });

  it('rejects two simultaneous payment attempts for one invoice', async () => {
    const invoice = await createInvoice(tenancyId, propertyId, unitId, tenantRecordId, 45000, seekerUserId);

    const idem1 = `idem-${Date.now()}-1`;
    const idem2 = `idem-${Date.now()}-2`;

    // Send two concurrent initiation requests
    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/v1/payments/mpesa/initiate')
        .set(auth(seekerToken))
        .send({ invoiceId: invoice.id, amount: 45000, phoneNumber: '0700000000', idempotencyKey: idem1 }),
      request(app)
        .post('/api/v1/payments/mpesa/initiate')
        .set(auth(seekerToken))
        .send({ invoiceId: invoice.id, amount: 45000, phoneNumber: '0700000000', idempotencyKey: idem2 }),
    ]);

    // One should succeed, the other should get a conflict
    const statuses = [res1.status, res2.status].sort();
    expect(statuses[0]).toBe(201);
    expect(statuses[1]).toBe(409);

    // Only one payment transaction should be pending
    const pending = await pool.query(
      `SELECT id FROM payment_transactions WHERE invoice_id = $1 AND status = 'pending'`,
      [invoice.id],
    );
    expect(pending.rows.length).toBe(1);
  });
});
