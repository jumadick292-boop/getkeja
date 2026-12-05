// Utilities registry service (Task 14.7.2): providers, accounts, tariffs, meters, groups.
// Reuses resource-scoped authz (14.7.1) + existing AES-256-GCM crypto (auth/crypto).
// No readings/consumption/bills/allocation/invoicing/ledger. Money via DECIMAL strings.
import { transaction } from '../../../db/tx.js';
import { ForbiddenError, NotFoundError, ValidationError, ConflictError } from '../../../shared/errors.js';
import * as authz from '../../auth/authorization.service.js';
import { encrypt, decrypt } from '../../auth/crypto.js';
import { assertManage, assertAccess } from './utilities.service.js';
import * as baseRepo from './utilities.repository.js';
import * as repo from './utilities.registry.repository.js';

function isUnique(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { code?: string }).code === '23505';
}
function mask(ref: string): string {
  const tail = ref.slice(-4);
  return `****${tail}`;
}
async function canManageProvider(userId: string): Promise<boolean> {
  return (await authz.hasFinancialAdminAccess(userId)) ||
    (await authz.hasPlatformRole(userId, 'landlord'));
}
async function assertProviderManage(userId: string): Promise<void> {
  if (!(await canManageProvider(userId))) throw new ForbiddenError('You may not manage utility providers');
}
async function assertType(code: string): Promise<void> {
  const t = await baseRepo.findType(code);
  if (!t) throw new ValidationError(`Unknown utility type: ${code}`);
}

// ---------- Providers ----------
export async function listProviders(userId: string, f: { utilityType?: string; status?: string; limit: number; offset: number }) {
  return repo.listProviders(f);
}
export async function getProvider(userId: string, id: string) {
  const r = await repo.getProvider(id); if (!r) throw new NotFoundError('Provider not found'); return r;
}
export async function createProvider(userId: string, i: repo.ProviderInput) {
  await assertProviderManage(userId);
  await assertType(i.utilityType);
  try { return await repo.createProvider({ ...i, status: i.status ?? 'active' }); } catch (e) { if (isUnique(e)) throw new ConflictError('Provider code already exists'); throw e; }
}
export async function updateProvider(userId: string, id: string, i: Partial<repo.ProviderInput>) {
  if (!(await repo.getProvider(id))) throw new NotFoundError('Provider not found');
  await assertProviderManage(userId);
  if (i.utilityType) await assertType(i.utilityType);
  return repo.updateProvider(id, { ...i, updatedBy: userId });
}
export async function setProviderStatus(userId: string, id: string, status: string) {
  if (!(await repo.getProvider(id))) throw new NotFoundError('Provider not found');
  await assertProviderManage(userId);
  return repo.setProviderStatus(id, status, userId);
}

