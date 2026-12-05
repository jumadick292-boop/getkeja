// Reconciliation + receipts service (Task 14.3).
//
// Reuses existing payment/ledger/allocation data. Imported provider rows are
// EVIDENCE only — this service never posts payments or declares success. It
// matches evidence to internal transactions, records auditable exceptions, and
// exposes authoritative receipts. Financial corrections use existing audited
// mechanisms (never edits to posted journals or verified transactions).
import type { PoolClient } from 'pg';
import { pool } from '../../../db/pool.js';
import { transaction } from '../../../db/tx.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../shared/errors.js';
import { hasFinancialAdminAccess, canAccessProperty } from '../../auth/authorization.service.js';
import { enqueueOutboxEventTransactional } from '../../auth/transactional-outbox.service.js';
import * as authRepository from '../../auth/auth.repository.js';
import { findTenantByUserId } from '../../tenant/tenant.repository.js';
import * as repo from './reconciliation.repository.js';

const MAX_DETECTION = 100;

async function assertFinanceAdmin(userId: string): Promise<void> {
  if (!(await hasFinancialAdminAccess(userId))) throw new ForbiddenError('Finance administrator permission required');
}

function toNumber(v: string | number | null | undefined): number {
  return v == null ? 0 : Number(v);
}

export interface ImportRow {
  providerTransactionId: string;
  providerOrderRef?: string | null;
  amount: number;
  currency: string;
  providerStatus?: string | null;
  providerTime?: string | null;
  payerReference?: string | null;
  raw?: Record<string, unknown>;
}

export async function importEvidence(
  userId: string,
  input: { provider: string; source: string; importReference: string | null; rows: ImportRow[] },
): Promise<{ batchId: string; inserted: number; duplicates: number; total: number }> {
  await assertFinanceAdmin(userId);
  if (!['mpesa', 'pesapal'].includes(input.provider)) throw new ValidationError('Unsupported provider');
  if (!input.rows.length) throw new ValidationError('No evidence rows provided');
  if (input.rows.length > 5000) throw new ValidationError('Import exceeds 5000 rows');

  return transaction(async (client) => {
    const batch = await repo.createBatch(client, {
      source: input.source, provider: input.provider, importReference: input.importReference, createdBy: userId,
    });
    const { inserted, duplicates } = await repo.upsertEvidence(
      client, batch.id, input.provider, input.rows.map((r) => ({
        providerTransactionId: r.providerTransactionId,
        providerOrderRef: r.providerOrderRef ?? null,
        amount: r.amount,
        currency: r.currency,
        providerStatus: r.providerStatus ?? null,
        providerTime: r.providerTime ?? null,
        payerReference: r.payerReference ?? null,
        raw: r.raw ?? {},
      })), input.importReference,
    );
    await repo.updateBatchCounts(client, batch.id, {
      total: inserted + duplicates, matched: 0, unmatched: inserted, exceptions: 0, status: 'pending',
    });
    return { batchId: batch.id, inserted, duplicates, total: inserted + duplicates };
  });
}

/**
 * Run reconciliation for a batch. Idempotent and batch-locked (concurrent runs
 * serialize; a completed batch is a no-op unless forced). Never mutates payment
 * verification status or posted journals.
 */
