// Utilities configuration service (Task 14.7.1).
// Property/unit utility configuration with explicit responsibility arrangements.
// No money, no financial posting, no meters/readings/providers/tariffs/bills.
import { pool } from '../../../db/pool.js';
import { ForbiddenError, NotFoundError, ValidationError, ConflictError } from '../../../shared/errors.js';
import * as authz from '../../auth/authorization.service.js';
import { findPropertyOwnerships } from '../../auth/auth.repository.js';
import * as repo from './utilities.repository.js';

const ARRANGEMENTS = ['landlord_included', 'landlord_recharge', 'tenant_direct', 'shared_allocated', 'property_specific'] as const;
type Arrangement = (typeof ARRANGEMENTS)[number];

interface Flags {
  includedInRent: boolean; separatelyCharged: boolean; landlordPaysProvider: boolean;
  tenantPaysProvider: boolean; sharedAcrossUnits: boolean;
}

/** Derive the canonical boolean flags from the responsibility arrangement. */
function deriveFlags(arrangement: Arrangement, provided: Partial<Flags>): Flags {
  switch (arrangement) {
    case 'landlord_included': return { includedInRent: true, separatelyCharged: false, landlordPaysProvider: true, tenantPaysProvider: false, sharedAcrossUnits: false };
    case 'landlord_recharge': return { includedInRent: false, separatelyCharged: true, landlordPaysProvider: true, tenantPaysProvider: false, sharedAcrossUnits: false };
    case 'tenant_direct': return { includedInRent: false, separatelyCharged: false, landlordPaysProvider: false, tenantPaysProvider: true, sharedAcrossUnits: false };
    case 'shared_allocated': return { includedInRent: false, separatelyCharged: true, landlordPaysProvider: true, tenantPaysProvider: false, sharedAcrossUnits: true };
    case 'property_specific': return {
      includedInRent: provided.includedInRent ?? false,
      separatelyCharged: provided.separatelyCharged ?? false,
      landlordPaysProvider: provided.landlordPaysProvider ?? false,
      tenantPaysProvider: provided.tenantPaysProvider ?? false,
      sharedAcrossUnits: provided.sharedAcrossUnits ?? false,
    };
  }
}

function assertConsistent(flags: Flags): void {
  if (flags.includedInRent && flags.separatelyCharged) {
    throw new ValidationError('A utility cannot be both included in rent and separately charged');
  }
}

export async function canManageProperty(userId: string, propertyId: string): Promise<boolean> {
  const basic = await authz.canAccessProperty(userId, propertyId);
  if (!basic.allowed) return false;
  const ownerships = await findPropertyOwnerships(propertyId);
  if (ownerships.some((o) => o.userId === userId && o.status === 'active')) return true;
  const assignments = await repo.findManageAssignments(propertyId);
  return assignments.some(
    (a) => a.userId === userId && a.status === 'active' &&
      (a.assignmentType === 'property_manager' || a.assignmentType === 'letting_agent'),
  );
}

export async function assertManage(userId: string, propertyId: string): Promise<void> {
  if (!(await canManageProperty(userId, propertyId))) {
    throw new ForbiddenError('Only the property owner or an authorized manager may manage utility configuration');
  }
}

export async function assertAccess(userId: string, propertyId: string): Promise<void> {
  const basic = await authz.canAccessProperty(userId, propertyId);
  if (!basic.allowed) throw new ForbiddenError('You do not have access to this property');
}

function isUniqueViolation(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { code?: string }).code === '23505';
}

export async function listTypes() {
  return repo.listTypes();
}

export async function listConfigurations(userId: string, filter: {
  propertyId?: string; unitId?: string; utilityType?: string; status?: string; limit: number; offset: number;
}) {
  // Non-admin users only see configurations for properties they can access.
  const rows = await repo.listConfigs(filter);
  const allowed = new Set(await repo.listPropertyIdsForUser(userId));
  const admin = await authz.hasFinancialAdminAccess(userId);
  return rows.filter((r) => admin || allowed.has(r.propertyId));
}

export async function listPropertyConfigurations(userId: string, propertyId: string) {
  await assertAccess(userId, propertyId);
  return repo.listByProperty(propertyId);
}

export async function getConfiguration(userId: string, id: string) {
  const row = await repo.getConfig(id);
  if (!row) throw new NotFoundError('Utility configuration not found');
  await assertAccess(userId, row.propertyId);
  return row;
}

export interface CreateConfigInput {
  propertyId: string; unitId?: string | null; utilityType: string; enabled?: boolean;
  responsibilityArrangement: string; effectiveStart: string; effectiveEnd?: string | null;
  notes?: string | null; includedInRent?: boolean; separatelyCharged?: boolean;
  landlordPaysProvider?: boolean; tenantPaysProvider?: boolean; sharedAcrossUnits?: boolean;
  vacantUnitPolicy?: 'owner' | 'hold' | null; tenancyDayProration?: boolean; paymentTermsDays?: number;
}

