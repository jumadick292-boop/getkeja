import type { PoolClient } from 'pg';
import { randomUUID } from 'node:crypto';
import { pool } from '../../../db/pool.js';
import { transaction } from '../../../db/tx.js';
import { ConflictError, NotFoundError, ValidationError } from '../../../shared/errors.js';
import { enqueueOutboxEventTransactional } from '../../auth/transactional-outbox.service.js';
import * as ledger from '../finance/ledger.repository.js';
import { toCents, centsToNumber, centsToString } from '../billing/billing.calculations.js';
import { assertManage } from './utilities.service.js';

type BillingMethod = 'direct' | 'equal' | 'occupants' | 'unit_area' | 'fixed_weights' | 'submeter';

interface ReadingContext {
  id: string;
  meterId: string;
  propertyId: string;
  unitId: string | null;
  utilityType: string;
  readingValue: string;
  readingUnit: string;
  readingAt: string;
  status: string;
  classification: string;
  verifiedBy: string | null;
  periodId: string | null;
  previousReadingId: string | null;
  consumptionValue: string | null;
  consumptionUnit: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  method: string | null;
  needsReview: boolean;
  meterGroupId: string | null;
  providerId: string | null;
  providerAccountId: string | null;
}

interface Tariff {
  id: string;
  currency: string;
  fixedCharge: string;
  ratePerUnit: string;
  unitOfMeasure: string;
  fixedChargeFrequency: 'monthly' | 'quarterly' | 'billing_period';
  tierCalculationMethod: 'progressive' | 'single_band';
}

interface TariffTier {
  tierIndex: number;
  lowerBound: string;
  upperBound: string | null;
  rate: string;
}

interface TariffPricingSnapshot extends Tariff {
  tiers: TariffTier[];
}

function isTariffPricingSnapshot(value: unknown): value is TariffPricingSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const snapshot = value as Record<string, unknown>;
  if (
    typeof snapshot.id !== 'string'
    || typeof snapshot.currency !== 'string'
    || typeof snapshot.fixedCharge !== 'string'
    || typeof snapshot.ratePerUnit !== 'string'
    || typeof snapshot.unitOfMeasure !== 'string'
    || (snapshot.fixedChargeFrequency !== 'monthly'
      && snapshot.fixedChargeFrequency !== 'quarterly'
      && snapshot.fixedChargeFrequency !== 'billing_period')
    || (snapshot.tierCalculationMethod !== 'progressive' && snapshot.tierCalculationMethod !== 'single_band')
    || !Array.isArray(snapshot.tiers)
  ) {
    return false;
  }
  return snapshot.tiers.every((tier: unknown): tier is TariffTier => {
    if (typeof tier !== 'object' || tier === null) return false;
    const tierSnapshot = tier as Record<string, unknown>;
    return typeof tierSnapshot.tierIndex === 'number'
      && typeof tierSnapshot.lowerBound === 'string'
      && (typeof tierSnapshot.upperBound === 'string' || tierSnapshot.upperBound === null)
      && typeof tierSnapshot.rate === 'string';
  });
}

interface ServiceConfig {
  id: string;
  responsibilityArrangement: string;
  separatelyCharged: boolean;
  sharedAcrossUnits: boolean;
  vacantUnitPolicy: 'owner' | 'hold' | null;
  tenancyDayProration: boolean;
  paymentTermsDays: number;
}

interface UnitRow {
  id: string;
  areaSqm: string | null;
  allocationWeight: string | null;
}

interface TenancySpan {
  id: string;
  unitId: string;
  tenantId: string;
  startDate: string;
  endDate: string | null;
  occupantCount: number;
}

interface ChargeTarget {
  snapshotKey: string;
  unitId: string;
  tenancyId: string | null;
  tenantId: string | null;
  weight: bigint;
  eligibleDays: number;
  periodDays: number;
  consumption: bigint;
  consumptionCharge: bigint;
  fixedCharge: bigint;
  totalCharge: bigint;
  ownerLiability: boolean;
  method: BillingMethod;
}

const USAGE_SCALE = 1_000_000n;
const RATE_SCALE = 10_000n;
const MONEY_SCALE = 100n;

function scaled(value: string, scale: bigint): bigint {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) throw new Error(`Invalid decimal value: ${value}`);
  const decimals = (match[2] ?? '').slice(0, scale === USAGE_SCALE ? 6 : 4).padEnd(scale === USAGE_SCALE ? 6 : 4, '0');
  return BigInt(match[1]!) * scale + BigInt(decimals || '0');
}

function roundedDivide(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new Error('Invalid allocation denominator');
  return (numerator + denominator / 2n) / denominator;
}

function priceConsumption(consumption: bigint, rate: string, tiers: TariffTier[], method: Tariff['tierCalculationMethod']): bigint {
  if (tiers.length === 0) {
    return roundedDivide(consumption * scaled(rate, RATE_SCALE) * MONEY_SCALE, USAGE_SCALE * RATE_SCALE);
  }
  const ordered = [...tiers].sort((a, b) => a.tierIndex - b.tierIndex);
  if (ordered[0]!.tierIndex !== 0 || scaled(ordered[0]!.lowerBound, USAGE_SCALE) !== 0n) {
    throw new Error('Tariff tiers must start at tier 0 and consumption 0');
  }
  for (let i = 0; i < ordered.length; i += 1) {
    const tier = ordered[i]!;
    const upper = tier.upperBound === null ? null : scaled(tier.upperBound, USAGE_SCALE);
    if (i < ordered.length - 1) {
      const next = ordered[i + 1]!;
      if (upper === null || upper !== scaled(next.lowerBound, USAGE_SCALE) || next.tierIndex !== tier.tierIndex + 1) {
        throw new Error('Tariff tiers must be contiguous and ordered');
      }
    } else if (upper !== null) {
      throw new Error('The final tariff tier must have no upper bound');
    }
  }
  if (method === 'single_band') {
    const tier = ordered.find((t) => {
      const lower = scaled(t.lowerBound, USAGE_SCALE);
      const upper = t.upperBound === null ? null : scaled(t.upperBound, USAGE_SCALE);
      return consumption >= lower && (upper === null || consumption <= upper);
    });
    if (!tier) throw new Error('No tariff tier covers this consumption');
    return roundedDivide(consumption * scaled(tier.rate, RATE_SCALE) * MONEY_SCALE, USAGE_SCALE * RATE_SCALE);
  }
  let total = 0n;
  for (const tier of ordered) {
    const lower = scaled(tier.lowerBound, USAGE_SCALE);
    const upper = tier.upperBound === null ? consumption : scaled(tier.upperBound, USAGE_SCALE);
    const band = consumption > lower ? (consumption < upper ? consumption : upper) - lower : 0n;
    if (band > 0n) total += roundedDivide(band * scaled(tier.rate, RATE_SCALE) * MONEY_SCALE, USAGE_SCALE * RATE_SCALE);
  }
  return total;
}

function day(value: string): number {
  return Math.floor(Date.parse(`${value.slice(0, 10)}T00:00:00.000Z`) / 86_400_000);
}

function periodDayCount(start: string, end: string): number {
  return Math.max(0, day(end) - day(start));
}

function formatUsage(value: bigint): string {
  const whole = value / USAGE_SCALE;
  const fraction = (value % USAGE_SCALE).toString().padStart(6, '0');
  return `${whole.toString()}.${fraction}`;
}

function overlapDays(periodStart: string, periodEnd: string, tenancy: TenancySpan): number {
  const start = Math.max(day(periodStart) + 1, day(tenancy.startDate));
  const end = Math.min(day(periodEnd), tenancy.endDate ? day(tenancy.endDate) : day(periodEnd));
  return Math.max(0, end - start + 1);
}

function fixedChargeForPeriod(charge: bigint, frequency: Tariff['fixedChargeFrequency'], start: string, end: string): bigint {
  const startDay = day(start);
  const endDay = day(end);
  if (frequency === 'billing_period') return charge;
  let result = 0n;
  for (let cursor = startDay + 1; cursor <= endDay; ) {
    const date = new Date(cursor * 86_400_000);
    const monthStart = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) / 86_400_000;
    const monthEnd = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0) / 86_400_000;
    const periodEnd = Math.min(endDay, monthEnd);
    const covered = periodEnd - cursor + 1;
    if (frequency === 'monthly') {
      result += roundedDivide(charge * BigInt(covered), BigInt(monthEnd - monthStart + 1));
    } else {
      const quarterStartMonth = Math.floor(date.getUTCMonth() / 3) * 3;
      const quarterStart = Date.UTC(date.getUTCFullYear(), quarterStartMonth, 1) / 86_400_000;
      const quarterEnd = Date.UTC(date.getUTCFullYear(), quarterStartMonth + 3, 0) / 86_400_000;
      const quarterCovered = Math.min(endDay, quarterEnd) - cursor + 1;
      result += roundedDivide(charge * BigInt(quarterCovered), BigInt(quarterEnd - quarterStart + 1));
      cursor = Math.min(endDay, quarterEnd) + 1;
      continue;
    }
    cursor = periodEnd + 1;
  }
  return result;
}

