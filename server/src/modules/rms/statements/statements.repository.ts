// Statements repository (Task 14.6). Read-only consolidation queries over the
// authoritative records + persistence of immutable statement snapshots/exports.
// Money stays as DECIMAL strings here; conversion to integer cents happens in
// the service via billing.calculations. No duplicate financial tables.
import { pool } from '../../../db/pool.js';
import type { PoolClient } from 'pg';

export interface InvoiceRow {
  id: string; invoiceNumber: string; propertyId: string; unitId: string | null;
  tenantId: string | null; tenancyId: string | null; currency: string;
  totalAmount: string; amountPaid: string; amountOutstanding: string;
  status: string; issuedAt: string | null; createdAt: string; dueDate: string;
}
export interface AllocationRow {
  id: string; invoiceId: string; paymentTransactionId: string; propertyId: string;
  amountAllocated: string; currency: string; allocatedAt: string; reversedAt: string | null;
}
export interface PaymentRow {
  id: string; propertyId: string; tenantId: string | null; amount: string;
  currency: string; provider: string; providerTransactionId: string | null; paymentDate: string;
}
export interface PaymentReversalRow {
  id: string; paymentTransactionId: string; propertyId: string; tenantId: string | null;
  amount: string; currency: string; reversedAt: string; reversalReference: string;
}
export interface AllocationReversalRow { invoiceId: string; propertyId: string; amount: string; currency: string; reversedAt: string }
export interface UtilityAdjustmentRow {
  id: string; adjustmentId: string; adjustmentType: 'debit' | 'credit'; amount: string;
  propertyId: string; unitId: string; tenantId: string; currency: string; createdAt: string;
}
export interface UtilityCreditApplicationRow {
  id: string; invoiceId: string; propertyId: string; unitId: string | null;
  tenantId: string | null; amount: string; currency: string; appliedAt: string;
}
export interface ExpenseRow {
  id: string; propertyId: string; description: string; category: string; amount: string;
  currency: string; status: string; approvedAt: string | null; cancelledAt: string | null; expenseDate: string;
}
export interface ExpensePaymentRow {
  id: string; expenseId: string; propertyId: string; amount: string; currency: string;
  status: string; paymentDate: string; reversedAt: string | null;
}

/** Property ids the user may manage (owner or manager/letting_agent). */
export async function authorizedPropertyIds(userId: string): Promise<string[]> {
  const r = await pool.query<{ id: string }>(
    `SELECT DISTINCT p.id FROM properties p
      WHERE EXISTS (SELECT 1 FROM property_ownerships o WHERE o.property_id=p.id AND o.user_id=$1 AND o.status='active')
         OR EXISTS (SELECT 1 FROM property_assignments a WHERE a.property_id=p.id AND a.user_id=$1 AND a.status='active'
                    AND a.assignment_type IN ('property_manager','letting_agent'))`,
    [userId]);
  return r.rows.map((x) => x.id);
}

export async function allPropertyIds(): Promise<string[]> {
  const r = await pool.query<{ id: string }>(`SELECT id FROM properties`);
  return r.rows.map((x) => x.id);
}

function inArray(ids: string[]): { clause: string; param: string[] } {
  return { clause: `= ANY($1::uuid[])`, param: ids };
}

export async function invoicesForStatement(propertyIds: string[]): Promise<InvoiceRow[]> {
  if (!propertyIds.length) return [];
  const r = await pool.query<InvoiceRow>(
    `SELECT id, invoice_number AS "invoiceNumber", property_id AS "propertyId", unit_id AS "unitId",
            tenant_id AS "tenantId", tenancy_id AS "tenancyId", currency,
            total_amount AS "totalAmount", amount_paid AS "amountPaid", amount_outstanding AS "amountOutstanding",
            status, issued_at::text AS "issuedAt", created_at::text AS "createdAt", due_date::text AS "dueDate"
       FROM invoices WHERE property_id = ANY($1::uuid[]) AND status <> 'void'`,
    [propertyIds]);
  return r.rows;
}

export async function allocationsForStatement(propertyIds: string[]): Promise<AllocationRow[]> {
  if (!propertyIds.length) return [];
  // Include ALL allocations (active + reversed) with effective timestamps so a
  // historical balance can be reconstructed at any cutoff (not just today).
  const r = await pool.query<AllocationRow>(
    `SELECT pa.id, pa.invoice_id AS "invoiceId", pa.payment_transaction_id AS "paymentTransactionId",
            i.property_id AS "propertyId", pa.amount_allocated AS "amountAllocated", pa.currency,
            pa.allocated_at::text AS "allocatedAt",
            (SELECT MIN(ar.reversed_at)::text FROM allocation_reversals ar WHERE ar.allocation_id = pa.id) AS "reversedAt"
       FROM payment_allocations pa
       JOIN invoices i ON i.id = pa.invoice_id
      WHERE i.property_id = ANY($1::uuid[])`,
    [propertyIds]);
  return r.rows;
}