// ---------- Provider accounts (sensitive) ----------
export async function listAccounts(userId: string, f: { propertyId?: string; providerId?: string; limit: number; offset: number }) {
  const rows = await repo.listAccounts(f);
  const allowed = new Set(await baseRepo.listPropertyIdsForUser(userId));
  const admin = await authz.hasFinancialAdminAccess(userId);
  return rows.filter((r) => admin || allowed.has(r.propertyId));
}
export async function getAccount(userId: string, id: string) {
  const r = await repo.getAccount(id); if (!r) throw new NotFoundError('Account not found');
  await assertAccess(userId, r.propertyId); return r; // masked only
}
export async function revealAccountReference(userId: string, id: string) {
  const r = await repo.getAccount(id); if (!r) throw new NotFoundError('Account not found');
  await assertManage(userId, r.propertyId); // explicit manage + audited by controller log
  const enc = await repo.getAccountEncrypted(id); if (!enc) throw new NotFoundError('Account not found');
  return { id, accountReference: decrypt(enc.encrypted) };
}
export interface AccountInput {
  providerId: string; propertyId: string; unitId?: string | null; utilityType: string; accountReference: string;
  accountHolder?: string | null; effectiveStart: string; effectiveEnd?: string | null;
}
export async function createAccount(userId: string, i: AccountInput) {
  await assertManage(userId, i.propertyId);
  await assertType(i.utilityType);
  if (!(await repo.providerExists(i.providerId))) throw new ValidationError('Unknown provider');
  let unitId: string | null = i.unitId ?? null;
  if (unitId) { const owner = await repo.unitProperty(unitId); if (owner !== i.propertyId) throw new ValidationError('Unit does not belong to the property'); }
  if (i.effectiveEnd && i.effectiveEnd <= i.effectiveStart) throw new ValidationError('effectiveEnd must be after effectiveStart');
  const org = await repo.propertyOrg(i.propertyId);
  try {
    return await repo.createAccount({
      providerId: i.providerId, propertyId: i.propertyId, unitId, utilityType: i.utilityType,
      encrypted: encrypt(i.accountReference), masked: mask(i.accountReference), accountHolder: i.accountHolder ?? null,
      effectiveStart: i.effectiveStart, effectiveEnd: i.effectiveEnd ?? null, organisationId: org, createdBy: userId,
    });
  } catch (e) { if (isUnique(e)) throw new ConflictError('An active account already exists for this provider/property/unit/type'); throw e; }
}
export async function updateAccount(userId: string, id: string, i: { accountReference?: string; accountHolder?: string | null; effectiveStart?: string; effectiveEnd?: string | null; status?: string }) {
  const r = await repo.getAccount(id); if (!r) throw new NotFoundError('Account not found');
  if (r.status !== 'active') throw new ValidationError('Inactive account cannot be edited');
  await assertManage(userId, r.propertyId);
  return repo.updateAccount(id, {
    encrypted: i.accountReference ? encrypt(i.accountReference) : undefined,
    masked: i.accountReference ? mask(i.accountReference) : undefined,
    accountHolder: i.accountHolder, effectiveStart: i.effectiveStart,
    effectiveEnd: i.effectiveEnd === undefined ? undefined : i.effectiveEnd,
    status: i.status, updatedBy: userId,
  });
}
export async function deactivateAccount(userId: string, id: string) {
  const r = await repo.getAccount(id); if (!r) throw new NotFoundError('Account not found');
  await assertManage(userId, r.propertyId);
  const row = await repo.deactivateAccount(id, userId); if (!row) throw new ValidationError('Account is already inactive'); return row;
}

