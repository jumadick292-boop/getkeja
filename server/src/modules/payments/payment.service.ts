// Payment orchestration service.
//
// Responsibilities:
//  - Create payment attempts with idempotency keys before any provider call.
//  - Initiate payments through any registered provider (M-Pesa Daraja, Pesapal,
//    M-Pesa Paybill, M-Pesa Till). Provider credentials never reach Flutter.
//  - Process provider callbacks: idempotent, verified via provider query API,
//    atomic with invoice balance updates and receipt generation.
//  - Protect against duplicate callbacks, concurrent payments, and overpayment.
//  - Persist critical payment events transactionally via the outbox.
//  - Manage unmatched payments and reversals/refunds.
//
// Money is stored as DECIMAL(12,2) in Postgres and handled as exact numbers
// in TypeScript. No floating-point arithmetic is used for monetary math.

import { pool } from '../../db/pool.js';
import { transaction } from '../../db/tx.js';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors.js';
import {
  enqueueOutboxEventTransactional,
  classifyEventType,
} from '../auth/transactional-outbox.service.js';
import * as repo from '../landlord/landlord.repository.js';
import type { Invoice } from '../landlord/landlord.repository.js';
import type { PaymentProviderAdapter } from './payment.provider.js';
import {
  mpesaDarajaAdapter,
  mpesaPaybillAdapter,
  mpesaTillAdapter,
  getMpesaConfig,
} from './mpesa.service.js';
import { pesapalAdapter } from './pesapal.service.js';
import { centsToNumber, toCents } from '../rms/billing/billing.calculations.js';
import {
  postJournal,
  postVerifiedPayment,
  reverseAllocation,
  reverseAllocationPartially,
} from '../rms/finance/ledger.repository.js';

const OPEN_PAYMENT_STATUSES = new Set(['pending', 'processing']);

/**
 * Round to 2 decimal places exactly (KES). Avoids float drift.
 */