function allocate(total: bigint, weights: bigint[]): bigint[] {
  const sum = weights.reduce((n, w) => n + w, 0n);
  if (sum <= 0n) throw new Error('Allocation weights must total more than zero');
  let assigned = 0n;
  const result = weights.map((weight, i) => {
    if (i === weights.length - 1) return total - assigned;
    const amount = (total * weight) / sum;
    assigned += amount;
    return amount;
  });
  return result;
}

async function loadReading(client: PoolClient, readingId: string): Promise<ReadingContext | null> {
  const r = await client.query<ReadingContext>(
    `SELECT mr.id, mr.meter_id AS "meterId", mr.property_id AS "propertyId", mr.unit_id AS "unitId",
            mr.utility_type AS "utilityType", mr.reading_value::text AS "readingValue",
            mr.reading_unit AS "readingUnit", mr.reading_at::text AS "readingAt", mr.status,
            mr.classification, mr.verified_by AS "verifiedBy",
            cp.id AS "periodId", cp.previous_reading_id AS "previousReadingId",
            cp.consumption_value::text AS "consumptionValue", cp.consumption_unit AS "consumptionUnit",
            cp.period_start::text AS "periodStart", cp.period_end::text AS "periodEnd",
            cp.method, COALESCE((cp.metadata->>'needsReview')::boolean, false) AS "needsReview",
            m.meter_group_id AS "meterGroupId", COALESCE(m.provider_id, pa.provider_id) AS "providerId",
            m.provider_account_id AS "providerAccountId"
       FROM meter_readings mr
       JOIN utility_meters m ON m.id = mr.meter_id
       LEFT JOIN utility_provider_accounts pa ON pa.id = m.provider_account_id
       LEFT JOIN meter_consumption_periods cp ON cp.current_reading_id = mr.id
      WHERE mr.id = $1
      FOR UPDATE OF mr, m`,
    [readingId],
  );
  return r.rows[0] ?? null;
}

async function loadServiceConfig(
  client: PoolClient,
  reading: ReadingContext,
  start: string,
  end: string,
): Promise<ServiceConfig | null> {
  const r = await client.query<ServiceConfig>(
    `SELECT id, responsibility_arrangement AS "responsibilityArrangement",
            separately_charged AS "separatelyCharged", shared_across_units AS "sharedAcrossUnits",
            vacant_unit_policy AS "vacantUnitPolicy", tenancy_day_proration AS "tenancyDayProration",
            payment_terms_days AS "paymentTermsDays"
       FROM utility_service_config
      WHERE property_id = $1 AND utility_type = $2 AND enabled = TRUE AND status = 'active'
        AND (unit_id = $3 OR unit_id IS NULL)
        AND effective_start <= $4::date AND (effective_end IS NULL OR effective_end >= $5::date)
      ORDER BY (unit_id IS NOT NULL) DESC
      LIMIT 1`,
    [reading.propertyId, reading.utilityType, reading.unitId, start, end],
  );
  return r.rows[0] ?? null;
}

async function loadTariff(
  client: PoolClient,
  reading: ReadingContext,
  start: string,
  end: string,
): Promise<{ tariff: Tariff; tiers: TariffTier[] } | null> {
  if (!reading.providerId) return null;
  const r = await client.query<Tariff>(
    `SELECT id, currency, fixed_charge::text AS "fixedCharge", rate_per_unit::text AS "ratePerUnit",
            unit_of_measure AS "unitOfMeasure", fixed_charge_frequency AS "fixedChargeFrequency",
            tier_calculation_method AS "tierCalculationMethod"
       FROM utility_tariffs
      WHERE provider_id = $1 AND utility_type = $2 AND status = 'active'
        AND effective_start <= $3::date AND (effective_end IS NULL OR effective_end >= $4::date)
      ORDER BY effective_start DESC
      LIMIT 1`,
    [reading.providerId, reading.utilityType, start, end],
  );
  const tariff = r.rows[0];
  if (!tariff) return null;
  const tierRows = await client.query<TariffTier>(
    `SELECT tier_index AS "tierIndex", lower_bound::text AS "lowerBound",
            upper_bound::text AS "upperBound", rate::text AS rate
       FROM utility_tariff_rates WHERE tariff_id = $1 ORDER BY tier_index`,
    [tariff.id],
  );
  return { tariff, tiers: tierRows.rows };
}

async function loadTenancies(client: PoolClient, unitIds: string[], start: string, end: string): Promise<TenancySpan[]> {
  const r = await client.query<TenancySpan>(
    `SELECT t.id, t.unit_id AS "unitId", tenant.id AS "tenantId",
            t.start_date::text AS "startDate", t.end_date::text AS "endDate",
            GREATEST(1, (
              SELECT COUNT(*)::int FROM tenancy_participants tp
               WHERE tp.tenancy_id = t.id AND tp.status = 'active'
                 AND tp.role IN ('primary_tenant', 'co_tenant')
            )) AS "occupantCount"
       FROM tenancies t
       JOIN LATERAL (
         SELECT id FROM tenants WHERE tenancy_id = t.id
         ORDER BY (status = 'active') DESC, created_at ASC LIMIT 1
       ) tenant ON TRUE
      WHERE t.unit_id = ANY($1::uuid[]) AND t.status IN ('active', 'terminated', 'expired')
        AND t.start_date <= $3::date AND COALESCE(t.end_date, 'infinity'::date) >= $2::date
      ORDER BY t.unit_id, t.start_date, t.id`,
    [unitIds, start, end],
  );
  return r.rows;
}

async function loadUnits(client: PoolClient, groupId: string, propertyId: string): Promise<UnitRow[]> {
  const r = await client.query<UnitRow>(
    `SELECT u.id, u.area_sqm::text AS "areaSqm", gu.allocation_weight::text AS "allocationWeight"
       FROM utility_meter_group_units gu
       JOIN units u ON u.id = gu.unit_id AND u.property_id = $2
      WHERE gu.group_id = $1 AND gu.status = 'active'
      ORDER BY u.id`,
    [groupId, propertyId],
  );
  return r.rows;
}

function hold(reason: string): { status: 'held'; reason: string } {
  return { status: 'held', reason };
}

