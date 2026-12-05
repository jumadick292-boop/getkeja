// Task 16.8 — centralized publication validation.
// Single source of truth for "may this listing be published?" used by every
// publication path (direct publish, moderator approval, resubmission). Grounded
// ONLY in existing product rules; no invented documentation/media requirements.
import type { PoolClient } from 'pg';
import { validateClassification } from '../property/classification.js';

export interface PublicationIssue {
  code: string;
  message: string;
}

export interface PublicationValidation {
  ok: boolean;
  details: PublicationIssue[];
}

function countLegacyImageUrls(value: unknown): number {
  if (Array.isArray(value)) {
    return value.filter((item) => typeof item === 'string' && item.trim().length > 0).length;
  }
  if (!value || typeof value !== 'object') return 0;
  const record = value as Record<string, unknown>;
  return Object.values(record).filter(
    (item) => typeof item === 'string' && item.trim().length > 0,
  ).length;
}

// Stable, machine-readable codes (documented in the publication matrix).
export const PUBLICATION_CODES = {
  CLASSIFICATION_INCOMPLETE: 'CLASSIFICATION_INCOMPLETE',
  CLASSIFICATION_INVALID: 'CLASSIFICATION_INVALID',
  LOCATION_INCOMPLETE: 'LOCATION_INCOMPLETE',
  PRICE_MISSING: 'PRICE_MISSING',
  INVENTORY_UNAVAILABLE: 'INVENTORY_UNAVAILABLE',
  LAND_DETAILS_INCOMPLETE: 'LAND_DETAILS_INCOMPLETE',
  PHOTOGRAPHS_REQUIRED: 'PHOTOGRAPHS_REQUIRED',
  TOO_MANY_PHOTOGRAPHS: 'TOO_MANY_PHOTOGRAPHS',
} as const;

/**
 * Validate a listing for publication. Accepts an optional transaction client so
 * the check and the status change can run atomically. Read-only; never mutates.
 */
