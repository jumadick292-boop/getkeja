// Reconciliation repository (Task 14.3).
//
// Persistence for reconciliation batches, imported provider EVIDENCE,
// matches, exceptions and exception actions, plus receipt integrity queries.
// Reuses existing payment_transactions / invoices / payment_allocations /
// receipts. Imported provider rows are evidence only — never a payment source.
import type { PoolClient } from 'pg';
import { pool } from '../../../db/pool.js';

export interface ReconciliationBatch {
  id: string;
  source: string;
  provider: string;
  status: string;
  importReference: string | null;
  totalRecords: number;
  matchedRecords: number;
  unmatchedRecords: number;
  exceptionRecords: number;
  lastError: string | null;
  createdAt: Date;
}

export interface ProviderEvidenceInput {
  providerTransactionId: string;
  providerOrderRef?: string | null;
  amount: number;
  currency: string;
  providerStatus?: string | null;
  providerTime?: string | null;
  payerReference?: string | null;
  raw?: Record<string, unknown>;
}

export interface InternalPayment {
  id: string;
  transactionReference: string;
  providerTransactionId: string | null;
  provider: string;
  amount: string;
  currency: string;
  status: string;
  invoiceId: string | null;
}

export async function createBatch(
  client: PoolClient,
  input: { source: string; provider: string; importReference: string | null; createdBy: string | null },
): Promise<ReconciliationBatch> {
  const r = await client.query<ReconciliationBatch>(
    `INSERT INTO reconciliation_batches (source, provider, import_reference, created_by)
     VALUES ($1,$2,$3,$4)
     RETURNING id, source, provider, status, import_reference AS "importReference",
       total_records AS "totalRecords", matched_records AS "matchedRecords",
       unmatched_records AS "unmatchedRecords", exception_records AS "exceptionRecords",
       last_error AS "lastError", created_at AS "createdAt"`,
    [input.source, input.provider, input.importReference, input.createdBy],
  );
  return r.rows[0]!;
}

/** Insert evidence idempotently on (provider, provider_transaction_id). */
export async function upsertEvidence(
  client: PoolClient,
  batchId: string,
  provider: string,
  rows: ProviderEvidenceInput[],
  importReference: string | null,
): Promise<{ inserted: number; duplicates: number }> {
  let inserted = 0;
  let duplicates = 0;
  for (const row of rows) {
    // eslint-disable-next-line no-await-in-loop
    const r = await client.query<{ id: string }>(
      `INSERT INTO provider_transactions
         (batch_id, provider, provider_transaction_id, provider_order_ref, amount, currency,
          provider_status, provider_time, payer_reference, raw, import_reference, source)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'csv_import')
       ON CONFLICT (provider, provider_transaction_id) DO NOTHING
       RETURNING id`,
      [
        batchId, provider, row.providerTransactionId, row.providerOrderRef ?? null,
        row.amount, row.currency, row.providerStatus ?? null, row.providerTime ?? null,
        row.payerReference ?? null, JSON.stringify(row.raw ?? {}), importReference,
      ],
    );
    if (r.rows[0]) inserted += 1; else duplicates += 1;
  }
  return { inserted, duplicates };
}

export async function listEvidenceForBatch(client: PoolClient, batchId: string) {
  const r = await client.query<{
    id: string; provider: string; providerTransactionId: string; providerOrderRef: string | null;
    amount: string; currency: string; providerStatus: string | null;
  }>(
    `SELECT id, provider, provider_transaction_id AS "providerTransactionId",
            provider_order_ref AS "providerOrderRef", amount, currency, provider_status AS "providerStatus"
       FROM provider_transactions WHERE batch_id = $1 ORDER BY created_at ASC`,
    [batchId],
  );
  return r.rows;
}

export async function findPaymentByProviderRef(client: PoolClient, provider: string, providerTxId: string): Promise<InternalPayment | null> {
  const r = await client.query<InternalPayment>(
    `SELECT id, transaction_reference AS "transactionReference",
            provider_transaction_id AS "providerTransactionId", provider, amount, currency, status,
            invoice_id AS "invoiceId"
       FROM payment_transactions WHERE provider = $1 AND provider_transaction_id = $2 LIMIT 1`,
    [provider, providerTxId],
  );
  return r.rows[0] ?? null;
}

export async function findPaymentByOrderRef(client: PoolClient, provider: string, orderRef: string): Promise<InternalPayment | null> {
  const r = await client.query<InternalPayment>(
    `SELECT id, transaction_reference AS "transactionReference",
            provider_transaction_id AS "providerTransactionId", provider, amount, currency, status,
            invoice_id AS "invoiceId"
       FROM payment_transactions WHERE provider = $1 AND transaction_reference = $2 LIMIT 1`,
    [provider, orderRef],
  );
  return r.rows[0] ?? null;
}

