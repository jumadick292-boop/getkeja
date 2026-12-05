import { pool } from '../../db/pool.js';
import { NotFoundError } from '../../shared/errors.js';

type OverviewQuery = { fromDate?: string; toDate?: string };
type TrendsQuery = { fromDate: string; toDate: string };
type TransactionQuery = { search?: string; status?: string; provider?: string; fromDate?: string; toDate?: string; limit: number; offset: number };
type InvoiceQuery = { search?: string; status?: string; propertyId?: string; tenantId?: string; fromDate?: string; toDate?: string; limit: number; offset: number };
type ReceiptQuery = { search?: string; status?: string; propertyId?: string; limit: number; offset: number };
type ReconciliationQuery = { status?: string; provider?: string; limit: number; offset: number };
type ReconciliationExceptionQuery = { status?: string; batchId?: string; limit: number; offset: number };
type DepositQuery = { search?: string; status?: string; propertyId?: string; limit: number; offset: number };
type AuditQuery = { type?: string; fromDate?: string; toDate?: string; limit: number; offset: number };

export async function overview(query: OverviewQuery) {
  const values: unknown[] = [];
  const dateClauses: string[] = [];
  let index = 1;
  if (query.fromDate) { dateClauses.push(`created_at >= $${index++}`); values.push(query.fromDate); }
  if (query.toDate) { dateClauses.push(`created_at <= $${index++}`); values.push(query.toDate); }
  const paymentDate = dateClauses.length ? ` AND ${dateClauses.join(' AND ')}` : '';
  const result = await pool.query(`
    SELECT
      (SELECT COALESCE(SUM(amount),0)::text
         FROM payment_transactions
         WHERE status = 'completed'${paymentDate}) AS "confirmedAmount",
      (SELECT COUNT(*)::int FROM payment_transactions
         WHERE status = 'completed'${paymentDate}) AS "confirmedCount",
      (SELECT COUNT(*)::int FROM payment_transactions
         WHERE status IN ('pending','processing')${paymentDate}) AS "pendingCount",
      (SELECT COUNT(*)::int FROM payment_transactions
         WHERE status = 'failed'${paymentDate}) AS "failedCount",
      (SELECT COALESCE(SUM(amount_outstanding),0)::text
         FROM invoices
         WHERE status IN ('issued','sent','partially_paid','overdue')) AS "outstandingInvoiceAmount",
      (SELECT COUNT(*)::int FROM invoices
         WHERE status IN ('issued','sent','partially_paid','overdue')) AS "outstandingInvoiceCount",
      (SELECT COUNT(*)::int FROM unmatched_payments WHERE matched = FALSE) AS "unmatchedPaymentCount",
      (SELECT COUNT(*)::int FROM reconciliation_exceptions WHERE status IN ('open','under_review')) AS "openReconciliationExceptionCount",
      (SELECT COALESCE(SUM(outstanding_amount),0)::text
         FROM tenant_deposits
         WHERE status IN ('expected','partially_received','received')) AS "depositObligationAmount"
  `, values);
  return result.rows[0];
}