// ---------- Tariffs (effective-dated, versioned) ----------
export async function listTariffs(userId: string, f: { providerId?: string; utilityType?: string; limit: number; offset: number }) {
  return repo.listTariffs(f);
}
export async function getTariff(userId: string, id: string) {
  const r = await repo.getTariff(id); if (!r) throw new NotFoundError('Tariff not found');
  const rates = await repo.listTariffRates(id); return { ...r, tiers: rates };
}
function numStr(n: number, dp: number): string { return n.toFixed(dp); }
export interface TariffInput {
  providerId: string; utilityType: string; name: string; reference?: string | null; currency: string;
  fixedCharge: number; ratePerUnit: number; unitOfMeasure: string;
  tierCalculationMethod: 'progressive' | 'single_band'; fixedChargeFrequency: 'monthly' | 'quarterly' | 'billing_period';
  effectiveStart: string; effectiveEnd?: string | null;
  notes?: string | null; tiers?: Array<{ tierIndex: number; lowerBound: number; upperBound?: number | null; rate: number }>;
}
export async function createTariff(userId: string, i: TariffInput) {
  await assertProviderManage(userId);
  await assertType(i.utilityType);
  if (!(await repo.providerExists(i.providerId))) throw new ValidationError('Unknown provider');
  if (i.effectiveEnd && i.effectiveEnd <= i.effectiveStart) throw new ValidationError('effectiveEnd must be after effectiveStart');
  const tiers = [...(i.tiers ?? [])].sort((a, b) => a.tierIndex - b.tierIndex);
  if (tiers.length) {
    if (tiers[0]!.tierIndex !== 0 || tiers[0]!.lowerBound !== 0) {
      throw new ValidationError('Tariff tiers must start at tier 0 and consumption 0');
    }
    for (let index = 0; index < tiers.length; index += 1) {
      const tier = tiers[index]!;
      const next = tiers[index + 1];
      if (tier.upperBound !== undefined && tier.upperBound !== null && tier.upperBound <= tier.lowerBound) {
        throw new ValidationError('Tariff tier upper bounds must exceed their lower bounds');
      }
      if (next && (tier.upperBound == null || tier.upperBound !== next.lowerBound || next.tierIndex !== tier.tierIndex + 1)) {
        throw new ValidationError('Tariff tiers must be contiguous, non-overlapping and sequential');
      }
      if (!next && tier.upperBound != null) {
        throw new ValidationError('The final tariff tier must have no upper bound');
      }
    }
  }
  const refKey = i.reference ?? i.name;
  const id = await transaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`tariff:${i.providerId}:${i.utilityType}:${refKey}`]);
    const clash = await client.query(
      `SELECT 1 FROM utility_tariffs WHERE provider_id=$1 AND utility_type=$2 AND status='active'
         AND effective_start < $4 AND (effective_end IS NULL OR effective_end > $3) LIMIT 1`,
      [i.providerId, i.utilityType, i.effectiveStart, i.effectiveEnd ?? '9999-12-31']);
    if (clash.rows.length) throw new ConflictError('An active tariff overlaps this effective period');
    const t = await repo.createTariff({
      providerId: i.providerId, utilityType: i.utilityType, name: i.name, reference: i.reference ?? null, currency: i.currency,
      fixedCharge: numStr(i.fixedCharge, 2), ratePerUnit: numStr(i.ratePerUnit, 4), unitOfMeasure: i.unitOfMeasure,
      tierCalculationMethod: i.tierCalculationMethod,
      fixedChargeFrequency: i.fixedChargeFrequency,
      effectiveStart: i.effectiveStart, effectiveEnd: i.effectiveEnd ?? null, notes: i.notes ?? null, createdBy: userId,
    });
    for (const tier of i.tiers ?? []) {
      await repo.createTariffRate(t.id, { tierIndex: tier.tierIndex, lowerBound: numStr(tier.lowerBound, 4), upperBound: tier.upperBound == null ? null : numStr(tier.upperBound, 4), rate: numStr(tier.rate, 4) });
    }
    return t.id;
  });
  return repo.getTariff(id);
}
export async function setTariffStatus(userId: string, id: string, status: string) {
  if (!(await repo.getTariff(id))) throw new NotFoundError('Tariff not found');
  await assertProviderManage(userId);
  return repo.setTariffStatus(id, status);
}

