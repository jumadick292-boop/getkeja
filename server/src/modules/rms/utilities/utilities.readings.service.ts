// Meter readings & consumption service (Task 14.7.3).
// Reuses 14.7.1 resource-scoped authz. Decimal-safe consumption (no float).
// Corrections supersede originals (never overwrite). Estimates are first-class.
// No bills, allocation, invoicing, payments or ledger integration.
import { transaction } from '../../../db/tx.js';
import { ForbiddenError, NotFoundError, ValidationError, ConflictError } from '../../../shared/errors.js';
import { assertManage, assertAccess } from './utilities.service.js';
import * as repo from './utilities.readings.repository.js';
import { computeConsumption, parseScaled, formatScaled, STORAGE_SCALE, DecimalError } from './utilities.consumption.js';

function isUnique(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { code?: string }).code === '23505';
}
function notFound(msg = 'Meter reading not found'): NotFoundError { return new NotFoundError(msg); }

// Resolve the previous verified reading, following replacement continuity.
async function resolvePrevious(meter: repo.MeterConfigRow, readingAt: string): Promise<repo.ReadingRow | null> {
  const same = await repo.lastVerifiedBefore(meter.id, readingAt);
  if (same) return same;
  if (meter.replacesId) return repo.lastVerifiedBefore(meter.replacesId, readingAt);
  return null;
}

async function assertUnitInProperty(unitId: string, propertyId: string): Promise<void> {
  if (!(await repo.unitBelongsToProperty(unitId, propertyId))) {
    throw new ValidationError('Unit does not belong to this property');
  }
}

async function detectAnomalies(
  reading: repo.ReadingRow,
  meter: repo.MeterConfigRow,
  previous: repo.ReadingRow | null,
  prevPrev: repo.ReadingRow | null,
): Promise<void> {
  const consumption = computeConsumption({
    previousValue: previous?.readingValue ?? null,
    currentValue: reading.readingValue,
    rolloverEnabled: meter.rolloverEnabled,
    maxRegisterValue: meter.maxRegisterValue,
    isFirstOnMeter: !previous,
    isReplacementContinuation: !!(meter.replacesId && !previous),
  });
  if (consumption.needsReview && consumption.reviewReason) {
    await repo.insertAnomaly({
      readingId: reading.id, meterId: meter.id, propertyId: meter.propertyId,
      flagType: consumption.reviewReason, severity: 'high',
      reason: `Reading ${reading.readingValue} ${reading.readingUnit} is lower than previous ${previous?.readingValue ?? 'n/a'}`,
    });
    return;
  }
  // Spike: compare against the prior consumption window when available.
  if (previous && prevPrev) {
    const prevConsumption = computeConsumption({
      previousValue: prevPrev.readingValue, currentValue: previous.readingValue,
      rolloverEnabled: meter.rolloverEnabled, maxRegisterValue: meter.maxRegisterValue,
      isFirstOnMeter: false, isReplacementContinuation: false,
    });
    const curScaled = consumption.scaled;
    const prevScaled = prevConsumption.scaled;
    if (prevScaled > 0n && curScaled > prevScaled * 3n) {
      await repo.insertAnomaly({
        readingId: reading.id, meterId: meter.id, propertyId: meter.propertyId,
        flagType: 'consumption_spike', severity: 'medium',
        reason: `Consumption ${formatScaled(curScaled, STORAGE_SCALE, meter.precision)} is over 3x the previous ${formatScaled(prevScaled, STORAGE_SCALE, meter.precision)}`,
      });
      return;
    }
  }
  if (reading.classification === 'estimated') {
    await repo.insertAnomaly({
      readingId: reading.id, meterId: meter.id, propertyId: meter.propertyId,
      flagType: 'estimated_reading', severity: 'low',
      reason: `Estimated reading (${reading.estimateMethod ?? 'unspecified'}): ${reading.estimateReason ?? ''}`.trim(),
    });
  }
}