export async function trends(query: TrendsQuery) {
  const [summary, daily, recentPayments] = await Promise.all([
    pool.query(
      `SELECT currency,
              COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
              COUNT(*) FILTER (WHERE status IN ('pending','processing'))::int AS pending,
              COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
              COUNT(*) FILTER (WHERE status IN ('reversed','refunded'))::int AS reversed,
              COALESCE(SUM(amount) FILTER (WHERE status = 'completed'), 0)::text AS "confirmedPaymentAmount"
         FROM payment_transactions
        WHERE payment_date >= $1::date
          AND payment_date < ($2::date + INTERVAL '1 day')
        GROUP BY currency
        ORDER BY currency`,
      [query.fromDate, query.toDate],
    ),
    pool.query(
      `WITH days AS (
         SELECT generate_series($1::date, $2::date, INTERVAL '1 day')::date AS day
       ), currencies AS (
         SELECT DISTINCT currency
           FROM payment_transactions
          WHERE payment_date >= $1::date
            AND payment_date < ($2::date + INTERVAL '1 day')
       ), daily AS (
         SELECT payment_date::date AS day, currency,
                COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
                COUNT(*) FILTER (WHERE status IN ('pending','processing'))::int AS pending,
                COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
                COALESCE(SUM(amount) FILTER (WHERE status = 'completed'), 0)::text AS "confirmedPaymentAmount"
           FROM payment_transactions
          WHERE payment_date >= $1::date
            AND payment_date < ($2::date + INTERVAL '1 day')
          GROUP BY payment_date::date, currency
       )
       SELECT to_char(days.day, 'YYYY-MM-DD') AS date, currencies.currency,
              COALESCE(daily.completed, 0)::int AS completed,
              COALESCE(daily.pending, 0)::int AS pending,
              COALESCE(daily.failed, 0)::int AS failed,
              COALESCE(daily."confirmedPaymentAmount", '0') AS "confirmedPaymentAmount"
         FROM days
         CROSS JOIN currencies
         LEFT JOIN daily USING (day, currency)
        ORDER BY days.day, currencies.currency`,
      [query.fromDate, query.toDate],
    ),
    pool.query(
      `SELECT status::text AS status, currency, amount::text AS amount,
              payment_date AS "paymentDate"
         FROM payment_transactions
        WHERE payment_date >= $1::date
          AND payment_date < ($2::date + INTERVAL '1 day')
        ORDER BY payment_date DESC
        LIMIT 10`,
      [query.fromDate, query.toDate],
    ),
  ]);
  return {
    period: { fromDate: query.fromDate, toDate: query.toDate },
    updatedAt: new Date().toISOString(),
    currencies: summary.rows,
    daily: daily.rows,
    recentPayments: recentPayments.rows,
  };
}

