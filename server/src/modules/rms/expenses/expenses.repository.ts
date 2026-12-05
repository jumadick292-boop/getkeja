// Property expenses repository (Task 14.5). Reuses the existing property_expenses
// table (078, extended by 139) and the financial ledger. Money is integer cents
// via billing.calculations; no float totals; currency is never mixed.
import type { PoolClient } from 'pg';
import { pool } from '../../../db/pool.js';

export interface ExpenseRow {
  id: string;
  propertyId: string;
  unitId: string | null;
  expenseCategoryId: string | null;
  category: string;
  description: string;
  amount: string;
  currency: string;
  expenseDate: string;
  dueDate: string | null;
  status: string;
  recurrence: string;
  supplierId: string | null;
  vendorName: string | null;
  referenceNumber: string | null;
  receiptDocumentUrl: string | null;
  attachmentDocumentId: string | null;
  organisationId: string | null;
  notes: string | null;
  createdBy: string;
  approvedBy: string | null;
  approvedAt: Date | null;
  rejectionReason: string | null;
  cancelledAt: Date | null;
  cancelledBy: string | null;
  cancellationReason: string | null;
  recurrenceScheduleId: string | null;
  utilityProviderId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const COLS = `
  id, property_id AS "propertyId", unit_id AS "unitId", expense_category_id AS "expenseCategoryId",
  category, description, amount, currency, expense_date::text AS "expenseDate", due_date::text AS "dueDate",
  status, recurrence, supplier_id AS "supplierId", vendor_name AS "vendorName",
  reference_number AS "referenceNumber", receipt_document_url AS "receiptDocumentUrl",
  attachment_document_id AS "attachmentDocumentId", organisation_id AS "organisationId", notes,
  created_by AS "createdBy", approved_by AS "approvedBy", approved_at AS "approvedAt",
  rejection_reason AS "rejectionReason", cancelled_at AS "cancelledAt", cancelled_by AS "cancelledBy",
  cancellation_reason AS "cancellationReason", recurrence_schedule_id AS "recurrenceScheduleId",
  utility_provider_id AS "utilityProviderId",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

export async function createExpense(client: PoolClient, input: {
  propertyId: string; unitId: string | null; expenseCategoryId: string | null; category: string;
  description: string; amount: number; currency: string; expenseDate: string; dueDate: string | null;
  recurrence: string; supplierId: string | null; vendorName: string | null; referenceNumber: string | null;
  attachmentDocumentId: string | null; organisationId: string | null; notes: string | null;
  createdBy: string; recurrenceScheduleId: string | null; utilityProviderId?: string | null;
}): Promise<ExpenseRow> {
  const r = await client.query<ExpenseRow>(
    `INSERT INTO property_expenses (property_id, unit_id, expense_category_id, category, description, amount, currency,
       expense_date, due_date, recurrence, supplier_id, vendor_name, reference_number, attachment_document_id,
       organisation_id, notes, created_by, recurrence_schedule_id, utility_provider_id, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,'draft')
     RETURNING ${COLS}`,
    [input.propertyId, input.unitId, input.expenseCategoryId, input.category, input.description, input.amount,
      input.currency, input.expenseDate, input.dueDate, input.recurrence, input.supplierId, input.vendorName,
      input.referenceNumber, input.attachmentDocumentId, input.organisationId, input.notes, input.createdBy,
      input.recurrenceScheduleId, input.utilityProviderId ?? null],
  );
  return r.rows[0]!;
}

export async function getExpense(id: string): Promise<ExpenseRow | null> {
  const r = await pool.query<ExpenseRow>(`SELECT ${COLS} FROM property_expenses WHERE id=$1`, [id]);
  return r.rows[0] ?? null;
}

export async function listExpenses(filters: {
  propertyId?: string; unitId?: string; expenseCategoryId?: string; supplierId?: string;
  status?: string; currency?: string; from?: string; to?: string; limit: number; offset: number;
}): Promise<ExpenseRow[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (clause: string, val: unknown) => { params.push(val); where.push(`${clause} $${params.length}`); };
  if (filters.propertyId) add('property_id =', filters.propertyId);
  if (filters.unitId) add('unit_id =', filters.unitId);
  if (filters.expenseCategoryId) add('expense_category_id =', filters.expenseCategoryId);
  if (filters.supplierId) add('supplier_id =', filters.supplierId);
  if (filters.status) add('status =', filters.status);
  if (filters.currency) add('currency =', filters.currency);
  if (filters.from) add('expense_date >=', filters.from);
  if (filters.to) add('expense_date <=', filters.to);
  params.push(filters.limit, filters.offset);
  const r = await pool.query<ExpenseRow>(
    `SELECT ${COLS} FROM property_expenses ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY expense_date DESC, created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return r.rows;
}

