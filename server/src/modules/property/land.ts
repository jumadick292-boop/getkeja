// Task 16.10 — land property attribute source.
// Single source of truth for land-specific taxonomy (area + unit, tenure, zoning,
// land use, access, utilities, topography, water) and canonical area
// normalization. Persisted as JSONB on `properties.land_details` and validated
// server-side regardless of client validation. Area is stored with an explicit
// unit; filtering/display normalize to square metres via [areaInSqm].
import { z } from 'zod';

export type LandAreaUnit = 'acres' | 'hectares' | 'sqm' | 'sqft';
export type LandTenure = 'freehold' | 'leasehold' | 'customary' | 'unknown';

export interface Option<K extends string = string> {
  key: K;
  label: string;
}

export const LAND_AREA_UNITS: { key: LandAreaUnit; label: string; sqm: number }[] = [
  { key: 'acres', label: 'Acres', sqm: 4046.8564224 },
  { key: 'hectares', label: 'Hectares', sqm: 10000 },
  { key: 'sqm', label: 'Square metres', sqm: 1 },
  { key: 'sqft', label: 'Square feet', sqm: 0.09290304 },
];

export const LAND_TENURES: Option<LandTenure>[] = [
  { key: 'freehold', label: 'Freehold' },
  { key: 'leasehold', label: 'Leasehold' },
  { key: 'customary', label: 'Customary' },
  { key: 'unknown', label: 'Unknown' },
];

export const LAND_USES: Option[] = [
  { key: 'residential', label: 'Residential' },
  { key: 'commercial', label: 'Commercial' },
  { key: 'agricultural', label: 'Agricultural' },
  { key: 'industrial', label: 'Industrial' },
  { key: 'mixed', label: 'Mixed use' },
  { key: 'other', label: 'Other' },
];

const sqmFactor = (unit: LandAreaUnit): number =>
  LAND_AREA_UNITS.find((u) => u.key === unit)?.sqm ?? 1;

/** Canonical area in square metres for a value + unit. */
export function areaInSqm(area: number, unit: LandAreaUnit): number {
  return area * sqmFactor(unit);
}

export const landDetailsSchema = z
  .object({
    area: z.number().finite().positive('Area must be greater than zero').max(1_000_000_000),
    areaUnit: z.enum(['acres', 'hectares', 'sqm', 'sqft']),
    plotRef: z.string().trim().max(120).optional(),
    tenure: z.enum(['freehold', 'leasehold', 'customary', 'unknown']).optional(),
    zoning: z.string().trim().max(120).optional(),
    landUse: z.string().trim().max(60).optional(),
    accessRoad: z.string().trim().max(300).optional(),
    utilities: z.string().trim().max(300).optional(),
    topography: z.string().trim().max(120).optional(),
    waterAvailable: z.boolean().optional(),
  })
  .strict();

export type LandDetails = z.infer<typeof landDetailsSchema>;

/** Validate land details; returns field errors (empty = valid). */
export function validateLandDetails(input: unknown): string[] {
  const result = landDetailsSchema.safeParse(input);
  if (result.success) return [];
  return result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
}