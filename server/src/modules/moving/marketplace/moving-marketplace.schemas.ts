// Moving company marketplace validation schemas (Task 14.18).
// Strict Zod; additive to the existing marketplace/moving engines.
import { z } from 'zod';

const uuid = z.string().uuid();
const money = z.coerce.number().min(0).max(100_000_000);
const lat = z.coerce.number().min(-90).max(90);
const lng = z.coerce.number().min(-180).max(180);

// ---- Company public profile ----
export const upsertCompanyProfileSchema = z
  .object({
    profileId: uuid,
    displayName: z.string().trim().max(200).optional().nullable(),
    tagline: z.string().trim().max(300).optional().nullable(),
    description: z.string().trim().max(5000).optional().nullable(),
    logoUrl: z.string().trim().max(1000).optional().nullable(),
    coverImageUrl: z.string().trim().max(1000).optional().nullable(),
    portfolioUrls: z.array(z.string().trim().max(1000)).max(30).optional(),
    yearsOperating: z.coerce.number().int().min(0).max(200).optional().nullable(),
    depositType: z.enum(['none', 'fixed', 'percentage', 'full']).optional(),
    depositValue: z.coerce.number().min(0).max(100_000_000).optional(),
  })
  .strict();

export const companyProfileQuerySchema = z
  .object({ profileId: uuid, organizationId: uuid.optional() })
  .strict();

export const publishCompanyProfileSchema = z
  .object({
    profileId: uuid,
    action: z.enum(['submit', 'publish', 'suspend', 'archive', 'unpublish']),
    organizationId: uuid.optional(),
  })
  .strict();

// ---- Coverage routes ----
export const createCoverageRouteSchema = z
  .object({
    profileId: uuid,
    offeringId: uuid.optional().nullable(),
    originCounty: z.string().trim().max(120).optional().nullable(),
    originCity: z.string().trim().max(120).optional().nullable(),
    originLatitude: lat.optional().nullable(),
    originLongitude: lng.optional().nullable(),
    destinationCounty: z.string().trim().max(120).optional().nullable(),
    destinationCity: z.string().trim().max(120).optional().nullable(),
    destinationLatitude: lat.optional().nullable(),
    destinationLongitude: lng.optional().nullable(),
    routeKind: z.enum(['local', 'inter_county', 'long_distance']).default('inter_county'),
    returnJourney: z.boolean().default(false),
  })
  .strict();

export const updateCoverageRouteSchema = createCoverageRouteSchema
  .omit({ profileId: true })
  .partial()
  .extend({ isActive: z.boolean().optional() })
  .strict();

export const coverageRouteIdParamsSchema = z.object({ routeId: uuid });

// ---- Pricing rules ----
export const createPricingRuleSchema = z
  .object({
    profileId: uuid,
    offeringId: uuid.optional().nullable(),
    ruleType: z.enum([
      'fixed', 'starting', 'per_km', 'per_hour', 'per_vehicle', 'per_room',
      'per_bedroom', 'load_volume', 'load_weight', 'zone_to_zone', 'quotation_only',
    ]),
    baseAmount: money.default(0),
    perUnitAmount: money.default(0),
    minimumCharge: money.default(0),
    unitLabel: z.string().trim().max(80).optional().nullable(),
    currency: z.string().trim().length(3).default('KES'),
    taxTreatment: z.enum(['taxable', 'non_taxable', 'not_configured']).default('not_configured'),
  })
  .strict();

export const updatePricingRuleSchema = createPricingRuleSchema
  .omit({ profileId: true })
  .partial()
  .extend({ isActive: z.boolean().optional() })
  .strict();

export const pricingRuleIdParamsSchema = z.object({ ruleId: uuid });

// ---- Add-ons ----
export const createAddOnSchema = z
  .object({
    profileId: uuid,
    offeringId: uuid.optional().nullable(),
    name: z.string().trim().min(1).max(200),
    description: z.string().trim().max(1000).optional().nullable(),
    price: money.default(0),
    quotationRequired: z.boolean().default(false),
  })
  .strict();

export const updateAddOnSchema = createAddOnSchema
  .omit({ profileId: true })
  .partial()
  .extend({ isActive: z.boolean().optional() })
  .strict();

export const addOnIdParamsSchema = z.object({ addOnId: uuid });

// ---- Surcharges ----
export const createSurchargeSchema = z
  .object({
    profileId: uuid,
    name: z.string().trim().min(1).max(200),
    surchargeType: z.enum(['weekend', 'after_hours', 'waiting', 'additional_stop', 'parking', 'toll', 'remote']),
    amount: money.default(0),
  })
  .strict();

export const updateSurchargeSchema = createSurchargeSchema
  .omit({ profileId: true })
  .partial()
  .extend({ isActive: z.boolean().optional() })
  .strict();

export const surchargeIdParamsSchema = z.object({ surchargeId: uuid });

// ---- Customer search + estimate + accept-and-book ----
export const movingSearchQuerySchema = z
  .object({
    pickupLatitude: lat.optional(),
    pickupLongitude: lng.optional(),
    destinationLatitude: lat.optional(),
    destinationLongitude: lng.optional(),
    pickupCounty: z.string().trim().max(120).optional(),
    destinationCounty: z.string().trim().max(120).optional(),
    serviceType: z.string().trim().max(80).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict()
  .refine(
    (v) =>
      (v.pickupLatitude != null && v.pickupLongitude != null) || v.pickupCounty != null,
    { message: 'Provide pickup coordinates or pickupCounty' },
  );

export const estimateRequestSchema = z
  .object({
    providerProfileId: uuid,
    offeringId: uuid.optional().nullable(),
    addOnIds: z.array(uuid).max(20).optional(),
    surchargeIds: z.array(uuid).max(20).optional(),
  })
  .strict();

export const requestIdParamsSchema = z.object({ requestId: uuid });

export const acceptAndBookSchema = z
  .object({
    quotationId: uuid,
    expectedVersion: z.coerce.number().int().min(1).optional(),
    originAddress: z.string().trim().max(500).optional().nullable(),
    destinationAddress: z.string().trim().max(500).optional().nullable(),
    agreedMoveDate: z.string().datetime().optional().nullable(),
  })
  .strict();

export type UpsertCompanyProfileInput = z.infer<typeof upsertCompanyProfileSchema>;
export type CreateCoverageRouteInput = z.infer<typeof createCoverageRouteSchema>;
export type CreatePricingRuleInput = z.infer<typeof createPricingRuleSchema>;
export type CreateAddOnInput = z.infer<typeof createAddOnSchema>;
export type CreateSurchargeInput = z.infer<typeof createSurchargeSchema>;
export type MovingSearchQuery = z.infer<typeof movingSearchQuerySchema>;
export type EstimateRequestInput = z.infer<typeof estimateRequestSchema>;
export type AcceptAndBookInput = z.infer<typeof acceptAndBookSchema>;