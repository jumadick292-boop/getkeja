// Moving billing repository (Task 14.19) — tax lookup + idempotent itemised
// invoice generation for accepted moving jobs. Raw SQL via pool/PoolClient.
import { pool } from '../../../db/pool.js';
import type { PoolClient } from 'pg';

export interface TaxRateRow {
  id: string;
  name: string;
  percentage: string;
  is_inclusive: boolean;
  is_exempt: boolean;
}

export async function findActiveTaxRate(
  jurisdiction: string,
  category: string,
  at: Date,
): Promise<TaxRateRow | null> {
  const r = await pool.query<TaxRateRow>(
    `SELECT id, name, percentage, is_inclusive, is_exempt
       FROM tax_rates
      WHERE jurisdiction = $1 AND category = $2 AND is_active
        AND effective_from <= $3
        AND (effective_to IS NULL OR effective_to >= $3)
      ORDER BY effective_from DESC
      LIMIT 1`,
    [jurisdiction, category, at.toISOString().slice(0, 10)],
  );
  return r.rows[0] ?? null;
}

// Count of active matching rates (for multiple-match detection / tests).
export async function countActiveTaxRates(jurisdiction: string, category: string, at: Date): Promise<number> {
  const r = await pool.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM tax_rates
      WHERE jurisdiction = $1 AND category = $2 AND is_active
        AND effective_from <= $3 AND (effective_to IS NULL OR effective_to >= $3)`,
    [jurisdiction, category, at.toISOString().slice(0, 10)],
  );
  return Number(r.rows[0]?.count ?? 0);
}

export interface DepositConfig { deposit_type: string; deposit_value: string }
export async function loadDepositConfig(providerProfileId: string): Promise<DepositConfig | null> {
  const r = await pool.query<DepositConfig>(
    `SELECT deposit_type, deposit_value::text AS deposit_value FROM moving_company_profiles WHERE provider_profile_id = $1`,
    [providerProfileId],
  );
  return r.rows[0] ?? null;
}

export function computeDepositDue(total: number, cfg: DepositConfig | null): number {
  if (!cfg || cfg.deposit_type === 'none') return 0;
  const value = Number(cfg.deposit_value);
  switch (cfg.deposit_type) {
    case 'fixed':
      return Math.min(round2(value), total);
    case 'percentage':
      return round2(total * (value / 100));
    case 'full':
      return round2(total);
    default:
      return 0;
  }
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export async function confirmInvoiceTax(
  client: PoolClient,
  invoiceId: string,
  newStatus: string,
  taxRateId: string | null,
  reason: string | null,
  changedBy: string,
): Promise<void> {
  const prev = await client.query<{ tax_status: string }>(
    `SELECT tax_status FROM invoices WHERE id = $1 FOR UPDATE`, [invoiceId],
  );
  const previous = prev.rows[0]?.tax_status ?? 'tax_unconfirmed';
  await client.query(
    `UPDATE invoices SET tax_status = $2::invoice_tax_status, tax_confirmed_by = $3,
       tax_confirmed_at = NOW(), tax_reason = $4, updated_at = NOW() WHERE id = $1`,
    [invoiceId, newStatus, changedBy, reason],
  );
  await client.query(
    `INSERT INTO tax_confirmation_history (invoice_id, previous_status, new_status, tax_rate_id, reason, changed_by)
     VALUES ($1,$2::invoice_tax_status,$3::invoice_tax_status,$4,$5,$6)`,
    [invoiceId, previous, newStatus, taxRateId, reason, changedBy],
  );
}

export interface AcceptedQuotationSnapshot {
  id: string;
  version: number;
  total: number;
  currency: string;
  items: { description: string; quantity: number; unit_price: number; amount: number }[];
}

export async function loadAcceptedQuotation(client: PoolClient, requestId: string): Promise<AcceptedQuotationSnapshot | null> {
  const q = await client.query<{
    id: string;
    version: number;
    total: string;
    currency: string;
  }>(
    `SELECT id, version_number AS version, total_amount::text AS total, currency
       FROM service_quotations
      WHERE service_request_id = $1 AND status = 'accepted'
      ORDER BY version_number DESC
      LIMIT 1`,
    [requestId],
  );
  if (!q.rows[0]) return null;
  const items = await client.query<{ description: string; quantity: number; unit_price: string; amount: string }>(
    `SELECT description, quantity, unit_price::text AS unit_price, amount::text AS amount
       FROM service_quotation_items WHERE quotation_id = $1 ORDER BY sort_order`,
    [q.rows[0].id],
  );
  return {
    id: q.rows[0].id,
    version: q.rows[0].version,
    total: Number(q.rows[0].total),
    currency: q.rows[0].currency,
    items: items.rows.map((i) => ({
      description: i.description,
      quantity: i.quantity,
      unit_price: Number(i.unit_price),
      amount: Number(i.amount),
    })),
  };
}

export interface MovingInvoiceInput {
  movingJobId: string;
  serviceRequestId: string;
  customerUserId: string;
  quotationId: string;
  quotationVersion: number;
  currency: string;
  subtotal: number;
  taxAmount: number;
  total: number;
  taxRateId: string | null;
  taxStatus: string;
  depositDue: number;
  taxBreakdown: unknown[];
  items: { description: string; amount: number; taxAmount: number; taxRate: number }[];
}

// Returns the created invoice id, or null if an invoice already exists for this
// billing event (idempotent via uq_invoices_moving_job_event).
export async function insertMovingInvoice(client: PoolClient, row: MovingInvoiceInput): Promise<string | null> {
  const invoiceNumber = `MOV-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  const now = new Date();
  const due = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const r = await client.query<{ id: string }>(
    `INSERT INTO invoices
       (invoice_number, status, currency, billing_period_start, billing_period_end, due_date,
        subtotal, tax_amount, total_amount, amount_paid, amount_outstanding,
        moving_job_id, service_request_id, customer_user_id, quotation_id, quotation_version,
        tax_rate_id, tax_status, deposit_due, tax_breakdown, source, source_event, created_by)
     VALUES ($1,'issued',$2,$3,$3,$4,$5,$6,$7,0,$7,$8,$9,$10,$11,$12,$13,$14::invoice_tax_status,$15,$16,'moving','job_confirmed',$10)
     ON CONFLICT (moving_job_id, source_event) WHERE moving_job_id IS NOT NULL AND source_event IS NOT NULL
       DO NOTHING
     RETURNING id`,
    [
      invoiceNumber, row.currency,
      now.toISOString().slice(0, 10),
      due.toISOString().slice(0, 10),
      row.subtotal, row.taxAmount, row.total,
      row.movingJobId, row.serviceRequestId, row.customerUserId,
      row.quotationId, row.quotationVersion, row.taxRateId,
      row.taxStatus, row.depositDue,
      JSON.stringify(row.taxBreakdown),
    ],
  );
  if (!r.rows[0]) return null;
  const invoiceId = r.rows[0].id;

  for (const item of row.items) {
    await client.query(
      `INSERT INTO invoice_items (invoice_id, charge_type, description, amount, currency, quantity, unit_price, tax_amount, tax_rate)
       VALUES ($1,'service_charge',$2,$3,$4,1,$3,$5,$6)`,
      [invoiceId, item.description, item.amount, row.currency, item.taxAmount, item.taxRate],
    );
  }
  return invoiceId;
}