export async function runReconciliation(
  userId: string,
  batchId: string,
  opts?: { force?: boolean },
): Promise<{ batchId: string; matched: number; unmatched: number; exceptions: number; status: string }> {
  await assertFinanceAdmin(userId);

  return transaction(async (client) => {
    const batch = await repo.lockBatch(client, batchId);
    if (!batch) throw new NotFoundError('Reconciliation batch not found');
    if (batch.status === 'processing') throw new ValidationError('Batch is already processing');
    if (batch.status === 'completed' && !opts?.force) {
      return { batchId, matched: batch.matchedRecords, unmatched: batch.unmatchedRecords, exceptions: batch.exceptionRecords, status: 'completed' };
    }

    const evidence = await repo.listEvidenceForBatch(client, batchId);
    let matched = 0;
    let unmatched = 0;
    let exceptions = 0;

    for (const ev of evidence) {
      const evAmount = toNumber(ev.amount);
      // 1) Exact provider reference.
      let payment = await repo.findPaymentByProviderRef(client, ev.provider, ev.providerTransactionId);
      let method = 'provider_reference';
      let confidence = 'exact';

      // 2) Order / merchant reference.
      if (!payment && ev.providerOrderRef) {
        payment = await repo.findPaymentByOrderRef(client, ev.provider, ev.providerOrderRef);
        if (payment) { method = 'order_reference'; confidence = 'high'; }
      }

      // 3) Amount + currency + provider context (only if exactly one candidate).
      if (!payment) {
        const candidates = await repo.findContextCandidates(client, ev.provider, evAmount, ev.currency);
        if (candidates.length === 1) {
          payment = candidates[0]!;
          method = 'amount_context';
          confidence = 'review';
        }
      }

      if (payment) {
        // Amount / currency discrepancy → exception, do not match.
        if (toNumber(payment.amount) !== evAmount || payment.currency !== ev.currency) {
          await repo.createException(client, {
            batchId, type: payment.currency !== ev.currency ? 'currency_mismatch' : 'amount_mismatch',
            severity: 'high', provider: ev.provider, providerTransactionId: ev.providerTransactionId,
            paymentTransactionId: payment.id, expectedAmount: evAmount, observedAmount: toNumber(payment.amount),
            currency: ev.currency, reason: 'Provider evidence amount/currency differs from internal transaction',
            evidence: { internalAmount: payment.amount, internalCurrency: payment.currency, providerAmount: evAmount, providerCurrency: ev.currency },
          });
          exceptions += 1;
          continue;
        }
        const created = await repo.createMatch(client, {
          batchId, providerTransactionId: ev.id, paymentTransactionId: payment.id,
          matchMethod: method, confidence, amountCompared: evAmount, currency: ev.currency, matchedBy: userId,
        });
        if (created) matched += 1;
      } else {
        unmatched += 1;
        // Provider reports success but no internal transaction → exception.
        const status = (ev.providerStatus ?? '').toLowerCase();
        if (['success', 'completed', 'paid', 'confirmed'].includes(status)) {
          await repo.createException(client, {
            batchId, type: 'provider_success_no_internal', severity: 'high', provider: ev.provider,
            providerTransactionId: ev.providerTransactionId, paymentTransactionId: null,
            expectedAmount: evAmount, observedAmount: null, currency: ev.currency,
            reason: 'Provider confirms a payment with no matching internal transaction',
            evidence: { providerStatus: ev.providerStatus, providerOrderRef: ev.providerOrderRef },
          });
          exceptions += 1;
        }
      }
    }

    // Batch-independent integrity checks (idempotent per batch).
    const missingLedger = await repo.findVerifiedMissingLedger(MAX_DETECTION);
    for (const p of missingLedger) {
      await repo.createException(client, {
        batchId, type: 'missing_ledger_posting', severity: 'high', provider: null, providerTransactionId: null,
        paymentTransactionId: p.id, expectedAmount: null, observedAmount: null, currency: null,
        reason: 'Verified payment has no ledger posting', evidence: { paymentId: p.id },
      });
      exceptions += 1;
    }
    const unallocated = await repo.findUnallocatedVerifiedPayments(MAX_DETECTION);
    for (const p of unallocated) {
      await repo.createException(client, {
        batchId, type: 'unallocated_payment', severity: 'medium', provider: null, providerTransactionId: null,
        paymentTransactionId: p.id, expectedAmount: toNumber(p.amount), observedAmount: null, currency: p.currency,
        reason: 'Verified payment is not allocated to any invoice', evidence: { paymentId: p.id },
      });
      exceptions += 1;
    }

    await repo.updateBatchCounts(client, batchId, {
      total: evidence.length, matched, unmatched, exceptions, status: 'completed',
    });

    return { batchId, matched, unmatched, exceptions, status: 'completed' };
  });
}

