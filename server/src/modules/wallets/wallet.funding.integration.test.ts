import { afterAll, describe, expect, it } from 'vitest';
import { pool } from '../../db/pool.js';
import { transaction } from '../../db/tx.js';
import * as wallet from './wallet.service.js';
import * as repo from './wallet.repository.js';
import { PROVIDERS, processProviderCallback } from '../payments/payment.service.js';
import { recordPaymentReversal } from '../payments/payment.service.js';
import type { PaymentProviderAdapter } from '../payments/payment.provider.js';

const created = { users: [] as string[], properties: [] as string[] };

afterAll(async () => {
  await pool.query(`TRUNCATE wallet_ledger_entries RESTART IDENTITY CASCADE`);
  await pool.query(`TRUNCATE wallet_funding_attempts RESTART IDENTITY CASCADE`);
  await pool.query(`TRUNCATE wallet_accounts RESTART IDENTITY CASCADE`);
  await pool.query(`DELETE FROM receipts`);
  await pool.query(`DELETE FROM payment_allocations`);
  await pool.query(`DELETE FROM payment_transactions`);
  await pool.query(`DELETE FROM payment_callback_audit`);
  await pool.query(`DELETE FROM invoices`);
  await pool.query(`DELETE FROM invoice_items`);
  await pool.query(`DELETE FROM tenancy_participants`);
  await pool.query(`DELETE FROM tenants`);
  await pool.query(`DELETE FROM tenancies`);
  await pool.query(`DELETE FROM units`);
  await pool.query(`DELETE FROM property_ownerships`);
  await pool.query(`DELETE FROM properties`);
  for (const userId of created.users) {
    await pool.query(`DELETE FROM user_roles WHERE user_id=$1`, [userId]);
    await pool.query(`DELETE FROM users WHERE id=$1`, [userId]);
  }
});

async function createUser(label: string) {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO users (email, first_name, last_name, account_status)
     VALUES ($1,'Wallet','Funding','active') RETURNING id`,
    [`${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.invalid`],
  );
  created.users.push(r.rows[0]!.id);
  return r.rows[0]!.id;
}

async function makeInvoice(ownerId: string, customerId: string, total: number) {
  const property = await pool.query<{ id: string }>(
    `INSERT INTO properties (title,property_type,address,city,county,created_by)
     VALUES ('Wallet Invoice','apartment','1 Wallet Rd','Nairobi','Nairobi',$1) RETURNING id`,
    [ownerId],
  );
  created.properties.push(property.rows[0]!.id);
  const unit = await pool.query<{ id: string }>(
    `INSERT INTO units (property_id,unit_number,unit_type,rent_amount,created_by)
     VALUES ($1,'W1','1_bedroom',10000,$2) RETURNING id`,
    [property.rows[0]!.id, ownerId],
  );
  const tenancy = await pool.query<{ id: string }>(
    `INSERT INTO tenancies (property_id,unit_id,status,start_date,rent_amount,rent_due_day,managed_by_user_id,created_by)
     VALUES ($1,$2,'active','2026-01-01',10000,1,$3,$3) RETURNING id`,
    [property.rows[0]!.id, unit.rows[0]!.id, ownerId],
  );
  const tenant = await pool.query<{ id: string }>(
    `INSERT INTO tenants (user_id,property_id,unit_id,tenancy_id,full_name,phone,status,created_by)
     VALUES ($1,$2,$3,$4,'Wallet Tenant','0700000000','active',$5) RETURNING id`,
    [customerId, property.rows[0]!.id, unit.rows[0]!.id, tenancy.rows[0]!.id, ownerId],
  );
  await pool.query(
    `INSERT INTO tenancy_participants (tenancy_id,user_id,role,is_primary,status,added_by)
     VALUES ($1,$2,'primary_tenant',TRUE,'active',$3)`,
    [tenancy.rows[0]!.id, customerId, ownerId],
  );
  const invoice = await pool.query<{ id: string }>(
    `INSERT INTO invoices (
       invoice_number,property_id,unit_id,tenant_id,tenancy_id,customer_user_id,
       source,status,currency,billing_period_start,billing_period_end,due_date,
       subtotal,tax_amount,total_amount,amount_paid,amount_outstanding,created_by
     ) VALUES ($1,$2,$3,$4,$5,$6,'manual','issued','KES','2026-01-01','2026-01-31','2026-02-01',$7,0,$7,0,$7,$8)
     RETURNING id`,
    [`WLF-${Math.random().toString(36).slice(2)}`, property.rows[0]!.id, unit.rows[0]!.id,
      tenant.rows[0]!.id, tenancy.rows[0]!.id, customerId, total, ownerId],
  );
  return invoice.rows[0]!.id;
}

const mockPesapal = {
  provider: 'pesapal',
  displayName: 'Mock Pesapal',
  async initiatePayment(input: { amount: number; phoneNumber?: string; invoiceReference?: string; merchantReference?: string }) {
    return {
      providerTransactionId: `PESA-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      merchantRequestId: input.merchantReference ?? null,
      checkoutUrl: 'https://example.invalid/pay',
      status: 'pending',
    };
  },
  async queryTransactionStatus(input: { providerTransactionId: string }) {
    return {
      successful: true,
      transactionReceipt: `RCPT-${input.providerTransactionId}`,
      responseCode: 'COMPLETED',
      transactionDate: new Date().toISOString(),
      amount: 1000,
      currency: 'KES',
      msisdn: null,
      failureReason: null,
      rawResponse: {},
    };
  },
  async handleCallback(body: unknown) {
    const value = body as { OrderTrackingId: string };
    return {
      providerTransactionId: value.OrderTrackingId,
      successful: true,
      alreadyProcessed: false,
      rawPayload: body as Record<string, unknown>,
    };
  },
};