export async function updateExpense(client: PoolClient, id: string, patch: {
  description?: string; amount?: number; currency?: string; expenseDate?: string; dueDate?: string | null;
  expenseCategoryId?: string | null; category?: string; supplierId?: string | null; vendorName?: string | null;
  referenceNumber?: string | null; attachmentDocumentId?: string | null; notes?: string | null; unitId?: string | null;
  utilityProviderId?: string | null;
}, updatedBy: string): Promise<ExpenseRow> {
  const r = await client.query<ExpenseRow>(
    `UPDATE property_expenses SET
       description = COALESCE($2, description),
       amount = COALESCE($3, amount),
       currency = COALESCE($4, currency),
       expense_date = COALESCE($5, expense_date),
       due_date = CASE WHEN $6::date IS NULL THEN due_date ELSE $6::date END,
       expense_category_id = CASE WHEN $7::uuid IS NULL THEN expense_category_id ELSE $7::uuid END,
       category = COALESCE($8, category),
       supplier_id = CASE WHEN $9::uuid IS NULL THEN supplier_id ELSE $9::uuid END,
       vendor_name = CASE WHEN $10::text IS NULL THEN vendor_name ELSE $10::text END,
       reference_number = CASE WHEN $11::text IS NULL THEN reference_number ELSE $11::text END,
       attachment_document_id = CASE WHEN $12::uuid IS NULL THEN attachment_document_id ELSE $12::uuid END,
       notes = CASE WHEN $13::text IS NULL THEN notes ELSE $13::text END,
       unit_id = CASE WHEN $14::uuid IS NULL THEN unit_id ELSE $14::uuid END,
       utility_provider_id = CASE WHEN $16::uuid IS NULL THEN utility_provider_id ELSE $16::uuid END,
       updated_by = $15, updated_at = NOW()
     WHERE id=$1
     RETURNING ${COLS}`,
    [id, patch.description ?? null, patch.amount ?? null, patch.currency ?? null, patch.expenseDate ?? null,
      patch.dueDate === undefined ? null : patch.dueDate, patch.expenseCategoryId === undefined ? null : patch.expenseCategoryId,
      patch.category ?? null, patch.supplierId === undefined ? null : patch.supplierId,
      patch.vendorName === undefined ? null : patch.vendorName,
      patch.referenceNumber === undefined ? null : patch.referenceNumber,
      patch.attachmentDocumentId === undefined ? null : patch.attachmentDocumentId,
      patch.notes === undefined ? null : patch.notes,
      patch.unitId === undefined ? null : patch.unitId, updatedBy,
      patch.utilityProviderId === undefined ? null : patch.utilityProviderId],
  );
  return r.rows[0]!;
}

export async function setStatus(client: PoolClient, id: string, status: string, extra?: {
  approvedBy?: string; rejectionReason?: string; cancelledBy?: string; cancellationReason?: string;
}): Promise<void> {
  const isApproved = status === 'approved';
  const isCancelled = status === 'cancelled';
  await client.query(
    `UPDATE property_expenses SET status=$2,
       approved_by = COALESCE($3, approved_by),
       approved_at = CASE WHEN $7 THEN NOW() ELSE approved_at END,
       rejection_reason = COALESCE($4, rejection_reason),
       cancelled_at = CASE WHEN $8 THEN NOW() ELSE cancelled_at END,
       cancelled_by = COALESCE($5, cancelled_by),
       cancellation_reason = COALESCE($6, cancellation_reason),
       updated_at = NOW()
     WHERE id=$1`,
    [id, status, extra?.approvedBy ?? null, extra?.rejectionReason ?? null, extra?.cancelledBy ?? null, extra?.cancellationReason ?? null, isApproved, isCancelled],
  );
}

