import { z } from "zod";
import { allowedAudiencesFor } from "../property/classification.js";

const latitude = z.coerce.number().finite().min(-90).max(90);
const longitude = z.coerce.number().finite().min(-180).max(180);

export const sortEnum = z.enum([
  "relevance",
  "newest",
  "price_asc",
  "price_desc",
]);

// Task 15.9 — unified discovery facets. Intent and market category are kept
// distinct from the free-text property type so all categories (rent/sale/
// short-stay across residential/commercial/student/short_stay/land) are
// discoverable through one endpoint without conflating their characteristics.
export const listingIntentEnum = z.enum(["rent", "sale", "short_stay"]);
export const marketCategoryEnum = z.enum([
  "residential",
  "commercial",
  "student",
  "short_stay",
  "land",
]);

// Task 16.7 — intended-audience discovery facet. Mirrors the
// `property_audience` enum (migration 159). A single audience per search; the
// stored property value is never inferred.
export const intendedAudienceEnum = z.enum([
  "general",
  "students",
  "professionals",
  "families",
  "tourists",
]);
const intendedAudience = intendedAudienceEnum.optional();

// Task 16.1 — category-specific filter primitives. Only fields backed by real
// persisted columns/JSONB are exposed; nothing is inferred.
export const priceBasisEnum = z.enum([
  "per_property",
  "per_unit",
  "per_room",
  "per_bed",
  "per_person",
  "per_sqm",
  "per_acre",
  "per_hectare",
  "custom",
]);

const floorAreaMin = z.coerce
  .number()
  .finite()
  .min(0)
  .max(10_000_000)
  .optional();
const floorAreaMax = z.coerce
  .number()
  .finite()
  .min(0)
  .max(10_000_000)
  .optional();
const maxGuestsMin = z.coerce.number().int().min(0).max(1000).optional();
const maxGuestsMax = z.coerce.number().int().min(0).max(1000).optional();
const minAvailableBeds = z.coerce.number().int().min(0).max(100000).optional();
const studentPriceBasis = priceBasisEnum.optional();
const shortStayPriceBasis = priceBasisEnum.optional();
const facilities = z.string().trim().max(300).optional();

// Task 16.10 — land area facet. Bounds are normalized to square metres using the
// caller-supplied unit (default sqm); see land.ts for the conversion factors.
export const landAreaUnitEnum = z.enum(["acres", "hectares", "sqm", "sqft"]);
const landAreaMin = z.coerce
  .number()
  .finite()
  .min(0)
  .max(1_000_000_000)
  .optional();
const landAreaMax = z.coerce
  .number()
  .finite()
  .min(0)
  .max(1_000_000_000)
  .optional();
const landAreaUnit = landAreaUnitEnum.optional();

function validateCategoryCriteria(
  value: {
    marketCategory?: z.infer<typeof marketCategoryEnum>;
    intendedAudience?: z.infer<typeof intendedAudienceEnum>;
    floorAreaMin?: number;
    floorAreaMax?: number;
    maxGuestsMin?: number;
    maxGuestsMax?: number;
    minAvailableBeds?: number;
    studentPriceBasis?: z.infer<typeof priceBasisEnum>;
    shortStayPriceBasis?: z.infer<typeof priceBasisEnum>;
    facilities?: string;
    landAreaMin?: number;
    landAreaMax?: number;
    landAreaUnit?: z.infer<typeof landAreaUnitEnum>;
  },
  ctx: z.RefinementCtx,
): void {
  const requireCategory = (
    fields: (keyof typeof value)[],
    allowed: z.infer<typeof marketCategoryEnum>[],
  ) => {
    if (
      fields.some((field) => value[field] !== undefined) &&
      (!value.marketCategory || !allowed.includes(value.marketCategory))
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["marketCategory"],
        message: `These criteria require marketCategory ${allowed.join(" or ")}`,
      });
    }
  };
  requireCategory(["floorAreaMin", "floorAreaMax"], ["commercial"]);
  requireCategory(
    ["maxGuestsMin", "maxGuestsMax", "shortStayPriceBasis"],
    ["short_stay"],
  );
  requireCategory(["minAvailableBeds", "studentPriceBasis"], ["student"]);
  requireCategory(["landAreaMin", "landAreaMax", "landAreaUnit"], ["land"]);
  requireCategory(["facilities"], ["commercial", "student", "short_stay"]);
  if (
    value.marketCategory &&
    value.intendedAudience &&
    !allowedAudiencesFor(value.marketCategory).includes(value.intendedAudience)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["intendedAudience"],
      message: `Audience ${value.intendedAudience} is not compatible with ${value.marketCategory}`,
    });
  }
}

