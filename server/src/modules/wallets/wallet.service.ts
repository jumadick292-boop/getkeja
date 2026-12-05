import { pool } from '../../db/pool.js';
import { transaction } from '../../db/tx.js';
import { ForbiddenError, ConflictError, NotFoundError, ValidationError } from '../../shared/errors.js';
import * as repo from './wallet.repository.js';
import * as authz from '../auth/authorization.service.js';
import { getProvider, createReceipt } from '../payments/payment.service.js';
import { toCents, centsToNumber } from '../rms/billing/billing.calculations.js';
import * as ledger from '../rms/finance/ledger.repository.js';

export interface WalletSummary {
  account: repo.WalletAccount;
  currency: 'KES';
  pendingMinor: string;
  availableMinor: string;
}

async function summary(accountId: string): Promise<WalletSummary> {
  const account = await repo.findAccountById(accountId);
  if (!account) throw new NotFoundError('Wallet account');
  const balance = await repo.balance(accountId);
  return {
    account,
    currency: 'KES',
    pendingMinor: balance.pendingMinor.toString(),
    availableMinor: balance.availableMinor.toString(),
  };
}

export async function customerWallet(userId: string): Promise<WalletSummary> {
  const account = await transaction((client) => repo.findOrCreateAccount(client, {
    ownerType: 'user',
    ownerUserId: userId,
    ownerOrganisationId: null,
    purpose: 'customer',
    propertyId: null,
  }));
  return summary(account.id);
}

export async function customerTransactions(userId: string, limit: number, offset: number) {
  const account = await customerWallet(userId);
  return repo.entries(account.account.id, limit, offset);
}

export async function providerWallet(userId: string): Promise<WalletSummary> {
  const profiles = await pool.query<{ ownerOrganisationId: string | null }>(
    `SELECT DISTINCT organisation_id AS "ownerOrganisationId"
       FROM specialized_profiles
      WHERE user_id=$1
        AND verification_status='approved'
        AND profile_category::text LIKE '%provider%'
        AND profile_category::text NOT IN ('house_seeker','tenant','landlord','real_estate_agent','agency','property_manager','caretaker')`,
    [userId],
  );
  if (profiles.rows.length === 0) throw new ForbiddenError('No authoritative approved provider profile');

  const ownerIds = [...new Set(profiles.rows.map((row) => row.ownerOrganisationId))];
  if (ownerIds.length !== 1) {
    throw new ConflictError('Provider ownership is ambiguous');
  }

  const organisationId = ownerIds[0];
  if (organisationId) {
    const membership = await pool.query<{ role: string }>(
      `SELECT role FROM organisation_members
        WHERE organisation_id=$1 AND user_id=$2 AND status='active'
          AND role IN ('owner','admin')
        LIMIT 1`,
      [organisationId, userId],
    );
    if (!membership.rows[0]) throw new ForbiddenError('Organisation membership required');
    if (!(await authz.hasPermissionInOrganization(userId, organisationId, 'wallet.organisation.view'))) {
      throw new ForbiddenError('Organisation wallet financial permission required');
    }
  } else if (!(await authz.hasPermission(userId, 'wallet.provider.view'))) {
    throw new ForbiddenError('Provider wallet permission required');
  }

  const account = await transaction((client) => repo.findOrCreateAccount(client, organisationId
    ? {
        ownerType: 'organisation',
        ownerUserId: null,
        ownerOrganisationId: organisationId,
        purpose: 'provider',
        propertyId: null,
      }
    : {
        ownerType: 'user',
        ownerUserId: userId,
        ownerOrganisationId: null,
        purpose: 'provider',
        propertyId: null,
      }));
  return summary(account.id);
}

export async function providerTransactions(userId: string, limit: number, offset: number) {
  const account = await providerWallet(userId);
  return repo.entries(account.account.id, limit, offset);
}

