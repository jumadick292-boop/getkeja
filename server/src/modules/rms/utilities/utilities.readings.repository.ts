// Meter readings / consumption / anomalies repository (Task 14.7.3).
// Raw pg, additive only. Decimal values returned as strings (no float).
import { pool } from '../../../db/pool.js';

export interface ReadingRow {
  id: string; meterId: string; propertyId: string; unitId: string | null; utilityType: string;
  readingValue: string; readingUnit: string; readingAt: string; source: string; status: string;
  classification: string; estimateMethod: string | null; estimateReason: string | null;
  submittedBy: string | null; verifiedBy: string | null; verifiedAt: string | null;
  rejectedBy: string | null; rejectedAt: string | null; reviewReason: string | null;
  evidenceDocumentId: string | null; notes: string | null; previousReadingId: string | null;
  supersedesId: string | null; supersededById: string | null; organisationId: string | null;
  createdBy: string | null; createdAt: string; updatedAt: string;
}
const RCOLS = `id, meter_id AS "meterId", property_id AS "propertyId", unit_id AS "unitId", utility_type AS "utilityType",
  reading_value::text AS "readingValue", reading_unit AS "readingUnit", reading_at AS "readingAt", source, status,
  classification, estimate_method AS "estimateMethod", estimate_reason AS "estimateReason",
  submitted_by AS "submittedBy", verified_by AS "verifiedBy", verified_at AS "verifiedAt",
  rejected_by AS "rejectedBy", rejected_at AS "rejectedAt", review_reason AS "reviewReason",
  evidence_document_id AS "evidenceDocumentId", notes, previous_reading_id AS "previousReadingId",
  supersedes_id AS "supersedesId", superseded_by_id AS "supersededById", organisation_id AS "organisationId",
  created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"`;

export interface ReadingInput {
  meterId: string; propertyId: string; unitId: string | null; utilityType: string;
  readingValue: string; readingUnit: string; readingAt: string; source: string;
  classification: string; estimateMethod: string | null; estimateReason: string | null;
  evidenceDocumentId: string | null; notes: string | null; previousReadingId: string | null;
  supersedesId: string | null; organisationId: string | null; submittedBy: string; createdBy: string;
}

export async function insertReading(i: ReadingInput): Promise<ReadingRow> {
  const r = await pool.query<ReadingRow>(
    `INSERT INTO meter_readings (meter_id,property_id,unit_id,utility_type,reading_value,reading_unit,reading_at,source,
       classification,estimate_method,estimate_reason,evidence_document_id,notes,previous_reading_id,supersedes_id,
       organisation_id,submitted_by,created_by,updated_by,status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$18,'submitted') RETURNING ${RCOLS}`,
    [i.meterId, i.propertyId, i.unitId, i.utilityType, i.readingValue, i.readingUnit, i.readingAt, i.source,
      i.classification, i.estimateMethod, i.estimateReason, i.evidenceDocumentId, i.notes, i.previousReadingId,
      i.supersedesId, i.organisationId, i.submittedBy, i.createdBy]);
  return r.rows[0]!;
}

export async function getReading(id: string): Promise<ReadingRow | null> {
  const r = await pool.query<ReadingRow>(`SELECT ${RCOLS} FROM meter_readings WHERE id=$1`, [id]);
  return r.rows[0] ?? null;
}