// Task 16.2 — inventory-aware discovery scope + inventory category.
export const listingScopeEnum = z.enum(["property", "unit", "room", "bed"]);
const scope = listingScopeEnum.optional();
const inventoryCategory = marketCategoryEnum.optional();

const locationPreferenceSchema = z
  .object({
    county: z.string().trim().max(100).optional(),
    city: z.string().trim().max(100).optional(),
    neighbourhood: z.string().trim().max(120).optional(),
    latitude: latitude.optional(),
    longitude: longitude.optional(),
    radiusKm: z.coerce.number().finite().positive().max(100).optional(),
  })
  .strict();

// ---------------------------------------------------------------------------
// Discovery / search
// ---------------------------------------------------------------------------
export const searchQuerySchema = z
  .object({
    q: z.string().trim().max(120).optional(),
    city: z.string().trim().max(100).optional(),
    county: z.string().trim().max(100).optional(),
    neighbourhood: z.string().trim().max(120).optional(),
    intent: listingIntentEnum.optional(),
    marketCategory: marketCategoryEnum.optional(),
    intendedAudience,
    propertyType: z.string().trim().max(50).optional(),
    rentMin: z.coerce.number().finite().min(0).max(10_000_000).optional(),
    rentMax: z.coerce.number().finite().min(0).max(10_000_000).optional(),
    bedrooms: z.coerce.number().int().min(0).max(20).optional(),
    bathrooms: z.coerce.number().int().min(0).max(20).optional(),
    furnished: z.enum(["true", "false"]).optional(),
    amenities: z.string().trim().max(300).optional(),
    floorAreaMin,
    floorAreaMax,
    maxGuestsMin,
    maxGuestsMax,
    minAvailableBeds,
    studentPriceBasis,
    shortStayPriceBasis,
    facilities,
    landAreaMin,
    landAreaMax,
    landAreaUnit,
    scope,
    inventoryCategory,
    sort: sortEnum.default("relevance"),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    offset: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      value.rentMin !== undefined &&
      value.rentMax !== undefined &&
      value.rentMin > value.rentMax
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["rentMax"],
        message: "rentMax must be >= rentMin",
      });
    }
    if (
      value.floorAreaMin !== undefined &&
      value.floorAreaMax !== undefined &&
      value.floorAreaMin > value.floorAreaMax
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["floorAreaMax"],
        message: "floorAreaMax must be >= floorAreaMin",
      });
    }
    if (
      value.maxGuestsMin !== undefined &&
      value.maxGuestsMax !== undefined &&
      value.maxGuestsMin > value.maxGuestsMax
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["maxGuestsMax"],
        message: "maxGuestsMax must be >= maxGuestsMin",
      });
    }
    if (
      value.landAreaMin !== undefined &&
      value.landAreaMax !== undefined &&
      value.landAreaMin > value.landAreaMax
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["landAreaMax"],
        message: "landAreaMax must be >= landAreaMin",
      });
    }
    validateCategoryCriteria(value, ctx);
  });

export type SearchQuery = z.infer<typeof searchQuerySchema>;

export const mapBoundsQuerySchema = z
  .object({
    north: latitude,
    south: latitude,
    east: longitude,
    west: longitude,
    q: z.string().trim().max(120).optional(),
    intent: listingIntentEnum.optional(),
    marketCategory: marketCategoryEnum.optional(),
    intendedAudience,
    propertyType: z.string().trim().max(50).optional(),
    furnished: z.enum(["true", "false"]).optional(),
    floorAreaMin,
    floorAreaMax,
    maxGuestsMin,
    maxGuestsMax,
    minAvailableBeds,
    studentPriceBasis,
    shortStayPriceBasis,
    facilities,
    landAreaMin,
    landAreaMax,
    landAreaUnit,
    scope,
    inventoryCategory,
    rentMin: z.coerce.number().finite().min(0).max(10_000_000).optional(),
    rentMax: z.coerce.number().finite().min(0).max(10_000_000).optional(),
    bedrooms: z.coerce.number().int().min(0).max(20).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(100),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.north <= value.south) {
      ctx.addIssue({
        code: "custom",
        path: ["north"],
        message: "north must be greater than south",
      });
    }
    if (
      value.floorAreaMin !== undefined &&
      value.floorAreaMax !== undefined &&
      value.floorAreaMin > value.floorAreaMax
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["floorAreaMax"],
        message: "floorAreaMax must be >= floorAreaMin",
      });
    }
    if (
      value.maxGuestsMin !== undefined &&
      value.maxGuestsMax !== undefined &&
      value.maxGuestsMin > value.maxGuestsMax
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["maxGuestsMax"],
        message: "maxGuestsMax must be >= maxGuestsMin",
      });
    }
    if (
      value.landAreaMin !== undefined &&
      value.landAreaMax !== undefined &&
      value.landAreaMin > value.landAreaMax
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["landAreaMax"],
        message: "landAreaMax must be >= landAreaMin",
      });
    }
  });