export async function propertyOwnerWallet(userId: string, propertyId: string): Promise<WalletSummary> {
  const ownership = await pool.query<{
    ownerType: string;
    ownerUserId: string | null;
    ownerOrganisationId: string | null;
  }>(
    `SELECT owner_type::text AS "ownerType", user_id AS "ownerUserId",
            organisation_id AS "ownerOrganisationId"
       FROM property_ownerships
      WHERE property_id=$1
        AND status='active'
        AND effective_to IS NULL
        AND effective_from <= NOW()`,
    [propertyId],
  );
  if (ownership.rows.length === 0) throw new NotFoundError('Active property ownership');
  if (ownership.rows.some((row) => row.ownerType === 'joint')) {
    throw new ConflictError('Joint-owner financial distribution is unsupported');
  }
  const distinctOwners = new Set(
    ownership.rows.map((row) => row.ownerType === 'individual'
      ? `user:${row.ownerUserId}`
      : `organisation:${row.ownerOrganisationId}`),
  );
  if (distinctOwners.size !== 1) {
    throw new ConflictError('Property financial owner is ambiguous');
  }

  const owner = ownership.rows[0]!;
  if (owner.ownerType === 'individual') {
    if (!owner.ownerUserId || owner.ownerUserId !== userId) {
      throw new ForbiddenError('Caller is not the individual property owner');
    }
    if (!(await authz.hasPermission(userId, 'wallet.property.view'))) {
      throw new ForbiddenError('Property wallet permission required');
    }
  } else {
    if (!owner.ownerOrganisationId) throw new ConflictError('Organisation property owner is invalid');
    const membership = await pool.query<{ role: string }>(
      `SELECT role FROM organisation_members
        WHERE organisation_id=$1 AND user_id=$2 AND status='active'
          AND role IN ('owner','admin')
        LIMIT 1`,
      [owner.ownerOrganisationId, userId],
    );
    if (!membership.rows[0]) throw new ForbiddenError('Caller is not authorised for the owning organisation');
    if (!(await authz.hasPermissionInOrganization(userId, owner.ownerOrganisationId, 'wallet.organisation.view'))) {
      throw new ForbiddenError('Organisation wallet financial permission required');
    }
  }

  const account = await transaction((client) => repo.findOrCreateAccount(client, owner.ownerType === 'individual'
    ? {
        ownerType: 'user',
        ownerUserId: owner.ownerUserId!,
        ownerOrganisationId: null,
        purpose: 'property_owner',
        propertyId,
      }
    : {
        ownerType: 'organisation',
        ownerUserId: null,
        ownerOrganisationId: owner.ownerOrganisationId!,
        purpose: 'property_owner',
        propertyId,
      }));
  return summary(account.id);
}

export async function propertyOwnerTransactions(userId: string, propertyId: string, limit: number, offset: number) {
  const account = await propertyOwnerWallet(userId, propertyId);
  return repo.entries(account.account.id, limit, offset);
}

export async function adminAccounts(limit: number, offset: number) {
  const r = await pool.query(
    `SELECT id, owner_type AS "ownerType", owner_user_id AS "ownerUserId",
            owner_organisation_id AS "ownerOrganisationId", purpose,
            property_id AS "propertyId", currency, status, created_at AS "createdAt"
       FROM wallet_accounts
      ORDER BY created_at DESC
      LIMIT $1 OFFSET $2`,
    [limit, offset],
  );
  return r.rows;
}

export async function adminAccountDetail(walletAccountId: string) {
  const account = await summary(walletAccountId);
  return account;
}
export async function adminAccountTransactions(walletAccountId: string, limit: number, offset: number) {
  await summary(walletAccountId);
  return repo.entries(walletAccountId, limit, offset);
}