export async function listBatches(userId: string, limit: number, offset: number) {
  await assertFinanceAdmin(userId);
  return repo.listBatches(limit, offset);
}

export async function getBatch(userId: string, batchId: string) {
  await assertFinanceAdmin(userId);
  const batch = await repo.getBatch(batchId);
  if (!batch) throw new NotFoundError('Reconciliation batch not found');
  const [matches, unmatched] = await Promise.all([
    repo.listMatches(batchId, limitFromQuery(), 0),
    repo.listUnmatched(batchId, limitFromQuery(), 0),
  ]);
  return { batch, matches, unmatched };
}

function limitFromQuery(): number { return 100; }

export async function listMatches(userId: string, batchId: string, limit: number, offset: number) {
  await assertFinanceAdmin(userId);
  return repo.listMatches(batchId, limit, offset);
}

export async function listUnmatched(userId: string, batchId: string, limit: number, offset: number) {
  await assertFinanceAdmin(userId);
  return repo.listUnmatched(batchId, limit, offset);
}

export async function listExceptions(userId: string, filters: { status?: string; batchId?: string; limit: number; offset: number }) {
  await assertFinanceAdmin(userId);
  return repo.listExceptions(filters);
}

export async function getException(userId: string, id: string) {
  await assertFinanceAdmin(userId);
  const ex = await repo.getException(id);
  if (!ex) throw new NotFoundError('Exception not found');
  const actions = await repo.listExceptionActions(id);
  return { exception: ex, actions };
}

export async function assignException(userId: string, id: string, note: string | null) {
  await assertFinanceAdmin(userId);
  if (!(await repo.getException(id))) throw new NotFoundError('Exception not found');
  await repo.assignException(id, userId, note);
  return repo.getException(id);
}

export async function resolveException(userId: string, id: string, resolution: string, reason: string) {
  await assertFinanceAdmin(userId);
  if (!(await repo.getException(id))) throw new NotFoundError('Exception not found');
  if (!reason.trim()) throw new ValidationError('Resolution reason is required');
  await repo.resolveException(id, userId, resolution, reason);
  return repo.getException(id);
}

export async function rejectException(userId: string, id: string, reason: string) {
  await assertFinanceAdmin(userId);
  if (!(await repo.getException(id))) throw new NotFoundError('Exception not found');
  if (!reason.trim()) throw new ValidationError('Rejection reason is required');
  await repo.rejectException(id, userId, reason);
  return repo.getException(id);
}

// ---- Receipts ----

export async function listReceipts(
  userId: string,
  filters: { propertyId?: string; limit: number; offset: number },
) {
  if (filters.propertyId) {
    const access = await canAccessProperty(userId, filters.propertyId);
    if (!access.allowed) throw new ForbiddenError('You do not have access to this property');
    return repo.listReceiptsForProperty(filters.propertyId, filters.limit, filters.offset);
  }
  const tenant = await findTenantByUserId(userId);
  if (!tenant) throw new NotFoundError('No tenant record for this user');
  return repo.listReceiptsForTenant(tenant.id, filters.limit, filters.offset);
}

export async function getReceipt(userId: string, receiptId: string) {
  const receipt = await repo.getReceiptById(receiptId);
  if (!receipt) throw new NotFoundError('Receipt not found');
  const tenant = await findTenantByUserId(userId);
  const isOwner = tenant && receipt.tenantId === tenant.id;
  let allowed = !!isOwner;
  if (!allowed && receipt.propertyId) {
    const access = await canAccessProperty(userId, receipt.propertyId);
    allowed = access.allowed;
  }
  if (!allowed) throw new ForbiddenError('You can only view your own receipts');
  const allocations = await repo.allocationsForPayment(receipt.paymentTransactionId);
  const allocated = allocations.reduce((s, a) => s + toNumber(a.amountAllocated), 0);
  return {
    ...receipt,
    amountAllocated: allocated,
    unapplied: Math.max(0, toNumber(receipt.amount) - allocated),
    allocations,
  };
}