export type MapBoundsQuery = z.infer<typeof mapBoundsQuerySchema>;

export const listingIdParamSchema = z.object({ listingId: z.string().uuid() });
export type ListingIdParam = z.infer<typeof listingIdParamSchema>;

export const relatedListingsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(20).default(6),
    offset: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .strict();

export type RelatedListingsQuery = z.infer<typeof relatedListingsQuerySchema>;

// ---------------------------------------------------------------------------
// Saved homes
// ---------------------------------------------------------------------------
export const saveListingSchema = z
  .object({
    listingId: z.string().uuid(),
    collection: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export type SaveListing = z.infer<typeof saveListingSchema>;

export const savedListingsQuerySchema = z
  .object({
    collection: z.string().trim().max(120).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    offset: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .strict();

// ---------------------------------------------------------------------------
// Saved searches
// ---------------------------------------------------------------------------
const savedNumber = (min: number, max: number) =>
  z.number().finite().min(min).max(max).optional();
const savedInteger = (min: number, max: number) =>
  z.number().int().min(min).max(max).optional();

const searchCriteriaSchema = z
  .object({
    q: z.string().trim().max(120).optional(),
    city: z.string().trim().max(100).optional(),
    county: z.string().trim().max(100).optional(),
    neighbourhood: z.string().trim().max(120).optional(),
    intent: listingIntentEnum.optional(),
    marketCategory: marketCategoryEnum.optional(),
    propertyType: z.string().trim().max(50).optional(),
    intendedAudience,
    rentMin: savedNumber(0, 10_000_000),
    rentMax: savedNumber(0, 10_000_000),
    bedrooms: savedInteger(0, 20),
    bathrooms: savedInteger(0, 20),
    furnished: z.enum(["true", "false"]).optional(),
    amenities: z.string().trim().max(300).optional(),
    floorAreaMin: savedNumber(0, 10_000_000),
    floorAreaMax: savedNumber(0, 10_000_000),
    maxGuestsMin: savedInteger(0, 1000),
    maxGuestsMax: savedInteger(0, 1000),
    minAvailableBeds: savedInteger(0, 100000),
    studentPriceBasis,
    shortStayPriceBasis,
    facilities,
    landAreaMin: savedNumber(0, 1_000_000_000),
    landAreaMax: savedNumber(0, 1_000_000_000),
    landAreaUnit,
    sort: sortEnum.optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      value.rentMin !== undefined &&
      value.rentMax !== undefined &&
      value.rentMin > value.rentMax
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["rentMax"],
        message: "rentMax must be >= rentMin",
      });
    }
    if (
      value.floorAreaMin !== undefined &&
      value.floorAreaMax !== undefined &&
      value.floorAreaMin > value.floorAreaMax
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["floorAreaMax"],
        message: "floorAreaMax must be >= floorAreaMin",
      });
    }
    if (
      value.maxGuestsMin !== undefined &&
      value.maxGuestsMax !== undefined &&
      value.maxGuestsMin > value.maxGuestsMax
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["maxGuestsMax"],
        message: "maxGuestsMax must be >= maxGuestsMin",
      });
    }
    if (
      value.landAreaMin !== undefined &&
      value.landAreaMax !== undefined &&
      value.landAreaMin > value.landAreaMax
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["landAreaMax"],
        message: "landAreaMax must be >= landAreaMin",
      });
    }
    validateCategoryCriteria(value, ctx);
  });

const alertFrequencySchema = z
  .enum(["immediate", "daily", "weekly"])
  .default("immediate");

export type AlertFrequency = z.infer<typeof alertFrequencySchema>;

export const createSavedSearchSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    criteria: searchCriteriaSchema,
    alertsEnabled: z.boolean().default(true),
    alertFrequency: alertFrequencySchema,
  })
  .strict();