// ---------- Meters ----------
export async function listMeters(userId: string, f: { propertyId?: string; unitId?: string; utilityType?: string; status?: string; limit: number; offset: number }) {
  const rows = await repo.listMeters(f);
  const allowed = new Set(await baseRepo.listPropertyIdsForUser(userId));
  const admin = await authz.hasFinancialAdminAccess(userId);
  return rows.filter((r) => admin || allowed.has(r.propertyId));
}
export async function getMeter(userId: string, id: string) {
  const r = await repo.getMeter(id); if (!r) throw new NotFoundError('Meter not found');
  await assertAccess(userId, r.propertyId); return r;
}
export interface MeterInput {
  meterReference: string; meterNumber: string; utilityType: string; meterCategory?: string; providerId?: string | null;
  providerAccountId?: string | null; propertyId: string; unitId?: string | null; meterGroupId?: string | null;
  unitOfMeasure?: string; precision?: number; serialNumber?: string | null; installationDate?: string | null; activationDate?: string | null; notes?: string | null;
}
export async function createMeter(userId: string, i: MeterInput) {
  await assertManage(userId, i.propertyId);
  await assertType(i.utilityType);
  let unitId: string | null = i.unitId ?? null;
  if (unitId) { const owner = await repo.unitProperty(unitId); if (owner !== i.propertyId) throw new ValidationError('Unit does not belong to the property'); }
  if (i.providerAccountId) {
    if (!(await repo.accountBelongsToProperty(i.providerAccountId, i.propertyId))) throw new ValidationError('Provider account does not belong to the property');
    const acc = await repo.getAccount(i.providerAccountId); if (acc && acc.status !== 'active') throw new ValidationError('Provider account is not active');
  }
  if (i.meterGroupId && !(await repo.groupBelongsToProperty(i.meterGroupId, i.propertyId))) throw new ValidationError('Meter group does not belong to the property');
  const org = await repo.propertyOrg(i.propertyId);
  try {
    return await repo.createMeter({
      meterReference: i.meterReference, meterNumber: i.meterNumber, utilityType: i.utilityType, meterCategory: i.meterCategory ?? 'standard',
      providerId: i.providerId ?? null, providerAccountId: i.providerAccountId ?? null, propertyId: i.propertyId, unitId,
      meterGroupId: i.meterGroupId ?? null, unitOfMeasure: i.unitOfMeasure ?? 'kWh', precision: i.precision ?? 3,
      serialNumber: i.serialNumber ?? null, installationDate: i.installationDate ?? null, activationDate: i.activationDate ?? null,
      notes: i.notes ?? null, organisationId: org, createdBy: userId,
    });
  } catch (e) { if (isUnique(e)) throw new ConflictError('Meter reference already exists'); throw e; }
}
export async function updateMeter(userId: string, id: string, i: { meterCategory?: string; providerId?: string | null; providerAccountId?: string | null; unitId?: string | null; meterGroupId?: string | null; serialNumber?: string | null; notes?: string | null }) {
  const r = await repo.getMeter(id); if (!r) throw new NotFoundError('Meter not found');
  await assertManage(userId, r.propertyId);
  if (i.unitId) { const owner = await repo.unitProperty(i.unitId); if (owner !== r.propertyId) throw new ValidationError('Unit does not belong to the property'); }
  if (i.providerAccountId && !(await repo.accountBelongsToProperty(i.providerAccountId, r.propertyId))) throw new ValidationError('Provider account does not belong to the property');
  if (i.meterGroupId && !(await repo.groupBelongsToProperty(i.meterGroupId, r.propertyId))) throw new ValidationError('Meter group does not belong to the property');
  return repo.updateMeter(id, { ...i, updatedBy: userId });
}
export async function meterLifecycle(userId: string, id: string, action: string, replacementMeterId?: string) {
  const m = await repo.getMeter(id); if (!m) throw new NotFoundError('Meter not found');
  await assertManage(userId, m.propertyId);
  switch (action) {
    case 'activate':
      if (m.status !== 'draft' && m.status !== 'inactive') throw new ValidationError(`Cannot activate a meter in status ${m.status}`);
      return repo.setMeterStatus(id, 'active', { activationDate: new Date().toISOString().slice(0, 10) });
    case 'deactivate':
      if (m.status !== 'active') throw new ValidationError('Only an active meter can be deactivated');
      return repo.setMeterStatus(id, 'inactive', { deactivationDate: new Date().toISOString().slice(0, 10) });
    case 'retire':
      if (m.status === 'retired') throw new ValidationError('Meter is already retired');
      return repo.setMeterStatus(id, 'retired', { deactivationDate: new Date().toISOString().slice(0, 10) });
    case 'replace': {
      if (!replacementMeterId) throw new ValidationError('replacementMeterId is required');
      const rep = await repo.getMeter(replacementMeterId); if (!rep) throw new NotFoundError('Replacement meter not found');
      if (rep.propertyId !== m.propertyId) throw new ValidationError('Replacement meter belongs to a different property');
      if (rep.id === m.id) throw new ValidationError('A meter cannot replace itself');
      await repo.linkReplacement(m.id, rep.id);
      return repo.getMeter(m.id);
    }
    default: throw new ValidationError('Unknown lifecycle action');
  }
}