describe('customer wallet funding and invoice spending', () => {
  it('keeps pending funding uncredited and credits exactly once after verified callback', async () => {
    PROVIDERS.set('pesapal', mockPesapal as unknown as PaymentProviderAdapter);
    const customerId = await createUser('funding');
    const initiated = await wallet.initiateCustomerFunding(customerId, {
      amount: 1000,
      provider: 'pesapal',
      idempotencyKey: 'funding-idempotent',
    });
    const retried = await wallet.initiateCustomerFunding(customerId, {
      amount: 1000,
      provider: 'pesapal',
      idempotencyKey: 'funding-idempotent',
    });
    expect(retried.fundingAttemptId).toBe(initiated.fundingAttemptId);
    await expect(wallet.initiateCustomerFunding(customerId, {
      amount: 2000,
      provider: 'pesapal',
      idempotencyKey: 'funding-idempotent',
    })).rejects.toThrow(/Idempotency key reuse conflicts/i);

    let summary = await wallet.customerWallet(customerId);
    expect(summary.availableMinor).toBe('0');

    const callback = await processProviderCallback(
      { OrderTrackingId: initiated.providerTransactionId },
      'pesapal',
    );
    expect(callback.status).toBe('processed');
    summary = await wallet.customerWallet(customerId);
    expect(summary.availableMinor).toBe('100000');

    const duplicate = await processProviderCallback(
      { OrderTrackingId: initiated.providerTransactionId },
      'pesapal',
    );
    expect(duplicate.status).toBe('already_processed');
    summary = await wallet.customerWallet(customerId);
    expect(summary.availableMinor).toBe('100000');
  });

  it('rejects foreign-currency, failed, and mismatched Pesapal callbacks', async () => {
    const foreignMock = {
      ...mockPesapal,
      async queryTransactionStatus(input: { providerTransactionId: string }) {
        return {
          successful: true,
          transactionReceipt: `RCPT-${input.providerTransactionId}`,
          responseCode: 'COMPLETED',
          transactionDate: new Date().toISOString(),
          amount: 1000,
          currency: 'USD',
          msisdn: null,
          failureReason: null,
          rawResponse: {},
        };
      },
    };
    PROVIDERS.set('pesapal', foreignMock as unknown as PaymentProviderAdapter);
    const customerId = await createUser('foreign-callback');
    const initiated = await wallet.initiateCustomerFunding(customerId, {
      amount: 1000,
      provider: 'pesapal',
      idempotencyKey: 'foreign-currency',
    });
    await processProviderCallback(
      { OrderTrackingId: initiated.providerTransactionId },
      'pesapal',
    );
    const status = await wallet.customerFundingStatus(
      customerId,
      initiated.fundingAttemptId,
    );
    expect(status.status).toBe('mismatched');
    expect((await wallet.customerWallet(customerId)).availableMinor).toBe('0');

    const failedMock = {
      ...mockPesapal,
      async queryTransactionStatus(input: { providerTransactionId: string }) {
        return {
          successful: false,
          transactionReceipt: null,
          responseCode: 'FAILED',
          transactionDate: new Date().toISOString(),
          amount: 500,
          currency: 'KES',
          msisdn: null,
          failureReason: 'Failed',
          rawResponse: {},
        };
      },
    };
    PROVIDERS.set('pesapal', failedMock as unknown as PaymentProviderAdapter);
    const failedInitiated = await wallet.initiateCustomerFunding(customerId, {
      amount: 500,
      provider: 'pesapal',
      idempotencyKey: 'failed-callback',
    });
    await processProviderCallback(
      { OrderTrackingId: failedInitiated.providerTransactionId, PaymentStatusCode: 'FAILED' },
      'pesapal',
    );
    const failedStatus = await wallet.customerFundingStatus(
      customerId,
      failedInitiated.fundingAttemptId,
    );
    expect(['failed', 'unverifiable']).toContain(failedStatus.status);
  });

  it('rejects Paybill and Till wallet funding initiation', async () => {
    const customerId = await createUser('paybill');
    await expect(wallet.initiateCustomerFunding(customerId, {
      amount: 500,
      provider: 'mpesa',
      phoneNumber: '123',
      idempotencyKey: 'invalid-phone',
    })).rejects.toThrow(/Invalid Kenyan|requires/i);
    await expect(wallet.initiateCustomerFunding(customerId, {
      amount: 500,
      provider: 'mpesa_paybill' as 'mpesa',
      idempotencyKey: 'paybill-blocked',
    })).rejects.toThrow(/Only M-Pesa STK and Pesapal/i);
    await expect(wallet.initiateCustomerFunding(customerId, {
      amount: 500,
      provider: 'mpesa_till' as 'mpesa',
      idempotencyKey: 'till-blocked',
    })).rejects.toThrow(/Only M-Pesa STK and Pesapal/i);
  });

  it('allows own invoice payment, rejects another owner, insufficient funds, and duplicate spending', async () => {
    const ownerId = await createUser('owner');
    const customerId = await createUser('spender');
    const otherId = await createUser('other');
    const invoiceId = await makeInvoice(ownerId, customerId, 1000);
    const account = await wallet.customerWallet(customerId);
    await transaction((client) => repo.postEntry(client, {
      walletAccountId: account.account.id,
      direction: 'credit',
      balanceClass: 'available',
      amountMinor: 100000n,
      transactionType: 'test_verified_funding',
      sourceType: 'test',
      sourceEventId: 'test-funding-1000',
    }));

    await expect(wallet.payInvoiceWithWallet(otherId, {
      invoiceId,
      amount: 500,
      idempotencyKey: 'other',
    })).rejects.toThrow(/another customer invoice/i);

    await expect(wallet.payInvoiceWithWallet(customerId, {
      invoiceId,
      amount: 1001,
      idempotencyKey: 'insufficient',
    })).rejects.toThrow(/Insufficient|exceeds/i);

    const first = await wallet.payInvoiceWithWallet(customerId, {
      invoiceId,
      amount: 1000,
      idempotencyKey: 'same-request',
    });
    const retry = await wallet.payInvoiceWithWallet(customerId, {
      invoiceId,
      amount: 1000,
      idempotencyKey: 'same-request',
    });
    expect(first.created).toBe(true);
    expect(retry.created).toBe(false);
    expect((await wallet.customerWallet(customerId)).availableMinor).toBe('0');

    const invoice = await pool.query<{ amount_paid: string; amount_outstanding: string; status: string }>(
      `SELECT amount_paid::text,amount_outstanding::text,status::text FROM invoices WHERE id=$1`,
      [invoiceId],
    );
    expect(invoice.rows[0]).toEqual({ amount_paid: '1000.00', amount_outstanding: '0.00', status: 'paid' });
  });

  it('concurrent spending cannot create a negative wallet balance', async () => {
    const ownerId = await createUser('con-owner');
    const customerId = await createUser('con-spender');
    const invoiceId = await makeInvoice(ownerId, customerId, 1000);
    const account = await wallet.customerWallet(customerId);
    await transaction((client) => repo.postEntry(client, {
      walletAccountId: account.account.id,
      direction: 'credit',
      balanceClass: 'available',
      amountMinor: 60000n,
      transactionType: 'test_concurrent_funding',
      sourceType: 'test',
      sourceEventId: 'test-concurrent-funding',
    }));

    const results = await Promise.allSettled([
      wallet.payInvoiceWithWallet(customerId, { invoiceId, amount: 400, idempotencyKey: 'con-a' }),
      wallet.payInvoiceWithWallet(customerId, { invoiceId, amount: 400, idempotencyKey: 'con-b' }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
    expect((await wallet.customerWallet(customerId)).availableMinor).toBe('20000');
  });

  it('restores wallet funds for full and partial wallet invoice reversals', async () => {
    const ownerId = await createUser('reverse-owner');
    const customerId = await createUser('reverse-spender');
    const invoiceId = await makeInvoice(ownerId, customerId, 1000);
    const account = await wallet.customerWallet(customerId);
    await transaction((client) => repo.postEntry(client, {
      walletAccountId: account.account.id,
      direction: 'credit',
      balanceClass: 'available',
      amountMinor: 100000n,
      transactionType: 'test_verified_funding',
      sourceType: 'test',
      sourceEventId: 'reversal-funding',
    }));

    await wallet.payInvoiceWithWallet(customerId, {
      invoiceId,
      amount: 400,
      idempotencyKey: 'partial-reversal',
    });
    const payment = await pool.query<{ id: string }>(
      `SELECT id FROM payment_transactions
       WHERE invoice_id=$1 AND provider='wallet'`,
      [invoiceId],
    );
    const paymentId = payment.rows[0]!.id;

    await recordPaymentReversal({
      paymentTransactionId: paymentId,
      reversalReference: `wallet-partial-${Date.now()}`,
      amount: 400,
      currency: 'KES',
      reason: 'Partial wallet-payment accounting reversal',
      createdBy: customerId,
    });
    expect((await wallet.customerWallet(customerId)).availableMinor).toBe('100000');

    await wallet.payInvoiceWithWallet(customerId, {
      invoiceId,
      amount: 400,
      idempotencyKey: 'full-reversal-second',
    });
    const secondPayment = await pool.query<{ id: string }>(
      `SELECT id FROM payment_transactions
       WHERE invoice_id=$1 AND provider='wallet'
       ORDER BY created_at DESC LIMIT 1`,
      [invoiceId],
    );
    await recordPaymentReversal({
      paymentTransactionId: secondPayment.rows[0]!.id,
      reversalReference: `wallet-full-${Date.now()}`,
      amount: 400,
      currency: 'KES',
      reason: 'Full wallet-payment accounting reversal',
      createdBy: customerId,
    });
    expect((await wallet.customerWallet(customerId)).availableMinor).toBe('100000');
  });
});