export type CreateSavedSearch = z.infer<typeof createSavedSearchSchema>;

export const updateSavedSearchSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    criteria: searchCriteriaSchema.optional(),
    alertsEnabled: z.boolean().optional(),
    alertFrequency: alertFrequencySchema.optional(),
  })
  .strict();

export type UpdateSavedSearch = z.infer<typeof updateSavedSearchSchema>;

export const savedSearchIdParamSchema = z.object({
  searchId: z.string().uuid(),
});

export const runSavedSearchQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).default(20),
    offset: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .strict();

export type RunSavedSearchQuery = z.infer<typeof runSavedSearchQuerySchema>;

// ---------------------------------------------------------------------------
// Property comparison
// ---------------------------------------------------------------------------

const MAX_COMPARISON_ITEMS = 4;

export const comparisonAddSchema = z
  .object({
    listingId: z.string().uuid(),
  })
  .strict();

export type ComparisonAdd = z.infer<typeof comparisonAddSchema>;

export const comparisonItemParamSchema = z.object({
  listingId: z.string().uuid(),
});

export type ComparisonItemParam = z.infer<typeof comparisonItemParamSchema>;

export const comparisonQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).default(20),
    offset: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .strict();

export type ComparisonQuery = z.infer<typeof comparisonQuerySchema>;

export { MAX_COMPARISON_ITEMS };

// ---------------------------------------------------------------------------
// Enquiries (house seeker side)
// ---------------------------------------------------------------------------
export const createSeekerEnquirySchema = z
  .object({
    propertyId: z.string().uuid(),
    listingId: z.string().uuid().optional(),
    unitId: z.string().uuid().optional(),
    message: z.string().trim().min(1).max(4000),
    phone: z.string().trim().max(50).optional(),
  })
  .strict();

export type CreateSeekerEnquiry = z.infer<typeof createSeekerEnquirySchema>;

export const enquiryIdParamSchema = z.object({ enquiryId: z.string().uuid() });

export const seekerEnquiryQuerySchema = z
  .object({
    status: z.string().trim().max(40).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    offset: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .strict();

// ---------------------------------------------------------------------------
// Listing reports
// ---------------------------------------------------------------------------
export const listingReportReason = z.enum([
  "suspicious",
  "incorrect_info",
  "misleading_photos",
  "unavailable",
  "fraud",
  "inappropriate",
  "other",
]);

export const createListingReportSchema = z
  .object({
    listingId: z.string().uuid(),
    reason: listingReportReason,
    details: z.string().trim().max(4000).optional(),
    evidenceUrls: z.array(z.string().url()).max(10).default([]),
  })
  .strict();

export type CreateListingReport = z.infer<typeof createListingReportSchema>;

// ---------------------------------------------------------------------------
// Preferences
// ---------------------------------------------------------------------------
export const updatePreferencesSchema = z
  .object({
    minBudget: z.coerce.number().finite().min(0).max(10_000_000).optional(),
    maxBudget: z.coerce.number().finite().min(0).max(10_000_000).optional(),
    preferredPropertyTypes: z
      .array(z.string().trim().max(50))
      .max(20)
      .optional(),
    preferredBedrooms: z.coerce.number().int().min(0).max(20).optional(),
    preferredBathrooms: z.coerce.number().int().min(0).max(20).optional(),
    preferredAmenities: z.array(z.string().trim().max(50)).max(50).optional(),
    preferredLocations: z.array(locationPreferenceSchema).max(30).optional(),
    moveInDate: z.string().trim().max(10).optional(),
    alertsEnabled: z.boolean().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      value.minBudget !== undefined &&
      value.maxBudget !== undefined &&
      value.minBudget > value.maxBudget
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["maxBudget"],
        message: "maxBudget must be >= minBudget",
      });
    }
  });

export type UpdatePreferences = z.infer<typeof updatePreferencesSchema>;

// ---------------------------------------------------------------------------
// Site visits (house seeker side)
// ---------------------------------------------------------------------------
export const createSeekerSiteVisitSchema = z
  .object({
    propertyId: z.string().uuid(),
    listingId: z.string().uuid().optional(),
    unitId: z.string().uuid().optional(),
    scheduledAt: z.string().datetime(),
    durationMinutes: z.coerce.number().int().min(15).max(240).default(30),
    visitorNotes: z.string().trim().max(2000).optional(),
    phone: z.string().trim().max(50).optional(),
  })
  .strict();