/** Candidate internal payments matching amount+currency+provider (for context match). */
export async function findContextCandidates(
  client: PoolClient,
  provider: string,
  amount: number,
  currency: string,
): Promise<InternalPayment[]> {
  const r = await client.query<InternalPayment>(
    `SELECT id, transaction_reference AS "transactionReference",
            provider_transaction_id AS "providerTransactionId", provider, amount, currency, status,
            invoice_id AS "invoiceId"
       FROM payment_transactions
      WHERE provider = $1 AND amount = $2 AND currency = $3
        AND provider_transaction_id IS NOT NULL
      LIMIT 5`,
    [provider, amount, currency],
  );
  return r.rows;
}

export async function createMatch(
  client: PoolClient,
  input: {
    batchId: string; providerTransactionId: string; paymentTransactionId: string;
    matchMethod: string; confidence: string; amountCompared: number; currency: string; matchedBy: string | null;
  },
): Promise<boolean> {
  const r = await client.query<{ id: string }>(
    `INSERT INTO reconciliation_matches
       (batch_id, provider_transaction_id, payment_transaction_id, match_method, confidence,
        amount_compared, currency, matched_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (provider_transaction_id) DO NOTHING
     RETURNING id`,
    [input.batchId, input.providerTransactionId, input.paymentTransactionId, input.matchMethod,
      input.confidence, input.amountCompared, input.currency, input.matchedBy],
  );
  return !!r.rows[0];
}

export async function createException(
  client: PoolClient,
  input: {
    batchId: string | null; type: string; severity: string; provider: string | null;
    providerTransactionId: string | null; paymentTransactionId: string | null;
    expectedAmount: number | null; observedAmount: number | null; currency: string | null;
    reason: string; evidence: Record<string, unknown>;
  },
): Promise<string> {
  // Idempotent per (batch, type, provider tx, payment) to avoid duplicate exceptions.
  const r = await client.query<{ id: string }>(
    `INSERT INTO reconciliation_exceptions
       (batch_id, type, severity, provider, provider_transaction_id, payment_transaction_id,
        expected_amount, observed_amount, currency, reason, evidence)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     ON CONFLICT DO NOTHING
     RETURNING id`,
    [input.batchId, input.type, input.severity, input.provider, input.providerTransactionId,
      input.paymentTransactionId, input.expectedAmount, input.observedAmount, input.currency,
      input.reason, JSON.stringify(input.evidence)],
  );
  if (r.rows[0]) return r.rows[0]!.id;
  const existing = await client.query<{ id: string }>(
    `SELECT id FROM reconciliation_exceptions
      WHERE batch_id IS NOT DISTINCT FROM $1 AND type = $2
        AND provider_transaction_id IS NOT DISTINCT FROM $3
        AND payment_transaction_id IS NOT DISTINCT FROM $4 LIMIT 1`,
    [input.batchId, input.type, input.providerTransactionId, input.paymentTransactionId],
  );
  return existing.rows[0]!.id;
}

export async function updateBatchCounts(
  client: PoolClient,
  batchId: string,
  counts: { total: number; matched: number; unmatched: number; exceptions: number; status: string; error?: string | null },
): Promise<void> {
  await client.query(
    `UPDATE reconciliation_batches SET total_records=$2, matched_records=$3,
       unmatched_records=$4, exception_records=$5, status=$6, last_error=$7, updated_at=NOW()
     WHERE id=$1`,
    [batchId, counts.total, counts.matched, counts.unmatched, counts.exceptions, counts.status, counts.error ?? null],
  );
}

export async function lockBatch(client: PoolClient, batchId: string): Promise<ReconciliationBatch | null> {
  const r = await client.query<ReconciliationBatch>(
    `SELECT id, source, provider, status, import_reference AS "importReference",
            total_records AS "totalRecords", matched_records AS "matchedRecords",
            unmatched_records AS "unmatchedRecords", exception_records AS "exceptionRecords",
            last_error AS "lastError", created_at AS "createdAt"
       FROM reconciliation_batches WHERE id=$1 FOR UPDATE`,
    [batchId],
  );
  return r.rows[0] ?? null;
}

export async function getBatch(batchId: string): Promise<ReconciliationBatch | null> {
  const r = await pool.query<ReconciliationBatch>(
    `SELECT id, source, provider, status, import_reference AS "importReference",
            total_records AS "totalRecords", matched_records AS "matchedRecords",
            unmatched_records AS "unmatchedRecords", exception_records AS "exceptionRecords",
            last_error AS "lastError", created_at AS "createdAt"
       FROM reconciliation_batches WHERE id=$1`,
    [batchId],
  );
  return r.rows[0] ?? null;
}

