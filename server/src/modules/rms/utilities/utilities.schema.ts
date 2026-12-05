// Zod schemas for utilities configuration (Task 14.7.1).
import { z } from 'zod';

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'Invalid UUID');
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date');
const arrangement = z.enum(['landlord_included', 'landlord_recharge', 'tenant_direct', 'shared_allocated', 'property_specific']);

export const pagination = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const listQuery = pagination.extend({
  propertyId: uuid.optional(),
  unitId: uuid.optional(),
  utilityType: z.string().max(40).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export const idParam = z.object({ id: uuid });
export const propertyParam = z.object({ propertyId: uuid });
export const meterIdParam = z.object({ meterId: uuid });

const flags = {
  includedInRent: z.boolean().optional(),
  separatelyCharged: z.boolean().optional(),
  landlordPaysProvider: z.boolean().optional(),
  tenantPaysProvider: z.boolean().optional(),
  sharedAcrossUnits: z.boolean().optional(),
};

export const createConfigSchema = z.object({
  propertyId: uuid,
  unitId: uuid.nullable().optional(),
  utilityType: z.string().trim().min(1).max(40),
  enabled: z.boolean().optional(),
  responsibilityArrangement: arrangement,
  effectiveStart: dateOnly,
  effectiveEnd: dateOnly.nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
  vacantUnitPolicy: z.enum(['owner', 'hold']).nullable().optional(),
  tenancyDayProration: z.boolean().optional(),
  paymentTermsDays: z.coerce.number().int().min(1).max(90).optional(),
  ...flags,
}).superRefine((v, ctx) => {
  if (v.effectiveEnd && v.effectiveEnd <= v.effectiveStart) {
    ctx.addIssue({ code: 'custom', message: 'effectiveEnd must be after effectiveStart' });
  }
});

export const updateConfigSchema = z.object({
  enabled: z.boolean().optional(),
  responsibilityArrangement: arrangement.optional(),
  effectiveStart: dateOnly.optional(),
  effectiveEnd: dateOnly.nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
  vacantUnitPolicy: z.enum(['owner', 'hold']).nullable().optional(),
  tenancyDayProration: z.boolean().optional(),
  paymentTermsDays: z.coerce.number().int().min(1).max(90).optional(),
  ...flags,
}).superRefine((v, ctx) => {
  if (v.effectiveStart && v.effectiveEnd && v.effectiveEnd <= v.effectiveStart) {
    ctx.addIssue({ code: 'custom', message: 'effectiveEnd must be after effectiveStart' });
  }
});

export const deactivateSchema = z.object({ reason: z.string().max(2000).nullable().optional() });

// ---- Task 14.7.2: providers, accounts, tariffs, meters, groups ----
const status = z.enum(['active', 'inactive']);

export const providerSchema = z.object({
  code: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(200),
  utilityType: z.string().trim().min(1).max(40),
  contactName: z.string().max(150).nullable().optional(),
  contactPhone: z.string().max(50).nullable().optional(),
  contactEmail: z.string().max(200).nullable().optional(),
  website: z.string().max(300).nullable().optional(),
  serviceArea: z.string().max(300).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
  status: status.optional(),
});
export const providerUpdateSchema = providerSchema.partial().omit({ code: true });
export const providerStatusSchema = z.object({ status });

export const accountSchema = z.object({
  providerId: uuid,
  propertyId: uuid,
  unitId: uuid.nullable().optional(),
  utilityType: z.string().trim().min(1).max(40),
  accountReference: z.string().trim().min(1).max(200),
  accountHolder: z.string().max(200).nullable().optional(),
  effectiveStart: dateOnly,
  effectiveEnd: dateOnly.nullable().optional(),
});
export const accountUpdateSchema = z.object({
  accountReference: z.string().trim().min(1).max(200).optional(),
  accountHolder: z.string().max(200).nullable().optional(),
  effectiveStart: dateOnly.optional(),
  effectiveEnd: dateOnly.nullable().optional(),
  status: status.optional(),
}).superRefine((v, ctx) => {
  if (v.effectiveStart && v.effectiveEnd && v.effectiveEnd <= v.effectiveStart) ctx.addIssue({ code: 'custom', message: 'effectiveEnd must be after effectiveStart' });
});

const tier = z.object({
  tierIndex: z.coerce.number().int().min(0),
  lowerBound: z.coerce.number().min(0),
  upperBound: z.coerce.number().min(0).nullable().optional(),
  rate: z.coerce.number().min(0),
});
export const tariffSchema = z.object({
  providerId: uuid,
  utilityType: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(200),
  reference: z.string().max(80).nullable().optional(),
  currency: z.string().regex(/^[A-Z]{3}$/, 'Invalid currency'),
  fixedCharge: z.coerce.number().min(0),
  ratePerUnit: z.coerce.number().min(0),
  unitOfMeasure: z.string().trim().min(1).max(16),
  tierCalculationMethod: z.enum(['progressive', 'single_band']).default('progressive'),
  fixedChargeFrequency: z.enum(['monthly', 'quarterly', 'billing_period']).default('monthly'),
  effectiveStart: dateOnly,
  effectiveEnd: dateOnly.nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
  tiers: z.array(tier).max(20).optional(),
}).superRefine((v, ctx) => {
  if (v.effectiveEnd && v.effectiveEnd <= v.effectiveStart) ctx.addIssue({ code: 'custom', message: 'effectiveEnd must be after effectiveStart' });
});

export const meterSchema = z.object({
  meterReference: z.string().trim().min(1).max(80),
  meterNumber: z.string().trim().min(1).max(100),
  utilityType: z.string().trim().min(1).max(40),
  meterCategory: z.string().max(40).optional(),
  providerId: uuid.nullable().optional(),
  providerAccountId: uuid.nullable().optional(),
  propertyId: uuid,
  unitId: uuid.nullable().optional(),
  meterGroupId: uuid.nullable().optional(),
  unitOfMeasure: z.string().max(16).optional(),
  precision: z.coerce.number().int().min(0).max(6).optional(),
  serialNumber: z.string().max(120).nullable().optional(),
  installationDate: dateOnly.nullable().optional(),
  activationDate: dateOnly.nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
});
export const meterUpdateSchema = z.object({
  meterCategory: z.string().max(40).optional(),
  providerId: uuid.nullable().optional(),
  providerAccountId: uuid.nullable().optional(),
  unitId: uuid.nullable().optional(),
  meterGroupId: uuid.nullable().optional(),
  serialNumber: z.string().max(120).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
});
export const meterLifecycleSchema = z.object({ action: z.enum(['activate', 'deactivate', 'retire', 'replace']), replacementMeterId: uuid.optional() });

export const groupSchema = z.object({
  propertyId: uuid,
  utilityType: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(200),
  effectiveStart: dateOnly,
  effectiveEnd: dateOnly.nullable().optional(),
});
export const groupAllocationSchema = z.object({
  allocationMethod: z.enum(['equal', 'occupants', 'unit_area', 'fixed_weights', 'submeter']),
  vacantUnitPolicy: z.enum(['owner', 'hold']).nullable().optional(),
  tenancyDayProration: z.boolean(),
});
export const groupUnitSchema = z.object({ unitId: uuid, allocationWeight: z.coerce.number().positive().optional() });
export const groupStatusSchema = z.object({ status });

export const providerListQuery = pagination.extend({ utilityType: z.string().max(40).optional(), status: status.optional() });
export const accountListQuery = pagination.extend({ propertyId: uuid.optional(), providerId: uuid.optional() });
export const tariffListQuery = pagination.extend({ providerId: uuid.optional(), utilityType: z.string().max(40).optional() });
export const meterListQuery = pagination.extend({ propertyId: uuid.optional(), unitId: uuid.optional(), utilityType: z.string().max(40).optional(), status: z.string().max(16).optional() });
export const groupListQuery = pagination.extend({ propertyId: uuid.optional() });
// ---------- Task 14.7.3 readings / consumption / anomalies ----------
const readingValue = z.string().regex(/^\d+(\.\d+)?$/, 'Reading must be a non-negative decimal');
export const readingSchema = z.object({
  meterId: uuid,
  readingValue,
  readingUnit: z.string().trim().min(1).max(16).optional(),
  unitId: uuid.nullable().optional(),
  readingAt: z.string().datetime({ offset: true }),
  source: z.enum(['manual', 'caretaker', 'tenant', 'imported', 'estimated', 'system_adjustment']).default('manual'),
  classification: z.enum(['actual', 'estimated']).default('actual'),
  estimateMethod: z.string().max(32).nullable().optional(),
  estimateReason: z.string().max(1000).nullable().optional(),
  evidenceDocumentId: uuid.nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
}).superRefine((v, ctx) => {
  if (v.classification === 'estimated' && !v.estimateReason) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Estimated readings require an estimate reason', path: ['estimateReason'] });
  }
});
export const verifySchema = z.object({}); // body unused
export const rejectSchema = z.object({ reason: z.string().trim().min(1).max(1000) });
export const correctionSchema = z.object({
  readingValue,
  readingAt: z.string().datetime({ offset: true }).optional(),
  classification: z.enum(['actual', 'estimated']).default('actual'),
  estimateMethod: z.string().max(32).nullable().optional(),
  estimateReason: z.string().max(1000).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
  reason: z.string().trim().min(1).max(1000),
}).superRefine((v, ctx) => {
  if (v.classification === 'estimated' && !v.estimateReason) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Estimated corrections require an estimate reason', path: ['estimateReason'] });
  }
});
export const readingListQuery = pagination.extend({
  meterId: uuid.optional(), propertyId: uuid.optional(), unitId: uuid.optional(), status: z.string().max(16).optional(),
});
export const anomalyListQuery = pagination.extend({
  propertyId: uuid.optional(), meterId: uuid.optional(), reviewStatus: z.enum(['open', 'reviewed', 'resolved']).optional(),
});
export const anomalyResolveSchema = z.object({
  reviewStatus: z.enum(['reviewed', 'resolved']),
  reason: z.string().max(1000).nullable().optional(),
});
export const billingRunsQuery = pagination.extend({ propertyId: uuid });
export const supplierBillAllocationSchema = z.object({
  expenseId: uuid,
  providerAccountId: uuid,
  allocatedAmount: z.coerce.number().min(0).max(9999999999.99),
  unreconciledAmount: z.coerce.number().min(0).max(9999999999.99).default(0),
  unreconciledReason: z.string().trim().min(1).max(2000).nullable().optional(),
}).superRefine((value, ctx) => {
  if (value.allocatedAmount + value.unreconciledAmount <= 0) {
    ctx.addIssue({ code: 'custom', message: 'Allocated and unreconciled amounts must total more than zero' });
  }
  if (value.unreconciledAmount > 0 && !value.unreconciledReason) {
    ctx.addIssue({ code: 'custom', message: 'A reason is required for unreconciled supplier bill amounts' });
  }
  if (value.unreconciledAmount === 0 && value.unreconciledReason) {
    ctx.addIssue({ code: 'custom', message: 'Do not provide an unreconciled reason when the amount is zero' });
  }
});
export const reverseSupplierBillAllocationSchema = z.object({
  reason: z.string().trim().min(1).max(2000),
});