export type CreateSeekerSiteVisit = z.infer<typeof createSeekerSiteVisitSchema>;

export const siteVisitIdParamSchema = z.object({ visitId: z.string().uuid() });

export const rescheduleVisitSchema = z
  .object({
    scheduledAt: z.string().datetime(),
    durationMinutes: z.coerce.number().int().min(15).max(240).optional(),
  })
  .strict();

export const cancelVisitSchema = z
  .object({
    reason: z.string().trim().max(1000).optional(),
  })
  .strict();

export const propertyIdParamSchema = z.object({
  propertyId: z.string().uuid(),
});

export const availabilityQuerySchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD"),
  })
  .strict();

export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;

export const seekerSiteVisitQuerySchema = z
  .object({
    status: z
      .enum([
        "scheduled",
        "confirmed",
        "completed",
        "cancelled",
        "no_show",
        "rescheduled",
      ])
      .optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    offset: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .strict();

// ---------------------------------------------------------------------------
// Conversations & messages (house seeker side)
// ---------------------------------------------------------------------------
export const startConversationSchema = z
  .object({
    enquiryId: z.string().uuid().optional(),
    listingId: z.string().uuid().optional(),
    propertyId: z.string().uuid(),
    unitId: z.string().uuid().optional(),
    subject: z.string().trim().max(255).optional(),
    message: z.string().trim().min(1).max(4000),
  })
  .strict();

export type StartConversation = z.infer<typeof startConversationSchema>;

export const conversationIdParamSchema = z.object({
  conversationId: z.string().uuid(),
});

export const seekerMessagesQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .strict();

export const sendMessageSchema = z
  .object({
    conversationId: z.string().uuid(),
    content: z.string().trim().min(1).max(4000),
  })
  .strict();

export type SendMessage = z.infer<typeof sendMessageSchema>;

// ---------------------------------------------------------------------------
// Rental applications (house seeker side)
// ---------------------------------------------------------------------------
export const createSeekerApplicationSchema = z
  .object({
    propertyId: z.string().uuid(),
    listingId: z.string().uuid().optional(),
    unitId: z.string().uuid().optional(),
    preferredStartDate: z.string().trim().max(10).optional(),
    preferredEndDate: z.string().trim().max(10).optional(),
    proposedRentAmount: z.coerce
      .number()
      .finite()
      .min(0)
      .max(10_000_000)
      .optional(),
    employerName: z.string().trim().max(255).optional(),
    employerContact: z.string().trim().max(255).optional(),
    monthlyIncome: z.coerce
      .number()
      .finite()
      .min(0)
      .max(1_000_000_000)
      .optional(),
    previousLandlordName: z.string().trim().max(255).optional(),
    previousLandlordContact: z.string().trim().max(255).optional(),
    guarantorName: z.string().trim().max(255).optional(),
    guarantorPhone: z.string().trim().max(50).optional(),
    guarantorRelationship: z.string().trim().max(50).optional(),
    documents: z.array(z.string().url()).max(20).optional(),
  })
  .strict();

export type CreateSeekerApplication = z.infer<
  typeof createSeekerApplicationSchema
>;

export const applicationIdParamSchema = z.object({
  applicationId: z.string().uuid(),
});

export const seekerApplicationQuerySchema = z
  .object({
    status: z.string().trim().max(40).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    offset: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .strict();

// ---------------------------------------------------------------------------
// Rental proposals (house seeker responses)
// ---------------------------------------------------------------------------
export const proposalIdParamSchema = z.object({
  proposalId: z.string().uuid(),
});

export const respondToProposalSchema = z
  .object({
    action: z.enum(["accept", "decline", "request_changes", "counter"]),
    version: z.coerce.number().int().positive().optional(),
    reason: z.string().trim().max(2000).optional(),
    counter: z
      .object({
        rentAmount: z.coerce
          .number()
          .finite()
          .min(0)
          .max(10_000_000)
          .optional(),
        depositAmount: z.coerce
          .number()
          .finite()
          .min(0)
          .max(10_000_000)
          .optional(),
        startDate: z.string().trim().max(10).optional(),
        endDate: z.string().trim().max(10).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export type RespondToProposal = z.infer<typeof respondToProposalSchema>;

export const seekerProposalQuerySchema = z
  .object({
    status: z.string().trim().max(40).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    offset: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .strict();

// ---------------------------------------------------------------------------
// Rental journey (dashboard)
// ---------------------------------------------------------------------------
export const seekerJourneyQuerySchema = z.object({}).strict();