export async function transactions(query: TransactionQuery) {
  const values: unknown[] = [];
  let index = 1;
  const conditions: string[] = [];
  if (query.search) {
    conditions.push(`(pt.transaction_reference ILIKE $${index} OR pt.provider_transaction_id ILIKE $${index} OR i.invoice_number ILIKE $${index})`);
    values.push(`%${query.search}%`); index++;
  }
  if (query.status) { conditions.push(`pt.status = $${index++}::payment_transaction_status`); values.push(query.status); }
  if (query.provider) { conditions.push(`pt.provider::text = $${index++}`); values.push(query.provider); }
  if (query.fromDate) { conditions.push(`pt.created_at >= $${index++}`); values.push(query.fromDate); }
  if (query.toDate) { conditions.push(`pt.created_at <= $${index++}`); values.push(query.toDate); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await pool.query<{ count: string }>(`
    SELECT COUNT(*)::text AS count
      FROM payment_transactions pt
      LEFT JOIN invoices i ON i.id = pt.invoice_id
      ${where}`, values);
  values.push(query.limit, query.offset);
  const result = await pool.query(`
    SELECT pt.id, pt.transaction_reference AS "transactionReference",
           pt.provider, pt.provider_transaction_id AS "providerTransactionId",
           pt.amount, pt.currency, pt.status, pt.payment_date AS "paymentDate",
           pt.invoice_id AS "invoiceId", i.invoice_number AS "invoiceNumber",
           pt.property_id AS "propertyId", p.title AS "propertyTitle",
           pt.tenant_id AS "tenantId", tn.full_name AS "tenantName",
           pt.created_at AS "createdAt", pt.updated_at AS "updatedAt"
      FROM payment_transactions pt
      LEFT JOIN invoices i ON i.id = pt.invoice_id
      LEFT JOIN properties p ON p.id = pt.property_id
      LEFT JOIN tenants tn ON tn.id = pt.tenant_id
      ${where}
     ORDER BY pt.created_at DESC
     LIMIT $${index} OFFSET $${index + 1}`, [...values]);
  return { items: result.rows, total: Number(count.rows[0]?.count ?? 0), limit: query.limit, offset: query.offset };
}

export async function transactionDetail(id: string) {
  const transaction = await pool.query(`
    SELECT pt.id, pt.transaction_reference AS "transactionReference",
           pt.provider, pt.provider_transaction_id AS "providerTransactionId",
           pt.amount, pt.currency, pt.status, pt.failure_reason AS "failureReason",
           pt.payment_date AS "paymentDate", pt.invoice_id AS "invoiceId",
           i.invoice_number AS "invoiceNumber", pt.property_id AS "propertyId",
           p.title AS "propertyTitle", pt.tenant_id AS "tenantId",
           tn.full_name AS "tenantName", pt.created_at AS "createdAt",
           pt.updated_at AS "updatedAt"
      FROM payment_transactions pt
      LEFT JOIN invoices i ON i.id = pt.invoice_id
      LEFT JOIN properties p ON p.id = pt.property_id
      LEFT JOIN tenants tn ON tn.id = pt.tenant_id
     WHERE pt.id = $1`, [id]);
  if (!transaction.rows[0]) throw new NotFoundError('Payment transaction');
  const [allocations, receipts, reversals] = await Promise.all([
    pool.query(`SELECT id, invoice_id AS "invoiceId", amount_allocated AS "amountAllocated", currency, status, allocated_at AS "allocatedAt", idempotency_key AS "idempotencyKey" FROM payment_allocations WHERE payment_transaction_id = $1 ORDER BY allocated_at DESC`, [id]),
    pool.query(`SELECT id, receipt_number AS "receiptNumber", status, amount, currency, payment_date AS "paymentDate", invoice_id AS "invoiceId" FROM receipts WHERE payment_transaction_id = $1 ORDER BY created_at DESC`, [id]),
    pool.query(`SELECT id, reversal_reference AS "reversalReference", provider_reversal_id AS "providerReversalId", amount, currency, reason, status, created_at AS "createdAt" FROM payment_reversals WHERE payment_transaction_id = $1 ORDER BY created_at DESC`, [id]),
  ]);
  return { transaction: transaction.rows[0], allocations: allocations.rows, receipts: receipts.rows, reversals: reversals.rows };
}

export async function invoices(query: InvoiceQuery) {
  const values: unknown[] = [];
  let index = 1;
  const conditions: string[] = [];
  if (query.search) {
    conditions.push(`i.invoice_number ILIKE $${index}`);
    values.push(`%${query.search}%`); index++;
  }
  if (query.status) { conditions.push(`i.status = $${index++}::invoice_status`); values.push(query.status); }
  if (query.propertyId) { conditions.push(`i.property_id = $${index++}`); values.push(query.propertyId); }
  if (query.tenantId) { conditions.push(`i.tenant_id = $${index++}`); values.push(query.tenantId); }
  if (query.fromDate) { conditions.push(`i.created_at >= $${index++}`); values.push(query.fromDate); }
  if (query.toDate) { conditions.push(`i.created_at <= $${index++}`); values.push(query.toDate); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await pool.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM invoices i ${where}`, values);
  values.push(query.limit, query.offset);
  const result = await pool.query(`
    SELECT i.id, i.invoice_number AS "invoiceNumber", i.property_id AS "propertyId",
           p.title AS "propertyTitle", i.tenant_id AS "tenantId",
           tn.full_name AS "tenantName", i.status, i.currency,
           i.total_amount AS "totalAmount", i.amount_paid AS "amountPaid",
           i.amount_outstanding AS "amountOutstanding",
           i.billing_period_start AS "billingPeriodStart",
           i.billing_period_end AS "billingPeriodEnd", i.due_date AS "dueDate",
           i.created_at AS "createdAt", i.updated_at AS "updatedAt"
      FROM invoices i
      LEFT JOIN properties p ON p.id = i.property_id
      LEFT JOIN tenants tn ON tn.id = i.tenant_id
      ${where}
     ORDER BY i.created_at DESC
     LIMIT $${index} OFFSET $${index + 1}`, [...values]);
  return { items: result.rows, total: Number(count.rows[0]?.count ?? 0), limit: query.limit, offset: query.offset };
}

export async function invoiceDetail(id: string) {
  const invoice = await pool.query(`
    SELECT i.*, p.title AS "propertyTitle", tn.full_name AS "tenantName"
      FROM invoices i
      LEFT JOIN properties p ON p.id = i.property_id
      LEFT JOIN tenants tn ON tn.id = i.tenant_id
     WHERE i.id = $1`, [id]);
  if (!invoice.rows[0]) throw new NotFoundError('Invoice');
  const [items, allocations, receipts] = await Promise.all([
    pool.query(`SELECT id, charge_type AS "chargeType", description, amount, currency, quantity, unit_price AS "unitPrice" FROM invoice_items WHERE invoice_id = $1 ORDER BY created_at`, [id]),
    pool.query(`SELECT id, payment_transaction_id AS "paymentTransactionId", amount_allocated AS "amountAllocated", currency, status, allocated_at AS "allocatedAt" FROM payment_allocations WHERE invoice_id = $1 ORDER BY allocated_at DESC`, [id]),
    pool.query(`SELECT id, receipt_number AS "receiptNumber", status, amount, currency, payment_date AS "paymentDate" FROM receipts WHERE invoice_id = $1 ORDER BY created_at DESC`, [id]),
  ]);
  const allocatedCents = await pool.query<{ allocated: string }>(`
    SELECT COALESCE(SUM(amount_allocated),0)::text AS allocated
      FROM payment_allocations
     WHERE invoice_id = $1 AND status = 'active'`, [id]);
  return {
    invoice: invoice.rows[0],
    items: items.rows,
    allocations: allocations.rows,
    receipts: receipts.rows,
    authoritativeAllocatedAmount: allocatedCents.rows[0]?.allocated ?? '0',
  };
}

export async function receipts(query: ReceiptQuery) {
  const values: unknown[] = [];
  let index = 1;
  const conditions: string[] = [];
  if (query.search) {
    conditions.push(`r.receipt_number ILIKE $${index}`);
    values.push(`%${query.search}%`); index++;
  }
  if (query.status) { conditions.push(`r.status = $${index++}`); values.push(query.status); }
  if (query.propertyId) { conditions.push(`r.property_id = $${index++}`); values.push(query.propertyId); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await pool.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM receipts r ${where}`, values);
  values.push(query.limit, query.offset);
  const result = await pool.query(`
    SELECT r.id, r.receipt_number AS "receiptNumber", r.status,
           r.payment_transaction_id AS "paymentTransactionId",
           r.invoice_id AS "invoiceId", i.invoice_number AS "invoiceNumber",
           r.amount, r.currency, r.payment_method AS "paymentMethod",
           r.payment_date AS "paymentDate", r.created_at AS "createdAt",
           r.superseded_by AS "supersededBy", r.correction_of AS "correctionOf"
      FROM receipts r
      LEFT JOIN invoices i ON i.id = r.invoice_id
      ${where}
     ORDER BY r.created_at DESC
     LIMIT $${index} OFFSET $${index + 1}`, [...values]);
  return { items: result.rows, total: Number(count.rows[0]?.count ?? 0), limit: query.limit, offset: query.offset };
}

export async function receiptDetail(id: string) {
  const result = await pool.query(`
    SELECT r.id, r.receipt_number AS "receiptNumber", r.status,
           r.payment_transaction_id AS "paymentTransactionId",
           r.invoice_id AS "invoiceId", i.invoice_number AS "invoiceNumber",
           r.tenant_id AS "tenantId", r.tenancy_id AS "tenancyId",
           r.property_id AS "propertyId", p.title AS "propertyTitle",
           r.unit_id AS "unitId", r.amount, r.currency,
           r.payment_method AS "paymentMethod", r.payment_date AS "paymentDate",
           r.transaction_reference AS "transactionReference",
           r.outstanding_balance_after AS "outstandingBalanceAfter",
           r.superseded_by AS "supersededBy", r.correction_of AS "correctionOf",
           r.created_at AS "createdAt"
      FROM receipts r
      LEFT JOIN invoices i ON i.id = r.invoice_id
      LEFT JOIN properties p ON p.id = r.property_id
     WHERE r.id = $1`, [id]);
  if (!result.rows[0]) throw new NotFoundError('Receipt');
  return result.rows[0];
}

export async function reconciliationBatches(query: ReconciliationQuery) {
  const values: unknown[] = [];
  let index = 1;
  const conditions: string[] = [];
  if (query.status) { conditions.push(`status = $${index++}`); values.push(query.status); }
  if (query.provider) { conditions.push(`provider = $${index++}`); values.push(query.provider); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await pool.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM reconciliation_batches ${where}`, values);
  values.push(query.limit, query.offset);
  const result = await pool.query(`
    SELECT id, source, provider, status, import_reference AS "importReference",
           total_records AS "totalRecords", matched_records AS "matchedRecords",
           unmatched_records AS "unmatchedRecords", exception_records AS "exceptionRecords",
           last_error AS "lastError", created_at AS "createdAt", updated_at AS "updatedAt"
      FROM reconciliation_batches ${where}
     ORDER BY created_at DESC
     LIMIT $${index} OFFSET $${index + 1}`, [...values]);
  return { items: result.rows, total: Number(count.rows[0]?.count ?? 0), limit: query.limit, offset: query.offset };
}

export async function reconciliationBatchDetail(id: string) {
  const batch = await pool.query(`SELECT * FROM reconciliation_batches WHERE id = $1`, [id]);
  if (!batch.rows[0]) throw new NotFoundError('Reconciliation batch');
  const [matches, unmatched, exceptions] = await Promise.all([
    pool.query(`SELECT id, provider_transaction_id AS "providerTransactionId", payment_transaction_id AS "paymentTransactionId", match_method AS "matchMethod", confidence, amount_compared AS "amountCompared", currency, matched_at AS "matchedAt" FROM reconciliation_matches WHERE batch_id = $1 ORDER BY matched_at DESC`, [id]),
    pool.query(`SELECT id, provider, provider_transaction_id AS "providerTransactionId", provider_order_ref AS "providerOrderRef", amount, currency, provider_status AS "providerStatus", provider_time AS "providerTime", payer_reference AS "payerReference" FROM provider_transactions pt WHERE pt.batch_id = $1 AND NOT EXISTS (SELECT 1 FROM reconciliation_matches rm WHERE rm.provider_transaction_id = pt.id) ORDER BY created_at DESC`, [id]),
    pool.query(`SELECT id, type, severity, status, provider, provider_transaction_id AS "providerTransactionId", expected_amount AS "expectedAmount", observed_amount AS "observedAmount", currency, reason, assigned_to AS "assignedTo", resolution, resolution_reason AS "resolutionReason", resolved_at AS "resolvedAt", created_at AS "createdAt" FROM reconciliation_exceptions WHERE batch_id = $1 ORDER BY created_at DESC`, [id]),
  ]);
  return { batch: batch.rows[0], matches: matches.rows, unmatched: unmatched.rows, exceptions: exceptions.rows };
}

export async function reconciliationExceptions(query: ReconciliationExceptionQuery) {
  const values: unknown[] = [];
  let index = 1;
  const conditions: string[] = [];
  if (query.status) { conditions.push(`status = $${index++}`); values.push(query.status); }
  if (query.batchId) { conditions.push(`batch_id = $${index++}`); values.push(query.batchId); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await pool.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM reconciliation_exceptions ${where}`, values);
  values.push(query.limit, query.offset);
  const result = await pool.query(`
    SELECT id, batch_id AS "batchId", type, severity, status, provider,
           provider_transaction_id AS "providerTransactionId",
           payment_transaction_id AS "paymentTransactionId",
           expected_amount AS "expectedAmount", observed_amount AS "observedAmount",
           currency, reason, assigned_to AS "assignedTo", resolution,
           resolution_reason AS "resolutionReason", resolved_at AS "resolvedAt",
           created_at AS "createdAt", updated_at AS "updatedAt"
      FROM reconciliation_exceptions ${where}
     ORDER BY created_at DESC
     LIMIT $${index} OFFSET $${index + 1}`, [...values]);
  return { items: result.rows, total: Number(count.rows[0]?.count ?? 0), limit: query.limit, offset: query.offset };
}

export async function deposits(query: DepositQuery) {
  const values: unknown[] = [];
  let index = 1;
  const conditions: string[] = [];
  if (query.search) {
    conditions.push(`(p.title ILIKE $${index} OR tn.full_name ILIKE $${index})`);
    values.push(`%${query.search}%`); index++;
  }
  if (query.status) { conditions.push(`td.status::text = $${index++}`); values.push(query.status); }
  if (query.propertyId) { conditions.push(`td.property_id = $${index++}`); values.push(query.propertyId); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await pool.query<{ count: string }>(`
    SELECT COUNT(*)::text AS count
      FROM tenant_deposits td
      LEFT JOIN tenants tn ON tn.id = td.tenant_id
      LEFT JOIN properties p ON p.id = td.property_id ${where}`, values);
  values.push(query.limit, query.offset);
  const result = await pool.query(`
    SELECT td.id, td.tenant_id AS "tenantId", tn.full_name AS "tenantName",
           td.property_id AS "propertyId", p.title AS "propertyTitle",
           td.unit_id AS "unitId", td.tenancy_id AS "tenancyId",
           td.expected_amount AS "expectedAmount",
           td.received_amount AS "receivedAmount",
           td.outstanding_amount AS "outstandingAmount",
           td.currency, td.status, td.held_by AS "heldBy",
           td.refund_due_date AS "refundDueDate",
           td.refund_amount AS "refundAmount",
           td.refunded_at AS "refundedAt",
           td.created_at AS "createdAt", td.updated_at AS "updatedAt"
      FROM tenant_deposits td
      LEFT JOIN tenants tn ON tn.id = td.tenant_id
      LEFT JOIN properties p ON p.id = td.property_id
      ${where}
     ORDER BY td.updated_at DESC
     LIMIT $${index} OFFSET $${index + 1}`, [...values]);
  return { items: result.rows, total: Number(count.rows[0]?.count ?? 0), limit: query.limit, offset: query.offset };
}

export async function depositDetail(id: string) {
  const deposit = await pool.query(`
    SELECT td.*, tn.full_name AS "tenantName", p.title AS "propertyTitle"
      FROM tenant_deposits td
      LEFT JOIN tenants tn ON tn.id = td.tenant_id
      LEFT JOIN properties p ON p.id = td.property_id
     WHERE td.id = $1`, [id]);
  if (!deposit.rows[0]) throw new NotFoundError('Deposit');
  const [transactions, deductions, settlements, receipts] = await Promise.all([
    pool.query(`SELECT id, transaction_type AS "transactionType", amount, currency, reason, evidence_reference AS "evidenceReference", authorized_by AS "authorizedBy", created_at AS "createdAt" FROM deposit_transactions WHERE deposit_id = $1 ORDER BY created_at DESC`, [id]),
    pool.query(`SELECT id, deduction_type AS "deductionType", requested_amount AS "requestedAmount", approved_amount AS "approvedAmount", status, reason, created_at AS "createdAt", resolved_at AS "resolvedAt" FROM deposit_deductions WHERE deposit_id = $1 ORDER BY created_at DESC`, [id]),
    pool.query(`SELECT id, amount, method, status, evidence_status AS "evidenceStatus", failure_reason AS "failureReason", confirmed_at AS "confirmedAt", created_at AS "createdAt" FROM deposit_settlements WHERE deposit_id = $1 ORDER BY created_at DESC`, [id]),
    pool.query(`SELECT r.id, r.receipt_number AS "receiptNumber", r.status, r.amount, r.currency, r.payment_date AS "paymentDate" FROM receipts r JOIN payment_transactions pt ON pt.id = r.payment_transaction_id WHERE pt.deposit_id = $1 ORDER BY r.created_at DESC`, [id]),
  ]);
  return { deposit: deposit.rows[0], transactions: transactions.rows, deductions: deductions.rows, settlements: settlements.rows, receipts: receipts.rows };
}

export async function audit(query: AuditQuery) {
  const limit = query.limit;
  const offset = query.offset;
  if (query.type === 'callbacks') {
    const result = await pool.query(`
      SELECT id, provider, provider_transaction_id AS "providerTransactionId",
             event_type AS "eventType", received_at AS "receivedAt",
             processed, processed_at AS "processedAt", processing_error AS "processingError"
        FROM payment_callback_audit
       WHERE ($1::text IS NULL OR received_at >= $1::timestamptz)
         AND ($2::text IS NULL OR received_at <= $2::timestamptz)
       ORDER BY received_at DESC LIMIT $3 OFFSET $4`,
      [query.fromDate ?? null, query.toDate ?? null, limit, offset]);
    return { items: result.rows, total: result.rows.length, limit, offset };
  }
  if (query.type === 'journals') {
    const result = await pool.query(`
      SELECT je.id, je.entry_number AS "entryNumber", je.source_type AS "sourceType",
             je.source_event_id AS "sourceEventId", je.currency,
             je.description, je.posted_by AS "postedBy", je.posted_at AS "postedAt",
             COALESCE(json_agg(json_build_object(
               'accountCode', jel.account_code, 'debit', jel.debit,
               'credit', jel.credit, 'currency', jel.currency, 'memo', jel.memo
             ) ORDER BY jel.created_at), '[]'::json) AS lines
        FROM journal_entries je
        JOIN journal_entry_lines jel ON jel.journal_entry_id = je.id
       WHERE ($1::text IS NULL OR je.posted_at >= $1::timestamptz)
         AND ($2::text IS NULL OR je.posted_at <= $2::timestamptz)
       GROUP BY je.id
       ORDER BY je.posted_at DESC LIMIT $3 OFFSET $4`,
      [query.fromDate ?? null, query.toDate ?? null, limit, offset]);
    return { items: result.rows, total: result.rows.length, limit, offset };
  }
  if (query.type === 'allocations') {
    const result = await pool.query(`
      SELECT id, payment_transaction_id AS "paymentTransactionId",
             invoice_id AS "invoiceId", amount_allocated AS "amountAllocated",
             currency, status, allocated_at AS "allocatedAt",
             reversed_at AS "reversedAt", source_event AS "sourceEvent"
        FROM payment_allocations
       WHERE ($1::text IS NULL OR allocated_at >= $1::timestamptz)
         AND ($2::text IS NULL OR allocated_at <= $2::timestamptz)
       ORDER BY allocated_at DESC LIMIT $3 OFFSET $4`,
      [query.fromDate ?? null, query.toDate ?? null, limit, offset]);
    return { items: result.rows, total: result.rows.length, limit, offset };
  }
  if (query.type === 'receipts') {
    const result = await pool.query(`
      SELECT id, receipt_number AS "receiptNumber", status,
             payment_transaction_id AS "paymentTransactionId",
             invoice_id AS "invoiceId", amount, currency,
             superseded_by AS "supersededBy", correction_of AS "correctionOf",
             created_at AS "createdAt"
        FROM receipts
       WHERE ($1::text IS NULL OR created_at >= $1::timestamptz)
         AND ($2::text IS NULL OR created_at <= $2::timestamptz)
       ORDER BY created_at DESC LIMIT $3 OFFSET $4`,
      [query.fromDate ?? null, query.toDate ?? null, limit, offset]);
    return { items: result.rows, total: result.rows.length, limit, offset };
  }
  if (query.type === 'reconciliation') {
    const result = await pool.query(`
      SELECT a.id, a.exception_id AS "exceptionId", a.action, a.actor,
             a.note, a.created_at AS "createdAt"
        FROM reconciliation_exception_actions a
       WHERE ($1::text IS NULL OR a.created_at >= $1::timestamptz)
         AND ($2::text IS NULL OR a.created_at <= $2::timestamptz)
       ORDER BY a.created_at DESC LIMIT $3 OFFSET $4`,
      [query.fromDate ?? null, query.toDate ?? null, limit, offset]);
    return { items: result.rows, total: result.rows.length, limit, offset };
  }
  if (query.type === 'deposits') {
    const result = await pool.query(`
      SELECT id, deposit_id AS "depositId", entity_type AS "entityType",
             entity_id AS "entityId", event_type AS "eventType",
             actor_user_id AS "actorUserId", details, created_at AS "createdAt"
        FROM deposit_workflow_events
       WHERE ($1::text IS NULL OR created_at >= $1::timestamptz)
         AND ($2::text IS NULL OR created_at <= $2::timestamptz)
       ORDER BY created_at DESC LIMIT $3 OFFSET $4`,
      [query.fromDate ?? null, query.toDate ?? null, limit, offset]);
    return { items: result.rows, total: result.rows.length, limit, offset };
  }
  return { items: [], total: 0, limit, offset };
}

export async function integrations() {
  const mpesaConfigured = Boolean(process.env.MPESA_CONSUMER_KEY && process.env.MPESA_CONSUMER_SECRET && process.env.MPESA_PASSKEY && process.env.MPESA_SHORTCODE);
  const pesapalConfigured = Boolean(process.env.PESAPAL_CONSUMER_KEY && process.env.PESAPAL_CONSUMER_SECRET);
  return {
    providers: [
      {
        name: 'M-Pesa Daraja',
        type: 'STK Push',
        configurationPresent: mpesaConfigured,
        capabilities: ['STK Push', 'Transaction status query', 'Callback verification'],
        runtimeVerified: false,
      },
      {
        name: 'M-Pesa Paybill',
        type: 'C2B',
        configurationPresent: mpesaConfigured,
        capabilities: ['Customer-initiated Paybill', 'C2B callback audit', 'Unmatched payment queue'],
        runtimeVerified: false,
      },
      {
        name: 'M-Pesa Till',
        type: 'C2B',
        configurationPresent: mpesaConfigured,
        capabilities: ['Customer-initiated Till', 'C2B callback audit', 'Unmatched payment queue'],
        runtimeVerified: false,
      },
      {
        name: 'Pesapal',
        type: 'Hosted checkout',
        configurationPresent: pesapalConfigured,
        capabilities: ['Order creation', 'Transaction status query', 'Callback and IPN processing'],
        runtimeVerified: false,
      },
    ],
  };
}