export async function allocationReversalsForStatement(propertyIds: string[]): Promise<AllocationReversalRow[]> {
  if (!propertyIds.length) return [];
  const r = await pool.query<AllocationReversalRow>(
    `SELECT pa.invoice_id AS "invoiceId", i.property_id AS "propertyId", ar.amount, ar.currency,
            ar.reversed_at::text AS "reversedAt"
       FROM allocation_reversals ar
       JOIN payment_allocations pa ON pa.id = ar.allocation_id
       JOIN invoices i ON i.id = pa.invoice_id
      WHERE i.property_id = ANY($1::uuid[])`,
    [propertyIds]);
  return r.rows;
}

export async function utilityAdjustmentsForStatement(propertyIds: string[]): Promise<UtilityAdjustmentRow[]> {
  if (!propertyIds.length) return [];
  const r = await pool.query<UtilityAdjustmentRow>(
    `SELECT l.id, l.adjustment_id AS "adjustmentId", l.adjustment_type AS "adjustmentType",
            l.amount::text, l.property_id AS "propertyId", l.unit_id AS "unitId",
            l.tenant_id AS "tenantId", a.currency, a.created_at::text AS "createdAt"
       FROM utility_billing_adjustment_lines l
       JOIN utility_billing_adjustments a ON a.id=l.adjustment_id
      WHERE l.property_id = ANY($1::uuid[])`,
    [propertyIds]);
  return r.rows;
}

export async function utilityCreditApplicationsForStatement(propertyIds: string[]): Promise<UtilityCreditApplicationRow[]> {
  if (!propertyIds.length) return [];
  const r = await pool.query<UtilityCreditApplicationRow>(
    `SELECT a.id, a.invoice_id AS "invoiceId", i.property_id AS "propertyId",
            i.unit_id AS "unitId", i.tenant_id AS "tenantId", a.amount::text,
            i.currency, a.created_at::text AS "appliedAt"
       FROM utility_credit_applications a
       JOIN invoices i ON i.id=a.invoice_id
      WHERE i.property_id = ANY($1::uuid[])`,
    [propertyIds]);
  return r.rows;
}

export async function paymentsForStatement(propertyIds: string[]): Promise<PaymentRow[]> {
  if (!propertyIds.length) return [];
  const r = await pool.query<PaymentRow>(
    `SELECT id, property_id AS "propertyId", tenant_id AS "tenantId", amount, currency, provider,
            provider_transaction_id AS "providerTransactionId", payment_date::text AS "paymentDate"
       FROM payment_transactions
      WHERE status IN ('completed','reversed') AND property_id = ANY($1::uuid[])`,
    [propertyIds]);
  return r.rows;
}

export async function paymentReversalsForStatement(propertyIds: string[]): Promise<PaymentReversalRow[]> {
  if (!propertyIds.length) return [];
  const r = await pool.query<PaymentReversalRow>(
    `SELECT pr.id, pr.payment_transaction_id AS "paymentTransactionId",
            pt.property_id AS "propertyId", pt.tenant_id AS "tenantId",
            pr.amount, pr.currency, pr.created_at::date::text AS "reversedAt",
            pr.reversal_reference AS "reversalReference"
       FROM payment_reversals pr
       JOIN payment_transactions pt ON pt.id = pr.payment_transaction_id
      WHERE pr.status='completed' AND pt.property_id = ANY($1::uuid[])`,
    [propertyIds]);
  return r.rows;
}

export async function expensesForStatement(propertyIds: string[]): Promise<ExpenseRow[]> {
  if (!propertyIds.length) return [];
  const r = await pool.query<ExpenseRow>(
    `SELECT id, property_id AS "propertyId", description, category, amount, currency, status,
            approved_at::text AS "approvedAt", cancelled_at::text AS "cancelledAt", expense_date::text AS "expenseDate"
       FROM property_expenses WHERE property_id = ANY($1::uuid[])`,
    [propertyIds]);
  return r.rows;
}

export async function expensePaymentsForStatement(propertyIds: string[]): Promise<ExpensePaymentRow[]> {
  if (!propertyIds.length) return [];
  const r = await pool.query<ExpensePaymentRow>(
    `SELECT ep.id, ep.expense_id AS "expenseId", e.property_id AS "propertyId", ep.amount, ep.currency,
            ep.status, ep.payment_date::text AS "paymentDate", ep.reversed_at::text AS "reversedAt"
       FROM expense_payments ep
       JOIN property_expenses e ON e.id = ep.expense_id
      WHERE e.property_id = ANY($1::uuid[])`,
    [propertyIds]);
  return r.rows;
}