export interface ReadingInput {
  meterId: string; readingValue: string; readingUnit?: string; readingAt: string; source: string;
  classification: string; estimateMethod?: string | null; estimateReason?: string | null;
  evidenceDocumentId?: string | null; notes?: string | null; unitId?: string | null;
}

export async function submitReading(userId: string, i: ReadingInput): Promise<repo.ReadingRow> {
  const meter = await repo.getMeterConfig(i.meterId);
  if (!meter) throw new NotFoundError('Meter not found');
  await assertAccess(userId, meter.propertyId);
  if (meter.status !== 'active') throw new ValidationError('Readings may only be submitted for active meters');
  let readingValue: string;
  try { parseScaled(i.readingValue, meter.precision); readingValue = i.readingValue; }
  catch (e) { if (e instanceof DecimalError) throw new ValidationError(e.message); throw e; }

  const unitId = i.unitId ?? meter.unitId ?? null;
  if (unitId && !(await repo.unitBelongsToProperty(unitId, meter.propertyId))) {
    throw new ValidationError('Unit does not belong to this property');
  }
  if (i.evidenceDocumentId && !(await repo.evidenceBelongsToProperty(i.evidenceDocumentId, meter.propertyId))) {
    throw new ValidationError('Evidence document does not belong to this property');
  }

  const previous = await resolvePrevious(meter, i.readingAt);
  let inserted: repo.ReadingRow;
  try {
    inserted = await repo.insertReading({
      meterId: meter.id, propertyId: meter.propertyId, unitId, utilityType: meter.utilityType,
      readingValue, readingUnit: i.readingUnit ?? meter.unitOfMeasure, readingAt: i.readingAt, source: i.source,
      classification: i.classification, estimateMethod: i.estimateMethod ?? null, estimateReason: i.estimateReason ?? null,
      evidenceDocumentId: i.evidenceDocumentId ?? null, notes: i.notes ?? null,
      previousReadingId: previous?.id ?? null, supersedesId: null,
      organisationId: null, submittedBy: userId, createdBy: userId,
    });
  } catch (e) {
    if (isUnique(e)) throw new ConflictError('A reading already exists for this meter at that time');
    throw e;
  }

  const history = await repo.listVerifiedForMeter(meter.id);
  const idx = history.findIndex((r) => r.id === previous?.id);
  const prevPrev = idx > 0 ? history[idx - 1]! : null;
  await detectAnomalies(inserted, meter, previous, prevPrev);
  return repo.getReading(inserted.id) as Promise<repo.ReadingRow>;
}

export async function verifyReading(userId: string, id: string): Promise<repo.ReadingRow> {
  const reading = await repo.getReading(id);
  if (!reading) throw notFound();
  await assertManage(userId, reading.propertyId);
  if (reading.status !== 'submitted') throw new ConflictError('Only submitted readings can be verified');
  const meter = await repo.getMeterConfig(reading.meterId);
  if (!meter) throw notFound('Meter not found');
  const updated = await repo.markVerified(id, userId);
  if (!updated) throw new ConflictError('Reading is no longer submitted');
  // Persist the consumption period for this newly verified reading.
  const previous = await resolvePrevious(meter, reading.readingAt);
  const c = computeConsumption({
    previousValue: previous?.readingValue ?? null, currentValue: reading.readingValue,
    rolloverEnabled: meter.rolloverEnabled, maxRegisterValue: meter.maxRegisterValue,
    isFirstOnMeter: !previous, isReplacementContinuation: !!(meter.replacesId && !previous),
  });
  await repo.insertConsumption({
    meterId: meter.id, propertyId: meter.propertyId, unitId: reading.unitId, utilityType: reading.utilityType,
    previousReadingId: previous?.id ?? null, currentReadingId: reading.id,
    consumptionValue: formatScaled(c.scaled, STORAGE_SCALE, meter.precision),
    consumptionUnit: reading.readingUnit, periodStart: previous?.readingAt ?? reading.readingAt,
    periodEnd: reading.readingAt, method: c.method, classification: reading.classification,
    rolloverCount: c.rolloverCount, metadata: { needsReview: c.needsReview, reviewReason: c.reviewReason },
  });
  return updated;
}