export async function initiateCustomerFunding(
  userId: string,
  input: { amount: number; provider: 'mpesa' | 'pesapal'; phoneNumber?: string; idempotencyKey: string },
) {
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error('Funding amount must be positive');
  if (input.provider !== 'mpesa' && input.provider !== 'pesapal') {
    throw new ConflictError('Only M-Pesa STK and Pesapal funding are enabled');
  }
  const amountCents = toCents(input.amount);
  if (amountCents <= 0n) throw new Error('Funding amount must be positive');
  let phoneNumber = input.phoneNumber?.trim();
  if (input.provider === 'mpesa') {
    if (!phoneNumber) throw new ValidationError('M-Pesa STK requires a Kenyan phone number');
    const compact = phoneNumber.replace(/[\s-]/g, '');
    if (/^0(?:7\d{8}|1\d{8})$/.test(compact)) {
      phoneNumber = `254${compact.slice(1)}`;
    } else if (/^\+254(?:7\d{8}|1\d{8})$/.test(compact)) {
      phoneNumber = compact.slice(1);
    } else if (!/^254(?:7\d{8}|1\d{8})$/.test(compact)) {
      throw new ValidationError('Invalid Kenyan M-Pesa phone number');
    }
  }
  const key = `wallet-funding:${userId}:${input.idempotencyKey}`;

  return transaction(async (client) => {
    const existing = await client.query<{
      id: string;
      status: string;
      amount: string;
      provider: string;
      currency: string;
      customerUserId: string;
      paymentTransactionId: string | null;
      providerTransactionId: string | null;
      merchantRequestId: string | null;
      checkoutUrl: string | null;
    }>(
      `SELECT id,status,amount::text AS amount,provider::text AS provider,currency,
              customer_user_id AS "customerUserId",
              payment_transaction_id AS "paymentTransactionId",
              provider_transaction_id AS "providerTransactionId",
              merchant_request_id AS "merchantRequestId",checkout_url AS "checkoutUrl"
         FROM wallet_funding_attempts
        WHERE idempotency_key=$1
        FOR SHARE`,
      [key],
    );
    if (existing.rows[0]) {
      const stored = existing.rows[0];
      if (toCents(stored.amount) !== amountCents
        || stored.currency !== 'KES'
        || stored.provider !== input.provider
        || stored.customerUserId !== userId) {
        throw new ConflictError('Idempotency key reuse conflicts with original funding attempt');
      }
      return {
        fundingAttemptId: stored.id,
        status: stored.status,
        paymentTransactionId: stored.paymentTransactionId,
        providerTransactionId: stored.providerTransactionId,
        merchantRequestId: stored.merchantRequestId,
        checkoutUrl: stored.checkoutUrl,
        amount: centsToNumber(toCents(stored.amount)),
        provider: stored.provider,
      };
    }

    const wallet = await repo.findOrCreateAccount(client, {
      ownerType: 'user',
      ownerUserId: userId,
      ownerOrganisationId: null,
      purpose: 'customer',
      propertyId: null,
    });
    await client.query(`SELECT id FROM wallet_accounts WHERE id=$1 FOR UPDATE`, [wallet.id]);

    const payment = await client.query<{ id: string }>(
      `INSERT INTO payment_transactions (
         transaction_reference, invoice_id, tenant_id, property_id, amount,currency,
         provider,provider_transaction_id,status,payment_date,callback_payload,
         idempotency_key,created_by
       ) VALUES ($1,NULL,NULL,NULL,$2,'KES',$3,NULL,'pending',NOW(),NULL,$4,$5)
       RETURNING id`,
      [`WLF-${Date.now()}`, centsToNumber(amountCents), input.provider,
       `wallet-payment:${key}`, userId],
    );
    const paymentId = payment.rows[0]!.id;

    const attempt = await client.query<{
      id: string;
    }>(
      `INSERT INTO wallet_funding_attempts (
         wallet_account_id,customer_user_id,amount,currency,provider,status,
         payment_transaction_id,idempotency_key,phone_number
       ) VALUES ($1,$2,$3,'KES',$4,'pending',$5,$6,$7)
       RETURNING id`,
      [wallet.id, userId, centsToNumber(amountCents), input.provider,
      paymentId, key, phoneNumber ?? null],
    );
    const attemptId = attempt.rows[0]!.id;

    const providerAdapter = getProvider(input.provider);
    let providerResult;
    try {
      providerResult = await providerAdapter.initiatePayment({
        amount: centsToNumber(amountCents),
        phoneNumber,
        invoiceReference: `WALLET-${attemptId}`,
        merchantReference: `WALLET-${attemptId}`,
      });
    } catch (error) {
      await client.query(
        `UPDATE wallet_funding_attempts SET status='failed',failure_reason=$2,updated_at=NOW() WHERE id=$1`,
        [attemptId, (error as Error).message],
      );
      await client.query(
        `UPDATE payment_transactions SET status='failed',failure_reason=$2,updated_at=NOW() WHERE id=$1`,
        [paymentId, (error as Error).message],
      );
      throw error;
    }

    await client.query(
      `UPDATE payment_transactions
         SET provider_transaction_id=$2,status='processing',updated_at=NOW()
       WHERE id=$1`,
      [paymentId, providerResult.providerTransactionId ?? null],
    );
    await client.query(
      `UPDATE wallet_funding_attempts
         SET status='processing',provider_transaction_id=$2,merchant_request_id=$3,
             checkout_url=$4,updated_at=NOW()
       WHERE id=$1`,
      [attemptId, providerResult.providerTransactionId ?? null,
       providerResult.merchantRequestId ?? null, providerResult.checkoutUrl ?? null],
    );
    return {
      fundingAttemptId: attemptId,
      status: 'processing',
      paymentTransactionId: paymentId,
      providerTransactionId: providerResult.providerTransactionId ?? null,
      merchantRequestId: providerResult.merchantRequestId ?? null,
      checkoutUrl: providerResult.checkoutUrl ?? null,
      amount: centsToNumber(amountCents),
      provider: input.provider,
    };
  });
}