export interface LedgerBalance { accountCode: string; currency: string; balance: string }
/** Global ledger balance per account+currency (debit - credit), in cents string. */
export async function ledgerBalances(): Promise<LedgerBalance[]> {
  const r = await pool.query<LedgerBalance>(
    `SELECT account_code AS "accountCode", currency,
            (COALESCE(SUM(debit),0) - COALESCE(SUM(credit),0))::text AS balance
       FROM journal_entry_lines GROUP BY account_code, currency`);
  return r.rows;
}

export async function openReconciliationExceptions(): Promise<number> {
  const r = await pool.query<{ c: string }>(`SELECT COUNT(*) c FROM reconciliation_exceptions WHERE status IN ('open','under_review')`);
  return Number(r.rows[0]?.c ?? 0);
}

/** Global per-currency source aggregates for the portfolio ledger tie-out. */
export async function globalSourceSums(): Promise<{
  payments: Array<{ currency: string; amount: string }>;
  paymentReversals: Array<{ currency: string; amount: string }>;
  expensePayments: Array<{ currency: string; amount: string }>;
  approvedExpenses: Array<{ currency: string; amount: string }>;
  allocations: Array<{ currency: string; amount: string }>;
  invoiced: Array<{ currency: string; amount: string }>;
}> {
  const [payments, paymentReversals, expensePayments, approvedExpenses, allocations, invoiced] = await Promise.all([
    pool.query<{ currency: string; amount: string }>(`SELECT currency, COALESCE(SUM(amount),0)::text AS amount FROM payment_transactions WHERE status IN ('completed','reversed') GROUP BY currency`),
    pool.query<{ currency: string; amount: string }>(`SELECT currency, COALESCE(SUM(amount),0)::text AS amount FROM payment_reversals WHERE status='completed' GROUP BY currency`),
    pool.query<{ currency: string; amount: string }>(`SELECT currency, COALESCE(SUM(amount),0)::text AS amount FROM expense_payments WHERE status='completed' GROUP BY currency`),
    pool.query<{ currency: string; amount: string }>(`SELECT currency, COALESCE(SUM(amount),0)::text AS amount FROM property_expenses WHERE status IN ('approved','partially_paid','paid') GROUP BY currency`),
    pool.query<{ currency: string; amount: string }>(`SELECT currency, COALESCE(SUM(amount_allocated),0)::text AS amount FROM payment_allocations WHERE status='active' GROUP BY currency`),
    pool.query<{ currency: string; amount: string }>(
      `WITH movements AS (
         SELECT currency, total_amount AS amount FROM invoices WHERE status <> 'void'
         UNION ALL
         SELECT a.currency, -l.amount AS amount
           FROM utility_billing_adjustment_lines l
           JOIN utility_billing_adjustments a ON a.id=l.adjustment_id
          WHERE l.adjustment_type='credit'
       )
       SELECT currency, COALESCE(SUM(amount),0)::text AS amount
         FROM movements GROUP BY currency`),
  ]);
  return { payments: payments.rows, paymentReversals: paymentReversals.rows, expensePayments: expensePayments.rows, approvedExpenses: approvedExpenses.rows, allocations: allocations.rows, invoiced: invoiced.rows };
}

/** Global CASH ledger balance per currency as of an exclusive date (posted_at < asOf). */
export async function ledgerCashByDate(asOf: string): Promise<Array<{ currency: string; balance: string }>> {
  const r = await pool.query<{ currency: string; balance: string }>(
    `SELECT jel.currency, (COALESCE(SUM(jel.debit),0) - COALESCE(SUM(jel.credit),0))::text AS balance
       FROM journal_entry_lines jel
       JOIN journal_entries je ON je.id = jel.journal_entry_id
      WHERE jel.account_code='CASH' AND je.posted_at < $1
      GROUP BY jel.currency`, [asOf]);
  return r.rows;
}

/** Global operational cash movement per currency over [start,end) from source records. */
export async function globalCashMovement(start: string, end: string): Promise<Array<{ currency: string; amount: string }>> {
  const r = await pool.query<{ currency: string; amount: string }>(
    `WITH movements AS (
        SELECT currency, amount AS movement FROM payment_transactions
         WHERE status IN ('completed','reversed') AND payment_date >= $1 AND payment_date < $2
        UNION ALL
        SELECT currency, -amount AS movement FROM payment_reversals
         WHERE status='completed' AND created_at >= $1::date AND created_at < $2::date
        UNION ALL
        SELECT currency, -amount AS movement FROM expense_payments
         WHERE status IN ('completed','reversed') AND payment_date >= $1 AND payment_date < $2
        UNION ALL
        SELECT currency, amount AS movement FROM expense_payments
         WHERE status='reversed' AND reversed_at >= $1 AND reversed_at < $2
     )
     SELECT currency, COALESCE(SUM(movement),0)::text AS amount
       FROM movements GROUP BY currency`,
    [start, end]);
  return r.rows;
}

