// Utilities registry repository (Task 14.7.2): providers, accounts, tariffs, meters, groups.
// Additive; reuses properties/units/organisations. Money as DECIMAL strings; no float math.
import { pool } from '../../../db/pool.js';

const U = (s: string) => s; // alias helper for readability

// ---------- Providers ----------
export interface ProviderRow {
  id: string; code: string; name: string; utilityType: string;
  contactName: string | null; contactPhone: string | null; contactEmail: string | null;
  website: string | null; serviceArea: string | null; status: string; notes: string | null;
  createdBy: string; updatedBy: string | null; createdAt: Date; updatedAt: Date;
}
const PCOLS = `id, code, name, utility_type AS "utilityType", contact_name AS "contactName", contact_phone AS "contactPhone",
  contact_email AS "contactEmail", website, service_area AS "serviceArea", status, notes,
  created_by AS "createdBy", updated_by AS "updatedBy", created_at AS "createdAt", updated_at AS "updatedAt"`;

export async function listProviders(f: { utilityType?: string; status?: string; limit: number; offset: number }): Promise<ProviderRow[]> {
  const w: string[] = []; const p: unknown[] = [];
  if (f.utilityType) { p.push(f.utilityType); w.push(`utility_type=$${p.length}`); }
  if (f.status) { p.push(f.status); w.push(`status=$${p.length}`); }
  p.push(f.limit, f.offset);
  const r = await pool.query<ProviderRow>(`SELECT ${PCOLS} FROM utility_providers ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY name LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
  return r.rows;
}
export async function getProvider(id: string): Promise<ProviderRow | null> {
  const r = await pool.query<ProviderRow>(`SELECT ${PCOLS} FROM utility_providers WHERE id=$1`, [id]); return r.rows[0] ?? null;
}
export async function findProviderByCode(code: string): Promise<ProviderRow | null> {
  const r = await pool.query<ProviderRow>(`SELECT ${PCOLS} FROM utility_providers WHERE code=$1`, [code]); return r.rows[0] ?? null;
}
export interface ProviderInput {
  code: string; name: string; utilityType: string; contactName: string | null; contactPhone: string | null;
  contactEmail: string | null; website: string | null; serviceArea: string | null; notes: string | null; status: string; createdBy: string;
}
export async function createProvider(i: ProviderInput): Promise<ProviderRow> {
  const r = await pool.query<ProviderRow>(
    `INSERT INTO utility_providers (code,name,utility_type,contact_name,contact_phone,contact_email,website,service_area,notes,status,created_by,updated_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11) RETURNING ${PCOLS}`,
    [i.code, i.name, i.utilityType, i.contactName, i.contactPhone, i.contactEmail, i.website, i.serviceArea, i.notes, i.status, i.createdBy]);
  return r.rows[0]!;
}
export async function updateProvider(id: string, i: Partial<ProviderInput> & { updatedBy: string }): Promise<ProviderRow | null> {
  const r = await pool.query<ProviderRow>(
    `UPDATE utility_providers SET name=COALESCE($2,name), utility_type=COALESCE($3,utility_type),
       contact_name=COALESCE($4,contact_name), contact_phone=COALESCE($5,contact_phone), contact_email=COALESCE($6,contact_email),
       website=COALESCE($7,website), service_area=COALESCE($8,service_area), notes=CASE WHEN $9 THEN $10 ELSE notes END,
       status=COALESCE($11,status), updated_by=$12, updated_at=NOW() WHERE id=$1 RETURNING ${PCOLS}`,
    [id, i.name ?? null, i.utilityType ?? null, i.contactName ?? null, i.contactPhone ?? null, i.contactEmail ?? null,
      i.website ?? null, i.serviceArea ?? null, i.notes !== undefined, i.notes ?? null, i.status ?? null, i.updatedBy]);
  return r.rows[0] ?? null;
}
export async function setProviderStatus(id: string, status: string, userId: string): Promise<ProviderRow | null> {
  const r = await pool.query<ProviderRow>(`UPDATE utility_providers SET status=$2, updated_by=$3, updated_at=NOW() WHERE id=$1 RETURNING ${PCOLS}`, [id, status, userId]);
  return r.rows[0] ?? null;
}

// ---------- Provider accounts ----------
export interface AccountRow {
  id: string; providerId: string; propertyId: string; unitId: string | null; utilityType: string;
  accountReferenceMasked: string; accountHolder: string | null; status: string;
  effectiveStart: string; effectiveEnd: string | null; organisationId: string | null;
  createdBy: string; updatedBy: string | null; createdAt: Date; updatedAt: Date;
}
const ACOLS = `id, provider_id AS "providerId", property_id AS "propertyId", unit_id AS "unitId", utility_type AS "utilityType",
  account_reference_masked AS "accountReferenceMasked", account_holder AS "accountHolder", status,
  effective_start::text AS "effectiveStart", effective_end::text AS "effectiveEnd", organisation_id AS "organisationId",
  created_by AS "createdBy", updated_by AS "updatedBy", created_at AS "createdAt", updated_at AS "updatedAt"`;

export async function listAccounts(f: { propertyId?: string; providerId?: string; limit: number; offset: number }): Promise<AccountRow[]> {
  const w: string[] = []; const p: unknown[] = [];
  if (f.propertyId) { p.push(f.propertyId); w.push(`property_id=$${p.length}`); }
  if (f.providerId) { p.push(f.providerId); w.push(`provider_id=$${p.length}`); }
  p.push(f.limit, f.offset);
  const r = await pool.query<AccountRow>(`SELECT ${ACOLS} FROM utility_provider_accounts ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY created_at DESC LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
  return r.rows;
}
export async function getAccount(id: string): Promise<AccountRow | null> {
  const r = await pool.query<AccountRow>(`SELECT ${ACOLS} FROM utility_provider_accounts WHERE id=$1`, [id]); return r.rows[0] ?? null;
}
export async function getAccountEncrypted(id: string): Promise<{ encrypted: string; propertyId: string } | null> {
  const r = await pool.query<{ encrypted: string; propertyId: string }>(`SELECT account_reference_encrypted AS encrypted, property_id AS "propertyId" FROM utility_provider_accounts WHERE id=$1`, [id]);
  return r.rows[0] ?? null;
}
export interface AccountInput {
  providerId: string; propertyId: string; unitId: string | null; utilityType: string;
  encrypted: string; masked: string; accountHolder: string | null; effectiveStart: string; effectiveEnd: string | null; organisationId: string | null; createdBy: string;
}
export async function createAccount(i: AccountInput): Promise<AccountRow> {
  const r = await pool.query<AccountRow>(
    `INSERT INTO utility_provider_accounts (provider_id,property_id,unit_id,utility_type,account_reference_encrypted,account_reference_masked,account_holder,effective_start,effective_end,organisation_id,created_by,updated_by,status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11,'active') RETURNING ${ACOLS}`,
    [i.providerId, i.propertyId, i.unitId, i.utilityType, i.encrypted, i.masked, i.accountHolder, i.effectiveStart, i.effectiveEnd, i.organisationId, i.createdBy]);
  return r.rows[0]!;
}
export async function updateAccount(id: string, i: { encrypted?: string; masked?: string; accountHolder?: string | null; effectiveStart?: string; effectiveEnd?: string | null; status?: string; updatedBy: string }): Promise<AccountRow | null> {
  const r = await pool.query<AccountRow>(
    `UPDATE utility_provider_accounts SET
       account_reference_encrypted=COALESCE($2,account_reference_encrypted),
       account_reference_masked=COALESCE($3,account_reference_masked),
       account_holder=CASE WHEN $4 THEN $5 ELSE account_holder END,
       effective_start=COALESCE($6,effective_start),
       effective_end=CASE WHEN $7 THEN NULL ELSE COALESCE($8,effective_end) END,
       status=COALESCE($9,status), updated_by=$10, updated_at=NOW()
     WHERE id=$1 RETURNING ${ACOLS}`,
    [id, i.encrypted ?? null, i.masked ?? null, i.accountHolder !== undefined, i.accountHolder ?? null,
      i.effectiveStart ?? null, i.effectiveEnd === null, i.effectiveEnd ?? null, i.status ?? null, i.updatedBy]);
  return r.rows[0] ?? null;
}
export async function deactivateAccount(id: string, userId: string): Promise<AccountRow | null> {
  const r = await pool.query<AccountRow>(`UPDATE utility_provider_accounts SET status='inactive', updated_by=$2, updated_at=NOW() WHERE id=$1 AND status='active' RETURNING ${ACOLS}`, [id, userId]);
  return r.rows[0] ?? null;
}

// ---------- Tariffs ----------
export interface TariffRow {
  id: string; providerId: string; utilityType: string; name: string; reference: string | null; currency: string;
  fixedCharge: string; ratePerUnit: string; unitOfMeasure: string; tierCalculationMethod: string;
  fixedChargeFrequency: string; status: string; version: number; supersedesId: string | null;
  effectiveStart: string; effectiveEnd: string | null; notes: string | null; createdBy: string; createdAt: Date;
}
const TCOLS = `id, provider_id AS "providerId", utility_type AS "utilityType", name, reference, currency,
  fixed_charge::text AS "fixedCharge", rate_per_unit::text AS "ratePerUnit", unit_of_measure AS "unitOfMeasure",
  tier_calculation_method AS "tierCalculationMethod", fixed_charge_frequency AS "fixedChargeFrequency",
  status, version, supersedes_id AS "supersedesId", effective_start::text AS "effectiveStart", effective_end::text AS "effectiveEnd",
  notes, created_by AS "createdBy", created_at AS "createdAt"`;
export async function listTariffs(f: { providerId?: string; utilityType?: string; limit: number; offset: number }): Promise<TariffRow[]> {
  const w: string[] = []; const p: unknown[] = [];
  if (f.providerId) { p.push(f.providerId); w.push(`provider_id=$${p.length}`); }
  if (f.utilityType) { p.push(f.utilityType); w.push(`utility_type=$${p.length}`); }
  p.push(f.limit, f.offset);
  const r = await pool.query<TariffRow>(`SELECT ${TCOLS} FROM utility_tariffs ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY effective_start DESC LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
  return r.rows;
}
export async function getTariff(id: string): Promise<TariffRow | null> {
  const r = await pool.query<TariffRow>(`SELECT ${TCOLS} FROM utility_tariffs WHERE id=$1`, [id]); return r.rows[0] ?? null;
}
export interface TariffRateRow { id: string; tierIndex: number; lowerBound: string; upperBound: string | null; rate: string; }
export async function listTariffRates(tariffId: string): Promise<TariffRateRow[]> {
  const r = await pool.query<TariffRateRow>(`SELECT id, tier_index AS "tierIndex", lower_bound::text AS "lowerBound", upper_bound::text AS "upperBound", rate::text AS rate FROM utility_tariff_rates WHERE tariff_id=$1 ORDER BY tier_index`, [tariffId]);
  return r.rows;
}
export interface TariffInput {
  providerId: string; utilityType: string; name: string; reference: string | null; currency: string;
  fixedCharge: string; ratePerUnit: string; unitOfMeasure: string; tierCalculationMethod: string;
  fixedChargeFrequency: string; effectiveStart: string; effectiveEnd: string | null; notes: string | null; createdBy: string;
}
export async function createTariff(i: TariffInput): Promise<TariffRow> {
  const r = await pool.query<TariffRow>(
    `INSERT INTO utility_tariffs (
       provider_id,utility_type,name,reference,currency,fixed_charge,rate_per_unit,unit_of_measure,
       tier_calculation_method,fixed_charge_frequency,effective_start,effective_end,notes,created_by,updated_by,status
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$14,'active')
     RETURNING ${TCOLS}`,
    [i.providerId, i.utilityType, i.name, i.reference, i.currency, i.fixedCharge, i.ratePerUnit, i.unitOfMeasure,
      i.tierCalculationMethod, i.fixedChargeFrequency, i.effectiveStart, i.effectiveEnd, i.notes, i.createdBy]);
  return r.rows[0]!;
}
export async function createTariffRate(tariffId: string, r: { tierIndex: number; lowerBound: string; upperBound: string | null; rate: string }): Promise<void> {
  await pool.query(`INSERT INTO utility_tariff_rates (tariff_id,tier_index,lower_bound,upper_bound,rate) VALUES ($1,$2,$3,$4,$5)`,
    [tariffId, r.tierIndex, r.lowerBound, r.upperBound, r.rate]);
}
export async function setTariffStatus(id: string, status: string): Promise<TariffRow | null> {
  const r = await pool.query<TariffRow>(`UPDATE utility_tariffs SET status=$2, updated_at=NOW() WHERE id=$1 RETURNING ${TCOLS}`, [id, status]); return r.rows[0] ?? null;
}

// ---------- Meters ----------
export interface MeterRow {
  id: string; meterReference: string; meterNumber: string; utilityType: string; meterCategory: string;
  providerId: string | null; providerAccountId: string | null; propertyId: string; unitId: string | null; meterGroupId: string | null;
  unitOfMeasure: string; precision: number; serialNumber: string | null; installationDate: string | null; activationDate: string | null;
  deactivationDate: string | null; status: string; replacesId: string | null; replacedById: string | null; notes: string | null; createdBy: string; createdAt: Date;
}
const MCOLS = `id, meter_reference AS "meterReference", meter_number AS "meterNumber", utility_type AS "utilityType", meter_category AS "meterCategory",
  provider_id AS "providerId", provider_account_id AS "providerAccountId", property_id AS "propertyId", unit_id AS "unitId", meter_group_id AS "meterGroupId",
  unit_of_measure AS "unitOfMeasure", precision, serial_number AS "serialNumber", installation_date::text AS "installationDate",
  activation_date::text AS "activationDate", deactivation_date::text AS "deactivationDate", status, replaces_id AS "replacesId", replaced_by_id AS "replacedById",
  notes, created_by AS "createdBy", created_at AS "createdAt"`;
export async function listMeters(f: { propertyId?: string; unitId?: string; utilityType?: string; status?: string; limit: number; offset: number }): Promise<MeterRow[]> {
  const w: string[] = []; const p: unknown[] = [];
  if (f.propertyId) { p.push(f.propertyId); w.push(`property_id=$${p.length}`); }
  if (f.unitId) { p.push(f.unitId); w.push(`unit_id=$${p.length}`); }
  if (f.utilityType) { p.push(f.utilityType); w.push(`utility_type=$${p.length}`); }
  if (f.status) { p.push(f.status); w.push(`status=$${p.length}`); }
  p.push(f.limit, f.offset);
  const r = await pool.query<MeterRow>(`SELECT ${MCOLS} FROM utility_meters ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY created_at DESC LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
  return r.rows;
}
export async function getMeter(id: string): Promise<MeterRow | null> {
  const r = await pool.query<MeterRow>(`SELECT ${MCOLS} FROM utility_meters WHERE id=$1`, [id]); return r.rows[0] ?? null;
}
export interface MeterInput {
  meterReference: string; meterNumber: string; utilityType: string; meterCategory: string; providerId: string | null; providerAccountId: string | null;
  propertyId: string; unitId: string | null; meterGroupId: string | null; unitOfMeasure: string; precision: number; serialNumber: string | null;
  installationDate: string | null; activationDate: string | null; notes: string | null; organisationId: string | null; createdBy: string;
}
export async function createMeter(i: MeterInput): Promise<MeterRow> {
  const r = await pool.query<MeterRow>(
    `INSERT INTO utility_meters (meter_reference,meter_number,utility_type,meter_category,provider_id,provider_account_id,property_id,unit_id,meter_group_id,unit_of_measure,precision,serial_number,installation_date,activation_date,notes,organisation_id,created_by,updated_by,status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$17,'draft') RETURNING ${MCOLS}`,
    [i.meterReference, i.meterNumber, i.utilityType, i.meterCategory, i.providerId, i.providerAccountId, i.propertyId, i.unitId, i.meterGroupId, i.unitOfMeasure, i.precision, i.serialNumber, i.installationDate, i.activationDate, i.notes, i.organisationId, i.createdBy]);
  return r.rows[0]!;
}
export async function updateMeter(id: string, i: { meterCategory?: string; providerId?: string | null; providerAccountId?: string | null; unitId?: string | null; meterGroupId?: string | null; serialNumber?: string | null; notes?: string | null; updatedBy: string }): Promise<MeterRow | null> {
  const r = await pool.query<MeterRow>(
    `UPDATE utility_meters SET meter_category=COALESCE($2,meter_category), provider_id=COALESCE($3,provider_id),
       provider_account_id=COALESCE($4,provider_account_id), unit_id=COALESCE($5,unit_id), meter_group_id=COALESCE($6,meter_group_id),
       serial_number=CASE WHEN $7 THEN $8 ELSE serial_number END, notes=CASE WHEN $9 THEN $10 ELSE notes END,
       updated_by=$11, updated_at=NOW() WHERE id=$1 RETURNING ${MCOLS}`,
    [id, i.meterCategory ?? null, i.providerId ?? null, i.providerAccountId ?? null, i.unitId ?? null, i.meterGroupId ?? null,
      i.serialNumber !== undefined, i.serialNumber ?? null, i.notes !== undefined, i.notes ?? null, i.updatedBy]);
  return r.rows[0] ?? null;
}
export async function setMeterStatus(id: string, status: string, extra: { activationDate?: string | null; deactivationDate?: string | null } = {}): Promise<MeterRow | null> {
  const r = await pool.query<MeterRow>(
    `UPDATE utility_meters SET status=$2,
       activation_date=COALESCE($3,activation_date), deactivation_date=CASE WHEN $4 THEN $5 ELSE deactivation_date END,
       updated_at=NOW() WHERE id=$1 RETURNING ${MCOLS}`,
    [id, status, extra.activationDate ?? null, extra.deactivationDate !== undefined, extra.deactivationDate ?? null]);
  return r.rows[0] ?? null;
}
export async function linkReplacement(oldId: string, newId: string): Promise<void> {
  await pool.query(`UPDATE utility_meters SET replaced_by_id=$2, status='retired', deactivation_date=COALESCE(deactivation_date, CURRENT_DATE), updated_at=NOW() WHERE id=$1`, [oldId, newId]);
  await pool.query(`UPDATE utility_meters SET replaces_id=$1 WHERE id=$2`, [oldId, newId]);
}

// ---------- Shared-meter groups ----------
export interface GroupRow {
  id: string; propertyId: string; utilityType: string; name: string; status: string;
  effectiveStart: string; effectiveEnd: string | null; allocationMethod: string | null;
  vacantUnitPolicy: string | null; tenancyDayProration: boolean; createdBy: string; createdAt: Date;
}
const GCOLS = `id, property_id AS "propertyId", utility_type AS "utilityType", name, status,
  effective_start::text AS "effectiveStart", effective_end::text AS "effectiveEnd",
  allocation_method AS "allocationMethod", vacant_unit_policy AS "vacantUnitPolicy",
  tenancy_day_proration AS "tenancyDayProration",
  created_by AS "createdBy", created_at AS "createdAt"`;
export async function listGroups(f: { propertyId?: string; limit: number; offset: number }): Promise<GroupRow[]> {
  const w: string[] = []; const p: unknown[] = [];
  if (f.propertyId) { p.push(f.propertyId); w.push(`property_id=$${p.length}`); }
  p.push(f.limit, f.offset);
  const r = await pool.query<GroupRow>(`SELECT ${GCOLS} FROM utility_meter_groups ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY created_at DESC LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
  return r.rows;
}
export async function getGroup(id: string): Promise<GroupRow | null> {
  const r = await pool.query<GroupRow>(`SELECT ${GCOLS} FROM utility_meter_groups WHERE id=$1`, [id]); return r.rows[0] ?? null;
}
export async function createGroup(i: { propertyId: string; utilityType: string; name: string; effectiveStart: string; effectiveEnd: string | null; organisationId: string | null; createdBy: string }): Promise<GroupRow> {
  const r = await pool.query<GroupRow>(
    `INSERT INTO utility_meter_groups (property_id,utility_type,name,effective_start,effective_end,organisation_id,created_by,updated_by,status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$7,'active') RETURNING ${GCOLS}`,
    [i.propertyId, i.utilityType, i.name, i.effectiveStart, i.effectiveEnd, i.organisationId, i.createdBy]);
  return r.rows[0]!;
}
export async function updateGroupAllocation(id: string, input: {
  allocationMethod: string; vacantUnitPolicy: string | null; tenancyDayProration: boolean; updatedBy: string;
}): Promise<GroupRow | null> {
  const r = await pool.query<GroupRow>(
    `UPDATE utility_meter_groups
        SET allocation_method=$2, vacant_unit_policy=$3, tenancy_day_proration=$4,
            allocation_configured_by=$5, allocation_configured_at=NOW(),
            updated_by=$5, updated_at=NOW()
      WHERE id=$1 RETURNING ${GCOLS}`,
    [id, input.allocationMethod, input.vacantUnitPolicy, input.tenancyDayProration, input.updatedBy],
  );
  return r.rows[0] ?? null;
}
export async function setGroupStatus(id: string, status: string): Promise<GroupRow | null> {
  const r = await pool.query<GroupRow>(`UPDATE utility_meter_groups SET status=$2, updated_at=NOW() WHERE id=$1 RETURNING ${GCOLS}`, [id, status]); return r.rows[0] ?? null;
}
export interface GroupUnitRow { id: string; groupId: string; unitId: string; status: string; allocationWeight: string | null; addedAt: Date; removedAt: Date | null; }
export async function listGroupUnits(groupId: string): Promise<GroupUnitRow[]> {
  const r = await pool.query<GroupUnitRow>(`SELECT id, group_id AS "groupId", unit_id AS "unitId", status, allocation_weight::text AS "allocationWeight", added_at AS "addedAt", removed_at AS "removedAt" FROM utility_meter_group_units WHERE group_id=$1 ORDER BY added_at`, [groupId]);
  return r.rows;
}
export async function addGroupUnit(groupId: string, unitId: string, userId: string, allocationWeight: number | null): Promise<GroupUnitRow> {
  const r = await pool.query<GroupUnitRow>(
    `INSERT INTO utility_meter_group_units (group_id,unit_id,added_by,status,allocation_weight) VALUES ($1,$2,$3,'active',$4)
     ON CONFLICT (group_id,unit_id) DO UPDATE SET status='active', removed_at=NULL, added_by=$3,
       allocation_weight=COALESCE($4, utility_meter_group_units.allocation_weight)
     RETURNING id, group_id AS "groupId", unit_id AS "unitId", status,
       allocation_weight::text AS "allocationWeight", added_at AS "addedAt", removed_at AS "removedAt"`,
    [groupId, unitId, userId, allocationWeight]);
  return r.rows[0]!;
}
export async function removeGroupUnit(groupId: string, unitId: string): Promise<void> {
  await pool.query(`UPDATE utility_meter_group_units SET status='removed', removed_at=NOW() WHERE group_id=$1 AND unit_id=$2`, [groupId, unitId]);
}

// ---------- Referential helpers ----------
export async function unitProperty(unitId: string): Promise<string | null> {
  const r = await pool.query<{ property_id: string }>(`SELECT property_id FROM units WHERE id=$1`, [unitId]); return r.rows[0]?.property_id ?? null;
}
export async function providerExists(id: string): Promise<boolean> {
  const r = await pool.query(`SELECT 1 FROM utility_providers WHERE id=$1`, [id]); return r.rows.length > 0;
}
export async function accountBelongsToProperty(accountId: string, propertyId: string): Promise<boolean> {
  const r = await pool.query(`SELECT 1 FROM utility_provider_accounts WHERE id=$1 AND property_id=$2`, [accountId, propertyId]); return r.rows.length > 0;
}
export async function groupBelongsToProperty(groupId: string, propertyId: string): Promise<boolean> {
  const r = await pool.query(`SELECT 1 FROM utility_meter_groups WHERE id=$1 AND property_id=$2`, [groupId, propertyId]); return r.rows.length > 0;
}
export async function propertyOrg(propertyId: string): Promise<string | null> {
  const r = await pool.query<{ organisation_id: string | null }>(`SELECT organisation_id FROM properties WHERE id=$1`, [propertyId]); return r.rows[0]?.organisation_id ?? null;
}
export interface UnitOption { id: string; unitNumber: string; }
export async function listUnits(propertyId: string): Promise<UnitOption[]> {
  const r = await pool.query<UnitOption>(`SELECT id, unit_number AS "unitNumber" FROM units WHERE property_id=$1 ORDER BY unit_number`, [propertyId]);
  return r.rows;
}
void U;