export async function logActivity(client: PoolClient | null, input: {
  expenseId: string | null; propertyId: string | null; action: string; actor: string | null; detail: Record<string, unknown>;
}): Promise<void> {
  const q = client ?? pool;
  await q.query(
    `INSERT INTO expense_activity (expense_id, property_id, action, actor, detail) VALUES ($1,$2,$3,$4,$5)`,
    [input.expenseId, input.propertyId, input.action, input.actor, JSON.stringify(input.detail)],
  );
}

export async function listActivity(filters: { propertyId?: string; expenseId?: string; limit: number; offset: number }) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filters.propertyId) { params.push(filters.propertyId); where.push(`property_id = $${params.length}`); }
  if (filters.expenseId) { params.push(filters.expenseId); where.push(`expense_id = $${params.length}`); }
  params.push(filters.limit, filters.offset);
  const r = await pool.query(
    `SELECT id, expense_id AS "expenseId", action, actor, detail, created_at AS "createdAt"
       FROM expense_activity ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return r.rows;
}

// ---- Suppliers ----
export async function createSupplier(client: PoolClient, input: {
  name: string; contactName: string | null; contactPhone: string | null; contactEmail: string | null;
  reference: string | null; notes: string | null; createdBy: string;
}) {
  const r = await client.query(
    `INSERT INTO expense_suppliers (name, contact_name, contact_phone, contact_email, reference, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     RETURNING id, name, contact_name AS "contactName", contact_phone AS "contactPhone", contact_email AS "contactEmail",
       reference, notes, is_active AS "isActive"`,
    [input.name, input.contactName, input.contactPhone, input.contactEmail, input.reference, input.notes, input.createdBy],
  );
  return r.rows[0];
}
export async function listSuppliers() {
  const r = await pool.query(
    `SELECT id, name, contact_name AS "contactName", contact_phone AS "contactPhone", contact_email AS "contactEmail",
            reference, is_active AS "isActive" FROM expense_suppliers ORDER BY name ASC`,
  );
  return r.rows;
}

// ---- Payments ----
export interface PaymentRow {
  id: string; expenseId: string; amount: string; currency: string; paymentMethod: string;
  paymentDate: string; reference: string | null; providerTransactionId: string | null;
  documentId: string | null; status: string; reversedAt: Date | null; reversalOfId: string | null;
  createdBy: string; createdAt: Date;
}
const PAY_COLS = `id, expense_id AS "expenseId", amount, currency, payment_method AS "paymentMethod",
  payment_date::text AS "paymentDate", reference, provider_transaction_id AS "providerTransactionId",
  document_id AS "documentId", status, reversed_at AS "reversedAt", reversal_of_id AS "reversalOfId",
  created_by AS "createdBy", created_at AS "createdAt"`;

export async function createPayment(client: PoolClient, input: {
  expenseId: string; amount: number; currency: string; paymentMethod: string; paymentDate: string;
  reference: string | null; providerTransactionId: string | null; documentId: string | null;
  idempotencyKey: string; sourceEvent: string; notes: string | null; createdBy: string;
}): Promise<{ payment: PaymentRow; created: boolean }> {
  const r = await client.query<PaymentRow>(
    `INSERT INTO expense_payments (expense_id, amount, currency, payment_method, payment_date, reference,
       provider_transaction_id, document_id, idempotency_key, source_event, notes, created_by, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'completed')
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING ${PAY_COLS}`,
    [input.expenseId, input.amount, input.currency, input.paymentMethod, input.paymentDate, input.reference,
      input.providerTransactionId, input.documentId, input.idempotencyKey, input.sourceEvent, input.notes, input.createdBy],
  );
  if (!r.rows[0]) {
    const existing = await pool.query<PaymentRow>(`SELECT ${PAY_COLS} FROM expense_payments WHERE idempotency_key=$1`, [input.idempotencyKey]);
    return { payment: existing.rows[0]!, created: false };
  }
  return { payment: r.rows[0]!, created: true };
}

export async function listPayments(expenseId: string): Promise<PaymentRow[]> {
  const r = await pool.query<PaymentRow>(`SELECT ${PAY_COLS} FROM expense_payments WHERE expense_id=$1 ORDER BY created_at ASC`, [expenseId]);
  return r.rows;
}

export async function getPayment(id: string): Promise<PaymentRow | null> {
  const r = await pool.query<PaymentRow>(`SELECT ${PAY_COLS} FROM expense_payments WHERE id=$1`, [id]);
  return r.rows[0] ?? null;
}

/** Sum of active (completed) payments for an expense in its currency, in cents. */
export async function activePaidCents(expenseId: string): Promise<bigint> {
  const r = await pool.query<{ total: string | null }>(
    `SELECT SUM(amount) AS total FROM expense_payments WHERE expense_id=$1 AND status='completed'`,
    [expenseId],
  );
  const { toCents } = await import('../billing/billing.calculations.js');
  return toCents(r.rows[0]?.total ?? 0);
}

/** Client-aware active paid sum (call inside a transaction with the expense row locked). */
export async function activePaidCentsClient(client: PoolClient, expenseId: string): Promise<bigint> {
  const r = await client.query<{ total: string | null }>(
    `SELECT SUM(amount) AS total FROM expense_payments WHERE expense_id=$1 AND status='completed'`,
    [expenseId],
  );
  const { toCents } = await import('../billing/billing.calculations.js');
  return toCents(r.rows[0]?.total ?? 0);
}

/** Lock an expense row for update (serializes concurrent payments/approvals). */
export async function lockExpense(client: PoolClient, id: string): Promise<void> {
  await client.query(`SELECT id FROM property_expenses WHERE id=$1 FOR UPDATE`, [id]);
}

export async function markPaymentReversed(client: PoolClient, id: string): Promise<void> {
  await client.query(`UPDATE expense_payments SET status='reversed', reversed_at=NOW() WHERE id=$1`, [id]);
}

// ---- Recurring schedules ----
export interface ScheduleRow {
  id: string; propertyId: string; unitId: string | null; expenseCategoryId: string | null; supplierId: string | null;
  organisationId: string | null; description: string; amount: string; currency: string; frequency: string;
  startDate: string; endDate: string | null; nextGenerationDate: string; status: string;
  lastGeneratedKey: string | null; createdBy: string;
}
const SCH_COLS = `id, property_id AS "propertyId", unit_id AS "unitId", expense_category_id AS "expenseCategoryId",
  supplier_id AS "supplierId", organisation_id AS "organisationId", description, amount, currency, frequency,
  start_date::text AS "startDate", end_date::text AS "endDate", next_generation_date::text AS "nextGenerationDate",
  status, last_generated_key AS "lastGeneratedKey", created_by AS "createdBy"`;

export async function createSchedule(client: PoolClient, input: {
  propertyId: string; unitId: string | null; expenseCategoryId: string | null; supplierId: string | null;
  organisationId: string | null; description: string; amount: number; currency: string; frequency: string;
  startDate: string; endDate: string | null; nextGenerationDate: string; createdBy: string;
}): Promise<ScheduleRow> {
  const r = await client.query<ScheduleRow>(
    `INSERT INTO expense_recurring_schedules (property_id, unit_id, expense_category_id, supplier_id, organisation_id,
       description, amount, currency, frequency, start_date, end_date, next_generation_date, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING ${SCH_COLS}`,
    [input.propertyId, input.unitId, input.expenseCategoryId, input.supplierId, input.organisationId, input.description,
      input.amount, input.currency, input.frequency, input.startDate, input.endDate, input.nextGenerationDate, input.createdBy],
  );
  return r.rows[0]!;
}
export async function listSchedules(propertyId?: string): Promise<ScheduleRow[]> {
  const params: unknown[] = [];
  let where = '';
  if (propertyId) { params.push(propertyId); where = `WHERE property_id = $1`; }
  const r = await pool.query<ScheduleRow>(`SELECT ${SCH_COLS} FROM expense_recurring_schedules ${where} ORDER BY next_generation_date ASC`, params);
  return r.rows;
}
export async function getSchedule(id: string): Promise<ScheduleRow | null> {
  const r = await pool.query<ScheduleRow>(`SELECT ${SCH_COLS} FROM expense_recurring_schedules WHERE id=$1`, [id]);
  return r.rows[0] ?? null;
}
/** Lock and read a schedule row (fresh, post-lock) to serialize generation. */
export async function lockSchedule(client: PoolClient, id: string): Promise<ScheduleRow | null> {
  const r = await client.query<ScheduleRow>(
    `SELECT ${SCH_COLS} FROM expense_recurring_schedules WHERE id=$1 FOR UPDATE`, [id]);
  return r.rows[0] ?? null;
}
export async function setScheduleStatus(client: PoolClient, id: string, status: string): Promise<void> {
  await client.query(`UPDATE expense_recurring_schedules SET status=$2, updated_at=NOW() WHERE id=$1`, [id, status]);
}
export async function setScheduleNext(client: PoolClient, id: string, nextDate: string, lastKey: string): Promise<void> {
  await client.query(`UPDATE expense_recurring_schedules SET next_generation_date=$2, last_generated_key=$3, updated_at=NOW() WHERE id=$1`, [id, nextDate, lastKey]);
}
export async function findDueSchedules(today: string): Promise<ScheduleRow[]> {
  const r = await pool.query<ScheduleRow>(
    `SELECT ${SCH_COLS} FROM expense_recurring_schedules WHERE status='active' AND next_generation_date <= $1 ORDER BY next_generation_date ASC`,
    [today],
  );
  return r.rows;
}

// ---- Reports (per-currency; no cross-currency aggregation) ----
export async function reportByCategory(filters: {
  propertyId?: string; from?: string; to?: string;
}): Promise<Array<{ categoryId: string | null; categoryName: string | null; currency: string; total: string; count: string }>> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filters.propertyId) { params.push(filters.propertyId); where.push(`e.property_id = $${params.length}`); }
  if (filters.from) { params.push(filters.from); where.push(`e.expense_date >= $${params.length}`); }
  if (filters.to) { params.push(filters.to); where.push(`e.expense_date <= $${params.length}`); }
  const r = await pool.query(
    `SELECT e.expense_category_id AS "categoryId", c.name AS "categoryName", e.currency,
            SUM(e.amount) AS total, COUNT(*) AS count
       FROM property_expenses e LEFT JOIN expense_categories c ON c.id = e.expense_category_id
      WHERE e.status <> 'cancelled' ${where.length ? `AND ${where.join(' AND ')}` : ''}
      GROUP BY e.expense_category_id, c.name, e.currency ORDER BY total DESC`,
    params,
  );
  return r.rows;
}

export async function reportByProperty(filters: { from?: string; to?: string }) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filters.from) { params.push(filters.from); where.push(`e.expense_date >= $${params.length}`); }
  if (filters.to) { params.push(filters.to); where.push(`e.expense_date <= $${params.length}`); }
  const r = await pool.query(
    `SELECT e.property_id AS "propertyId", e.currency, SUM(e.amount) AS total, COUNT(*) AS count
       FROM property_expenses e WHERE e.status <> 'cancelled' ${where.length ? `AND ${where.join(' AND ')}` : ''}
      GROUP BY e.property_id, e.currency ORDER BY total DESC`,
    params,
  );
  return r.rows;
}

/** Paid vs outstanding per currency for a property (outstanding = amount - active payments). */
export async function reportPaidOutstanding(propertyId: string) {
  const r = await pool.query<{ currency: string; total: string; paid: string }>(
    `SELECT e.currency,
            SUM(e.amount) AS total,
            COALESCE(SUM(COALESCE((SELECT SUM(p.amount) FROM expense_payments p
                 WHERE p.expense_id = e.id AND p.status='completed'),0)),0) AS paid
       FROM property_expenses e
      WHERE e.property_id = $1 AND e.status IN ('approved','partially_paid','paid')
      GROUP BY e.currency`,
    [propertyId],
  );
  return r.rows;
}