export async function listReadings(f: { meterId?: string; propertyId?: string; unitId?: string; status?: string; limit: number; offset: number }): Promise<ReadingRow[]> {
  const w: string[] = []; const p: unknown[] = [];
  if (f.meterId) { p.push(f.meterId); w.push(`meter_id=$${p.length}`); }
  if (f.propertyId) { p.push(f.propertyId); w.push(`property_id=$${p.length}`); }
  if (f.unitId) { p.push(f.unitId); w.push(`unit_id=$${p.length}`); }
  if (f.status) { p.push(f.status); w.push(`status=$${p.length}`); }
  p.push(f.limit, f.offset);
  const r = await pool.query<ReadingRow>(
    `SELECT ${RCOLS} FROM meter_readings ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY reading_at DESC LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
  return r.rows;
}

// Verified readings for a meter in chronological order (consumption source of truth).
export async function listVerifiedForMeter(meterId: string): Promise<ReadingRow[]> {
  const r = await pool.query<ReadingRow>(
    `SELECT ${RCOLS} FROM meter_readings WHERE meter_id=$1 AND status='verified' ORDER BY reading_at ASC`, [meterId]);
  return r.rows;
}

// Last verified reading strictly before a timestamp (for replacement continuity).
export async function lastVerifiedBefore(meterId: string, at: string): Promise<ReadingRow | null> {
  const r = await pool.query<ReadingRow>(
    `SELECT ${RCOLS} FROM meter_readings WHERE meter_id=$1 AND status='verified' AND reading_at < $2 ORDER BY reading_at DESC LIMIT 1`, [meterId, at]);
  return r.rows[0] ?? null;
}

export async function markVerified(id: string, userId: string): Promise<ReadingRow | null> {
  const r = await pool.query<ReadingRow>(
    `UPDATE meter_readings SET status='verified', verified_by=$2, verified_at=NOW(), rejected_by=NULL, rejected_at=NULL, updated_by=$2, updated_at=NOW() WHERE id=$1 AND status='submitted' RETURNING ${RCOLS}`,
    [id, userId]);
  return r.rows[0] ?? null;
}

export async function markRejected(id: string, userId: string, reason: string): Promise<ReadingRow | null> {
  const r = await pool.query<ReadingRow>(
    `UPDATE meter_readings SET status='rejected', rejected_by=$2, rejected_at=NOW(), review_reason=$3, updated_by=$2, updated_at=NOW() WHERE id=$1 AND status='submitted' RETURNING ${RCOLS}`,
    [id, userId, reason]);
  return r.rows[0] ?? null;
}

export async function supersedeOriginal(originalId: string, newId: string, userId: string): Promise<void> {
  await pool.query(
    `UPDATE meter_readings SET status='superseded', superseded_by_id=$2, updated_by=$3, updated_at=NOW() WHERE id=$1`, [originalId, newId, userId]);
}

export async function insertCorrection(originalId: string, correctedId: string, reason: string, userId: string): Promise<void> {
  await pool.query(
    `INSERT INTO meter_reading_corrections (original_reading_id,corrected_reading_id,reason,corrected_by) VALUES ($1,$2,$3,$4)`,
    [originalId, correctedId, reason, userId]);
}

export async function lockReading(id: string): Promise<ReadingRow | null> {
  const r = await pool.query<ReadingRow>(`SELECT ${RCOLS} FROM meter_readings WHERE id=$1 FOR UPDATE`, [id]);
  return r.rows[0] ?? null;
}

// ---------- Consumption periods ----------
export interface ConsumptionRow {
  id: string; meterId: string; propertyId: string; unitId: string | null; utilityType: string;
  previousReadingId: string | null; currentReadingId: string; consumptionValue: string; consumptionUnit: string;
  periodStart: string; periodEnd: string; method: string; classification: string; rolloverCount: number;
  metadata: Record<string, unknown>; createdAt: string;
}
export async function insertConsumption(c: {
  meterId: string; propertyId: string; unitId: string | null; utilityType: string; previousReadingId: string | null;
  currentReadingId: string; consumptionValue: string; consumptionUnit: string; periodStart: string; periodEnd: string;
  method: string; classification: string; rolloverCount: number; metadata: Record<string, unknown>;
}): Promise<void> {
  await pool.query(
    `INSERT INTO meter_consumption_periods (meter_id,property_id,unit_id,utility_type,previous_reading_id,current_reading_id,
       consumption_value,consumption_unit,period_start,period_end,method,classification,rollover_count,metadata)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     ON CONFLICT (current_reading_id) DO UPDATE SET consumption_value=EXCLUDED.consumption_value, method=EXCLUDED.method,
       rollover_count=EXCLUDED.rollover_count, metadata=EXCLUDED.metadata`,
    [c.meterId, c.propertyId, c.unitId, c.utilityType, c.previousReadingId, c.currentReadingId, c.consumptionValue,
      c.consumptionUnit, c.periodStart, c.periodEnd, c.method, c.classification, c.rolloverCount, JSON.stringify(c.metadata)]);
}

// ---------- Anomalies ----------
export interface AnomalyRow {
  id: string; readingId: string; meterId: string; propertyId: string; flagType: string; severity: string;
  reason: string; reviewStatus: string; reviewerId: string | null; resolutionReason: string | null;
  createdAt: string; resolvedAt: string | null;
}
export async function insertAnomaly(a: {
  readingId: string; meterId: string; propertyId: string; flagType: string; severity: string; reason: string;
}): Promise<AnomalyRow> {
  const r = await pool.query<AnomalyRow>(
    `INSERT INTO meter_reading_anomalies (reading_id,meter_id,property_id,flag_type,severity,reason)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,reading_id AS "readingId",meter_id AS "meterId",property_id AS "propertyId",
       flag_type AS "flagType",severity,reason,review_status AS "reviewStatus",reviewer_id AS "reviewerId",
       resolution_reason AS "resolutionReason",created_at AS "createdAt",resolved_at AS "resolvedAt"`,
    [a.readingId, a.meterId, a.propertyId, a.flagType, a.severity, a.reason]);
  return r.rows[0]!;
}
export async function listAnomalies(f: { propertyId?: string; meterId?: string; reviewStatus?: string; limit: number; offset: number }): Promise<AnomalyRow[]> {
  const w: string[] = []; const p: unknown[] = [];
  if (f.propertyId) { p.push(f.propertyId); w.push(`property_id=$${p.length}`); }
  if (f.meterId) { p.push(f.meterId); w.push(`meter_id=$${p.length}`); }
  if (f.reviewStatus) { p.push(f.reviewStatus); w.push(`review_status=$${p.length}`); }
  p.push(f.limit, f.offset);
  const r = await pool.query<AnomalyRow>(
    `SELECT id,reading_id AS "readingId",meter_id AS "meterId",property_id AS "propertyId",flag_type AS "flagType",severity,reason,
       review_status AS "reviewStatus",reviewer_id AS "reviewerId",resolution_reason AS "resolutionReason",created_at AS "createdAt",resolved_at AS "resolvedAt"
     FROM meter_reading_anomalies ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY created_at DESC LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
  return r.rows;
}
export async function getAnomaly(id: string): Promise<AnomalyRow | null> {
  const r = await pool.query<AnomalyRow>(
    `SELECT id,reading_id AS "readingId",meter_id AS "meterId",property_id AS "propertyId",flag_type AS "flagType",severity,reason,
       review_status AS "reviewStatus",reviewer_id AS "reviewerId",resolution_reason AS "resolutionReason",created_at AS "createdAt",resolved_at AS "resolvedAt"
     FROM meter_reading_anomalies WHERE id=$1`, [id]);
  return r.rows[0] ?? null;
}
export async function resolveAnomaly(id: string, status: string, userId: string, reason: string | null): Promise<AnomalyRow | null> {
  const r = await pool.query<AnomalyRow>(
    `UPDATE meter_reading_anomalies SET review_status=$2::varchar, reviewer_id=$3, resolution_reason=$4,
       resolved_at=CASE WHEN $2::varchar <> 'open' THEN NOW() ELSE NULL END WHERE id=$1
     RETURNING id,reading_id AS "readingId",meter_id AS "meterId",property_id AS "propertyId",flag_type AS "flagType",severity,reason,
       review_status AS "reviewStatus",reviewer_id AS "reviewerId",resolution_reason AS "resolutionReason",created_at AS "createdAt",resolved_at AS "resolvedAt"`,
    [id, status, userId, reason]);
  return r.rows[0] ?? null;
}

// Meter rollover config + replacement link (145 columns).
export interface MeterConfigRow {
  id: string; propertyId: string; utilityType: string; unitId: string | null; precision: number; unitOfMeasure: string; status: string;
  replacesId: string | null; rolloverEnabled: boolean; maxRegisterValue: string | null; activationDate: string | null;
}
export async function getMeterConfig(id: string): Promise<MeterConfigRow | null> {
  const r = await pool.query<MeterConfigRow>(
    `SELECT id, property_id AS "propertyId", utility_type AS "utilityType", unit_id AS "unitId", precision, unit_of_measure AS "unitOfMeasure", status,
       replaces_id AS "replacesId", rollover_enabled AS "rolloverEnabled", max_register_value::text AS "maxRegisterValue",
       activation_date::text AS "activationDate" FROM utility_meters WHERE id=$1`, [id]);
  return r.rows[0] ?? null;
}

// Evidence must reference an existing property document in the same property.
export async function evidenceBelongsToProperty(documentId: string, propertyId: string): Promise<boolean> {
  const r = await pool.query(`SELECT 1 FROM property_documents WHERE id=$1 AND property_id=$2 AND status='active'`, [documentId, propertyId]);
  return r.rowCount === 1;
}

export async function unitBelongsToProperty(unitId: string, propertyId: string): Promise<boolean> {
  const r = await pool.query(`SELECT 1 FROM units WHERE id=$1 AND property_id=$2`, [unitId, propertyId]);
  return r.rowCount === 1;
}