// ---------- Shared-meter groups ----------
export async function listGroups(userId: string, f: { propertyId?: string; limit: number; offset: number }) {
  const rows = await repo.listGroups(f);
  const allowed = new Set(await baseRepo.listPropertyIdsForUser(userId));
  const admin = await authz.hasFinancialAdminAccess(userId);
  return rows.filter((r) => admin || allowed.has(r.propertyId));
}
export async function getGroup(userId: string, id: string) {
  const r = await repo.getGroup(id); if (!r) throw new NotFoundError('Group not found');
  await assertAccess(userId, r.propertyId);
  const units = await repo.listGroupUnits(id); return { ...r, units };
}
export async function createGroup(userId: string, i: { propertyId: string; utilityType: string; name: string; effectiveStart: string; effectiveEnd?: string | null }) {
  await assertManage(userId, i.propertyId);
  await assertType(i.utilityType);
  if (i.effectiveEnd && i.effectiveEnd <= i.effectiveStart) throw new ValidationError('effectiveEnd must be after effectiveStart');
  const org = await repo.propertyOrg(i.propertyId);
  return repo.createGroup({ propertyId: i.propertyId, utilityType: i.utilityType, name: i.name, effectiveStart: i.effectiveStart, effectiveEnd: i.effectiveEnd ?? null, organisationId: org, createdBy: userId });
}
export async function updateGroupAllocation(userId: string, id: string, input: {
  allocationMethod: string; vacantUnitPolicy?: 'owner' | 'hold' | null; tenancyDayProration: boolean;
}) {
  const group = await repo.getGroup(id);
  if (!group) throw new NotFoundError('Group not found');
  await assertManage(userId, group.propertyId);
  if (['unit_area', 'fixed_weights'].includes(input.allocationMethod) && !input.vacantUnitPolicy) {
    throw new ValidationError('Area and fixed-weight allocation require an explicit vacant-unit policy');
  }
  return repo.updateGroupAllocation(id, {
    allocationMethod: input.allocationMethod,
    vacantUnitPolicy: input.vacantUnitPolicy ?? null,
    tenancyDayProration: input.tenancyDayProration,
    updatedBy: userId,
  });
}
export async function setGroupStatus(userId: string, id: string, status: string) {
  const g = await repo.getGroup(id); if (!g) throw new NotFoundError('Group not found');
  await assertManage(userId, g.propertyId);
  return repo.setGroupStatus(id, status);
}
export async function addGroupUnit(userId: string, groupId: string, unitId: string, allocationWeight?: number) {
  const g = await repo.getGroup(groupId); if (!g) throw new NotFoundError('Group not found');
  await assertManage(userId, g.propertyId);
  const owner = await repo.unitProperty(unitId); if (owner !== g.propertyId) throw new ValidationError('Unit belongs to a different property');
  if (g.allocationMethod === 'fixed_weights' && allocationWeight === undefined) {
    const existing = (await repo.listGroupUnits(groupId)).find((u) => u.unitId === unitId);
    if (!existing?.allocationWeight) throw new ValidationError('A positive allocationWeight is required for this unit');
  }
  return repo.addGroupUnit(groupId, unitId, userId, allocationWeight ?? null);
}
export async function removeGroupUnit(userId: string, groupId: string, unitId: string) {
  const g = await repo.getGroup(groupId); if (!g) throw new NotFoundError('Group not found');
  await assertManage(userId, g.propertyId);
  await repo.removeGroupUnit(groupId, unitId);
}

// ---------- Units (for unit override selection) ----------
export async function listUnits(userId: string, propertyId: string) {
  await assertAccess(userId, propertyId);
  return repo.listUnits(propertyId);
}
