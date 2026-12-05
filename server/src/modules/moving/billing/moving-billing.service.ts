// Moving billing service (Task 14.19) — generate an itemised, tax-aware,
// idempotent invoice for an accepted moving job, using the accepted quotation
// snapshot (never the live price list). Reuses the existing invoices /
// invoice_items / outbox infrastructure.
import type { PoolClient } from 'pg';
import { pool } from '../../../db/pool.js';
import { enqueueOutboxEventTransactional, classifyEventType } from '../../auth/transactional-outbox.service.js';
import * as repo from './moving-billing.repository.js';

export interface TaxBreakdownEntry {
  rate: number;
  inclusive: boolean;
  taxableBase: number;
  taxAmount: number;
}

export function computeTax(subtotal: number, percentage: number, inclusive: boolean): { base: number; tax: number } {
  const rate = percentage / 100;
  if (inclusive) {
    const base = rate > 0 ? subtotal / (1 + rate) : subtotal;
    return { base: round2(base), tax: round2(subtotal - base) };
  }
  return { base: round2(subtotal), tax: round2(subtotal * rate) };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

// Idempotent: one invoice per job billing event. Safe to call inside the same
// transaction that creates the moving job.
export async function createMovingJobInvoice(client: PoolClient, jobId: string): Promise<void> {
  await createMovingJobInvoiceInner(client, jobId);
}

async function createMovingJobInvoiceInner(client: PoolClient, jobId: string): Promise<void> {
  const job = await client.query<{
    customer_user_id: string;
    service_request_id: string;
    quotation_id: string;
    quotation_version: number;
    agreed_price: string;
    currency: string;
    provider_profile_id: string;
  }>(
    `SELECT customer_user_id AS customer_user_id, service_request_id AS service_request_id,
            quotation_id AS quotation_id, quotation_version AS quotation_version,
            agreed_price::text AS agreed_price, currency, provider_profile_id
       FROM moving_jobs WHERE id = $1`,
    [jobId],
  );
  if (!job.rows[0]) return;
  const j = job.rows[0];

  const quotation = await repo.loadAcceptedQuotation(client, j.service_request_id);
  if (!quotation) return;

  const subtotal = round2(Number(j.agreed_price));
  const currency = j.currency ?? quotation.currency ?? 'KES';

  // Configurable tax; if none configured, tax stays 0 and is flagged as
  // tax_unconfirmed (never a silent authoritative zero).
  const rate = await repo.findActiveTaxRate('KE', 'moving_service', new Date());
  let taxAmount = 0;
  let taxRateId: string | null = null;
  let taxRate = 0;
  let inclusive = false;
  let taxStatus: 'tax_final' | 'tax_unconfirmed' | 'tax_exempt' = 'tax_unconfirmed';
  const breakdown: TaxBreakdownEntry[] = [];
  if (rate) {
    taxRateId = rate.id;
    taxRate = Number(rate.percentage);
    inclusive = rate.is_inclusive;
    if (rate.is_exempt || taxRate === 0) {
      taxStatus = 'tax_exempt';
    } else {
      taxStatus = 'tax_final';
    }
    const { base, tax } = computeTax(subtotal, taxRate, inclusive);
    taxAmount = rate.is_exempt ? 0 : tax;
    breakdown.push({ rate: rate.is_exempt ? 0 : taxRate, inclusive, taxableBase: base, taxAmount });
  } else {
    breakdown.push({ rate: 0, inclusive: false, taxableBase: subtotal, taxAmount: 0 });
  }
  const total = round2(subtotal + taxAmount);

  // Deposit snapshot (provider-configured; never invented).
  const depositCfg = await repo.loadDepositConfig(j.provider_profile_id);
  const depositDue = depositCfg ? repo.computeDepositDue(total, depositCfg) : 0;

  // Per-line tax (proportional, for itemised display).
  const items = quotation.items.map((it) => {
    const share = subtotal > 0 ? it.amount / subtotal : 0;
    return {
      description: it.description,
      amount: round2(it.amount),
      taxAmount: round2(taxAmount * share),
      taxRate,
    };
  });
  // If the quotation had no itemised lines, fall back to a single line.
  if (items.length === 0) {
    items.push({ description: 'Moving service', amount: subtotal, taxAmount, taxRate });
  }

  const invoiceId = await repo.insertMovingInvoice(client, {
    movingJobId: jobId,
    serviceRequestId: j.service_request_id,
    customerUserId: j.customer_user_id,
    quotationId: j.quotation_id,
    quotationVersion: j.quotation_version,
    currency,
    subtotal,
    taxAmount,
    total,
    taxRateId,
    taxStatus,
    depositDue,
    taxBreakdown: breakdown,
    items,
  });
  if (!invoiceId) return; // already invoiced for this event

  const eventType = 'invoice.issued';
  await enqueueOutboxEventTransactional(client, {
    idempotencyKey: `${eventType}:${invoiceId}`,
    eventType,
    category: 'financial',
    priority: 'high',
    recipientUserIds: [j.customer_user_id],
    organisationId: null,
    resourceType: 'invoice',
    resourceId: invoiceId,
    payload: { invoiceId, movingJobId: jobId, total, currency, taxAmount, taxConfigured: Boolean(rate) },
    channels: ['in_app', 'email'],
    classification: classifyEventType(eventType),
  });
}

// Public helper for tests / manual triggering outside a job transaction.
export async function createMovingJobInvoiceAuto(jobId: string): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await createMovingJobInvoice(client, jobId);
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}