export async function listBatches(limit: number, offset: number): Promise<ReconciliationBatch[]> {
  const r = await pool.query<ReconciliationBatch>(
    `SELECT id, source, provider, status, import_reference AS "importReference",
            total_records AS "totalRecords", matched_records AS "matchedRecords",
            unmatched_records AS "unmatchedRecords", exception_records AS "exceptionRecords",
            last_error AS "lastError", created_at AS "createdAt"
       FROM reconciliation_batches ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
    [limit, offset],
  );
  return r.rows;
}

export async function listMatches(batchId: string, limit: number, offset: number) {
  const r = await pool.query(
    `SELECT m.id, m.provider_transaction_id AS "providerTransactionId",
            m.payment_transaction_id AS "paymentTransactionId", m.match_method AS "matchMethod",
            m.confidence, m.amount_compared AS "amountCompared", m.currency, m.matched_at AS "matchedAt"
       FROM reconciliation_matches m WHERE m.batch_id=$1 ORDER BY m.matched_at DESC LIMIT $2 OFFSET $3`,
    [batchId, limit, offset],
  );
  return r.rows;
}

export async function listUnmatched(batchId: string, limit: number, offset: number) {
  const r = await pool.query(
    `SELECT pt.id, pt.provider, pt.provider_transaction_id AS "providerTransactionId",
            pt.amount, pt.currency, pt.provider_status AS "providerStatus"
       FROM provider_transactions pt
       LEFT JOIN reconciliation_matches m ON m.provider_transaction_id = pt.id
      WHERE pt.batch_id=$1 AND m.id IS NULL
      ORDER BY pt.created_at ASC LIMIT $2 OFFSET $3`,
    [batchId, limit, offset],
  );
  return r.rows;
}

export async function listExceptions(filters: { status?: string; batchId?: string; limit: number; offset: number }) {
  const params: unknown[] = [];
  const where: string[] = [];
  if (filters.status) { params.push(filters.status); where.push(`status = $${params.length}`); }
  if (filters.batchId) { params.push(filters.batchId); where.push(`batch_id = $${params.length}`); }
  params.push(filters.limit, filters.offset);
  const r = await pool.query(
    `SELECT id, batch_id AS "batchId", type, severity, status, provider,
            provider_transaction_id AS "providerTransactionId",
            payment_transaction_id AS "paymentTransactionId",
            expected_amount AS "expectedAmount", observed_amount AS "observedAmount",
            currency, reason, assigned_to AS "assignedTo", resolution, resolution_reason AS "resolutionReason",
            resolved_by AS "resolvedBy", resolved_at AS "resolvedAt", created_at AS "createdAt"
       FROM reconciliation_exceptions
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return r.rows;
}

export async function getException(id: string) {
  const r = await pool.query(
    `SELECT id, batch_id AS "batchId", type, severity, status, provider,
            provider_transaction_id AS "providerTransactionId",
            payment_transaction_id AS "paymentTransactionId",
            expected_amount AS "expectedAmount", observed_amount AS "observedAmount",
            currency, reason, evidence, assigned_to AS "assignedTo", resolution,
            resolution_reason AS "resolutionReason", resolved_by AS "resolvedBy",
            resolved_at AS "resolvedAt", created_at AS "createdAt"
       FROM reconciliation_exceptions WHERE id=$1`,
    [id],
  );
  return r.rows[0] ?? null;
}

export async function assignException(id: string, actor: string, note: string | null): Promise<void> {
  await pool.query(`UPDATE reconciliation_exceptions SET status='under_review', assigned_to=$2, updated_at=NOW() WHERE id=$1`, [id, actor]);
  await pool.query(`INSERT INTO reconciliation_exception_actions (exception_id, action, actor, note) VALUES ($1,'assigned',$2,$3)`, [id, actor, note]);
}

export async function resolveException(id: string, actor: string, resolution: string, reason: string): Promise<void> {
  await pool.query(
    `UPDATE reconciliation_exceptions SET status='resolved', resolution=$2, resolution_reason=$3, resolved_by=$4, resolved_at=NOW(), updated_at=NOW() WHERE id=$1`,
    [id, resolution, reason, actor],
  );
  await pool.query(`INSERT INTO reconciliation_exception_actions (exception_id, action, actor, note) VALUES ($1,'resolved',$2,$3)`, [id, actor, reason]);
}

export async function rejectException(id: string, actor: string, reason: string): Promise<void> {
  await pool.query(
    `UPDATE reconciliation_exceptions SET status='rejected', resolution='rejected', resolution_reason=$2, resolved_by=$3, resolved_at=NOW(), updated_at=NOW() WHERE id=$1`,
    [id, reason, actor],
  );
  await pool.query(`INSERT INTO reconciliation_exception_actions (exception_id, action, actor, note) VALUES ($1,'rejected',$2,$3)`, [id, actor, reason]);
}

export async function listExceptionActions(exceptionId: string) {
  const r = await pool.query(
    `SELECT id, action, actor, note, created_at AS "createdAt"
       FROM reconciliation_exception_actions WHERE exception_id=$1 ORDER BY created_at ASC`,
    [exceptionId],
  );
  return r.rows;
}

// ---- Receipt integrity queries ----

export async function listReceiptsForTenant(tenantId: string, limit: number, offset: number) {
  const r = await pool.query(
    `SELECT id, receipt_number AS "receiptNumber", payment_transaction_id AS "paymentTransactionId",
            invoice_id AS "invoiceId", amount, currency, payment_method AS "paymentMethod",
            payment_date AS "paymentDate", transaction_reference AS "transactionReference",
            outstanding_balance_after AS "outstandingBalanceAfter", status,
            superseded_by AS "supersededBy", correction_of AS "correctionOf", created_at AS "createdAt"
       FROM receipts WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
    [tenantId, limit, offset],
  );
  return r.rows;
}

export async function getReceiptById(id: string) {
  const r = await pool.query(
    `SELECT id, receipt_number AS "receiptNumber", payment_transaction_id AS "paymentTransactionId",
            invoice_id AS "invoiceId", tenant_id AS "tenantId", tenancy_id AS "tenancyId",
            property_id AS "propertyId", unit_id AS "unitId", amount, currency,
            payment_method AS "paymentMethod", payment_date AS "paymentDate",
            transaction_reference AS "transactionReference",
            outstanding_balance_after AS "outstandingBalanceAfter", status,
            superseded_by AS "supersededBy", correction_of AS "correctionOf", created_at AS "createdAt"
       FROM receipts WHERE id=$1`,
    [id],
  );
  return r.rows[0] ?? null;
}

export async function allocationsForPayment(paymentTransactionId: string) {
  const r = await pool.query(
    `SELECT pa.id, pa.invoice_id AS "invoiceId", i.invoice_number AS "invoiceNumber",
            pa.amount_allocated AS "amountAllocated", pa.currency, pa.status
       FROM payment_allocations pa
       LEFT JOIN invoices i ON i.id = pa.invoice_id
      WHERE pa.payment_transaction_id=$1 AND pa.status='active'
      ORDER BY pa.allocated_at ASC`,
    [paymentTransactionId],
  );
  return r.rows;
}

export async function listReceiptsForProperty(propertyId: string, limit: number, offset: number) {
  const r = await pool.query(
    `SELECT id, receipt_number AS "receiptNumber", payment_transaction_id AS "paymentTransactionId",
            invoice_id AS "invoiceId", tenant_id AS "tenantId", amount, currency,
            payment_method AS "paymentMethod", payment_date AS "paymentDate",
            transaction_reference AS "transactionReference", status, created_at AS "createdAt"
       FROM receipts WHERE property_id=$1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
    [propertyId, limit, offset],
  );
  return r.rows;
}

/** Verified payments that have no active allocation (unallocated). */
export async function findUnallocatedVerifiedPayments(limit: number): Promise<Array<{ id: string; amount: string; currency: string; propertyId: string }>> {
  const r = await pool.query(
    `SELECT pt.id, pt.amount, pt.currency, pt.property_id AS "propertyId"
       FROM payment_transactions pt
      WHERE pt.status='completed'
        AND NOT EXISTS (SELECT 1 FROM payment_allocations pa WHERE pa.payment_transaction_id=pt.id AND pa.status='active')
      ORDER BY pt.created_at ASC LIMIT $1`,
    [limit],
  );
  return r.rows;
}

/** Verified payments whose ledger posting is missing. */
export async function findVerifiedMissingLedger(limit: number): Promise<Array<{ id: string; propertyId: string }>> {
  const r = await pool.query(
    `SELECT pt.id, pt.property_id AS "propertyId"
       FROM payment_transactions pt
      WHERE pt.status='completed'
        AND NOT EXISTS (SELECT 1 FROM journal_entries je WHERE je.source_type='payment' AND je.source_event_id = 'payment:' || pt.id)
      ORDER BY pt.created_at ASC LIMIT $1`,
    [limit],
  );
  return r.rows;
}