/**
 * Issue a corrected receipt that supersedes an existing one. The original is
 * retained (status=superseded) — financial content is never edited (DB guard).
 */
export async function correctReceipt(
  userId: string,
  receiptId: string,
  reason: string,
): Promise<{ receiptId: string; receiptNumber: string }> {
  const receipt = await repo.getReceiptById(receiptId);
  if (!receipt) throw new NotFoundError('Receipt not found');
  // Finance admin or authorized property manager.
  const isAdmin = await hasFinancialAdminAccess(userId);
  let allowed = isAdmin;
  if (!allowed && receipt.propertyId) {
    allowed = (await canAccessProperty(userId, receipt.propertyId)).allowed;
  }
  if (!allowed) throw new ForbiddenError('Not authorized to correct this receipt');
  if (!reason.trim()) throw new ValidationError('Correction reason is required');

  const corrected = await transaction(async (client) => {
    const receiptNumber = `RCP-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const r = await client.query<{ id: string }>(
      `INSERT INTO receipts (receipt_number, payment_transaction_id, invoice_id, tenant_id, tenancy_id,
         property_id, unit_id, amount, currency, payment_method, payment_date, transaction_reference,
         outstanding_balance_after, created_by, status, correction_of)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'issued',$15)
       RETURNING id`,
      [receiptNumber, receipt.paymentTransactionId, receipt.invoiceId, receipt.tenantId, receipt.tenancyId,
        receipt.propertyId, receipt.unitId, receipt.amount, receipt.currency, receipt.paymentMethod,
        receipt.paymentDate, receipt.transactionReference, receipt.outstandingBalanceAfter, userId, receiptId],
    );
    const newId = r.rows[0]!.id;
    await client.query(`UPDATE receipts SET status='superseded', superseded_by=$2 WHERE id=$1`, [receiptId, newId]);
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `receipt.corrected:${newId}`,
      eventType: 'receipt.corrected',
      category: 'billing',
      priority: 'normal',
      recipientUserIds: receipt.tenantId ? [receipt.tenantId] : [],
      organisationId: null,
      resourceType: 'receipt',
      resourceId: newId,
      payload: { receiptId: newId, correctionOf: receiptId, reason },
      channels: ['in_app'],
      classification: 'best_effort',
    });
    return { receiptId: newId, receiptNumber };
  });
  await authRepository.createAuthorizationAuditEvent({
    userId, action: 'receipt_corrected', resourceType: 'receipt', resourceId: receiptId,
    permission: null, allowed: true, ipAddress: null, userAgent: null,
    metadata: { replacementReceiptId: corrected.receiptId, reason },
  });
  return corrected;
}

/** Mark a receipt void (e.g., after a payment reversal). Immutable content. */
export async function voidReceipt(userId: string, receiptId: string, reason: string): Promise<void> {
  const receipt = await repo.getReceiptById(receiptId);
  if (!receipt) throw new NotFoundError('Receipt not found');
  const isAdmin = await hasFinancialAdminAccess(userId);
  let allowed = isAdmin;
  if (!allowed && receipt.propertyId) allowed = (await canAccessProperty(userId, receipt.propertyId)).allowed;
  if (!allowed) throw new ForbiddenError('Not authorized to void this receipt');
  await pool.query(`UPDATE receipts SET status='void' WHERE id=$1`, [receiptId]);
  await authRepository.createAuthorizationAuditEvent({
    userId, action: 'receipt_voided', resourceType: 'receipt', resourceId: receiptId,
    permission: null, allowed: true, ipAddress: null, userAgent: null,
    metadata: { reason },
  });
}