export async function validateListingPublication(
  client: PoolClient,
  listingId: string,
): Promise<PublicationValidation> {
  const details: PublicationIssue[] = [];

  const listingRes = await client.query(
    `SELECT rent_amount, unit_id, student_room_id, student_bed_id,
            availability_status
       FROM property_listings WHERE id = $1`,
    [listingId],
  );
  const listing = listingRes.rows[0];
  if (!listing) {
    return { ok: false, details: [{ code: 'NOT_FOUND', message: 'Listing not found' }] };
  }
  if (
    listing.availability_status &&
    listing.availability_status !== 'available'
  ) {
    details.push({
      code: PUBLICATION_CODES.INVENTORY_UNAVAILABLE,
      message: 'The listing availability status must be available',
    });
  }

  const propRes = await client.query(
    `SELECT market_category, property_type_key, listing_intent, city, county, land_details
       FROM properties WHERE id = (SELECT property_id FROM property_listings WHERE id = $1)`,
    [listingId],
  );
  const property = propRes.rows[0] ?? {};

  // Classification + intent compatibility (existing taxonomy rules).
  if (!property.market_category || !property.property_type_key || !property.listing_intent) {
    details.push({
      code: PUBLICATION_CODES.CLASSIFICATION_INCOMPLETE,
      message: 'Property classification (category, type and intent) is incomplete',
    });
  } else {
    const result = validateClassification({
      listingIntent: property.listing_intent,
      marketCategory: property.market_category,
      propertyTypeKey: property.property_type_key,
      intendedAudience: undefined,
    });
    if (!result.valid) {
      details.push({
        code: PUBLICATION_CODES.CLASSIFICATION_INVALID,
        message: result.errors.join('; '),
      });
    }
  }

  // Location.
  if (!property.city || !property.county) {
    details.push({
      code: PUBLICATION_CODES.LOCATION_INCOMPLETE,
      message: 'Property city and county are required',
    });
  }

  // Land: an advertised plot must carry a positive area with an explicit unit
  // (Task 16.10). Residential/commercial/inventory never require this.
  if (property.market_category === 'land') {
    const land = property.land_details as Record<string, unknown> | null | undefined;
    const area = land?.area;
    const areaUnit = land?.areaUnit;
    const areaOk =
      typeof area === 'number' &&
      Number.isFinite(area) &&
      area > 0 &&
      typeof areaUnit === 'string' &&
      ['acres', 'hectares', 'sqm', 'sqft'].includes(areaUnit);
    if (!areaOk) {
      details.push({
        code: PUBLICATION_CODES.LAND_DETAILS_INCOMPLETE,
        message: 'Land listings require an area and unit',
      });
    }
  }

  // Price: legacy rent OR an active structured advertised price.
  let hasPrice = listing.rent_amount !== null && listing.rent_amount !== undefined;
  if (!hasPrice) {
    const priceRes = await client.query(
      `SELECT 1 FROM property_pricing
        WHERE property_id = (SELECT property_id FROM property_listings WHERE id = $1)
          AND status = 'active' LIMIT 1`,
      [listingId],
    );
    hasPrice = priceRes.rows.length > 0;
  }
  if (!hasPrice) {
    details.push({
      code: PUBLICATION_CODES.PRICE_MISSING,
      message: 'A rent amount or structured advertised price is required',
    });
  }

  const propertyIdRes = await client.query<{ property_id: string; managed_media_enabled: boolean }>(
    `SELECT pl.property_id, p.managed_media_enabled
       FROM property_listings pl
       JOIN properties p ON p.id = pl.property_id
      WHERE pl.id = $1`,
    [listingId],
  );
  const propertyId = propertyIdRes.rows[0]?.property_id;
  const managedMediaEnabled = propertyIdRes.rows[0]?.managed_media_enabled === true;
  if (!propertyId) {
    details.push({
      code: PUBLICATION_CODES.CLASSIFICATION_INVALID,
      message: 'Listing property could not be resolved',
    });
  } else {
    const managedImages = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
         FROM property_media
        WHERE property_id = $1
          AND type = 'image'
          AND NULLIF(BTRIM(url), '') IS NOT NULL`,
      [propertyId],
    );
    let usableImageCount = Number(managedImages.rows[0]?.count ?? 0);
    if (usableImageCount < 2 && managedMediaEnabled === false) {
      const listingImages = await client.query<{ images: unknown }>(
        `SELECT images FROM property_listings WHERE id = $1`,
        [listingId],
      );
      const legacyListingImages = listingImages.rows[0]?.images;
      const listingImageCount = countLegacyImageUrls(legacyListingImages);
      if (listingImageCount >= 2) {
        usableImageCount = listingImageCount;
      } else {
        const propertyImages = await client.query<{ images: unknown }>(
          `SELECT images FROM properties WHERE id = $1`,
          [propertyId],
        );
        const legacyPropertyImages = propertyImages.rows[0]?.images;
        const propertyImageCount = countLegacyImageUrls(legacyPropertyImages);
        usableImageCount = Math.max(usableImageCount, propertyImageCount);
      }
    }
    if (usableImageCount < 2) {
      details.push({
        code: PUBLICATION_CODES.PHOTOGRAPHS_REQUIRED,
        message: 'At least 2 valid property photographs are required',
      });
    } else if (usableImageCount > 5) {
      details.push({
        code: PUBLICATION_CODES.TOO_MANY_PHOTOGRAPHS,
        message: 'A listing can have at most 5 property photographs',
      });
    }
  }

  // Inventory references must still exist and be available (Task 16.3 guard,
  // reused here so every publication path enforces it).
  if (listing.student_room_id) {
    const r = await client.query<{
      status: string;
      unit_id: string | null;
      inventory_status: string | null;
      inventory_category: string | null;
      rms_unit_id: string | null;
      rms_status: string | null;
    }>(
      `SELECT sr.status, sr.unit_id, piu.status AS inventory_status,
              piu.category AS inventory_category, piu.rms_unit_id,
              u.status AS rms_status
         FROM student_rooms sr
         LEFT JOIN property_inventory_units piu ON piu.id = sr.inventory_unit_id
         LEFT JOIN units u ON u.id = piu.rms_unit_id
        WHERE sr.id = $1`,
      [listing.student_room_id],
    );
    if (
      !r.rows[0] ||
      r.rows[0].status !== 'available' ||
      r.rows[0].inventory_status !== 'active' ||
      r.rows[0].inventory_category !== 'student' ||
      !r.rows[0].rms_unit_id ||
      r.rows[0].rms_status !== 'vacant' ||
      (r.rows[0].unit_id && r.rows[0].unit_id !== r.rows[0].rms_unit_id)
    ) {
      details.push({ code: PUBLICATION_CODES.INVENTORY_UNAVAILABLE, message: 'The advertised room is no longer available' });
    }
  }
  if (listing.student_bed_id) {
    const r = await client.query<{
      status: string;
      inventory_status: string | null;
      inventory_category: string | null;
      rms_unit_id: string | null;
      rms_status: string | null;
    }>(
      `SELECT b.status, piu.status AS inventory_status, piu.category AS inventory_category,
              piu.rms_unit_id, u.status AS rms_status
         FROM student_beds b
         LEFT JOIN property_inventory_units piu ON piu.id = b.inventory_unit_id
         LEFT JOIN units u ON u.id = piu.rms_unit_id
        WHERE b.id = $1`,
      [listing.student_bed_id],
    );
    if (
      !r.rows[0] ||
      r.rows[0].status !== 'available' ||
      r.rows[0].inventory_status !== 'active' ||
      r.rows[0].inventory_category !== 'student' ||
      !r.rows[0].rms_unit_id ||
      r.rows[0].rms_status !== 'vacant'
    ) {
      details.push({ code: PUBLICATION_CODES.INVENTORY_UNAVAILABLE, message: 'The advertised bed is no longer available' });
    }
  }
  if (listing.unit_id) {
    const r = await client.query<{ id: string; status: string }>(
      'SELECT id, status FROM units WHERE id = $1',
      [listing.unit_id],
    );
    if (!r.rows[0] || r.rows[0].status !== 'vacant') {
      details.push({ code: PUBLICATION_CODES.INVENTORY_UNAVAILABLE, message: 'The advertised unit no longer exists' });
    }
  }

  return { ok: details.length === 0, details };
}