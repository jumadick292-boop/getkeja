// Arrears repository (Task 14.4). Arrears are derived from invoices; this
// repository reads authoritative invoices/allocations and persists promises,
// disputes, reminders and activity. No duplicate balance store.
import type { PoolClient } from 'pg';
import { pool } from '../../../db/pool.js';

export interface ArrearsInvoice {
  id: string;
  invoiceNumber: string;
  propertyId: string;
  unitId: string | null;
  tenantId: string | null;
  tenancyId: string | null;
  status: string;
  currency: string;
  dueDate: string;
  totalAmount: string;
  amountPaid: string;
  amountOutstanding: string;
}

const PAYABLE = ['issued', 'sent', 'partially_paid', 'overdue'];

const ARREARS_INVOICE_COLS = `
  id, invoice_number AS "invoiceNumber", property_id AS "propertyId",
  unit_id AS "unitId", tenant_id AS "tenantId", tenancy_id AS "tenancyId",
  status, currency, due_date::text AS "dueDate",
  total_amount AS "totalAmount", amount_paid AS "amountPaid",
  amount_outstanding AS "amountOutstanding"`;

export async function listPayableInvoices(filters: {
  propertyId?: string; tenancyId?: string; tenantId?: string; limit: number; offset: number;
}): Promise<ArrearsInvoice[]> {
  const where: string[] = [`status = ANY($1::invoice_status[])`, `amount_outstanding > 0`];
  const params: unknown[] = [PAYABLE];
  if (filters.propertyId) { params.push(filters.propertyId); where.push(`property_id = $${params.length}`); }
  if (filters.tenancyId) { params.push(filters.tenancyId); where.push(`tenancy_id = $${params.length}`); }
  if (filters.tenantId) { params.push(filters.tenantId); where.push(`tenant_id = $${params.length}`); }
  params.push(filters.limit, filters.offset);
  const r = await pool.query<ArrearsInvoice>(
    `SELECT ${ARREARS_INVOICE_COLS} FROM invoices WHERE ${where.join(' AND ')}
     ORDER BY due_date ASC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return r.rows;
}

export async function listPayableInvoicesAll(filters: {
  propertyId?: string; tenancyId?: string; tenantId?: string; cap?: number;
}): Promise<ArrearsInvoice[]> {
  return listPayableInvoices({ ...filters, limit: filters.cap ?? 5000, offset: 0 });
}

export async function getInvoice(invoiceId: string): Promise<ArrearsInvoice | null> {
  const r = await pool.query<ArrearsInvoice>(
    `SELECT ${ARREARS_INVOICE_COLS} FROM invoices WHERE id = $1`,
    [invoiceId],
  );
  return r.rows[0] ?? null;
}

export async function allocationsForInvoice(invoiceId: string) {
  const r = await pool.query(
    `SELECT pa.id, pa.payment_transaction_id AS "paymentTransactionId",
            pa.amount_allocated AS "amountAllocated", pa.currency, pa.status, pa.allocated_at AS "allocatedAt"
       FROM payment_allocations pa WHERE pa.invoice_id=$1 ORDER BY pa.allocated_at ASC`,
    [invoiceId],
  );
  return r.rows;
}

export async function logActivity(client: PoolClient | null, input: {
  invoiceId: string | null; propertyId: string | null; tenantId: string | null;
  action: string; actor: string | null; detail: Record<string, unknown>;
}): Promise<void> {
  const q = client ?? pool;
  await q.query(
    `INSERT INTO arrears_activity (invoice_id, property_id, tenant_id, action, actor, detail)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [input.invoiceId, input.propertyId, input.tenantId, input.action, input.actor, JSON.stringify(input.detail)],
  );
}