export async function rejectReading(userId: string, id: string, reason: string): Promise<repo.ReadingRow> {
  const reading = await repo.getReading(id);
  if (!reading) throw notFound();
  await assertManage(userId, reading.propertyId);
  if (reading.status !== 'submitted') throw new ConflictError('Only submitted readings can be rejected');
  const updated = await repo.markRejected(id, userId, reason);
  if (!updated) throw new ConflictError('Reading is no longer submitted');
  return updated;
}

export interface CorrectionInput {
  readingValue: string; readingAt?: string; classification: string;
  estimateMethod?: string | null; estimateReason?: string | null; notes?: string | null; reason: string;
}

export async function correctReading(userId: string, originalId: string, i: CorrectionInput): Promise<repo.ReadingRow> {
  const original = await repo.getReading(originalId);
  if (!original) throw notFound('Original reading not found');
  await assertManage(userId, original.propertyId);
  const meter = await repo.getMeterConfig(original.meterId);
  if (!meter) throw notFound('Meter not found');
  let readingValue: string;
  try { parseScaled(i.readingValue, meter.precision); readingValue = i.readingValue; }
  catch (e) { if (e instanceof DecimalError) throw new ValidationError(e.message); throw e; }
  const readingAt = i.readingAt ?? original.readingAt;

  return transaction(async (client) => {
    const locked = await (async () => {
      const r = await client.query<repo.ReadingRow>(`SELECT id, status FROM meter_readings WHERE id=$1 FOR UPDATE`, [originalId]);
      return r.rows[0] ?? null;
    })();
    if (!locked) throw notFound('Original reading not found');
    if (locked.status !== 'submitted' && locked.status !== 'verified') {
      throw new ConflictError('This reading has already been corrected or rejected');
    }
    let created: repo.ReadingRow;
    try {
      // Supersede first so the live (meter_id, reading_at) unique index frees the slot.
      await client.query(`UPDATE meter_readings SET status='superseded', updated_by=$2, updated_at=NOW() WHERE id=$1`,
        [originalId, userId]);
      const r = await client.query<repo.ReadingRow>(
        `INSERT INTO meter_readings (meter_id,property_id,unit_id,utility_type,reading_value,reading_unit,reading_at,source,
           classification,estimate_method,estimate_reason,notes,previous_reading_id,supersedes_id,organisation_id,submitted_by,created_by,updated_by,status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'system_adjustment',$8,$9,$10,$11,$12,$13,$14,$15,$16,$16,'submitted')
         RETURNING id, meter_id AS "meterId", property_id AS "propertyId", unit_id AS "unitId", utility_type AS "utilityType",
           reading_value::text AS "readingValue", reading_unit AS "readingUnit", reading_at AS "readingAt", source, status, classification,
           estimate_method AS "estimateMethod", estimate_reason AS "estimateReason", submitted_by AS "submittedBy", verified_by AS "verifiedBy",
           verified_at AS "verifiedAt", rejected_by AS "rejectedBy", rejected_at AS "rejectedAt", review_reason AS "reviewReason",
           evidence_document_id AS "evidenceDocumentId", notes, previous_reading_id AS "previousReadingId", supersedes_id AS "supersedesId",
           superseded_by_id AS "supersededById", organisation_id AS "organisationId", created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"`,
        [original.meterId, original.propertyId, original.unitId, original.utilityType, readingValue, original.readingUnit, readingAt,
          i.classification, i.estimateMethod ?? null, i.estimateReason ?? null, i.notes ?? original.notes,
          original.previousReadingId, original.id, original.organisationId, userId, userId]);
      created = r.rows[0]!;
      await client.query(`UPDATE meter_readings SET superseded_by_id=$2 WHERE id=$1`, [originalId, created.id]);
      await client.query(
        `INSERT INTO meter_reading_corrections (original_reading_id,corrected_reading_id,reason,corrected_by) VALUES ($1,$2,$3,$4)`,
        [originalId, created.id, i.reason, userId]);
    } catch (e) {
      if (isUnique(e)) throw new ConflictError('This reading has already been corrected');
      throw e;
    }
    return created;
  });
}