export async function customerFundingStatus(userId: string, fundingAttemptId: string) {
  const r = await pool.query(
    `SELECT id AS "fundingAttemptId",status,amount,currency,provider,
            payment_transaction_id AS "paymentTransactionId",
            provider_transaction_id AS "providerTransactionId",
            merchant_request_id AS "merchantRequestId",checkout_url AS "checkoutUrl",
            confirmed_at AS "confirmedAt",failure_reason AS "failureReason",
            created_at AS "createdAt",updated_at AS "updatedAt"
       FROM wallet_funding_attempts
      WHERE id=$1 AND customer_user_id=$2`,
    [fundingAttemptId, userId],
  );
  if (!r.rows[0]) throw new NotFoundError('Funding attempt');
  return r.rows[0];
}

export async function eligibleCustomerInvoices(userId: string) {
  const r = await pool.query(
    `SELECT i.id,i.invoice_number AS "invoiceNumber",i.status,i.currency,
            i.total_amount AS "totalAmount",i.amount_paid AS "amountPaid",
            i.amount_outstanding AS "amountOutstanding",i.due_date AS "dueDate",
            i.service_request_id AS "serviceRequestId",
            i.customer_user_id AS "customerUserId"
       FROM invoices i
       LEFT JOIN tenants t ON t.id=i.tenant_id
      WHERE i.currency='KES'
        AND i.status IN ('issued','sent','partially_paid','overdue')
        AND (i.customer_user_id=$1 OR t.user_id=$1)
      ORDER BY i.due_date ASC,i.created_at DESC`,
    [userId],
  );
  return r.rows;
}