export async function listActivity(filters: { propertyId?: string; invoiceId?: string; tenantId?: string; limit: number; offset: number }) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filters.propertyId) { params.push(filters.propertyId); where.push(`property_id = $${params.length}`); }
  if (filters.invoiceId) { params.push(filters.invoiceId); where.push(`invoice_id = $${params.length}`); }
  if (filters.tenantId) { params.push(filters.tenantId); where.push(`tenant_id = $${params.length}`); }
  params.push(filters.limit, filters.offset);
  const r = await pool.query(
    `SELECT id, invoice_id AS "invoiceId", action, actor, detail, created_at AS "createdAt"
       FROM arrears_activity ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return r.rows;
}

// ---- Promises ----

export interface PromiseRow {
  id: string; invoiceId: string | null; tenancyId: string | null; tenantId: string | null;
  propertyId: string; amount: string; currency: string; expectedDate: string;
  note: string | null; status: string; createdBy: string; createdAt: Date;
}

export async function createPromise(client: PoolClient, input: {
  invoiceId: string | null; tenancyId: string | null; tenantId: string | null; propertyId: string;
  amount: number; currency: string; expectedDate: string; note: string | null; createdBy: string;
}): Promise<PromiseRow> {
  const r = await client.query<PromiseRow>(
    `INSERT INTO rent_promises (invoice_id, tenancy_id, tenant_id, property_id, amount, currency, expected_date, note, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING id, invoice_id AS "invoiceId", tenancy_id AS "tenancyId", tenant_id AS "tenantId",
       property_id AS "propertyId", amount, currency, expected_date AS "expectedDate", note, status, created_by AS "createdBy", created_at AS "createdAt"`,
    [input.invoiceId, input.tenancyId, input.tenantId, input.propertyId, input.amount, input.currency, input.expectedDate, input.note, input.createdBy],
  );
  return r.rows[0]!;
}

export async function listPromises(filters: { tenantId?: string; propertyId?: string; invoiceId?: string; limit: number; offset: number }) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filters.tenantId) { params.push(filters.tenantId); where.push(`tenant_id = $${params.length}`); }
  if (filters.propertyId) { params.push(filters.propertyId); where.push(`property_id = $${params.length}`); }
  if (filters.invoiceId) { params.push(filters.invoiceId); where.push(`invoice_id = $${params.length}`); }
  params.push(filters.limit, filters.offset);
  const r = await pool.query<PromiseRow>(
    `SELECT id, invoice_id AS "invoiceId", tenancy_id AS "tenancyId", tenant_id AS "tenantId",
            property_id AS "propertyId", amount, currency, expected_date AS "expectedDate", note, status,
            created_by AS "createdBy", created_at AS "createdAt"
       FROM rent_promises ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return r.rows;
}

export async function getPromise(id: string): Promise<PromiseRow | null> {
  const r = await pool.query<PromiseRow>(
    `SELECT id, invoice_id AS "invoiceId", tenancy_id AS "tenancyId", tenant_id AS "tenantId",
            property_id AS "propertyId", amount, currency, expected_date AS "expectedDate", note, status,
            created_by AS "createdBy", created_at AS "createdAt"
       FROM rent_promises WHERE id=$1`,
    [id],
  );
  return r.rows[0] ?? null;
}

export async function updatePromiseStatus(client: PoolClient | null, id: string, status: string, acceptedBy: string | null): Promise<void> {
  const q = client ?? pool;
  await q.query(
    `UPDATE rent_promises SET status=$2, accepted_by=COALESCE($3, accepted_by), updated_at=NOW() WHERE id=$1`,
    [id, status, acceptedBy],
  );
}

// ---- Disputes ----

export interface DisputeRow {
  id: string; invoiceId: string; tenancyId: string | null; tenantId: string | null; propertyId: string;
  reasonCategory: string; explanation: string; evidence: unknown; status: string;
  reviewerId: string | null; reviewerResponse: string | null; resolution: string | null;
  resolvedAt: Date | null; createdAt: Date;
}

export async function createDispute(client: PoolClient, input: {
  invoiceId: string; tenancyId: string | null; tenantId: string | null; propertyId: string;
  reasonCategory: string; explanation: string; evidence: unknown;
}): Promise<DisputeRow> {
  const r = await client.query<DisputeRow>(
    `INSERT INTO invoice_disputes (invoice_id, tenancy_id, tenant_id, property_id, reason_category, explanation, evidence)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     RETURNING id, invoice_id AS "invoiceId", tenancy_id AS "tenancyId", tenant_id AS "tenantId",
       property_id AS "propertyId", reason_category AS "reasonCategory", explanation, evidence, status,
       reviewer_id AS "reviewerId", reviewer_response AS "reviewerResponse", resolution, resolved_at AS "resolvedAt", created_at AS "createdAt"`,
    [input.invoiceId, input.tenancyId, input.tenantId, input.propertyId, input.reasonCategory, input.explanation, JSON.stringify(input.evidence ?? [])],
  );
  return r.rows[0]!;
}

export async function listDisputes(filters: { tenantId?: string; propertyId?: string; invoiceId?: string; status?: string; limit: number; offset: number }) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filters.tenantId) { params.push(filters.tenantId); where.push(`tenant_id = $${params.length}`); }
  if (filters.propertyId) { params.push(filters.propertyId); where.push(`property_id = $${params.length}`); }
  if (filters.invoiceId) { params.push(filters.invoiceId); where.push(`invoice_id = $${params.length}`); }
  if (filters.status) { params.push(filters.status); where.push(`status = $${params.length}`); }
  params.push(filters.limit, filters.offset);
  const r = await pool.query<DisputeRow>(
    `SELECT id, invoice_id AS "invoiceId", tenancy_id AS "tenancyId", tenant_id AS "tenantId",
            property_id AS "propertyId", reason_category AS "reasonCategory", explanation, evidence, status,
            reviewer_id AS "reviewerId", reviewer_response AS "reviewerResponse", resolution,
            resolved_at AS "resolvedAt", created_at AS "createdAt"
       FROM invoice_disputes ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return r.rows;
}

export async function getDispute(id: string): Promise<DisputeRow | null> {
  const r = await pool.query<DisputeRow>(
    `SELECT id, invoice_id AS "invoiceId", tenancy_id AS "tenancyId", tenant_id AS "tenantId",
            property_id AS "propertyId", reason_category AS "reasonCategory", explanation, evidence, status,
            reviewer_id AS "reviewerId", reviewer_response AS "reviewerResponse", resolution,
            resolved_at AS "resolvedAt", created_at AS "createdAt"
       FROM invoice_disputes WHERE id=$1`,
    [id],
  );
  return r.rows[0] ?? null;
}

export async function reviewDispute(client: PoolClient, id: string, input: {
  status: string; reviewerId: string; response: string | null; resolution: string | null;
}): Promise<void> {
  const final = input.status === 'resolved' || input.status === 'rejected';
  await client.query(
    `UPDATE invoice_disputes SET status=$2, reviewer_id=$3, reviewer_response=COALESCE($4, reviewer_response),
       resolution=COALESCE($5, resolution), resolved_at = CASE WHEN $6 THEN NOW() ELSE resolved_at END,
       updated_at=NOW() WHERE id=$1`,
    [id, input.status, input.reviewerId, input.response, input.resolution, final],
  );
  await client.query(
    `INSERT INTO invoice_dispute_actions (dispute_id, action, actor, note) VALUES ($1,$2,$3,$4)`,
    [id, input.status, input.reviewerId, input.response],
  );
}

export async function listDisputeActions(disputeId: string) {
  const r = await pool.query(
    `SELECT id, action, actor, note, created_at AS "createdAt"
       FROM invoice_dispute_actions WHERE dispute_id=$1 ORDER BY created_at ASC`,
    [disputeId],
  );
  return r.rows;
}

// ---- Reminders ----

export async function insertReminder(client: PoolClient, input: {
  invoiceId: string; tenantId: string | null; milestone: string; idempotencyKey: string;
}): Promise<boolean> {
  const r = await client.query<{ id: string }>(
    `INSERT INTO arrears_reminders (invoice_id, tenant_id, milestone, idempotency_key)
     VALUES ($1,$2,$3,$4) ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
    [input.invoiceId, input.tenantId, input.milestone, input.idempotencyKey],
  );
  return !!r.rows[0];
}