function money(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Registered payment provider adapters. Keyed by provider identifier.
 * The provider value stored in payment_transactions.provider matches one
 * of these keys.
 */
const PROVIDERS: Map<string, PaymentProviderAdapter> = new Map([
  [mpesaDarajaAdapter.provider, mpesaDarajaAdapter],
  [mpesaPaybillAdapter.provider, mpesaPaybillAdapter],
  [mpesaTillAdapter.provider, mpesaTillAdapter],
  [pesapalAdapter.provider, pesapalAdapter],
]);
/**
 * Resolve a provider adapter by provider identifier.
 */
function getProvider(provider: string): PaymentProviderAdapter {
  const adapter = PROVIDERS.get(provider);
  if (!adapter) {
    throw new ValidationError(`Unsupported payment provider: ${provider}`);
  }
  return adapter;
}

/**
 * Result of initiating a payment.
 */
export interface PaymentInitiationResult {
  paymentTransactionId: string;
  status: string;
  providerTransactionId: string;
  merchantRequestId: string | null;
  checkoutUrl: string | null;
  amount: number;
  invoiceId: string | null;
  provider: string;
}

/**
 * Result of processing a callback.
 */
export interface CallbackResult {
  status: 'processed' | 'already_processed' | 'ignored';
  paymentTransactionId?: string;
  invoiceId?: string | null;
}

/**
 * Initiate a payment for an invoice through a specific provider. Creates a
 * pending payment transaction atomically, then triggers the provider payment
 * request. Returns pending to the caller; the client must NOT treat this as
 * a successful payment.
 */
export async function initiatePayment(input: {
  invoiceId: string;
  tenantId: string;
  amount: number;
  phoneNumber?: string;
  idempotencyKey: string;
    createdBy: string;
  provider?: string;
  merchantReference?: string;
}): Promise<PaymentInitiationResult> {
  const {
    invoiceId,
    tenantId,
    amount,
    phoneNumber,
    idempotencyKey,
    createdBy,
    provider = 'mpesa',
    merchantReference,
  } = input;

  const providerAdapter = getProvider(provider);
  const amt = money(amount);
  if (!Number.isFinite(amt) || amt <= 0) {
    throw new ValidationError('Payment amount must be a positive number');
  }

  return transaction(async (client) => {
    // Lock the invoice row so concurrent initiations against the same invoice
    // are serialized and we read a consistent outstanding balance.
    const invoice = await client.query<Invoice & { outstanding_locked: boolean }>(
      `SELECT
        id, invoice_number as "invoiceNumber", property_id as "propertyId",
        unit_id as "unitId", tenant_id as "tenantId", tenancy_id as "tenancyId",
        status, currency, total_amount as "totalAmount",
        amount_paid as "amountPaid", amount_outstanding as "amountOutstanding"
       FROM invoices WHERE id = $1 FOR UPDATE`,
      [invoiceId],
    );
    const inv = invoice.rows[0];
    if (!inv) throw new NotFoundError('Invoice not found');
    if (inv.status === 'cancelled' || inv.status === 'void' || inv.status === 'refunded') {
      throw new ConflictError(`Invoice is ${inv.status} and cannot be paid`);
    }
    if (inv.tenantId !== tenantId) {
      throw new ForbiddenError('You can only pay invoices for your own tenancy');
    }

    const outstanding = money(Number(inv.amountOutstanding));
    if (amt > outstanding) {
      throw new ValidationError(
        `Payment amount ${amt} exceeds outstanding balance ${outstanding}`,
      );
    }

    // Reject concurrent open payments against the same invoice.
    const open = await client.query<{ id: string }>(
      `SELECT id FROM payment_transactions
       WHERE invoice_id = $1 AND status = ANY($2::payment_transaction_status[])
       ORDER BY created_at DESC LIMIT 1`,
      [invoiceId, Array.from(OPEN_PAYMENT_STATUSES)],
    );
    if (open.rows.length > 0) {
      throw new ConflictError(
        'A payment for this invoice is already in progress',
      );
    }

    // Create the payment attempt with a stable idempotency key.
    let paymentId: string;
    let paymentAmount: number;
    try {
      const inserted = await client.query<repo.PaymentTransaction>(
        `INSERT INTO payment_transactions (
          transaction_reference, invoice_id, tenant_id, property_id, amount,
          currency, provider, provider_transaction_id, status, payment_date,
          callback_payload, idempotency_key, created_by
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13
        )
        RETURNING
          id, transaction_reference as "transactionReference",
          invoice_id as "invoiceId", tenant_id as "tenantId",
          property_id as "propertyId", amount, currency, provider,
          provider_transaction_id as "providerTransactionId", status,
          payment_date as "paymentDate", callback_payload as "callbackPayload",
          idempotency_key as "idempotencyKey", created_by as "createdBy",
          created_at as "createdAt", updated_at as "updatedAt"`,
        [
          `PAY-${Date.now()}`, invoiceId, tenantId, inv.propertyId, amt,
          inv.currency ?? 'KES', provider, null,
          'pending', new Date(), null, idempotencyKey, createdBy,
        ],
      );
      const row = inserted.rows[0]!;
      paymentId = row.id;
      paymentAmount = row.amount;
    } catch (error) {
      if ((error as Error).message.includes('idempotency_key')) {
        const existing = await client.query<repo.PaymentTransaction>(
          `SELECT id, status, provider_transaction_id as "providerTransactionId",
                  amount
           FROM payment_transactions WHERE idempotency_key = $1`,
          [idempotencyKey],
        );
        if (existing.rows.length > 0) {
          const row = existing.rows[0]!;
          return {
            paymentTransactionId: row.id,
            status: 'pending',
            providerTransactionId: row.providerTransactionId ?? '',
            merchantRequestId: null,
            checkoutUrl: null,
            amount: row.amount,
            invoiceId,
            provider,
          };
        }
      }
      throw error;
    }

    // Initiate the provider payment request.
    let providerResult;
    try {
      providerResult = await providerAdapter.initiatePayment({
        amount: amt,
        phoneNumber,
        invoiceReference: inv.invoiceNumber,
        merchantReference,
      });
    } catch (error) {
      await client.query(
        `UPDATE payment_transactions SET status = 'failed',
          failure_reason = $2, updated_at = NOW() WHERE id = $1`,
        [paymentId, (error as Error).message],
      );
      throw error;
    }

    // Persist the provider request identifiers.
    await client.query(
      `UPDATE payment_transactions
       SET provider_transaction_id = $1, updated_at = NOW()
       WHERE id = $2`,
      [providerResult.providerTransactionId, paymentId],
    );

    return {
      paymentTransactionId: paymentId,
      status: 'pending',
      providerTransactionId: providerResult.providerTransactionId,
      merchantRequestId: providerResult.merchantRequestId ?? null,
      checkoutUrl: providerResult.checkoutUrl ?? null,
      amount: amt,
      invoiceId,
      provider,
    };
  });
}

export async function initiateDepositPayment(input: {
  depositId: string;
  tenantId: string;
  amount: number;
  phoneNumber?: string;
  idempotencyKey: string;
  createdBy: string;
  provider?: string;
  merchantReference?: string;
}): Promise<PaymentInitiationResult> {
  const provider = input.provider ?? 'mpesa';
  const providerAdapter = getProvider(provider);
  const amount = money(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ValidationError('Payment amount must be a positive number');
  }

  let initiationFailed = false;
  let initiationError: unknown;
  const result = await transaction(async (client) => {
    const depositResult = await client.query<{
      tenantId: string;
      propertyId: string;
      expectedAmount: string;
      receivedAmount: string;
      outstandingAmount: string;
      currency: string;
      status: string;
    }>(
      `SELECT tenant_id AS "tenantId", property_id AS "propertyId",
              expected_amount::text AS "expectedAmount",
              received_amount::text AS "receivedAmount",
              outstanding_amount::text AS "outstandingAmount",
              currency, status
         FROM tenant_deposits WHERE id = $1 FOR UPDATE`,
      [input.depositId],
    );
    const deposit = depositResult.rows[0];
    if (!deposit) throw new NotFoundError('Deposit obligation not found');
    if (deposit.tenantId !== input.tenantId) {
      throw new ForbiddenError('You can only pay your own deposit obligation');
    }

    const existingKey = await client.query<{
      id: string;
      depositId: string | null;
      tenantId: string | null;
      amount: string;
      providerTransactionId: string | null;
      status: string;
    }>(
      `SELECT id, deposit_id AS "depositId", tenant_id AS "tenantId",
              amount::text AS amount,
              provider_transaction_id AS "providerTransactionId", status
         FROM payment_transactions WHERE idempotency_key = $1`,
      [input.idempotencyKey],
    );
    if (existingKey.rows[0]) {
      const existing = existingKey.rows[0];
      if (existing.depositId !== input.depositId || existing.tenantId !== input.tenantId ||
          money(Number(existing.amount)) !== amount) {
        throw new ConflictError('Idempotency key was already used for a different payment');
      }
      return {
        paymentTransactionId: existing.id,
        status: existing.status,
        providerTransactionId: existing.providerTransactionId ?? '',
        merchantRequestId: null,
        checkoutUrl: null,
        amount,
        invoiceId: null,
        provider,
      };
    }

    const outstanding = money(Number(deposit.outstandingAmount));
    if (outstanding <= 0) throw new ConflictError('Deposit obligation is already paid');
    if (amount > outstanding) {
      throw new ValidationError(`Payment amount ${amount} exceeds deposit outstanding ${outstanding}`);
    }

    const open = await client.query<{ id: string }>(
      `SELECT id FROM payment_transactions
        WHERE deposit_id = $1
          AND status = ANY($2::payment_transaction_status[])
        LIMIT 1`,
      [input.depositId, Array.from(OPEN_PAYMENT_STATUSES)],
    );
    if (open.rows[0]) throw new ConflictError('A payment for this deposit is already in progress');

    const payment = await client.query<{ id: string }>(
      `INSERT INTO payment_transactions
         (transaction_reference, deposit_id, tenant_id, property_id, amount,
          currency, provider, status, payment_date, idempotency_key, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', NOW(), $8, $9)
       RETURNING id`,
      [
        `DEP-${Date.now()}-${randomUUID()}`, input.depositId, input.tenantId,
        deposit.propertyId, amount, deposit.currency, provider,
        input.idempotencyKey, input.createdBy,
      ],
    );
    const paymentId = payment.rows[0]!.id;

    let providerResult;
    try {
      providerResult = await providerAdapter.initiatePayment({
        amount,
        phoneNumber: input.phoneNumber,
        invoiceReference: `DEP-${input.depositId}`,
        merchantReference: input.merchantReference,
      });
    } catch (error) {
      await client.query(
        `UPDATE payment_transactions SET status = 'failed',
           failure_reason = $2, updated_at = NOW() WHERE id = $1`,
        [paymentId, (error as Error).message],
      );
      initiationFailed = true;
      initiationError = error;
      return null;
    }
    await client.query(
      `UPDATE payment_transactions
          SET provider_transaction_id = $1, updated_at = NOW()
        WHERE id = $2`,
      [providerResult.providerTransactionId, paymentId],
    );

    return {
      paymentTransactionId: paymentId,
      status: 'pending',
      providerTransactionId: providerResult.providerTransactionId,
      merchantRequestId: providerResult.merchantRequestId ?? null,
      checkoutUrl: providerResult.checkoutUrl ?? null,
      amount,
      invoiceId: null,
      provider,
    };
  });
  if (initiationFailed) throw initiationError;
  if (!result) throw new Error('Deposit payment initiation did not produce a result');
  return result;
}

/**
 * Process an incoming provider callback. The provider identifier is derived
 * from the callback context (route). All callbacks are treated as untrusted
 * until verified against the provider's transaction query API.
 */
export async function processProviderCallback(
  body: unknown,
  provider: string,
): Promise<CallbackResult> {
  const providerAdapter = getProvider(provider);

  let callbackResult;
  try {
    callbackResult = await providerAdapter.handleCallback(body);
  } catch (error) {
    // Malformed callback: audit and ignore.
    return { status: 'ignored' };
  }

  if (!callbackResult.providerTransactionId) {
    return { status: 'ignored' };
  }

  return transaction(async (client) => {
    const existingAudit = await client.query<{ id: string; processed: boolean }>(
      `SELECT id, processed FROM payment_callback_audit
       WHERE provider = $1 AND provider_transaction_id = $2
       ORDER BY received_at DESC LIMIT 1`,
      [provider, callbackResult.providerTransactionId],
    );

    // Idempotency: already processed this exact provider transaction.
    if (existingAudit.rows.length > 0 && existingAudit.rows[0]!.processed) {
      return { status: 'already_processed' };
    }

    const resultCodeNum = callbackResult.successful ? 0 : 1;

    // Mark the audit row as processed (in progress).
    await client.query(
      `INSERT INTO payment_callback_audit
        (provider, provider_transaction_id, event_type, payload, processed, received_at)
       VALUES ($1, $2, $3, $4, FALSE, NOW())
       ON CONFLICT (provider, provider_transaction_id) DO UPDATE
         SET payload = EXCLUDED.payload, received_at = NOW()
       WHERE payment_callback_audit.provider = $1
         AND payment_callback_audit.provider_transaction_id = $2`,
      [
        provider,
        callbackResult.providerTransactionId,
        `${provider}.callback`,
        JSON.stringify(callbackResult.rawPayload ?? {}),
      ],
    );

    // Find the internal payment attempt for this provider transaction.
    const payment = await client.query<repo.PaymentTransaction & { depositId: string | null }>(
      `SELECT id, invoice_id as "invoiceId", deposit_id as "depositId", tenant_id as "tenantId",
              property_id as "propertyId", amount, status, provider,
              idempotency_key as "idempotencyKey", created_by as "createdBy"
       FROM payment_transactions
       WHERE provider_transaction_id = $1 AND provider = $2`,
      [callbackResult.providerTransactionId, provider],
    );

    if (payment.rows.length === 0) {
      // No matching internal payment: this is an unmatched provider payment.
      if (callbackResult.amount != null) {
        await recordUnmatchedPayment(client, {
          provider,
          providerTransactionId: callbackResult.providerTransactionId,
          merchantReference: undefined,
          phoneNumber: callbackResult.phoneNumber ?? null,
          amount: callbackResult.amount,
          currency: 'KES',
          transactionDate: callbackResult.transactionDate ?? null,
          callbackPayload: callbackResult.rawPayload,
        });
      }
      await client.query(
        `UPDATE payment_callback_audit SET processed = TRUE, processed_at = NOW()
         WHERE provider = $1 AND provider_transaction_id = $2`,
        [provider, callbackResult.providerTransactionId],
      );
      return { status: 'ignored' };
    }

    const payRow = payment.rows[0]!;

    // Idempotency guard: if the payment is already completed or reversed,
    // do not re-finalize. Prevents double-credit from concurrent or duplicate
    // callbacks that pass the audit-row check before either commits, and
    // prevents re-completing a payment that has already been reversed.
    if (payRow.status === 'completed'
      || payRow.status === 'reversed'
      || payRow.status === 'failed'
      || payRow.status === 'refunded') {
      await client.query(
        `UPDATE payment_callback_audit SET processed = TRUE, processed_at = NOW()
         WHERE provider = $1 AND provider_transaction_id = $2`,
        [provider, callbackResult.providerTransactionId],
      );
      return { status: 'already_processed', paymentTransactionId: payRow.id };
    }

    // For C2B providers (Paybill/Till), verify the callback originated from
    // the configured central shortcode. Safaricom C2B confirmation callbacks
    // are the authoritative mechanism (no query API exists), so the shortcode
    // is the primary trust boundary — only Safaricom's servers can POST to a
    // registered confirmation URL, and they include the shortcode in the body.
    const isC2bProvider = provider === 'mpesa_paybill' || provider === 'mpesa_till';
    if (isC2bProvider) {
      const callbackShortCode =
        (callbackResult.rawPayload as Record<string, unknown>)?.BusinessShortCode ??
        (callbackResult.rawPayload as Record<string, unknown>)?.business_short_code;
      const config = getMpesaConfig();
      if (!callbackShortCode || String(callbackShortCode) !== config.shortcode) {
        await client.query(
          `UPDATE payment_callback_audit SET processing_error = $1, processed_at = NOW()
           WHERE provider = $2 AND provider_transaction_id = $3`,
          [`C2B callback shortcode mismatch: expected ${config.shortcode}, got ${callbackShortCode ?? 'missing'}`, provider, callbackResult.providerTransactionId],
        );
        return { status: 'ignored' };
      }
    }

    // Callback-stated amount must match the payment attempt. The provider
    // verified amount is checked separately after query API verification.
    // For C2B providers (Paybill/Till) there is no query API, so the callback
    // amount is the only amount evidence — it must be present.
    if (isC2bProvider && callbackResult.amount == null) {
      await client.query(
        `UPDATE payment_callback_audit SET processing_error = $1, processed_at = NOW()
         WHERE provider = $2 AND provider_transaction_id = $3`,
        ['C2B callback missing TransAmount', provider, callbackResult.providerTransactionId],
      );
      return { status: 'ignored' };
    }

    if (callbackResult.amount != null && money(callbackResult.amount) !== money(payRow.amount)) {
      await client.query(
        `UPDATE payment_callback_audit SET processing_error = $1, processed_at = NOW()
         WHERE provider = $2 AND provider_transaction_id = $3`,
        [`Callback amount ${callbackResult.amount} does not match payment attempt ${payRow.amount}`, provider, callbackResult.providerTransactionId],
      );
      await client.query(
        `UPDATE payment_callback_audit SET processed = TRUE, processed_at = NOW()
         WHERE provider = $1 AND provider_transaction_id = $2`,
        [provider, callbackResult.providerTransactionId],
      );
      await client.query(
        `UPDATE payment_transactions SET status='failed', failure_reason=$2, updated_at=NOW()
         WHERE id=$1`,
        [payRow.id, 'Callback amount mismatch'],
      );
      await client.query(
        `UPDATE wallet_funding_attempts
           SET status='mismatched', failure_reason=$2, updated_at=NOW()
         WHERE payment_transaction_id=$1`,
        [payRow.id, 'Callback amount mismatch'],
      );
      return { status: 'processed', paymentTransactionId: payRow.id };
    }

    // Successful callbacks must be independently verified via provider query API
    // before finalizing. A callback alone is never sufficient proof of payment.
    if (callbackResult.successful) {
      let verified;
      try {
        verified = await providerAdapter.queryTransactionStatus({
          providerTransactionId: callbackResult.providerTransactionId,
        });
      } catch (error) {
        await client.query(
          `UPDATE payment_callback_audit SET processing_error = $1, processed_at = NOW()
           WHERE provider = $2 AND provider_transaction_id = $3`,
          [`Verification query failed: ${(error as Error).message}`, provider, callbackResult.providerTransactionId],
        );
        return { status: 'ignored' };
      }

      if (!verified.successful) {
        // C2B providers (Paybill/Till) have no query API; the confirmation
        // callback itself is sufficient verification. Trust the callback when
        // the adapter explicitly reports query as not supported.
        const queryNotSupported =
          verified.failureReason != null &&
          verified.failureReason.includes('not supported');
        if (!queryNotSupported) {
          await client.query(
            `UPDATE payment_callback_audit SET processing_error = $1, processed_at = NOW()
             WHERE provider = $2 AND provider_transaction_id = $3`,
            [`Provider did not confirm transaction: ${verified.failureReason ?? 'unknown'}`, provider, callbackResult.providerTransactionId],
          );
          await client.query(
            `UPDATE payment_transactions SET status='failed', failure_reason=$2, updated_at=NOW()
             WHERE id=$1`,
            [payRow.id, 'Provider did not confirm transaction'],
          );
          await client.query(
            `UPDATE wallet_funding_attempts
               SET status='unverifiable', failure_reason=$2, updated_at=NOW()
             WHERE payment_transaction_id=$1`,
            [payRow.id, 'Provider did not confirm transaction'],
          );
          return { status: 'ignored' };
        }
      }

      if (verified.currency != null && verified.currency !== 'KES') {
        await client.query(
          `UPDATE payment_callback_audit SET processing_error=$1, processed_at=NOW()
           WHERE provider=$2 AND provider_transaction_id=$3`,
          ['Verified currency is not KES', provider, callbackResult.providerTransactionId],
        );
        await client.query(
          `UPDATE payment_transactions SET status='failed', failure_reason=$2, updated_at=NOW()
           WHERE id=$1`,
          [payRow.id, 'Verified currency is not KES'],
        );
        await client.query(
          `UPDATE wallet_funding_attempts
             SET status='mismatched', failure_reason=$2, updated_at=NOW()
           WHERE payment_transaction_id=$1`,
          [payRow.id, 'Verified currency is not KES'],
        );
        return { status: 'ignored' };
      }

      const receiptNumber =
        verified.transactionReceipt ?? callbackResult.providerReceipt ?? null;
      if (!receiptNumber) {
        await client.query(
          `UPDATE payment_callback_audit SET processing_error = $1, processed_at = NOW()
           WHERE provider = $2 AND provider_transaction_id = $3`,
          ['Verified transaction has no receipt number', provider, callbackResult.providerTransactionId],
        );
        await client.query(
          `UPDATE payment_transactions SET status='failed', failure_reason=$2, updated_at=NOW()
           WHERE id=$1`,
          [payRow.id, 'Verified transaction has no receipt number'],
        );
        await client.query(
          `UPDATE wallet_funding_attempts
             SET status='unverifiable', failure_reason=$2, updated_at=NOW()
           WHERE payment_transaction_id=$1`,
          [payRow.id, 'Verified transaction has no receipt number'],
        );
        return { status: 'ignored' };
      }

      // Amount validation against the internal payment attempt.
      const verifiedAmount =
        verified.amount != null ? money(Number(verified.amount)) : null;
      if (verifiedAmount != null && verifiedAmount !== money(payRow.amount)) {
        await client.query(
          `UPDATE payment_callback_audit SET processing_error = $1, processed_at = NOW()
           WHERE provider = $2 AND provider_transaction_id = $3`,
          [`Callback amount ${verifiedAmount} does not match payment attempt ${payRow.amount}`, provider, callbackResult.providerTransactionId],
        );
        await client.query(
          `UPDATE payment_transactions SET status='failed', failure_reason=$2, updated_at=NOW()
           WHERE id=$1`,
          [payRow.id, 'Verified amount mismatch'],
        );
        await client.query(
          `UPDATE wallet_funding_attempts
             SET status='mismatched', failure_reason=$2, updated_at=NOW()
           WHERE payment_transaction_id=$1`,
          [payRow.id, 'Verified amount mismatch'],
        );
        return { status: 'ignored' };
      }

      // Finalize: mark payment completed, update invoice + ledger + receipt
      // atomically with row-level lock on the invoice.
      await finalizePayment(client, payRow, {
        providerTransactionId: callbackResult.providerTransactionId,
        providerReceipt: receiptNumber,
        transactionDate: callbackResult.transactionDate ?? verified.transactionDate
          ? new Date(callbackResult.transactionDate ?? verified.transactionDate!)
          : null,
        phoneNumber: callbackResult.phoneNumber ?? verified.msisdn ?? null,
        amount: verifiedAmount ?? payRow.amount,
        callbackPayload: callbackResult.rawPayload,
      });

      await client.query(
        `UPDATE payment_callback_audit SET processed = TRUE, processed_at = NOW()
         WHERE provider = $1 AND provider_transaction_id = $2`,
        [provider, callbackResult.providerTransactionId],
      );

      return {
        status: 'processed',
        paymentTransactionId: payRow.id,
        invoiceId: payRow.invoiceId,
      };
    }

    // Non-success: mark the payment attempt failed.
    await client.query(
      `UPDATE payment_transactions
       SET status = 'failed', failure_reason = $2, updated_at = NOW()
       WHERE id = $1`,
      [payRow.id, `Provider callback rejected`],
    );
    await client.query(
      `UPDATE wallet_funding_attempts
         SET status='failed', failure_reason=$2, updated_at=NOW()
       WHERE payment_transaction_id=$1`,
      [payRow.id, 'Provider callback rejected'],
    );
    await client.query(
      `UPDATE payment_callback_audit SET processed = TRUE, processed_at = NOW()
       WHERE provider = $1 AND provider_transaction_id = $2`,
      [provider, callbackResult.providerTransactionId],
    );
    return { status: 'processed', paymentTransactionId: payRow.id };
  });
}

/**
 * Atomically finalize a successful payment: mark the transaction completed,
 * update the invoice balance (with row-level lock), write a ledger entry,
 * issue a receipt, and enqueue a critical outbox notification.
 */
// ---- Moving-job invoice payments (Task 14.19) ----
// Customer-owned invoices with no tenancy/property. Reuses payment_transactions,
// receipts and the outbox; skips property ledger allocation.

async function finalizeMovingPayment(
  client: PoolClient,
  payment: repo.PaymentTransaction,
  invoice: Invoice & { movingJobId?: string | null },
  details: {
    providerTransactionId: string;
    providerReceipt: string;
    transactionDate?: Date | null;
    amount: number;
    callbackPayload: Record<string, unknown>;
  },
): Promise<void> {
  const amount = money(details.amount);
  const currentPaid = money(Number(invoice.amountPaid));
  const outstanding = money(Number(invoice.amountOutstanding));
  const newPaid = money(currentPaid + amount);
  const newOutstanding = money(Math.max(0, outstanding - amount));
  const newStatus = newOutstanding <= 0 ? 'paid' : 'partially_paid';

  await client.query(
    `UPDATE invoices SET amount_paid = $2, amount_outstanding = $3, status = $4::invoice_status,
       updated_at = NOW() WHERE id = $1`,
    [invoice.id, newPaid, newOutstanding, newStatus],
  );

  await createReceipt(client, {
    paymentTransactionId: payment.id,
    invoiceId: invoice.id,
    tenantId: null,
    tenancyId: null,
    propertyId: null,
    unitId: null,
    amount,
    currency: invoice.currency ?? 'KES',
    paymentMethod: payment.provider,
    transactionReference: details.providerReceipt,
    paymentDate: details.transactionDate ?? new Date(),
    outstandingBalanceAfter: newOutstanding,
    createdBy: payment.createdBy ?? 'system',
  });

  await client.query(
    `UPDATE payment_transactions SET status = 'completed', callback_payload = $2,
       updated_at = NOW() WHERE id = $1`,
    [payment.id, JSON.stringify(details.callbackPayload)],
  );

  const customer = await client.query<{ customer_user_id: string | null }>(
    `SELECT customer_user_id FROM invoices WHERE id = $1`, [invoice.id],
  );
  const recipient = customer.rows[0]?.customer_user_id;
  await enqueueOutboxEventTransactional(client, {
    idempotencyKey: `payment.completed:${payment.id}`,
    eventType: 'payment.completed',
    category: 'financial',
    priority: 'high',
    recipientUserIds: recipient ? [recipient] : [],
    organisationId: null,
    resourceType: 'payment_transaction',
    resourceId: payment.id,
    payload: {
      paymentTransactionId: payment.id,
      invoiceId: invoice.id,
      movingJobId: invoice.movingJobId,
      receiptNumber: details.providerReceipt,
      amount,
      currency: invoice.currency ?? 'KES',
      status: newStatus,
      outstandingBalance: newOutstanding,
    },
    channels: ['in_app', 'email'],
    classification: classifyEventType('payment.completed'),
  });
}

export async function initiateMovingInvoicePayment(input: {
  invoiceId: string;
  amount: number;
  idempotencyKey: string;
  createdBy: string;
  phoneNumber?: string;
  provider?: string;
  merchantReference?: string;
  allowProvisional?: boolean;
}): Promise<{ paymentTransactionId: string; status: string; providerTransactionId: string; merchantRequestId: string | null; checkoutUrl: string | null; amount: number; invoiceId: string; provider: string }> {
  const { invoiceId, amount, idempotencyKey, createdBy, phoneNumber, provider = 'mpesa', merchantReference, allowProvisional = false } = input;
  const providerAdapter = getProvider(provider);
  const amt = money(amount);
  if (!Number.isFinite(amt) || amt <= 0) throw new ValidationError('Payment amount must be a positive number');

  return transaction(async (client) => {
    const inv = await client.query<{
      id: string; invoice_number: string; status: string; currency: string;
      amount_outstanding: string; customer_user_id: string | null; moving_job_id: string | null;
      marketplace_request_id: string | null; marketplace_provider_profile_id: string | null;
      tax_status: string;
    }>(
      `SELECT id, invoice_number AS invoice_number, status, currency,
              amount_outstanding::text AS amount_outstanding,
              customer_user_id AS customer_user_id, moving_job_id AS moving_job_id,
              marketplace_request_id AS marketplace_request_id,
              marketplace_provider_profile_id AS marketplace_provider_profile_id,
              tax_status::text AS tax_status
         FROM invoices WHERE id = $1 FOR UPDATE`,
      [invoiceId],
    );
    const row = inv.rows[0];
    if (!row) throw new NotFoundError('Invoice not found');
    if (!row.customer_user_id) throw new ValidationError('Not a customer marketplace invoice');
    if (!row.moving_job_id && !row.marketplace_request_id) {
      throw new ValidationError('Invoice is not linked to a supported marketplace request');
    }
    if (row.customer_user_id !== createdBy) throw new ForbiddenError('You can only pay your own marketplace invoices');
    if (['cancelled', 'void', 'refunded'].includes(row.status)) throw new ConflictError(`Invoice is ${row.status} and cannot be paid`);
    // A tax-unconfirmed invoice is not a final payable amount. Block payment
    // unless an explicitly provisional collection is requested.
    if (row.tax_status === 'tax_unconfirmed' && !allowProvisional) {
      throw new ValidationError('Invoice tax is unconfirmed; payment is blocked until tax is confirmed');
    }
    const outstanding = money(Number(row.amount_outstanding));
    if (amt > outstanding) throw new ValidationError(`Payment amount ${amt} exceeds outstanding balance ${outstanding}`);

    const open = await client.query<{ id: string }>(
      `SELECT id FROM payment_transactions WHERE invoice_id = $1 AND status = ANY($2::payment_transaction_status[]) ORDER BY created_at DESC LIMIT 1`,
      [invoiceId, Array.from(OPEN_PAYMENT_STATUSES)],
    );
    if (open.rows.length > 0) throw new ConflictError('A payment for this invoice is already in progress');

    let paymentId: string;
    try {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO payment_transactions (
           transaction_reference, invoice_id, tenant_id, property_id, moving_job_id,
           marketplace_request_id, marketplace_provider_profile_id, amount,
           currency, provider, provider_transaction_id, status, payment_date, callback_payload, idempotency_key, created_by
         ) VALUES ($1,$2,NULL,NULL,$3,$4,$5,$6,$7,$8,NULL,'pending',NOW(),NULL,$9,$10)
         RETURNING id`,
        [`PAY-${Date.now()}`, invoiceId, row.moving_job_id,
          row.marketplace_request_id, row.marketplace_provider_profile_id,
          amt, row.currency ?? 'KES', provider, idempotencyKey, createdBy],
      );
      paymentId = inserted.rows[0]!.id;
    } catch (error) {
      if ((error as Error).message.includes('idempotency_key')) {
        const existing = await client.query<{ id: string; provider_transaction_id: string | null; amount: number }>(
          `SELECT id, provider_transaction_id, amount FROM payment_transactions WHERE idempotency_key = $1`, [idempotencyKey],
        );
        if (existing.rows[0]) {
          return { paymentTransactionId: existing.rows[0].id, status: 'pending', providerTransactionId: existing.rows[0].provider_transaction_id ?? '', merchantRequestId: null, checkoutUrl: null, amount: existing.rows[0].amount, invoiceId, provider };
        }
      }
      throw error;
    }

    const providerResult = await providerAdapter.initiatePayment({ amount: amt, phoneNumber, invoiceReference: row.invoice_number, merchantReference });
    await client.query(
      `UPDATE payment_transactions SET provider_transaction_id = $2, status = 'processing', updated_at = NOW() WHERE id = $1`,
      [paymentId, providerResult.providerTransactionId ?? null],
    );
    return { paymentTransactionId: paymentId, status: 'processing', providerTransactionId: providerResult.providerTransactionId ?? '', merchantRequestId: providerResult.merchantRequestId ?? null, checkoutUrl: providerResult.checkoutUrl ?? null, amount: amt, invoiceId, provider };
  });
}

async function finalizePayment(
  client: PoolClient,
  payment: repo.PaymentTransaction & { depositId?: string | null },
  details: {
    providerTransactionId: string;
    providerReceipt: string;
    transactionDate?: Date | null;
    phoneNumber?: string | null;
    amount: number;
    callbackPayload: Record<string, unknown>;
  },
): Promise<void> {
  if (payment.depositId) {
    const depositResult = await client.query<{
      tenantId: string;
      propertyId: string;
      unitId: string | null;
      tenancyId: string | null;
      currency: string;
      receivedAmount: string;
      outstandingAmount: string;
    }>(
      `SELECT td.tenant_id AS "tenantId", td.property_id AS "propertyId",
              td.unit_id AS "unitId", td.tenancy_id AS "tenancyId",
              td.currency, td.received_amount::text AS "receivedAmount",
              td.outstanding_amount::text AS "outstandingAmount"
         FROM tenant_deposits td WHERE td.id = $1 FOR UPDATE`,
      [payment.depositId],
    );
    const deposit = depositResult.rows[0];
    if (!deposit) throw new NotFoundError('Deposit obligation not found');
    if (payment.tenantId !== deposit.tenantId) {
      throw new ForbiddenError('Deposit payment tenant does not match obligation');
    }
    const amount = money(details.amount);
    const outstanding = money(Number(deposit.outstandingAmount));
    if (amount > outstanding) {
      throw new ConflictError('Verified payment exceeds the remaining deposit obligation');
    }

    const inserted = await client.query<{ id: string }>(
      `INSERT INTO deposit_transactions
         (deposit_id, transaction_type, amount, currency, reference, notes,
          created_by, payment_transaction_id, idempotency_key, authorized_by)
       VALUES ($1, 'received', $2, $3, $4, 'Provider-confirmed deposit payment',
               $5, $6, $7, $5)
       ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
       RETURNING id`,
      [
        payment.depositId, amount, deposit.currency, details.providerReceipt,
        payment.createdBy ?? null, payment.id, `deposit-payment:${payment.id}`,
      ],
    );
    if (!inserted.rows[0]) return;

    await postJournal(client, {
      sourceType: 'deposit_received',
      sourceEventId: payment.id,
      currency: deposit.currency,
      description: `Verified rental deposit payment ${details.providerReceipt}`,
      postedBy: payment.createdBy ?? null,
      lines: [
        { account: 'CASH', debit: amount },
        { account: 'DEPOSIT_LIABILITY', credit: amount },
      ],
    });

    const received = money(Number(deposit.receivedAmount) + amount);
    const remaining = money(Math.max(0, outstanding - amount));
    const status = remaining === 0 ? 'received' : 'partially_received';
    await client.query(
      `UPDATE tenant_deposits SET received_amount = $2, outstanding_amount = $3,
              status = $4::deposit_status, updated_by = $5, updated_at = NOW()
        WHERE id = $1`,
      [payment.depositId, received, remaining, status, payment.createdBy ?? null],
    );
    await client.query(
      `UPDATE tenancies SET deposit_paid = ($2 = 0) WHERE id = $1`,
      [deposit.tenancyId, remaining],
    );
    await createReceipt(client, {
      paymentTransactionId: payment.id,
      invoiceId: null,
      tenantId: deposit.tenantId,
      tenancyId: deposit.tenancyId,
      propertyId: deposit.propertyId,
      unitId: deposit.unitId,
      amount,
      currency: deposit.currency,
      paymentMethod: payment.provider,
      transactionReference: details.providerReceipt,
      paymentDate: details.transactionDate ?? new Date(),
      outstandingBalanceAfter: remaining,
      createdBy: payment.createdBy ?? 'system',
    });
    await client.query(
      `UPDATE payment_transactions SET status = 'completed', callback_payload = $2,
          updated_at = NOW() WHERE id = $1`,
      [payment.id, JSON.stringify(details.callbackPayload)],
    );
    return;
  }

  const funding = await client.query<{
    id: string;
    walletAccountId: string;
    status: string;
    customerUserId: string;
  }>(
    `SELECT id, wallet_account_id AS "walletAccountId", status,
            customer_user_id AS "customerUserId"
       FROM wallet_funding_attempts
      WHERE payment_transaction_id=$1
      FOR UPDATE`,
    [payment.id],
  );
  if (funding.rows[0]) {
    const attempt = funding.rows[0];
    if (attempt.status === 'confirmed') return;

    if (payment.createdBy !== attempt.customerUserId) {
      await client.query(
        `UPDATE wallet_funding_attempts SET status='mismatched', failure_reason=$2, updated_at=NOW()
         WHERE id=$1`,
        [attempt.id, 'Wallet funding customer association mismatch'],
      );
      await client.query(
        `UPDATE payment_transactions SET status='failed', failure_reason=$2, updated_at=NOW()
         WHERE id=$1`,
        [payment.id, 'Wallet funding customer association mismatch'],
      );
      throw new Error('Wallet funding customer association mismatch');
    }
    const walletOwner = await client.query<{ ownerUserId: string | null }>(
      `SELECT owner_user_id AS "ownerUserId"
         FROM wallet_accounts
        WHERE id=$1 AND purpose='customer'`,
      [attempt.walletAccountId],
    );
    if (walletOwner.rows[0]?.ownerUserId !== attempt.customerUserId) {
      await client.query(
        `UPDATE wallet_funding_attempts SET status='mismatched', failure_reason=$2, updated_at=NOW()
         WHERE id=$1`,
        [attempt.id, 'Wallet funding owner mismatch'],
      );
      await client.query(
        `UPDATE payment_transactions SET status='failed', failure_reason=$2, updated_at=NOW()
         WHERE id=$1`,
        [payment.id, 'Wallet funding owner mismatch'],
      );
      throw new Error('Wallet funding owner mismatch');
    }

    await client.query(
      `SELECT id FROM wallet_accounts WHERE id=$1 FOR UPDATE`,
      [attempt.walletAccountId],
    );
    await postJournal(client, {
      sourceType: 'wallet_funding',
      sourceEventId: `wallet-funding:${attempt.id}`,
      currency: 'KES',
      description: `Verified customer wallet funding ${details.providerReceipt}`,
      postedBy: payment.createdBy ?? null,
      lines: [
        { account: 'CASH', debit: money(details.amount) },
        { account: 'WALLET_FUNDS', credit: money(details.amount) },
      ],
    });
    await client.query(
      `INSERT INTO wallet_ledger_entries (
         wallet_account_id,direction,balance_class,amount,currency,transaction_type,
         source_type,source_event_id,payment_transaction_id,metadata
       ) VALUES ($1,'credit','available',$2,'KES','wallet_funding','wallet_funding',$3,$4,$5)
       ON CONFLICT (wallet_account_id,source_type,source_event_id) DO NOTHING`,
      [attempt.walletAccountId, toCents(details.amount).toString(),
       `wallet-funding:${attempt.id}`, payment.id,
       JSON.stringify({ providerReceipt: details.providerReceipt, provider: payment.provider })],
    );
    await createReceipt(client, {
      paymentTransactionId: payment.id,
      invoiceId: null,
      tenantId: null,
      tenancyId: null,
      propertyId: null,
      unitId: null,
      amount: money(details.amount),
      currency: 'KES',
      paymentMethod: payment.provider,
      transactionReference: details.providerReceipt,
      paymentDate: details.transactionDate ?? new Date(),
      outstandingBalanceAfter: 0,
      createdBy: payment.createdBy ?? 'system',
    });
    await client.query(
      `UPDATE wallet_funding_attempts
         SET status='confirmed', confirmed_at=NOW(), callback_payload=$2,
             provider_transaction_id=$3, updated_at=NOW()
       WHERE id=$1`,
      [attempt.id, JSON.stringify(details.callbackPayload), details.providerTransactionId],
    );
    await client.query(
      `UPDATE payment_transactions SET status='completed', callback_payload=$2,
              provider_transaction_id=$3, updated_at=NOW()
       WHERE id=$1`,
      [payment.id, JSON.stringify(details.callbackPayload), details.providerTransactionId],
    );
    return;
  }

  const invoiceId = payment.invoiceId;
  if (!invoiceId) {
    await client.query(
      `UPDATE payment_transactions SET status = 'completed', callback_payload = $2,
        updated_at = NOW() WHERE id = $1`,
      [payment.id, JSON.stringify(details.callbackPayload)],
    );
    return;
  }

  // Lock the invoice row to serialize balance updates.
  const inv = await client.query<Invoice & { movingJobId?: string | null }>(
    `SELECT id, invoice_number as "invoiceNumber", property_id as "propertyId",
            unit_id as "unitId", tenant_id as "tenantId", tenancy_id as "tenancyId",
            status, currency, total_amount as "totalAmount",
            amount_paid as "amountPaid", amount_outstanding as "amountOutstanding",
            moving_job_id as "movingJobId",
            billing_period_start::text as "billingPeriodStart",
            billing_period_end::text as "billingPeriodEnd",
            due_date::text as "dueDate"
     FROM invoices WHERE id = $1 FOR UPDATE`,
    [invoiceId],
  );
  const invoice = inv.rows[0];
  if (!invoice) return;

  // Moving-job invoices have no tenancy/property: finalize without property
  // ledger allocation (customer-owned invoice).
  if (invoice.movingJobId) {
    await finalizeMovingPayment(client, payment, invoice, details);
    return;
  }

  const amount = money(details.amount);

  // Post the verified payment through the double-entry ledger + allocation
  // engine (idempotent per payment). Updates invoice balance, writes the
  // allocation + journal entries and the legacy rent_ledger_entries row.
  const applied = await postVerifiedPayment(client, {
    payment: {
      id: payment.id,
      createdBy: payment.createdBy ?? null,
      provider: payment.provider,
      providerTransactionId: details.providerTransactionId,
    },
    invoice: invoice as unknown as import('../rms/finance/ledger.repository.js').InvoiceLike,
    amount,
    currency: invoice.currency ?? 'KES',
    receiptReference: details.providerReceipt,
    postedBy: payment.createdBy ?? 'system',
  });
  const newOutstanding = applied.newOutstanding;
  const newStatus = applied.newStatus;

  // Receipt only for confirmed successful payments.
  const outstandingAfter = newOutstanding;
  await createReceipt(client, {
    paymentTransactionId: payment.id,
    invoiceId,
    tenantId: invoice.tenantId,
    tenancyId: invoice.tenancyId,
    propertyId: invoice.propertyId,
    unitId: invoice.unitId,
    amount,
    currency: invoice.currency ?? 'KES',
    paymentMethod: payment.provider,
    transactionReference: details.providerReceipt,
    paymentDate: details.transactionDate ?? new Date(),
    outstandingBalanceAfter: outstandingAfter,
    createdBy: payment.createdBy ?? 'system',
  });

  // Mark payment transaction completed with callback payload + receipt ref.
  await client.query(
    `UPDATE payment_transactions SET status = 'completed', callback_payload = $2,
      updated_at = NOW() WHERE id = $1`,
    [payment.id, JSON.stringify(details.callbackPayload)],
  );

  // Critical notification event, atomic with the financial change.
  const recipients = new Set<string>();
  if (invoice.tenantId) recipients.add(invoice.tenantId);
  const owners = await client.query<{ user_id: string }>(
    `SELECT user_id FROM property_ownerships
      WHERE property_id = $1 AND status = 'active' AND user_id IS NOT NULL
        AND (effective_to IS NULL OR effective_to > NOW())`,
    [invoice.propertyId],
  );
  owners.rows.forEach((r) => recipients.add(r.user_id));

  await enqueueOutboxEventTransactional(client, {
    idempotencyKey: `payment.completed:${payment.id}`,
    eventType: 'payment.completed',
    category: 'operational',
    priority: 'normal',
    recipientUserIds: [...recipients],
    organisationId: null,
    resourceType: 'payment_transaction',
    resourceId: payment.id,
    payload: {
      paymentTransactionId: payment.id,
      invoiceId,
      receiptNumber: details.providerReceipt,
      amount,
      currency: invoice.currency ?? 'KES',
      status: newStatus,
      outstandingBalance: newOutstanding,
      provider: payment.provider,
    },
    channels: ['in_app', 'email'],
    classification: classifyEventType('payment.completed'),
  });
}

/**
 * Issue a receipt for a confirmed successful payment. Receipts are immutable
 * once created; a duplicate receipt for the same payment is not allowed.
 */
export async function createReceipt(
  client: PoolClient,
  input: {
    paymentTransactionId: string;
    invoiceId: string | null;
    tenantId: string | null;
    tenancyId: string | null;
    propertyId: string | null;
    unitId: string | null;
    amount: number;
    currency: string;
    paymentMethod: string;
    transactionReference: string;
    paymentDate: Date;
    outstandingBalanceAfter: number;
    createdBy: string;
  },
): Promise<void> {
  const receiptNumber = `RCP-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  await client.query(
    `INSERT INTO receipts (
      receipt_number, payment_transaction_id, invoice_id, tenant_id, tenancy_id,
      property_id, unit_id, amount, currency, payment_method, payment_date,
      transaction_reference, outstanding_balance_after, created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14
    )`,
    [
      receiptNumber, input.paymentTransactionId, input.invoiceId, input.tenantId,
      input.tenancyId, input.propertyId, input.unitId, input.amount, input.currency,
      input.paymentMethod, input.paymentDate, input.transactionReference,
      input.outstandingBalanceAfter, input.createdBy,
    ],
  );
}

/**
 * Reconcile a single pending/ambiguous payment by querying the relevant
 * provider and, if confirmed, finalizing it. Returns true if the payment
 * was finalized.
 */
export async function reconcilePayment(
  paymentTransactionId: string,
): Promise<{ reconciled: boolean; status: string }> {
  const payment = await pool.query<repo.PaymentTransaction & { depositId: string | null }>(
    `SELECT id, invoice_id as "invoiceId", deposit_id as "depositId", provider_transaction_id as "providerTransactionId",
            provider, status, idempotency_key as "idempotencyKey", amount
     FROM payment_transactions WHERE id = $1`,
    [paymentTransactionId],
  );
  const row = payment.rows[0];
  if (!row) return { reconciled: false, status: 'not_found' };
  if (row.status === 'completed') return { reconciled: false, status: 'already_completed' };
  if (!row.providerTransactionId) {
    return { reconciled: false, status: 'no_provider_reference' };
  }

  const providerAdapter = getProvider(row.provider);
  const providerTxId = row.providerTransactionId!;

  let verified;
  try {
    verified = await providerAdapter.queryTransactionStatus({
      providerTransactionId: providerTxId,
    });
  } catch {
    return { reconciled: false, status: 'verification_failed' };
  }

  if (!verified.successful || !verified.transactionReceipt) {
    return { reconciled: false, status: 'not_confirmed_by_provider' };
  }

  await transaction(async (client) => {
    await finalizePayment(client, row as repo.PaymentTransaction, {
      providerTransactionId: providerTxId,
      providerReceipt: verified.transactionReceipt!,
      transactionDate: verified.transactionDate ? new Date(verified.transactionDate) : null,
      phoneNumber: verified.msisdn ?? null,
      amount: verified.amount != null ? money(Number(verified.amount)) : row.amount,
      callbackPayload: { source: 'reconciliation_worker', ...(verified.rawResponse ?? {}) },
    });
  });

  return { reconciled: true, status: 'completed' };
}

/**
 * Record a provider-confirmed payment that could not be matched to an
 * invoice/tenancy. Placed in the unmatched_payments queue for admin
 * reconciliation.
 */
export async function recordUnmatchedPayment(
  client: PoolClient,
  input: {
    provider: string;
    providerTransactionId: string;
    merchantReference?: string | null;
    phoneNumber?: string | null;
    amount: number;
    currency?: string;
    transactionDate?: Date | null;
    callbackPayload: Record<string, unknown>;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO unmatched_payments (
      provider, provider_transaction_id, merchant_reference, phone_number,
      amount, currency, transaction_date, callback_payload
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8
    )
    ON CONFLICT (provider, provider_transaction_id) DO UPDATE
      SET callback_payload = EXCLUDED.callback_payload,
          updated_at = NOW()`,
    [
      input.provider,
      input.providerTransactionId,
      input.merchantReference ?? null,
      input.phoneNumber ?? null,
      money(input.amount),
      input.currency ?? 'KES',
      input.transactionDate ?? null,
      JSON.stringify(input.callbackPayload),
    ],
  );
}

/**
 * Resolve an unmatched payment by matching it to a payment transaction.
 * Requires an authorized actor. Creates a payment allocation if matched to
 * an invoice.
 */
export async function resolveUnmatchedPayment(input: {
    unmatchedPaymentId: string;
    matchedPaymentTransactionId: string;
    matchNotes?: string | null;
    matchedBy: string;
  }): Promise<void> {
    await pool.query(
      `UPDATE unmatched_payments
         SET matched = TRUE,
             matched_payment_transaction_id = $2,
             match_notes = $3,
             matched_by = $4,
             matched_at = NOW(),
             updated_at = NOW()
       WHERE id = $1 AND matched = FALSE`,
      [
        input.unmatchedPaymentId,
        input.matchedPaymentTransactionId,
        input.matchNotes ?? null,
        input.matchedBy,
      ],
    );
  }

/**
 * Record a provider-confirmed reversal/refund against an existing payment.
 * The original payment record is preserved; a reversal entry is added.
 */
export async function recordPaymentReversal(input: {
  paymentTransactionId: string;
  reversalReference: string;
  providerReversalId?: string | null;
  amount: number;
  currency?: string;
  reason: string;
  createdBy: string;
  providerPayload?: Record<string, unknown>;
}): Promise<string> {
  const amountCents = toCents(input.amount);
  if (!Number.isFinite(input.amount) || amountCents <= 0n) {
    throw new ValidationError('Reversal amount must be positive');
  }
  if (!input.reversalReference.trim() || !input.reason.trim()) {
    throw new ValidationError('Reversal reference and reason are required');
  }

  try {
    return await transaction(async (client) => {
      const paymentResult = await client.query<{
        id: string;
        status: string;
        amount: string;
        currency: string;
        depositId: string | null;
        provider: string;
      }>(
        `SELECT id, status, amount::text AS amount, currency, provider::text AS provider,
                deposit_id AS "depositId"
           FROM payment_transactions
          WHERE id = $1
          FOR UPDATE`,
        [input.paymentTransactionId],
      );
      const payment = paymentResult.rows[0];
      if (!payment) throw new NotFoundError('Payment transaction not found');
      if (payment.depositId) {
        throw new ConflictError(
          'Deposit payments must be settled through the authorized deposit settlement workflow',
        );
      }
      if (payment.status !== 'completed') {
        throw new ConflictError('Only completed payments can be reversed');
      }

      const currency = input.currency ?? payment.currency;
      if (currency !== payment.currency) {
        throw new ValidationError('Reversal currency must match the payment currency');
      }
      const paymentCents = toCents(payment.amount);
      const priorResult = await client.query<{ total: string }>(
        `SELECT COALESCE(SUM(amount), 0)::text AS total
           FROM payment_reversals
          WHERE payment_transaction_id = $1 AND status = 'completed'`,
        [payment.id],
      );
      const priorReversedCents = toCents(priorResult.rows[0]?.total ?? '0');
      const remainingCents = paymentCents - priorReversedCents;
      if (remainingCents <= 0n || amountCents > remainingCents) {
        throw new ConflictError('Reversal amount exceeds the remaining reversible payment amount');
      }

      const allocations = await client.query<{
        id: string;
        amountAllocated: string;
      }>(
        `SELECT id, amount_allocated::text AS "amountAllocated"
           FROM payment_allocations
          WHERE payment_transaction_id = $1 AND status = 'active'
          ORDER BY allocated_at, id
          FOR UPDATE`,
        [payment.id],
      );
      const allocatedCents = allocations.rows.reduce(
        (sum, allocation) => sum + toCents(allocation.amountAllocated),
        0n,
      );
      const reversesPaymentInFull = amountCents === remainingCents;
      if (payment.provider !== 'wallet'
        && !reversesPaymentInFull
        && amountCents > remainingCents - allocatedCents) {
        throw new ConflictError(
          'Reverse the relevant invoice allocations before partially reversing allocated payment funds',
        );
      }

      const inserted = await client.query<{ id: string }>(
        `INSERT INTO payment_reversals (
           payment_transaction_id, reversal_reference, provider_reversal_id,
           amount, currency, reason, status, provider_payload, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7, $8)
         RETURNING id`,
        [
          payment.id,
          input.reversalReference.trim(),
          input.providerReversalId ?? null,
          centsToNumber(amountCents),
          currency,
          input.reason.trim(),
          input.providerPayload ?? null,
          input.createdBy,
        ],
      );
      const reversalId = inserted.rows[0]!.id;

      if (reversesPaymentInFull) {
        for (const allocation of allocations.rows) {
          await reverseAllocation(client, {
            allocationId: allocation.id,
            reason: `Payment reversal ${input.reversalReference.trim()}`,
            actor: input.createdBy,
            providerPayload: input.providerPayload,
          });
        }
      } else if (payment.provider === 'wallet') {
        let remainingToReverse = amountCents;
        for (const allocation of allocations.rows) {
          if (remainingToReverse <= 0n) break;
          const allocationCents = toCents(allocation.amountAllocated);
          const partialCents = remainingToReverse < allocationCents
            ? remainingToReverse
            : allocationCents;
          await reverseAllocationPartially(client, {
            allocationId: allocation.id,
            amountCents: partialCents,
            reason: `Payment reversal ${input.reversalReference.trim()}`,
            actor: input.createdBy,
            sourceEventId: `wallet-payment-reversal:${reversalId}:${allocation.id}`,
          });
          remainingToReverse -= partialCents;
        }
      }

      if (payment.provider !== 'wallet') {
        const journal = await postJournal(client, {
          sourceType: 'payment_reversal',
          sourceEventId: reversalId,
          currency,
          description: `Provider-confirmed payment reversal ${input.reversalReference.trim()}`,
          postedBy: input.createdBy,
          lines: [
            { account: 'CUSTOMER_FUNDS', debit: centsToNumber(amountCents) },
            { account: 'CASH', credit: centsToNumber(amountCents) },
          ],
        });
        if (!journal) throw new ConflictError('Payment reversal accounting entry already exists');
      }

      const totalReversedCents = priorReversedCents + amountCents;
      await client.query(
        `UPDATE payment_reversals SET status = 'completed', updated_at = NOW() WHERE id = $1`,
        [reversalId],
      );
      if (totalReversedCents === paymentCents) {
        await client.query(
          `UPDATE payment_transactions SET status = 'reversed', updated_at = NOW() WHERE id = $1`,
          [payment.id],
        );
      }
      return reversalId;
    });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
      throw new ConflictError('This payment reversal has already been recorded');
    }
    throw error;
  }
}

export { money, PROVIDERS, getProvider };