function addDays(date: string, days: number): string {
  const parsed = new Date(`${date.slice(0, 10)}T00:00:00.000Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

async function postUtilityBill(client: PoolClient, input: {
  runId: string;
  propertyId: string;
  meterId: string;
  currency: string;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  createdBy: string;
  supplierExpenseId: string;
  supplierAmount: bigint;
  totalCharge: bigint;
  tenantRecoveryTotal: bigint;
  ownerCharge: bigint;
  allocations: ChargeTarget[];
  tenantAllocations: ChargeTarget[];
  configId: string;
  tariffId: string;
}): Promise<{ status: 'posted'; billingRunId: string; invoiceIds: string[]; supplierExpenseId: string }> {
  const run = await client.query<{ status: string }>(
    `SELECT status FROM utility_billing_runs WHERE id=$1 FOR UPDATE`,
    [input.runId],
  );
  if (run.rows[0]?.status === 'posted') {
    const invoices = await client.query<{ id: string }>(
      `SELECT id FROM invoices WHERE source='utility' AND source_event LIKE $1 ORDER BY id`,
      [`utility:${input.runId}:%`],
    );
    return {
      status: 'posted',
      billingRunId: input.runId,
      invoiceIds: invoices.rows.map((row) => row.id),
      supplierExpenseId: input.supplierExpenseId,
    };
  }
  if (run.rows[0]?.status !== 'held') throw new ConflictError('Utility billing run is not available for posting');

  const invoiceIds: string[] = [];
  for (const allocation of input.tenantAllocations) {
    if (allocation.totalCharge <= 0n) continue;
    if (!allocation.tenancyId || !allocation.tenantId) {
      throw new ValidationError('A recoverable utility allocation requires a tenancy and tenant');
    }
    const sourceEvent = `utility:${input.runId}:${allocation.snapshotKey}`;
    const invoiceNumber = `UTL-${input.periodStart.slice(0, 7).replace('-', '')}-${randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`;
    const amount = centsToNumber(allocation.totalCharge);
    const invoice = await client.query<{ id: string }>(
      `INSERT INTO invoices (
         invoice_number, property_id, unit_id, tenant_id, tenancy_id, source, source_event,
         status, currency, billing_period_start, billing_period_end, due_date,
         subtotal, tax_amount, total_amount, amount_paid, amount_outstanding,
         description, issued_at, created_by
       ) VALUES ($1,$2,$3,$4,$5,'utility',$6,'issued',$7,$8,$9,$10,$11,0,$11,0,$11,$12,NOW(),$13)
       ON CONFLICT DO NOTHING RETURNING id`,
      [
        invoiceNumber, input.propertyId, allocation.unitId, allocation.tenantId, allocation.tenancyId,
        sourceEvent, input.currency, input.periodStart, input.periodEnd, input.dueDate,
        amount, `Utility charge for ${input.periodStart} – ${input.periodEnd}`, input.createdBy,
      ],
    );
    let invoiceId = invoice.rows[0]?.id;
    if (!invoiceId) {
      const existing = await client.query<{ id: string }>(
        `SELECT id FROM invoices WHERE source='utility' AND source_event=$1`,
        [sourceEvent],
      );
      if (!existing.rows[0]) throw new ConflictError('Utility invoice already exists for a different billing event');
      invoiceId = existing.rows[0].id;
    } else {
      await client.query(
        `INSERT INTO invoice_items
           (invoice_id, charge_type, description, amount, currency, billing_period_start, billing_period_end, quantity, unit_price)
         VALUES ($1,'utility_charge',$2,$3,$4,$5,$6,1,$3)`,
        [
          invoiceId, `Utility charge for ${input.periodStart} – ${input.periodEnd}`,
          amount, input.currency, input.periodStart, input.periodEnd,
        ],
      );
      await client.query(
        `INSERT INTO rent_ledger_entries
           (tenancy_id, tenant_id, property_id, unit_id, invoice_id, entry_type, amount, currency,
            billing_period_start, billing_period_end, due_date, reference, created_by)
         VALUES ($1,$2,$3,$4,$5,'charge',$6,$7,$8,$9,$10,$11,$12)`,
        [
          allocation.tenancyId, allocation.tenantId, input.propertyId, allocation.unitId, invoiceId,
          amount, input.currency, input.periodStart, input.periodEnd, input.dueDate, invoiceNumber, input.createdBy,
        ],
      );
      await ledger.postJournal(client, {
        sourceType: 'invoice',
        sourceEventId: `inv:${invoiceId}`,
        currency: input.currency,
        description: `Utility invoice ${invoiceNumber}`,
        postedBy: input.createdBy,
        lines: [
          { account: 'RENTAL_RECEIVABLE', debit: amount },
          { account: 'UTILITY_INCOME', credit: amount },
        ],
      });
      await applyAvailableUtilityCredits(client, invoiceId, input.createdBy);
      const recipient = await client.query<{ userId: string | null }>(
        `SELECT user_id AS "userId" FROM tenants WHERE id=$1`,
        [allocation.tenantId],
      );
      await enqueueOutboxEventTransactional(client, {
        idempotencyKey: `invoice.issued:${invoiceId}`,
        eventType: 'invoice.issued',
        category: 'billing',
        priority: 'high',
        recipientUserIds: recipient.rows[0]?.userId ? [recipient.rows[0].userId] : [],
        organisationId: null,
        resourceType: 'invoice',
        resourceId: invoiceId,
        payload: {
          invoiceId,
          invoiceNumber,
          amount,
          currency: input.currency,
          dueDate: input.dueDate,
          billingPeriodStart: input.periodStart,
          billingPeriodEnd: input.periodEnd,
          deepLink: `/tenant/invoices/${invoiceId}`,
        },
        channels: ['in_app', 'push'],
        classification: 'critical',
      });
    }
    invoiceIds.push(invoiceId);
  }

  for (const allocation of input.allocations) {
    const invoiceId = allocation.ownerLiability
      ? null
      : (await client.query<{ id: string }>(
        `SELECT id FROM invoices WHERE source='utility' AND source_event=$1`,
        [`utility:${input.runId}:${allocation.snapshotKey}`],
      )).rows[0]?.id ?? null;
    if (!allocation.ownerLiability && allocation.totalCharge > 0n && !invoiceId) {
      throw new ConflictError('A tenant utility invoice is missing for its allocation');
    }
    await client.query(
      `INSERT INTO utility_billing_allocations
         (billing_run_id, snapshot_key, unit_id, tenancy_id, tenant_id, invoice_id,
          allocation_method, weight, eligible_days, period_days, consumption_value,
          consumption_charge, fixed_charge, total_charge, is_owner_liability, calculation_snapshot)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       ON CONFLICT (billing_run_id, snapshot_key) DO NOTHING`,
      [
        input.runId, allocation.snapshotKey, allocation.unitId, allocation.tenancyId, allocation.tenantId,
        invoiceId, allocation.method, formatUsage(allocation.weight), allocation.eligibleDays,
        allocation.periodDays, formatUsage(allocation.consumption),
        centsToString(allocation.consumptionCharge), centsToString(allocation.fixedCharge),
        centsToString(allocation.totalCharge), allocation.ownerLiability,
        JSON.stringify({
          supplierExpenseId: input.supplierExpenseId,
          supplierAmount: centsToString(input.supplierAmount),
          ownerCost: centsToString(input.ownerCharge),
          tenantRecovery: centsToString(input.tenantRecoveryTotal),
          serviceConfigId: input.configId,
          tariffId: input.tariffId,
        }),
      ],
    );
  }
  await client.query(
    `UPDATE utility_billing_runs
        SET status='posted', reason=NULL, updated_at=NOW()
      WHERE id=$1 AND status='held'`,
    [input.runId],
  );
  return { status: 'posted', billingRunId: input.runId, invoiceIds, supplierExpenseId: input.supplierExpenseId };
}

async function applyAvailableUtilityCredits(client: PoolClient, invoiceId: string, appliedBy: string): Promise<void> {
  const invoice = await client.query<{
    tenantId: string;
    propertyId: string;
    currency: string;
    outstanding: string;
  }>(
    `SELECT tenant_id AS "tenantId", property_id AS "propertyId", currency,
            amount_outstanding::text AS outstanding
       FROM invoices WHERE id=$1 AND source='utility' FOR UPDATE`,
    [invoiceId],
  );
  const target = invoice.rows[0];
  if (!target?.tenantId || toCents(target.outstanding) <= 0n) return;

  const credits = await client.query<{ id: string; available: string }>(
    `SELECT c.id, (c.amount - COALESCE(applied.total, 0))::text AS available
       FROM utility_customer_credits c
       LEFT JOIN LATERAL (
         SELECT SUM(amount) AS total FROM utility_credit_applications WHERE credit_id=c.id
       ) applied ON TRUE
      WHERE c.tenant_id=$1 AND c.property_id=$2 AND c.currency=$3
        AND c.amount > COALESCE(applied.total, 0)
      ORDER BY c.created_at, c.id
      FOR UPDATE OF c`,
    [target.tenantId, target.propertyId, target.currency],
  );

  let outstanding = toCents(target.outstanding);
  for (const credit of credits.rows) {
    if (outstanding <= 0n) break;
    const amount = toCents(credit.available) < outstanding ? toCents(credit.available) : outstanding;
    if (amount <= 0n) continue;
    const application = await client.query<{ id: string }>(
      `INSERT INTO utility_credit_applications (credit_id, invoice_id, amount, applied_by)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (credit_id, invoice_id) DO NOTHING
       RETURNING id`,
      [credit.id, invoiceId, centsToString(amount), appliedBy],
    );
    if (!application.rows[0]) {
      throw new ConflictError('Utility credit was already applied to this invoice');
    }
    await ledger.postJournal(client, {
      sourceType: 'utility_credit_application',
      sourceEventId: `utility-credit-application:${application.rows[0].id}`,
      currency: target.currency,
      description: `Apply utility credit to invoice ${invoiceId}`,
      postedBy: appliedBy,
      lines: [
        { account: 'UTILITY_CREDITS', debit: centsToNumber(amount) },
        { account: 'RENTAL_RECEIVABLE', credit: centsToNumber(amount) },
      ],
    });
    outstanding -= amount;
  }
}

async function findUtilityAdjustment(
  client: PoolClient,
  correctedReadingId: string,
  correctedRunId: string,
): Promise<{
  status: 'adjusted';
  billingRunId: string;
  adjustmentId: string;
  debitInvoiceIds: string[];
  creditTotal: string;
} | null> {
  const existing = await client.query<{ id: string }>(
    `SELECT id FROM utility_billing_adjustments WHERE corrected_reading_id=$1`,
    [correctedReadingId],
  );
  if (!existing.rows[0]) return null;

  const debits = await client.query<{ id: string }>(
    `SELECT debit_invoice_id AS id FROM utility_billing_adjustment_lines
      WHERE adjustment_id=$1 AND adjustment_type='debit' ORDER BY id`,
    [existing.rows[0].id],
  );
  const credits = await client.query<{ total: string }>(
    `SELECT COALESCE(SUM(amount),0)::text AS total
       FROM utility_billing_adjustment_lines
      WHERE adjustment_id=$1 AND adjustment_type='credit'`,
    [existing.rows[0].id],
  );
  return {
    status: 'adjusted',
    billingRunId: correctedRunId,
    adjustmentId: existing.rows[0].id,
    debitInvoiceIds: debits.rows.map((row) => row.id),
    creditTotal: credits.rows[0]?.total ?? '0.00',
  };
}

async function adjustPostedUtilityReading(
  client: PoolClient,
  userId: string,
  correctedRunId: string,
  reading: ReadingContext,
  periodStart: string,
  periodEnd: string,
): Promise<{
  status: 'adjusted';
  billingRunId: string;
  adjustmentId: string;
  debitInvoiceIds: string[];
  creditTotal: string;
}> {
  const existing = await findUtilityAdjustment(client, reading.id, correctedRunId);
  if (existing) return existing;

  const originalResult = await client.query<{
    id: string;
    tariffId: string | null;
    currency: string;
    consumptionValue: string;
    snapshot: Record<string, unknown>;
  }>(
    `SELECT id, tariff_id AS "tariffId", currency,
            consumption_value::text AS "consumptionValue",
            calculation_snapshot AS snapshot
       FROM utility_billing_runs
      WHERE meter_id=$1 AND property_id=$2 AND period_start=$3::date AND period_end=$4::date
        AND status='posted' AND current_reading_id<>$5
      ORDER BY created_at
      LIMIT 1
      FOR UPDATE`,
    [reading.meterId, reading.propertyId, periodStart, periodEnd, reading.id],
  );
  const original = originalResult.rows[0];
  if (!original) throw new ConflictError('Posted meter period was not found for adjustment');
  const concurrentAdjustment = await findUtilityAdjustment(client, reading.id, correctedRunId);
  if (concurrentAdjustment) return concurrentAdjustment;
  if (!original.tariffId || !original.currency) {
    throw new ValidationError('The posted bill is missing its original tariff or currency snapshot');
  }
  if (!reading.consumptionValue || !reading.consumptionUnit) {
    throw new ValidationError('A verified corrected consumption value is required');
  }

  const tariff = original.snapshot.tariffPricing;
  if (!isTariffPricingSnapshot(tariff)) {
    throw new ValidationError('The original posted bill has no immutable tariff pricing snapshot; adjustment is held');
  }
  if (tariff.id !== original.tariffId || tariff.currency !== original.currency || tariff.unitOfMeasure !== reading.consumptionUnit) {
    throw new ValidationError('The original posted bill tariff snapshot does not match the corrected reading unit and currency');
  }
  const newConsumptionCharge = priceConsumption(
    scaled(reading.consumptionValue, USAGE_SCALE),
    tariff.ratePerUnit,
    tariff.tiers,
    tariff.tierCalculationMethod,
  );
  const originalSnapshot = original.snapshot;
  const oldFixedCharge = toCents(String(originalSnapshot.fixedCharge ?? '0'));
  const allocationRows = await client.query<{
    id: string;
    unitId: string;
    tenancyId: string | null;
    tenantId: string | null;
    invoiceId: string | null;
    weight: string;
    fixedCharge: string;
    consumptionCharge: string;
    totalCharge: string;
  }>(
    `SELECT id, unit_id AS "unitId", tenancy_id AS "tenancyId", tenant_id AS "tenantId",
            invoice_id AS "invoiceId", weight::text, fixed_charge::text AS "fixedCharge",
            consumption_charge::text AS "consumptionCharge", total_charge::text AS "totalCharge"
       FROM utility_billing_allocations WHERE billing_run_id=$1 ORDER BY id`,
    [original.id],
  );
  const tenantRows = allocationRows.rows.filter((row) => row.invoiceId && row.tenantId && row.tenancyId);
  if (!tenantRows.length) {
    throw new ValidationError('The posted bill has no tenant allocations that can be adjusted');
  }
  const weights = allocationRows.rows.map((row) => scaled(row.weight, USAGE_SCALE));
  if (weights.some((weight) => weight <= 0n)) {
    throw new ValidationError('The original bill contains an allocation without a positive weight');
  }
  const revisedConsumptionCharges = allocate(newConsumptionCharge, weights);
  const allocationIndex = new Map(allocationRows.rows.map((row, index) => [row.id, index]));
  const supplierBill = await client.query<{ allocatedAmount: string }>(
    `SELECT allocated_amount::text AS "allocatedAmount"
       FROM utility_supplier_bill_allocations
      WHERE billing_run_id=$1 AND status='active'
      FOR UPDATE`,
    [original.id],
  );
  if (!supplierBill.rows[0]) {
    throw new ValidationError('The original posted run has no active supplier-bill allocation');
  }
  const tenantNewTotal = tenantRows.reduce((sum, row) =>
    sum + revisedConsumptionCharges[allocationIndex.get(row.id)!]! + toCents(row.fixedCharge), 0n);
  if (tenantNewTotal > toCents(supplierBill.rows[0].allocatedAmount)) {
    throw new ValidationError('Corrected tenant recovery exceeds the original supplier-bill allocation');
  }

  const adjustment = await client.query<{ id: string }>(
    `INSERT INTO utility_billing_adjustments
       (original_run_id, corrected_run_id, corrected_reading_id, property_id,
        original_consumption, corrected_consumption, currency, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (corrected_reading_id) DO NOTHING
     RETURNING id`,
    [
      original.id, correctedRunId, reading.id, reading.propertyId,
      original.consumptionValue, reading.consumptionValue, original.currency, userId,
    ],
  );
  if (!adjustment.rows[0]) throw new ConflictError('This corrected reading already has a posted adjustment');
  const adjustmentId = adjustment.rows[0].id;
  const debitInvoiceIds: string[] = [];
  let creditTotal = 0n;

  for (let index = 0; index < tenantRows.length; index += 1) {
    const row = tenantRows[index]!;
    const revised = revisedConsumptionCharges[allocationIndex.get(row.id)!]! + toCents(row.fixedCharge);
    const difference = revised - toCents(row.totalCharge);
    if (difference === 0n) continue;

    if (difference > 0n) {
      const sourceEvent = `utility-adjustment:${adjustmentId}:${row.id}`;
      const invoiceNumber = `UTL-ADJ-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
      const amount = centsToNumber(difference);
      const originalInvoice = await client.query<{ dueDate: string }>(
        `SELECT due_date::text AS "dueDate" FROM invoices WHERE id=$1 FOR SHARE`,
        [row.invoiceId],
      );
      if (!originalInvoice.rows[0]) throw new ConflictError('Original utility invoice is unavailable for adjustment');
      const debitInvoice = await client.query<{ id: string }>(
        `INSERT INTO invoices (
           invoice_number, property_id, unit_id, tenant_id, tenancy_id, source, source_event,
           status, currency, billing_period_start, billing_period_end, due_date,
           subtotal, tax_amount, total_amount, amount_paid, amount_outstanding,
           description, issued_at, created_by
         )
         SELECT $1, property_id, $2, $3, $4, 'utility', $5,
                'issued', currency, $6::date, $7::date, $8::date,
                $9, 0, $9, 0, $9, $10, NOW(), $11
           FROM invoices WHERE id=$12
         RETURNING id`,
        [
          invoiceNumber, row.unitId, row.tenantId, row.tenancyId, sourceEvent,
          periodStart, periodEnd, originalInvoice.rows[0].dueDate, amount,
          `Corrected utility charge for ${periodStart} – ${periodEnd}`, userId, row.invoiceId,
        ],
      );
      if (!debitInvoice.rows[0]) throw new ConflictError('Could not create the corrected utility debit invoice');
      await client.query(
        `INSERT INTO invoice_items
           (invoice_id, charge_type, description, amount, currency, billing_period_start, billing_period_end, quantity, unit_price)
         VALUES ($1,'utility_charge',$2,$3,$4,$5,$6,1,$3)`,
        [
          debitInvoice.rows[0].id, `Utility correction for ${periodStart} – ${periodEnd}`,
          amount, original.currency, periodStart, periodEnd,
        ],
      );
      await client.query(
        `INSERT INTO rent_ledger_entries
           (tenancy_id, tenant_id, property_id, unit_id, invoice_id, entry_type, amount, currency,
            billing_period_start, billing_period_end, due_date, reference, notes, created_by)
         SELECT $1,$2,$3,$4,$5,'charge',$6,$7,$8::date,$9::date,$10::date,$11,$12,$13`,
        [
          row.tenancyId, row.tenantId, reading.propertyId, row.unitId, debitInvoice.rows[0].id,
          amount, original.currency, periodStart, periodEnd, originalInvoice.rows[0].dueDate,
          invoiceNumber, `Adjustment ${adjustmentId} for corrected meter reading ${reading.id}`, userId,
        ],
      );
      await ledger.postJournal(client, {
        sourceType: 'invoice',
        sourceEventId: `inv:${debitInvoice.rows[0].id}`,
        currency: original.currency,
        description: `Utility debit adjustment ${invoiceNumber}`,
        postedBy: userId,
        lines: [
          { account: 'RENTAL_RECEIVABLE', debit: amount },
          { account: 'UTILITY_INCOME', credit: amount },
        ],
      });
      await applyAvailableUtilityCredits(client, debitInvoice.rows[0].id, userId);
      await client.query(
        `INSERT INTO utility_billing_adjustment_lines
           (adjustment_id, original_allocation_id, original_invoice_id, tenant_id, tenancy_id,
            property_id, unit_id, adjustment_type, amount, debit_invoice_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'debit',$8,$9)`,
        [
          adjustmentId, row.id, row.invoiceId, row.tenantId, row.tenancyId,
          reading.propertyId, row.unitId, amount, debitInvoice.rows[0].id,
        ],
      );
      const recipient = await client.query<{ userId: string | null }>(
        `SELECT user_id AS "userId" FROM tenants WHERE id=$1`,
        [row.tenantId],
      );
      await enqueueOutboxEventTransactional(client, {
        idempotencyKey: `utility-adjustment:${adjustmentId}:${row.id}`,
        eventType: 'utility.billing_adjusted',
        category: 'billing',
        priority: 'high',
        recipientUserIds: recipient.rows[0]?.userId ? [recipient.rows[0].userId] : [],
        organisationId: null,
        resourceType: 'invoice',
        resourceId: debitInvoice.rows[0].id,
        payload: { adjustmentId, invoiceId: debitInvoice.rows[0].id, amount, currency: original.currency },
        channels: ['in_app', 'push'],
        classification: 'critical',
      });
      debitInvoiceIds.push(debitInvoice.rows[0].id);
      continue;
    }

    const amount = -difference;
    const line = await client.query<{ id: string }>(
      `INSERT INTO utility_billing_adjustment_lines
         (adjustment_id, original_allocation_id, original_invoice_id, tenant_id, tenancy_id,
          property_id, unit_id, adjustment_type, amount)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'credit',$8)
       RETURNING id`,
      [
        adjustmentId, row.id, row.invoiceId, row.tenantId, row.tenancyId,
        reading.propertyId, row.unitId, centsToString(amount),
      ],
    );
    const credit = await client.query<{ id: string }>(
      `INSERT INTO utility_customer_credits
         (adjustment_line_id, tenant_id, property_id, currency, amount)
       VALUES ($1,$2,$3,$4,$5)
       RETURNING id`,
      [line.rows[0]!.id, row.tenantId, reading.propertyId, original.currency, centsToString(amount)],
    );
    const originalInvoice = await client.query<{ outstanding: string }>(
      `SELECT amount_outstanding::text AS outstanding
         FROM invoices WHERE id=$1 FOR UPDATE`,
      [row.invoiceId],
    );
    if (!originalInvoice.rows[0]) throw new ConflictError('Original utility invoice is unavailable for credit adjustment');
    const immediateAmount = toCents(originalInvoice.rows[0].outstanding) < amount
      ? toCents(originalInvoice.rows[0].outstanding)
      : amount;
    if (immediateAmount > 0n) {
      const application = await client.query<{ id: string }>(
        `INSERT INTO utility_credit_applications (credit_id, invoice_id, amount, applied_by)
         VALUES ($1,$2,$3,$4)
         RETURNING id`,
        [credit.rows[0]!.id, row.invoiceId, centsToString(immediateAmount), userId],
      );
      if (!application.rows[0]) throw new ConflictError('Could not apply utility credit to the original invoice');
    }
    const remaining = amount - immediateAmount;
    const creditLines: ledger.JournalLineInput[] = [];
    if (immediateAmount > 0n) creditLines.push({ account: 'RENTAL_RECEIVABLE', credit: centsToNumber(immediateAmount) });
    if (remaining > 0n) creditLines.push({ account: 'UTILITY_CREDITS', credit: centsToNumber(remaining) });
    await ledger.postJournal(client, {
      sourceType: 'utility_adjustment',
      sourceEventId: `utility-adjustment:${line.rows[0]!.id}`,
      currency: original.currency,
      description: `Utility credit adjustment ${adjustmentId}`,
      postedBy: userId,
      lines: [{ account: 'UTILITY_INCOME', debit: centsToNumber(amount) }, ...creditLines],
    });
    await client.query(
      `INSERT INTO rent_ledger_entries
         (tenancy_id, tenant_id, property_id, unit_id, invoice_id, entry_type, amount, currency,
          billing_period_start, billing_period_end, reference, notes, created_by)
       VALUES ($1,$2,$3,$4,$5,'credit',$6,$7,$8::date,$9::date,$10,$11,$12)`,
      [
        row.tenancyId, row.tenantId, reading.propertyId, row.unitId, row.invoiceId,
        centsToNumber(amount), original.currency, periodStart, periodEnd,
        `utility-credit:${credit.rows[0]!.id}`, `Corrected reading adjustment ${adjustmentId}`, userId,
      ],
    );
    const recipient = await client.query<{ userId: string | null }>(
      `SELECT user_id AS "userId" FROM tenants WHERE id=$1`,
      [row.tenantId],
    );
    await enqueueOutboxEventTransactional(client, {
      idempotencyKey: `utility-adjustment:${adjustmentId}:${row.id}`,
      eventType: 'utility.billing_adjusted',
      category: 'billing',
      priority: 'high',
      recipientUserIds: recipient.rows[0]?.userId ? [recipient.rows[0].userId] : [],
      organisationId: null,
      resourceType: 'invoice',
      resourceId: row.invoiceId,
      payload: {
        adjustmentId,
        invoiceId: row.invoiceId,
        creditAmount: centsToNumber(amount),
        availableCredit: centsToNumber(remaining),
        currency: original.currency,
      },
      channels: ['in_app', 'push'],
      classification: 'critical',
    });
    creditTotal += amount;
  }

  await client.query(
    `UPDATE utility_billing_runs
        SET reason=$2, updated_at=NOW()
      WHERE id=$1 AND status='held'`,
    [correctedRunId, `Posted adjustment ${adjustmentId} against the immutable original utility bill`],
  );
  return {
    status: 'adjusted',
    billingRunId: correctedRunId,
    adjustmentId,
    debitInvoiceIds,
    creditTotal: centsToString(creditTotal),
  };
}

export async function billVerifiedReading(userId: string, readingId: string) {
  const owner = await pool.query<{ propertyId: string }>(
    `SELECT property_id AS "propertyId" FROM meter_readings WHERE id=$1`,
    [readingId],
  );
  if (!owner.rows[0]) throw new NotFoundError('Meter reading');
  await assertManage(userId, owner.rows[0].propertyId);

  return transaction(async (client) => {
    const reading = await loadReading(client, readingId);
    if (!reading) throw new NotFoundError('Meter reading');
    if (!reading.periodId || !reading.periodStart || !reading.periodEnd || reading.consumptionValue === null) {
      return hold('A verified consumption period is required before billing');
    }
    const start = reading.periodStart.slice(0, 10);
    const end = reading.periodEnd.slice(0, 10);
    const runInsert = await client.query<{ id: string }>(
      `INSERT INTO utility_billing_runs (
         meter_id, current_reading_id, previous_reading_id, consumption_period_id,
         property_id, status, period_start, period_end, created_by
       ) VALUES ($1,$2,$3,$4,$5,'held',$6,$7,$8)
       ON CONFLICT (current_reading_id) DO NOTHING
       RETURNING id`,
      [reading.meterId, reading.id, reading.previousReadingId, reading.periodId, reading.propertyId, start, end, userId],
    );
    const runQuery = await client.query<{ id: string; status: string; reason: string | null }>(
      `SELECT id, status, reason FROM utility_billing_runs WHERE current_reading_id=$1 FOR UPDATE`,
      [reading.id],
    );
    const run = runQuery.rows[0]!;
    if (run.status === 'posted') {
      const invoices = await client.query<{ id: string }>(
        `SELECT id FROM invoices WHERE source='utility' AND source_event LIKE $1 ORDER BY id`,
        [`utility:${run.id}:%`],
      );
      const supplier = await client.query<{ expenseId: string }>(
        `SELECT expense_id AS "expenseId"
           FROM utility_supplier_bill_allocations
          WHERE billing_run_id=$1 AND status='active'
          ORDER BY created_at DESC
          LIMIT 1`,
        [run.id],
      );
      return {
        status: 'posted' as const,
        billingRunId: run.id,
        invoiceIds: invoices.rows.map((row) => row.id),
        supplierExpenseId: supplier.rows[0]?.expenseId,
      };
    }
    if (runInsert.rowCount === 0) {
      await client.query(`UPDATE utility_billing_runs SET attempt_count=attempt_count+1 WHERE id=$1`, [run.id]);
    }
    const holdRun = async (reason: string) => {
      await client.query(
        `UPDATE utility_billing_runs SET status='held', reason=$2, updated_at=NOW() WHERE id=$1`,
        [run.id, reason],
      );
      return { ...hold(reason), billingRunId: run.id };
    };
    const alreadyPosted = await client.query(
      `SELECT id FROM utility_billing_runs
        WHERE meter_id=$1 AND period_start=$2::date AND period_end=$3::date
          AND status='posted' AND current_reading_id<>$4
        LIMIT 1`,
      [reading.meterId, start, end, reading.id],
    );
    if (alreadyPosted.rowCount) {
      if (reading.status !== 'verified' || reading.classification !== 'actual' || reading.needsReview) {
        return holdRun('Only verified, actual, reviewed corrected readings can adjust a posted bill');
      }
      try {
        return await adjustPostedUtilityReading(client, userId, run.id, reading, start, end);
      } catch (error) {
        if (error instanceof ValidationError || error instanceof ConflictError) {
          return holdRun(error.message);
        }
        throw error;
      }
    }

    if (reading.status !== 'verified' || reading.classification !== 'actual') {
      return holdRun('Only verified, actual meter readings can be billed');
    }
    if (reading.needsReview || reading.method === 'estimated') {
      return holdRun('Consumption is estimated or flagged for review; resolve the reading anomaly before billing');
    }
    if (reading.consumptionUnit !== reading.readingUnit) {
      return holdRun('Reading and consumption units do not match');
    }
    const config = await loadServiceConfig(client, reading, start, end);
    if (!config) return holdRun('Configure an active utility responsibility arrangement covering this full period');
    const isShared = reading.meterGroupId !== null;
    if (isShared && (config.responsibilityArrangement !== 'shared_allocated' || !config.sharedAcrossUnits)) {
      return holdRun('Configure this utility as shared_allocated before billing a shared meter');
    }
    if (!isShared && (!config.separatelyCharged || config.responsibilityArrangement === 'tenant_direct')) {
      return holdRun('This utility configuration does not authorize landlord tenant-recharge billing');
    }
    let method: BillingMethod = 'direct';
    let units: UnitRow[] = [];
    let vacancyPolicy = config.vacantUnitPolicy;
    let tenancyDayProration = config.tenancyDayProration;
    if (isShared) {
      const group = await client.query<{
        allocationMethod: BillingMethod | null;
        vacantUnitPolicy: 'owner' | 'hold' | null;
        tenancyDayProration: boolean;
        status: string;
      }>(
        `SELECT allocation_method AS "allocationMethod", vacant_unit_policy AS "vacantUnitPolicy",
                tenancy_day_proration AS "tenancyDayProration", status
           FROM utility_meter_groups WHERE id=$1 AND property_id=$2 FOR UPDATE`,
        [reading.meterGroupId, reading.propertyId],
      );
      const policy = group.rows[0];
      if (!policy || policy.status !== 'active' || !policy.allocationMethod) {
        return holdRun('Configure an active shared-meter allocation method before billing');
      }
      method = policy.allocationMethod;
      vacancyPolicy = policy.vacantUnitPolicy;
      tenancyDayProration = policy.tenancyDayProration;
      units = await loadUnits(client, reading.meterGroupId!, reading.propertyId);
      if (units.length === 0) return holdRun('Add at least one unit to the shared-meter group');
    } else {
      if (!reading.unitId) return holdRun('Assign a unit to this meter before tenant billing');
      const unit = await client.query<UnitRow>(
        `SELECT id, area_sqm::text AS "areaSqm", NULL::text AS "allocationWeight"
           FROM units WHERE id=$1 AND property_id=$2`,
        [reading.unitId, reading.propertyId],
      );
      if (!unit.rows[0]) return holdRun('Meter unit does not belong to this property');
      units = unit.rows;
    }
    if (reading.consumptionUnit !== (await client.query<{ unit: string }>(
      `SELECT unit_of_measure AS unit FROM utility_meters WHERE id=$1`, [reading.meterId],
    )).rows[0]?.unit) {
      return holdRun('Meter consumption unit does not match the meter register');
    }
    const tariffResult = await loadTariff(client, reading, start, end);
    if (!tariffResult) return holdRun('Configure one active provider tariff that covers the complete consumption period');
    const { tariff, tiers } = tariffResult;
    if (tariff.unitOfMeasure !== reading.consumptionUnit) {
      return holdRun('Tariff and meter units of measure do not match');
    }

    let consumptionCharge: bigint;
    let fixedCharge: bigint;
    try {
      consumptionCharge = priceConsumption(
        scaled(reading.consumptionValue, USAGE_SCALE),
        tariff.ratePerUnit,
        tiers,
        tariff.tierCalculationMethod,
      );
      fixedCharge = fixedChargeForPeriod(toCents(tariff.fixedCharge), tariff.fixedChargeFrequency, start, end);
    } catch (error) {
      return holdRun(error instanceof Error ? error.message : 'Tariff configuration is invalid');
    }
    const total = consumptionCharge + fixedCharge;
    if (total <= 0n) return holdRun('Calculated utility charge is zero; no invoice was generated');
    if (total > toCents('9999999999.99')) {
      return holdRun('Calculated utility charge exceeds the supported amount for one invoice period');
    }

    const periodDays = periodDayCount(start, end);
    if (periodDays <= 0) return holdRun('Consumption period must cover at least one calendar day');
    const spans = await loadTenancies(client, units.map((unit) => unit.id), start, end);
    const spanDays = spans.map((span) => overlapDays(start, end, span));
    const periodConsumption = scaled(reading.consumptionValue, USAGE_SCALE);
    const unitWeights: bigint[] = [];
    const submeterConsumption = new Map<string, bigint>();

    if (method === 'submeter') {
      const subs = await client.query<{ unitId: string; consumption: string }>(
        `SELECT m.unit_id AS "unitId", cp.consumption_value::text AS consumption
           FROM utility_meters m
           JOIN meter_consumption_periods cp ON cp.meter_id=m.id
           JOIN meter_readings mr ON mr.id=cp.current_reading_id
          WHERE m.meter_group_id=$1 AND m.id<>$2 AND m.unit_id = ANY($3::uuid[])
            AND m.status='active' AND mr.status='verified' AND mr.classification='actual'
            AND cp.period_start::date=$4::date AND cp.period_end::date=$5::date
            AND COALESCE((cp.metadata->>'needsReview')::boolean,FALSE)=FALSE`,
        [reading.meterGroupId, reading.meterId, units.map((unit) => unit.id), start, end],
      );
      for (const row of subs.rows) {
        const value = scaled(row.consumption, USAGE_SCALE);
        submeterConsumption.set(row.unitId, (submeterConsumption.get(row.unitId) ?? 0n) + value);
      }
      const submeterTotal = [...submeterConsumption.values()].reduce((sum, value) => sum + value, 0n);
      if (submeterTotal !== periodConsumption) {
        return holdRun('Verified submeter readings must exactly reconcile to the shared meter total');
      }
    }

    for (const unit of units) {
      const indices = spans.map((span, i) => span.unitId === unit.id && spanDays[i]! > 0 ? i : -1).filter((i) => i >= 0);
      const occupiedDays = indices.reduce((sum, i) => sum + spanDays[i]!, 0);
      let weight = 0n;
      switch (method) {
        case 'direct':
          weight = 1n;
          break;
        case 'equal':
          weight = occupiedDays > 0 ? 1n : 0n;
          break;
        case 'occupants':
          weight = indices.reduce((sum, i) => sum + BigInt(spans[i]!.occupantCount * spanDays[i]!), 0n);
          break;
        case 'unit_area':
          if (!unit.areaSqm || scaled(unit.areaSqm, USAGE_SCALE) <= 0n) {
            return holdRun(`Unit ${unit.id} needs a positive recorded floor area for area-based allocation`);
          }
          weight = scaled(unit.areaSqm, USAGE_SCALE);
          break;
        case 'fixed_weights':
          if (!unit.allocationWeight || scaled(unit.allocationWeight, USAGE_SCALE) <= 0n) {
            return holdRun(`Unit ${unit.id} needs an approved fixed allocation weight`);
          }
          weight = scaled(unit.allocationWeight, USAGE_SCALE);
          break;
        case 'submeter':
          weight = submeterConsumption.get(unit.id) ?? 0n;
          break;
      }
      unitWeights.push(weight);
    }

    if (['unit_area', 'fixed_weights'].includes(method) && vacancyPolicy !== 'owner' && units.some((unit) =>
      !spans.some((span, i) => span.unitId === unit.id && spanDays[i]! > 0))) {
      return holdRun('Configure owner liability for vacant units or resolve the vacancy policy before billing');
    }
    const allocatableUnits = units.map((unit, index) => ({ unit, weight: unitWeights[index]! }))
      .filter(({ weight }) => weight > 0n);
    if (allocatableUnits.length === 0) return holdRun('No eligible units or non-zero allocation weights exist for this period');
    const allocatedConsumption = allocate(periodConsumption, allocatableUnits.map((unit) => unit.weight));
    const allocatedConsumptionCharge = allocate(consumptionCharge, allocatableUnits.map((unit) => unit.weight));
    const allocatedFixedCharge = allocate(fixedCharge, allocatableUnits.map((unit) => unit.weight));
    const entries: ChargeTarget[] = [];

    for (let unitIndex = 0; unitIndex < allocatableUnits.length; unitIndex += 1) {
      const allocation = allocatableUnits[unitIndex]!;
      const unitSpans = spans.map((span, i) => ({ span, days: spanDays[i]! }))
        .filter(({ span, days }) => span.unitId === allocation.unit.id && days > 0);
      const occupiedDays = unitSpans.reduce((sum, item) => sum + item.days, 0);
      const vacantDays = Math.max(0, periodDays - occupiedDays);
      if (unitSpans.length > 1 && occupiedDays > periodDays) {
        return holdRun(`Overlapping tenancies exist for unit ${allocation.unit.id} during this period`);
      }
      if (vacantDays > 0 && unitSpans.length > 0 && !tenancyDayProration) {
        return holdRun('A tenancy starts or ends mid-period; enable explicit tenancy-day proration before billing');
      }
      if (vacantDays > 0 && vacancyPolicy !== 'owner') {
        return holdRun(`Unit ${allocation.unit.id} has vacant days; configure owner liability or hold billing for review`);
      }
      if (unitSpans.length === 0) {
        if (vacancyPolicy !== 'owner') {
          return holdRun(`Unit ${allocation.unit.id} is vacant; configure owner liability or hold billing for review`);
        }
        entries.push({
          snapshotKey: `owner:${allocation.unit.id}`,
          unitId: allocation.unit.id,
          tenancyId: null,
          tenantId: null,
          weight: allocation.weight,
          eligibleDays: 0,
          periodDays,
          consumption: allocatedConsumption[unitIndex]!,
          consumptionCharge: allocatedConsumptionCharge[unitIndex]!,
          fixedCharge: allocatedFixedCharge[unitIndex]!,
          totalCharge: allocatedConsumptionCharge[unitIndex]! + allocatedFixedCharge[unitIndex]!,
          ownerLiability: true,
          method,
        });
        continue;
      }
      const remainderWeights = unitSpans.map(({ span, days }) => BigInt(
        method === 'occupants' ? span.occupantCount * days : days,
      ));
      if (vacantDays > 0) remainderWeights.push(BigInt(vacantDays));
      const unitConsumption = allocate(allocatedConsumption[unitIndex]!, remainderWeights);
      const unitConsumptionCharges = allocate(allocatedConsumptionCharge[unitIndex]!, remainderWeights);
      const unitFixedCharges = allocate(allocatedFixedCharge[unitIndex]!, remainderWeights);
      for (let spanIndex = 0; spanIndex < unitSpans.length; spanIndex += 1) {
        const { span, days } = unitSpans[spanIndex]!;
        const consumptionAmount = unitConsumptionCharges[spanIndex]!;
        const fixedAmount = unitFixedCharges[spanIndex]!;
        const amount = consumptionAmount + fixedAmount;
        if (amount <= 0n) continue;
        entries.push({
          snapshotKey: `tenancy:${span.id}`,
          unitId: span.unitId,
          tenancyId: span.id,
          tenantId: span.tenantId,
          weight: remainderWeights[spanIndex]!,
          eligibleDays: days,
          periodDays,
          consumption: unitConsumption[spanIndex]!,
          consumptionCharge: consumptionAmount,
          fixedCharge: fixedAmount,
          totalCharge: amount,
          ownerLiability: false,
          method,
        });
      }
      if (vacantDays > 0) {
        const ownerIndex = unitSpans.length;
        const ownerConsumptionCharge = unitConsumptionCharges[ownerIndex]!;
        const ownerFixedCharge = unitFixedCharges[ownerIndex]!;
        entries.push({
          snapshotKey: `owner:${allocation.unit.id}:vacant-days`,
          unitId: allocation.unit.id,
          tenancyId: null,
          tenantId: null,
          weight: remainderWeights[ownerIndex]!,
          eligibleDays: vacantDays,
          periodDays,
          consumption: unitConsumption[ownerIndex]!,
          consumptionCharge: ownerConsumptionCharge,
          fixedCharge: ownerFixedCharge,
          totalCharge: ownerConsumptionCharge + ownerFixedCharge,
          ownerLiability: true,
          method,
        });
      }
    }

    const tenantRecoveryTotal = entries
      .filter((entry) => !entry.ownerLiability)
      .reduce((sum, entry) => sum + entry.totalCharge, 0n);
    const ownerPreview = entries
      .filter((entry) => entry.ownerLiability)
      .reduce((sum, entry) => sum + entry.totalCharge, 0n);
    const calculationSnapshot = {
      tariffId: tariff.id,
      tariffPricing: { ...tariff, tiers },
      tierCalculationMethod: tariff.tierCalculationMethod,
      fixedChargeFrequency: tariff.fixedChargeFrequency,
      allocationMethod: method,
      consumptionValue: reading.consumptionValue,
      consumptionCharge: centsToString(consumptionCharge),
      fixedCharge: centsToString(fixedCharge),
      totalCharge: centsToString(total),
      ownerCharge: centsToString(ownerPreview),
      tenantRecoveryPreview: centsToString(tenantRecoveryTotal),
      currency: tariff.currency,
      allocationsPreview: entries.map((entry) => ({
        snapshotKey: entry.snapshotKey,
        unitId: entry.unitId,
        tenancyId: entry.tenancyId,
        tenantId: entry.tenantId,
        amount: centsToString(entry.totalCharge),
        consumption: formatUsage(entry.consumption),
        ownerLiability: entry.ownerLiability,
        eligibleDays: entry.eligibleDays,
        periodDays: entry.periodDays,
        method: entry.method,
      })),
      rounding: 'last-allocation-remainder',
    };
    await client.query(
      `UPDATE utility_billing_runs
          SET tariff_id=$2, service_config_id=$3, currency=$4, consumption_value=$5,
              total_charge=$6, owner_charge=$7, calculation_snapshot=$8, updated_at=NOW()
        WHERE id=$1`,
      [
        run.id, tariff.id, config.id, tariff.currency, reading.consumptionValue,
        centsToString(total), centsToString(ownerPreview), JSON.stringify(calculationSnapshot),
      ],
    );
    const supplierAllocation = await client.query<{
      id: string;
      expenseId: string;
      allocatedAmount: string;
      unreconciledAmount: string;
      unreconciledReason: string | null;
      expenseAmount: string;
      expenseStatus: string;
      journalId: string | null;
      journalLines: string;
      allocationTotal: string;
    }>(
      `SELECT a.id, a.expense_id AS "expenseId", a.allocated_amount::text AS "allocatedAmount",
              a.unreconciled_amount::text AS "unreconciledAmount", a.unreconciled_reason AS "unreconciledReason",
              e.amount::text AS "expenseAmount", e.status AS "expenseStatus",
              j.id AS "journalId", COALESCE(jl.line_count, 0)::text AS "journalLines",
              COALESCE(at.total, 0)::text AS "allocationTotal"
         FROM utility_supplier_bill_allocations a
         JOIN property_expenses e ON e.id = a.expense_id
         LEFT JOIN journal_entries j ON j.source_type='expense' AND j.source_event_id='expense:' || e.id::text
         LEFT JOIN LATERAL (
           SELECT COUNT(*) AS line_count, SUM(debit) AS debits, SUM(credit) AS credits
             FROM journal_entry_lines WHERE journal_entry_id = j.id
         ) jl ON TRUE
         LEFT JOIN LATERAL (
           SELECT SUM(allocated_amount + unreconciled_amount) AS total
             FROM utility_supplier_bill_allocations
            WHERE expense_id = e.id AND status = 'active'
         ) at ON TRUE
        WHERE a.billing_run_id = $1 AND a.status = 'active'
        FOR UPDATE OF a`,
      [run.id],
    );
    const bill = supplierAllocation.rows[0];
    if (!bill) {
      return holdRun('Link an approved, evidenced supplier expense and provider-account allocation to this billing run');
    }
    if (
      !['approved', 'partially_paid', 'paid'].includes(bill.expenseStatus)
      || !bill.journalId
      || Number(bill.journalLines) < 2
      || toCents(bill.allocationTotal) !== toCents(bill.expenseAmount)
    ) {
      return holdRun('Supplier expense payable must be approved, journaled, and fully allocated across its meter periods');
    }
    if (toCents(bill.unreconciledAmount) > 0n) {
      return holdRun(`Supplier bill has an unreconciled amount: ${bill.unreconciledReason ?? 'classification required'}`);
    }
    const supplierAmount = toCents(bill.allocatedAmount);
    if (tenantRecoveryTotal > supplierAmount) {
      return holdRun('Configured tenant recovery exceeds the supplier bill allocation; classify the difference before posting');
    }
    const reconciledOwnerTotal = supplierAmount - tenantRecoveryTotal;
    await client.query(
      `UPDATE utility_billing_runs
          SET tariff_id=$2, service_config_id=$3, currency=$4, consumption_value=$5,
              total_charge=$6, owner_charge=$7, calculation_snapshot=$8, reason=$9, updated_at=NOW()
        WHERE id=$1`,
      [
        run.id,
        tariff.id,
        config.id,
        tariff.currency,
        reading.consumptionValue,
        centsToString(total),
        centsToString(reconciledOwnerTotal),
        JSON.stringify({
          ...calculationSnapshot,
          ownerCharge: centsToString(reconciledOwnerTotal),
          supplierExpenseId: bill.expenseId,
          supplierBillAllocationId: bill.id,
          supplierAmount: centsToString(supplierAmount),
          unreconciledAmount: centsToString(toCents(bill.unreconciledAmount)),
        }),
        null,
      ],
    );
    return postUtilityBill(client, {
      runId: run.id,
      propertyId: reading.propertyId,
      meterId: reading.meterId,
      currency: tariff.currency,
      periodStart: start,
      periodEnd: end,
      dueDate: addDays(end, config.paymentTermsDays),
      createdBy: userId,
      supplierExpenseId: bill.expenseId,
      supplierAmount,
      totalCharge: total,
      tenantRecoveryTotal,
      ownerCharge: reconciledOwnerTotal,
      allocations: entries,
      tenantAllocations: entries.filter((entry) => !entry.ownerLiability),
      configId: config.id,
      tariffId: tariff.id,
    });
  });
}

export async function linkSupplierBillAllocation(userId: string, billingRunId: string, input: {
  expenseId: string;
  providerAccountId: string;
  allocatedAmount: number;
  unreconciledAmount?: number;
  unreconciledReason?: string | null;
}) {
  const run = await pool.query<{ propertyId: string }>(
    `SELECT property_id AS "propertyId" FROM utility_billing_runs WHERE id=$1`,
    [billingRunId],
  );
  if (!run.rows[0]) throw new NotFoundError('Utility billing run');
  await assertManage(userId, run.rows[0].propertyId);
  try {
    return await transaction(async (client) => {
      const result = await client.query(
        `INSERT INTO utility_supplier_bill_allocations
           (expense_id, billing_run_id, provider_account_id, meter_id, property_id,
            period_start, period_end, allocated_amount, unreconciled_amount,
            unreconciled_reason, created_by)
         SELECT $1, r.id, $2, r.meter_id, r.property_id, r.period_start, r.period_end,
                $3, $4, $5, $6
           FROM utility_billing_runs r
          WHERE r.id=$7
         RETURNING id, expense_id AS "expenseId", billing_run_id AS "billingRunId",
                   provider_account_id AS "providerAccountId", meter_id AS "meterId",
                   property_id AS "propertyId", period_start::text AS "periodStart",
                   period_end::text AS "periodEnd", allocated_amount::text AS "allocatedAmount",
                   unreconciled_amount::text AS "unreconciledAmount",
                   unreconciled_reason AS "unreconciledReason", status,
                   created_by AS "createdBy", created_at AS "createdAt"`,
        [
          input.expenseId, input.providerAccountId, input.allocatedAmount,
          input.unreconciledAmount ?? 0, input.unreconciledReason ?? null, userId, billingRunId,
        ],
      );
      if (!result.rows[0]) throw new NotFoundError('Utility billing run');
      return result.rows[0];
    });
  } catch (error) {
    const pgError = error as { code?: string; constraint?: string; detail?: string; message?: string };
    if (pgError.code === '23505') {
      throw new ConflictError('This supplier bill or meter period is already allocated; reverse the held allocation before replacing it');
    }
    if (pgError.code === '23514') {
      throw new ValidationError(pgError.message ?? 'Supplier bill allocation does not match the approved utility expense and meter period');
    }
    if (pgError.code === '23503') {
      throw new ValidationError(`Supplier bill allocation references a missing record (${pgError.constraint ?? 'foreign key'})`);
    }
    throw error;
  }
}

export async function reverseSupplierBillAllocation(userId: string, allocationId: string, reason: string) {
  const allocation = await pool.query<{ propertyId: string }>(
    `SELECT property_id AS "propertyId" FROM utility_supplier_bill_allocations WHERE id=$1`,
    [allocationId],
  );
  if (!allocation.rows[0]) throw new NotFoundError('Supplier bill allocation');
  await assertManage(userId, allocation.rows[0].propertyId);
  if (!reason.trim()) throw new ValidationError('A reason is required to reverse a supplier bill allocation');
  try {
    return await transaction(async (client) => {
      const result = await client.query(
        `UPDATE utility_supplier_bill_allocations
            SET status='reversed', reversed_by=$2, reversed_at=NOW(), reversal_reason=$3
          WHERE id=$1 AND status='active'
          RETURNING id, status, reversed_by AS "reversedBy",
                    reversed_at AS "reversedAt", reversal_reason AS "reversalReason"`,
        [allocationId, userId, reason.trim()],
      );
      if (!result.rows[0]) throw new ConflictError('Supplier bill allocation has already been reversed');
      return result.rows[0];
    });
  } catch (error) {
    const pgError = error as { code?: string; message?: string };
    if (pgError.code === '23514') {
      throw new ConflictError(pgError.message ?? 'A posted utility bill allocation cannot be reversed');
    }
    throw error;
  }
}

export async function getSupplierBillAllocation(userId: string, billingRunId: string) {
  const run = await pool.query<{ propertyId: string }>(
    `SELECT property_id AS "propertyId" FROM utility_billing_runs WHERE id=$1`,
    [billingRunId],
  );
  if (!run.rows[0]) throw new NotFoundError('Utility billing run');
  await assertManage(userId, run.rows[0].propertyId);
  const result = await pool.query(
    `SELECT a.id, a.expense_id AS "expenseId", a.billing_run_id AS "billingRunId",
            a.provider_account_id AS "providerAccountId", a.meter_id AS "meterId",
            a.period_start::text AS "periodStart", a.period_end::text AS "periodEnd",
            a.allocated_amount::text AS "allocatedAmount",
            a.unreconciled_amount::text AS "unreconciledAmount",
            a.unreconciled_reason AS "unreconciledReason", a.status,
            a.created_by AS "createdBy", a.created_at AS "createdAt",
            a.reversed_by AS "reversedBy", a.reversed_at AS "reversedAt",
            a.reversal_reason AS "reversalReason",
            e.supplier_id AS "supplierId", e.reference_number AS "invoiceReference",
            e.amount::text AS "supplierExpenseAmount", e.currency,
            e.status AS "expenseStatus", e.utility_provider_id AS "utilityProviderId"
       FROM utility_supplier_bill_allocations a
       JOIN property_expenses e ON e.id = a.expense_id
      WHERE a.billing_run_id=$1
      ORDER BY a.created_at DESC
      LIMIT 1`,
    [billingRunId],
  );
  return result.rows[0] ?? null;
}

export async function listBillingRuns(userId: string, propertyId: string, limit: number, offset: number) {
  await assertManage(userId, propertyId);
  const r = await pool.query(
    `SELECT id, meter_id AS "meterId", current_reading_id AS "readingId", status, reason,
            period_start::text AS "periodStart", period_end::text AS "periodEnd",
            currency, consumption_value::text AS "consumptionValue", total_charge::text AS "totalCharge",
            owner_charge::text AS "ownerCharge", attempt_count AS "attemptCount", created_at AS "createdAt"
       FROM utility_billing_runs
      WHERE property_id=$1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
    [propertyId, limit, offset],
  );
  return r.rows;
}