export async function listReminders(filters: { tenantId?: string; invoiceId?: string; limit: number; offset: number }) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filters.tenantId) { params.push(filters.tenantId); where.push(`tenant_id = $${params.length}`); }
  if (filters.invoiceId) { params.push(filters.invoiceId); where.push(`invoice_id = $${params.length}`); }
  params.push(filters.limit, filters.offset);
  const r = await pool.query(
    `SELECT id, invoice_id AS "invoiceId", milestone, status, sent_at AS "sentAt", created_at AS "createdAt"
       FROM arrears_reminders ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return r.rows;
}

// ---- Sweep helpers (worker) ----

/** Promises still open (accepted / partially fulfilled) with an invoice, for status sync. */
export async function listOpenPromises(propertyId?: string): Promise<PromiseRow[]> {
  const params: unknown[] = [];
  let where = `status IN ('accepted','partially_fulfilled') AND invoice_id IS NOT NULL`;
  if (propertyId) { params.push(propertyId); where += ` AND property_id = $${params.length}`; }
  const r = await pool.query<PromiseRow>(
    `SELECT id, invoice_id AS "invoiceId", tenancy_id AS "tenancyId", tenant_id AS "tenantId",
            property_id AS "propertyId", amount, currency, expected_date AS "expectedDate", note, status,
            created_by AS "createdBy", created_at AS "createdAt"
       FROM rent_promises WHERE ${where} ORDER BY expected_date ASC`,
    params,
  );
  return r.rows;
}

/** Invoices that had reminders but are no longer payable (resolved), lacking a resolved reminder. */
export async function listResolvedInvoicesWithReminders(propertyId?: string): Promise<Array<{ id: string; tenantId: string | null; propertyId: string; currency: string }>> {
  const params: unknown[] = [];
  let where = `i.amount_outstanding <= 0`;
  if (propertyId) { params.push(propertyId); where += ` AND i.property_id = $${params.length}`; }
  const r = await pool.query<{ id: string; tenantId: string | null; propertyId: string; currency: string }>(
    `SELECT i.id, i.tenant_id AS "tenantId", i.property_id AS "propertyId", i.currency
       FROM invoices i
      WHERE ${where}
        AND EXISTS (SELECT 1 FROM arrears_reminders r WHERE r.invoice_id = i.id)
        AND NOT EXISTS (SELECT 1 FROM arrears_reminders r2 WHERE r2.invoice_id = i.id AND r2.milestone = 'resolved')`,
    params,
  );
  return r.rows;
}

/** Withdraw a dispute (tenant or manager); append-only action log. */
export async function withdrawDispute(client: PoolClient, id: string, actor: string): Promise<void> {
  await client.query(
    `UPDATE invoice_disputes SET status='withdrawn', resolved_at=NOW(), updated_at=NOW() WHERE id=$1`,
    [id],
  );
  await client.query(
    `INSERT INTO invoice_dispute_actions (dispute_id, action, actor) VALUES ($1,'withdrawn',$2)`,
    [id, actor],
  );
}