// ---- Persistence ----
export interface StatementInsert {
  reference: string; scope: string; propertyId: string | null; propertyIds: string[];
  organisationId: string | null; periodStart: string; periodEnd: string; currencies: unknown;
  snapshot: unknown; reconciliationStatus: string; status: string; version: number;
  supersedesId: string | null; correctionReason: string | null; generatedBy: string;
}
export async function insertStatement(client: PoolClient, s: StatementInsert): Promise<{ id: string }> {
  const r = await client.query<{ id: string }>(
    `INSERT INTO financial_statements
       (reference, scope, property_id, property_ids, organisation_id, period_start, period_end,
        currencies, snapshot, reconciliation_status, status, version, supersedes_id, correction_reason, generated_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
    [s.reference, s.scope, s.propertyId, s.propertyIds, s.organisationId, s.periodStart, s.periodEnd,
      JSON.stringify(s.currencies), JSON.stringify(s.snapshot), s.reconciliationStatus, s.status, s.version,
      s.supersedesId, s.correctionReason, s.generatedBy]);
  return r.rows[0]!;
}
export async function markSuperseded(client: PoolClient, id: string): Promise<void> {
  await client.query(`UPDATE financial_statements SET status='superseded', updated_at=NOW() WHERE id=$1`, [id]);
}
/** Supersede any currently-issued statement for the same scope+period (reissue). */
export async function supersedeScope(client: PoolClient, propertyIds: string[], periodStart: string, periodEnd: string): Promise<void> {
  await client.query(
    `UPDATE financial_statements SET status='superseded', updated_at=NOW()
      WHERE status='issued' AND property_ids=$1::uuid[] AND period_start=$2 AND period_end=$3`,
    [propertyIds, periodStart, periodEnd]);
}
export async function getStatement(id: string) {
  const r = await pool.query(`SELECT * FROM financial_statements WHERE id=$1`, [id]);
  return r.rows[0] as Record<string, unknown> | undefined;
}
export async function listStatements(filter: { propertyId?: string; status?: string; limit: number; offset: number }) {
  const where: string[] = []; const params: unknown[] = [];
  if (filter.propertyId) { params.push(filter.propertyId); where.push(`(property_id = $${params.length} OR $${params.length}::uuid = ANY(property_ids))`); }
  if (filter.status) { params.push(filter.status); where.push(`status = $${params.length}`); }
  params.push(filter.limit, filter.offset);
  const r = await pool.query(
    `SELECT id, reference, scope, property_id AS "propertyId", period_start::text AS "periodStart",
            period_end::text AS "periodEnd", status, version, reconciliation_status AS "reconciliationStatus",
            generated_at AS "generatedAt", generated_by AS "generatedBy"
       FROM financial_statements ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY generated_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
  return r.rows;
}
export async function latestVersionForScope(propertyIds: string[], periodStart: string, periodEnd: string) {
  const r = await pool.query<{ version: string }>(
    `SELECT MAX(version) AS version FROM financial_statements
      WHERE property_ids = $1::uuid[] AND period_start=$2 AND period_end=$3`, [propertyIds, periodStart, periodEnd]);
  return Number(r.rows[0]?.version ?? 0);
}
export async function insertExport(input: {
  statementId: string; version: number; format: string; mime: string; content: string; createdBy: string;
}): Promise<{ id: string }> {
  const r = await pool.query<{ id: string }>(
    `INSERT INTO financial_statement_exports (statement_id, version, format, mime, content, created_by)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [input.statementId, input.version, input.format, input.mime, input.content, input.createdBy]);
  return r.rows[0]!;
}
export async function getExport(statementId: string, version: number, format: string) {
  const r = await pool.query(`SELECT * FROM financial_statement_exports WHERE statement_id=$1 AND version=$2 AND format=$3 ORDER BY created_at DESC LIMIT 1`,
    [statementId, version, format]);
  return r.rows[0] as Record<string, unknown> | undefined;
}
export async function logAccess(input: { statementId: string; userId: string; action: string; detail?: Record<string, unknown> }): Promise<void> {
  await pool.query(`INSERT INTO financial_statement_access (statement_id, user_id, action, detail) VALUES ($1,$2,$3,$4)`,
    [input.statementId, input.userId, input.action, JSON.stringify(input.detail ?? {})]);
}
export { inArray };