export async function payInvoiceWithWallet(
  userId: string,
  input: { invoiceId: string; amount: number; idempotencyKey: string },
) {
  const amountCents = toCents(input.amount);
  if (amountCents <= 0n) throw new Error('Payment amount must be positive');
  const key = `wallet-invoice:${userId}:${input.idempotencyKey}`;

  return transaction(async (client) => {
    const wallet = await repo.findOrCreateAccount(client, {
      ownerType: 'user',
      ownerUserId: userId,
      ownerOrganisationId: null,
      purpose: 'customer',
      propertyId: null,
    });
    await client.query(`SELECT id FROM wallet_accounts WHERE id=$1 FOR UPDATE`, [wallet.id]);

    const invoice = await client.query<{
      id: string;
      invoiceNumber: string;
      status: string;
      currency: string;
      totalAmount: string;
      amountPaid: string;
      amountOutstanding: string;
      customerUserId: string | null;
      tenantId: string | null;
      tenancyId: string | null;
      propertyId: string | null;
      unitId: string | null;
      billingPeriodStart: string;
      billingPeriodEnd: string;
      dueDate: string;
      movingJobId: string | null;
      marketplaceRequestId: string | null;
    }>(
      `SELECT i.id,i.invoice_number AS "invoiceNumber",i.status::text AS status,
              i.currency,i.total_amount::text AS "totalAmount",
              i.amount_paid::text AS "amountPaid",
              i.amount_outstanding::text AS "amountOutstanding",
              i.customer_user_id AS "customerUserId",i.tenant_id AS "tenantId",
              i.tenancy_id AS "tenancyId",i.property_id AS "propertyId",
              i.unit_id AS "unitId",i.billing_period_start::text AS "billingPeriodStart",
              i.billing_period_end::text AS "billingPeriodEnd",i.due_date::text AS "dueDate",
              i.moving_job_id AS "movingJobId",i.marketplace_request_id AS "marketplaceRequestId"
         FROM invoices i WHERE i.id=$1 FOR UPDATE`,
      [input.invoiceId],
    );
    const inv = invoice.rows[0];
    if (!inv) throw new NotFoundError('Invoice');

    let owns = inv.customerUserId === userId;
    if (!owns && inv.tenantId) {
      const tenant = await client.query<{ userId: string }>(
        `SELECT user_id AS "userId" FROM tenants WHERE id=$1`,
        [inv.tenantId],
      );
      owns = tenant.rows[0]?.userId === userId;
    }
    if (!owns) throw new ForbiddenError('You may not pay another customer invoice');
    if (inv.currency !== 'KES') throw new ValidationError('Only KES wallet payments are supported');

    const existingPayment = await client.query<{ id: string }>(
      `SELECT id FROM payment_transactions WHERE idempotency_key=$1`,
      [key],
    );
    if (existingPayment.rows[0]) {
      return { paymentTransactionId: existingPayment.rows[0].id, created: false };
    }
    if (!['issued','sent','partially_paid','overdue'].includes(inv.status)) {
      throw new ConflictError(`Invoice is ${inv.status} and cannot be paid`);
    }

    const balanceRows = await client.query<{ available: string }>(
      `SELECT COALESCE(SUM(
         CASE WHEN direction='credit' THEN amount
              WHEN direction='debit' THEN -amount
              ELSE 0 END),0)::text AS available
       FROM wallet_ledger_entries
       WHERE wallet_account_id=$1 AND balance_class='available'`,
      [wallet.id],
    );
    const availableCents = toCents(balanceRows.rows[0]?.available ?? '0');
    if (amountCents > availableCents) throw new ConflictError('Insufficient wallet balance');

    const allocatedCents = await ledger.allocatedCentsForInvoice(client, inv.id);
    const outstandingCents = toCents(inv.totalAmount) - allocatedCents;
    if (amountCents > outstandingCents) throw new ValidationError('Payment exceeds invoice outstanding');

    const payment = await client.query<{ id: string }>(
      `INSERT INTO payment_transactions (
         transaction_reference,invoice_id,tenant_id,property_id,amount,currency,
         provider,provider_transaction_id,status,payment_date,callback_payload,
         idempotency_key,created_by
       ) VALUES ($1,$2,$3,$4,$5,'KES','wallet',$6,'completed',NOW(),$7,$8,$9)
       RETURNING id`,
      [`WLP-${Date.now()}`, inv.id, inv.tenantId, inv.propertyId, centsToNumber(amountCents),
       `wallet:${userId}:${inv.id}:${input.idempotencyKey}`, '{}', key, userId],
    );
    const paymentId = payment.rows[0]!.id;

    await repo.postEntry(client, {
      walletAccountId: wallet.id,
      direction: 'debit',
      balanceClass: 'available',
      amountMinor: amountCents,
      transactionType: 'invoice_payment',
      sourceType: 'wallet_invoice_payment',
      sourceEventId: `wallet-invoice:${paymentId}`,
      paymentTransactionId: paymentId,
      invoiceId: inv.id,
      propertyId: inv.propertyId ?? undefined,
    });

    const allocation = await ledger.createAllocation(client, {
      paymentTransactionId: paymentId,
      invoiceId: inv.id,
      amountCents,
      currency: 'KES',
      actor: userId,
      idempotencyKey: `wallet-alloc:${paymentId}`,
      sourceEvent: `wallet-payment:${paymentId}`,
      notes: 'Paid from customer wallet',
    });
    await ledger.postJournal(client, {
      sourceType: 'allocation',
      sourceEventId: `wallet-payment:${paymentId}`,
      currency: 'KES',
      description: `Customer wallet payment to invoice ${inv.invoiceNumber}`,
      postedBy: userId,
      lines: [
        { account: 'WALLET_FUNDS', debit: centsToNumber(amountCents) },
        {
          account: ledger.walletInvoiceReceivableAccount(
            inv.movingJobId,
            inv.marketplaceRequestId,
          ),
          credit: centsToNumber(amountCents),
        },
      ],
    });

    const newPaidCents = allocatedCents + amountCents;
    const newOutstandingCents = toCents(inv.totalAmount) - newPaidCents;
    const newStatus = newOutstandingCents <= 0n ? 'paid' : 'partially_paid';
    await client.query(
      `UPDATE invoices SET amount_paid=$2,amount_outstanding=$3,status=$4::invoice_status,
              updated_by=$5,updated_at=NOW() WHERE id=$1`,
      [inv.id, centsToNumber(newPaidCents), centsToNumber(newOutstandingCents < 0n ? 0n : newOutstandingCents),
       newStatus, userId],
    );

    await createReceipt(client, {
      paymentTransactionId: paymentId,
      invoiceId: inv.id,
      tenantId: inv.tenantId,
      tenancyId: inv.tenancyId,
      propertyId: inv.propertyId,
      unitId: inv.unitId,
      amount: centsToNumber(amountCents),
      currency: 'KES',
      paymentMethod: 'wallet',
      transactionReference: `WLP-${paymentId}`,
      paymentDate: new Date(),
      outstandingBalanceAfter: centsToNumber(newOutstandingCents < 0n ? 0n : newOutstandingCents),
      createdBy: userId,
    });
    return {
      paymentTransactionId: paymentId,
      allocationId: allocation.allocation.id,
      created: true,
      amount: centsToNumber(amountCents),
      outstanding: centsToNumber(newOutstandingCents < 0n ? 0n : newOutstandingCents),
      status: newStatus,
    };
  });
}