export async function listReadings(userId: string, f: { meterId?: string; propertyId?: string; unitId?: string; status?: string; limit: number; offset: number }): Promise<repo.ReadingRow[]> {
  if (f.propertyId) await assertAccess(userId, f.propertyId);
  else if (f.meterId) {
    const m = await repo.getMeterConfig(f.meterId);
    if (!m) throw new NotFoundError('Meter not found');
    await assertAccess(userId, m.propertyId);
  } else throw new ValidationError('meterId or propertyId is required');
  return repo.listReadings(f);
}

export async function getReading(userId: string, id: string): Promise<repo.ReadingRow> {
  const reading = await repo.getReading(id);
  if (!reading) throw notFound();
  await assertAccess(userId, reading.propertyId);
  return reading;
}

export interface ConsumptionPeriod {
  readingId: string; readingAt: string; previousReadingId: string | null; periodStart: string; periodEnd: string;
  consumptionValue: string; method: string; rolloverCount: number; needsReview: boolean; classification: string;
}
export async function getMeterConsumption(userId: string, meterId: string): Promise<{
  meterId: string; unitOfMeasure: string; precision: number; rolloverEnabled: boolean; maxRegisterValue: string | null; periods: ConsumptionPeriod[];
}> {
  const meter = await repo.getMeterConfig(meterId);
  if (!meter) throw new NotFoundError('Meter not found');
  await assertAccess(userId, meter.propertyId);
  const verified = await repo.listVerifiedForMeter(meterId);
  const periods: ConsumptionPeriod[] = [];
  let previous: repo.ReadingRow | null = null;
  if (meter.replacesId) {
    previous = await repo.lastVerifiedBefore(meter.replacesId, verified[0]?.readingAt ?? new Date().toISOString());
  }
  for (const r of verified) {
    const c = computeConsumption({
      previousValue: previous?.readingValue ?? null, currentValue: r.readingValue,
      rolloverEnabled: meter.rolloverEnabled, maxRegisterValue: meter.maxRegisterValue,
      isFirstOnMeter: !previous && !meter.replacesId, isReplacementContinuation: !!(meter.replacesId && !previous && periods.length === 0),
    });
    periods.push({
      readingId: r.id, readingAt: r.readingAt, previousReadingId: previous?.id ?? null,
      periodStart: previous?.readingAt ?? r.readingAt, periodEnd: r.readingAt,
      consumptionValue: formatScaled(c.scaled, STORAGE_SCALE, meter.precision), method: c.method, rolloverCount: c.rolloverCount,
      needsReview: c.needsReview, classification: r.classification,
    });
    previous = r;
  }
  return {
    meterId, unitOfMeasure: meter.unitOfMeasure, precision: meter.precision,
    rolloverEnabled: meter.rolloverEnabled, maxRegisterValue: meter.maxRegisterValue, periods,
  };
}

export async function listAnomalies(userId: string, f: { propertyId?: string; meterId?: string; reviewStatus?: string; limit: number; offset: number }): Promise<repo.AnomalyRow[]> {
  if (f.propertyId) await assertAccess(userId, f.propertyId);
  else if (f.meterId) {
    const m = await repo.getMeterConfig(f.meterId);
    if (!m) throw new NotFoundError('Meter not found');
    await assertAccess(userId, m.propertyId);
  } else throw new ValidationError('meterId or propertyId is required');
  return repo.listAnomalies(f);
}

export async function resolveAnomaly(userId: string, id: string, reviewStatus: string, reason: string | null): Promise<repo.AnomalyRow> {
  const a = await repo.getAnomaly(id);
  if (!a) throw new NotFoundError('Anomaly not found');
  await assertManage(userId, a.propertyId);
  const updated = await repo.resolveAnomaly(id, reviewStatus, userId, reason ?? null);
  if (!updated) throw new NotFoundError('Anomaly not found');
  return updated;
}