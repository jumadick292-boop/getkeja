// Utilities configuration repository (Task 14.7.1).
// Reuses existing properties/units/organisations. No money fields. Additive only.
import type { PoolClient } from 'pg';
import { pool } from '../../../db/pool.js';

export interface UtilityTypeRow {
  code: string;
  nameEn: string;
  nameSw: string;
  sortOrder: number;
}

export interface UtilityConfigRow {
  id: string;
  propertyId: string;
  unitId: string | null;
  utilityType: string;
  enabled: boolean;
  responsibilityArrangement: string;
  includedInRent: boolean;
  separatelyCharged: boolean;
  landlordPaysProvider: boolean;
  tenantPaysProvider: boolean;
  sharedAcrossUnits: boolean;
  vacantUnitPolicy: string | null;
  tenancyDayProration: boolean;
  paymentTermsDays: number;
  effectiveStart: string;
  effectiveEnd: string | null;
  notes: string | null;
  status: string;
  organisationId: string | null;
  createdBy: string;
  updatedBy: string | null;
  deactivatedAt: Date | null;
  deactivatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const COLS = `
  id, property_id AS "propertyId", unit_id AS "unitId", utility_type AS "utilityType",
  enabled, responsibility_arrangement AS "responsibilityArrangement",
  included_in_rent AS "includedInRent", separately_charged AS "separatelyCharged",
  landlord_pays_provider AS "landlordPaysProvider", tenant_pays_provider AS "tenantPaysProvider",
  shared_across_units AS "sharedAcrossUnits", vacant_unit_policy AS "vacantUnitPolicy",
  tenancy_day_proration AS "tenancyDayProration", payment_terms_days AS "paymentTermsDays",
  effective_start::text AS "effectiveStart", effective_end::text AS "effectiveEnd",
  notes, status, organisation_id AS "organisationId",
  created_by AS "createdBy", updated_by AS "updatedBy",
  deactivated_at AS "deactivatedAt", deactivated_by AS "deactivatedBy",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

export async function listTypes(): Promise<UtilityTypeRow[]> {
  const r = await pool.query<UtilityTypeRow>(
    `SELECT code, name_en AS "nameEn", name_sw AS "nameSw", sort_order AS "sortOrder"
       FROM utility_types WHERE is_active = TRUE ORDER BY sort_order, code`);
  return r.rows;
}

export async function findType(code: string): Promise<UtilityTypeRow | null> {
  const r = await pool.query<UtilityTypeRow>(
    `SELECT code, name_en AS "nameEn", name_sw AS "nameSw", sort_order AS "sortOrder"
       FROM utility_types WHERE code=$1 AND is_active=TRUE`, [code]);
  return r.rows[0] ?? null;
}

export async function findUnitProperty(unitId: string): Promise<string | null> {
  const r = await pool.query<{ property_id: string }>(`SELECT property_id FROM units WHERE id=$1`, [unitId]);
  return r.rows[0]?.property_id ?? null;
}

export interface ManageAssignment { userId: string; assignmentType: string; status: string; }
export async function findManageAssignments(propertyId: string): Promise<ManageAssignment[]> {
  const r = await pool.query<ManageAssignment>(
    `SELECT user_id AS "userId", assignment_type::text AS "assignmentType", status
       FROM property_assignments WHERE property_id=$1`, [propertyId]);
  return r.rows;
}

export interface CreateConfigInput {
  propertyId: string; unitId: string | null; utilityType: string; enabled: boolean;
  responsibilityArrangement: string; includedInRent: boolean; separatelyCharged: boolean;
  landlordPaysProvider: boolean; tenantPaysProvider: boolean; sharedAcrossUnits: boolean;
  vacantUnitPolicy: 'owner' | 'hold' | null; tenancyDayProration: boolean; paymentTermsDays: number;
  effectiveStart: string; effectiveEnd: string | null; notes: string | null;
  organisationId: string | null; createdBy: string;
}

export async function createConfig(input: CreateConfigInput): Promise<UtilityConfigRow> {
  const r = await pool.query<UtilityConfigRow>(
    `INSERT INTO utility_service_config
       (property_id, unit_id, utility_type, enabled, responsibility_arrangement,
        included_in_rent, separately_charged, landlord_pays_provider, tenant_pays_provider, shared_across_units,
        vacant_unit_policy, tenancy_day_proration, payment_terms_days,
        effective_start, effective_end, notes, organisation_id, created_by, updated_by, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$18,'active')
     RETURNING ${COLS}`,
    [input.propertyId, input.unitId, input.utilityType, input.enabled, input.responsibilityArrangement,
      input.includedInRent, input.separatelyCharged, input.landlordPaysProvider, input.tenantPaysProvider, input.sharedAcrossUnits,
      input.vacantUnitPolicy, input.tenancyDayProration, input.paymentTermsDays,
      input.effectiveStart, input.effectiveEnd, input.notes, input.organisationId, input.createdBy],
  );
  return r.rows[0]!;
}

export async function getConfig(id: string): Promise<UtilityConfigRow | null> {
  const r = await pool.query<UtilityConfigRow>(`SELECT ${COLS} FROM utility_service_config WHERE id=$1`, [id]);
  return r.rows[0] ?? null;
}

export interface UpdateConfigInput {
  enabled?: boolean; responsibilityArrangement?: string;
  includedInRent?: boolean; separatelyCharged?: boolean; landlordPaysProvider?: boolean;
  tenantPaysProvider?: boolean; sharedAcrossUnits?: boolean;
  vacantUnitPolicy?: 'owner' | 'hold' | null; tenancyDayProration?: boolean; paymentTermsDays?: number;
  effectiveStart?: string; effectiveEnd?: string | null; notes?: string | null;
  updatedBy: string;
}

export async function updateConfig(id: string, input: UpdateConfigInput): Promise<UtilityConfigRow | null> {
  const r = await pool.query<UtilityConfigRow>(
    `UPDATE utility_service_config SET
       enabled = COALESCE($2, enabled),
       responsibility_arrangement = COALESCE($3, responsibility_arrangement),
       included_in_rent = COALESCE($4, included_in_rent),
       separately_charged = COALESCE($5, separately_charged),
       landlord_pays_provider = COALESCE($6, landlord_pays_provider),
       tenant_pays_provider = COALESCE($7, tenant_pays_provider),
       shared_across_units = COALESCE($8, shared_across_units),
       vacant_unit_policy = CASE WHEN $9 THEN $10 ELSE vacant_unit_policy END,
       tenancy_day_proration = COALESCE($11, tenancy_day_proration),
       payment_terms_days = COALESCE($12, payment_terms_days),
       effective_start = COALESCE($13, effective_start),
       effective_end = CASE WHEN $14 THEN NULL ELSE COALESCE($15, effective_end) END,
       notes = CASE WHEN $16 THEN $17 ELSE notes END,
       updated_by = $18, updated_at = NOW()
     WHERE id = $1
     RETURNING ${COLS}`,
    [id, input.enabled ?? null, input.responsibilityArrangement ?? null,
      input.includedInRent ?? null, input.separatelyCharged ?? null, input.landlordPaysProvider ?? null,
      input.tenantPaysProvider ?? null, input.sharedAcrossUnits ?? null,
      input.vacantUnitPolicy !== undefined, input.vacantUnitPolicy ?? null,
      input.tenancyDayProration ?? null, input.paymentTermsDays ?? null,
      input.effectiveStart ?? null,
      input.effectiveEnd === null, input.effectiveEnd ?? null,
      input.notes !== undefined, input.notes ?? null,
      input.updatedBy],
  );
  return r.rows[0] ?? null;
}

export async function deactivateConfig(id: string, userId: string): Promise<UtilityConfigRow | null> {
  const r = await pool.query<UtilityConfigRow>(
    `UPDATE utility_service_config SET status='inactive', deactivated_at=NOW(), deactivated_by=$2,
        updated_by=$2, updated_at=NOW()
     WHERE id=$1 AND status='active' RETURNING ${COLS}`, [id, userId]);
  return r.rows[0] ?? null;
}

export async function listConfigs(filter: {
  propertyId?: string; unitId?: string; utilityType?: string; status?: string; limit: number; offset: number;
}): Promise<UtilityConfigRow[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filter.propertyId) { params.push(filter.propertyId); where.push(`property_id = $${params.length}`); }
  if (filter.unitId) { params.push(filter.unitId); where.push(`unit_id = $${params.length}`); }
  if (filter.utilityType) { params.push(filter.utilityType); where.push(`utility_type = $${params.length}`); }
  if (filter.status) { params.push(filter.status); where.push(`status = $${params.length}`); }
  params.push(filter.limit, filter.offset);
  const r = await pool.query<UtilityConfigRow>(
    `SELECT ${COLS} FROM utility_service_config
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY property_id, COALESCE(unit_id, '00000000-0000-0000-0000-000000000000'::uuid), utility_type
     LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
  return r.rows;
}

export async function listByProperty(propertyId: string): Promise<UtilityConfigRow[]> {
  const r = await pool.query<UtilityConfigRow>(
    `SELECT ${COLS} FROM utility_service_config WHERE property_id=$1 ORDER BY unit_id NULLS FIRST, utility_type`, [propertyId]);
  return r.rows;
}

export async function listPropertyIdsForUser(userId: string): Promise<string[]> {
  // Ownership + active property assignments + org membership via existing tables.
  const r = await pool.query<{ id: string }>(
    `SELECT p.id FROM properties p
      WHERE EXISTS (SELECT 1 FROM property_ownerships po WHERE po.property_id=p.id AND po.user_id=$1 AND po.status='active')
         OR EXISTS (SELECT 1 FROM property_assignments pa WHERE pa.property_id=p.id AND pa.user_id=$1 AND pa.status='active')
         OR (p.organisation_id IS NOT NULL AND EXISTS (SELECT 1 FROM organisation_members om WHERE om.organisation_id=p.organisation_id AND om.user_id=$1 AND om.status='active'))`,
    [userId]);
  return r.rows.map((x) => x.id);
}

export type { PoolClient };