export async function createConfiguration(userId: string, input: CreateConfigInput) {
  await assertManage(userId, input.propertyId);
  if (!ARRANGEMENTS.includes(input.responsibilityArrangement as Arrangement)) {
    throw new ValidationError('Invalid responsibility arrangement');
  }
  const type = await repo.findType(input.utilityType);
  if (!type) throw new ValidationError(`Unknown utility type: ${input.utilityType}`);
  if (input.effectiveEnd && input.effectiveEnd <= input.effectiveStart) {
    throw new ValidationError('effectiveEnd must be after effectiveStart');
  }
  let unitId: string | null = input.unitId ?? null;
  if (unitId) {
    const owner = await repo.findUnitProperty(unitId);
    if (owner !== input.propertyId) throw new ValidationError('Unit does not belong to the specified property');
  }
  const flags = deriveFlags(input.responsibilityArrangement as Arrangement, input);
  assertConsistent(flags);
  const property = await pool.query<{ organisation_id: string | null }>(`SELECT organisation_id FROM properties WHERE id=$1`, [input.propertyId]);
  try {
    return await repo.createConfig({
      propertyId: input.propertyId, unitId, utilityType: input.utilityType, enabled: input.enabled ?? true,
      responsibilityArrangement: input.responsibilityArrangement,
      includedInRent: flags.includedInRent, separatelyCharged: flags.separatelyCharged,
      landlordPaysProvider: flags.landlordPaysProvider, tenantPaysProvider: flags.tenantPaysProvider,
      sharedAcrossUnits: flags.sharedAcrossUnits,
      vacantUnitPolicy: input.vacantUnitPolicy ?? null,
      tenancyDayProration: input.tenancyDayProration ?? false,
      paymentTermsDays: input.paymentTermsDays ?? 7,
      effectiveStart: input.effectiveStart, effectiveEnd: input.effectiveEnd ?? null,
      notes: input.notes ?? null, organisationId: property.rows[0]?.organisation_id ?? null, createdBy: userId,
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new ConflictError('An active configuration already exists for this property/unit and utility type');
    throw err;
  }
}

export interface UpdateConfigInput {
  enabled?: boolean; responsibilityArrangement?: string; effectiveStart?: string;
  effectiveEnd?: string | null; notes?: string | null; includedInRent?: boolean; separatelyCharged?: boolean;
  landlordPaysProvider?: boolean; tenantPaysProvider?: boolean; sharedAcrossUnits?: boolean;
  vacantUnitPolicy?: 'owner' | 'hold' | null; tenancyDayProration?: boolean; paymentTermsDays?: number;
}

export async function updateConfiguration(userId: string, id: string, input: UpdateConfigInput) {
  const existing = await repo.getConfig(id);
  if (!existing) throw new NotFoundError('Utility configuration not found');
  if (existing.status !== 'active') throw new ValidationError('Inactive configuration cannot be edited');
  await assertManage(userId, existing.propertyId);
  if (input.effectiveStart && input.effectiveEnd && input.effectiveEnd <= input.effectiveStart) {
    throw new ValidationError('effectiveEnd must be after effectiveStart');
  }
  const arrangement = (input.responsibilityArrangement ?? existing.responsibilityArrangement) as Arrangement;
  const merged: Partial<Flags> = {
    includedInRent: input.includedInRent ?? existing.includedInRent,
    separatelyCharged: input.separatelyCharged ?? existing.separatelyCharged,
    landlordPaysProvider: input.landlordPaysProvider ?? existing.landlordPaysProvider,
    tenantPaysProvider: input.tenantPaysProvider ?? existing.tenantPaysProvider,
    sharedAcrossUnits: input.sharedAcrossUnits ?? existing.sharedAcrossUnits,
  };
  const flags = deriveFlags(arrangement, merged);
  assertConsistent(flags);
  try {
    const row = await repo.updateConfig(id, {
      enabled: input.enabled,
      responsibilityArrangement: input.responsibilityArrangement,
      includedInRent: flags.includedInRent, separatelyCharged: flags.separatelyCharged,
      landlordPaysProvider: flags.landlordPaysProvider, tenantPaysProvider: flags.tenantPaysProvider,
      sharedAcrossUnits: flags.sharedAcrossUnits,
      vacantUnitPolicy: input.vacantUnitPolicy,
      tenancyDayProration: input.tenancyDayProration,
      paymentTermsDays: input.paymentTermsDays,
      effectiveStart: input.effectiveStart,
      effectiveEnd: input.effectiveEnd === undefined ? undefined : input.effectiveEnd,
      notes: input.notes,
      updatedBy: userId,
    });
    if (!row) throw new NotFoundError('Utility configuration not found');
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw new ConflictError('An active configuration already exists for this property/unit and utility type');
    throw err;
  }
}

export async function deactivateConfiguration(userId: string, id: string) {
  const existing = await repo.getConfig(id);
  if (!existing) throw new NotFoundError('Utility configuration not found');
  await assertManage(userId, existing.propertyId);
  if (existing.status !== 'active') throw new ValidationError('Configuration is already inactive');
  const row = await repo.deactivateConfig(id, userId);
  if (!row) throw new NotFoundError('Utility configuration not found');
  return row;
}