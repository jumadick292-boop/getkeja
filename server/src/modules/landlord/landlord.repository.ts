import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { pool } from '../../db/pool.js';
import { transaction } from '../../db/tx.js';
import {
  enqueueOutboxEventTransactional,
  classifyEventType,
} from '../auth/transactional-outbox.service.js';
import { enqueueSearchAlert } from '../house-seeker/search-alert.worker.js';
import { ConflictError, HttpError } from '../../shared/errors.js';
import { validateListingPublication } from './publication.js';

export async function findAccessiblePropertyIds(userId: string): Promise<string[]> {
  const result = await pool.query<{ propertyId: string }>(
    `SELECT DISTINCT p.id AS "propertyId"
       FROM properties p
      WHERE EXISTS (
        SELECT 1 FROM property_ownerships po
        WHERE po.property_id = p.id
          AND po.user_id = $1
          AND po.status = 'active'
          AND (po.effective_to IS NULL OR po.effective_to > NOW())
      )
      OR EXISTS (
        SELECT 1 FROM property_assignments pa
        WHERE pa.property_id = p.id
          AND pa.user_id = $1
          AND pa.status = 'active'
          AND pa.assignment_type IN ('property_manager', 'letting_agent')
          AND (pa.effective_from IS NULL OR pa.effective_from <= NOW())
          AND (pa.effective_to IS NULL OR pa.effective_to > NOW())
      )
      OR EXISTS (
        SELECT 1
          FROM property_ownerships po
          JOIN organisation_members om
            ON om.organisation_id = po.organisation_id
          WHERE po.property_id = p.id
            AND po.organisation_id IS NOT NULL
            AND po.status = 'active'
            AND (po.effective_to IS NULL OR po.effective_to > NOW())
            AND om.user_id = $1
            AND om.status = 'active'
            AND om.role IN ('owner', 'admin')
      )
      OR EXISTS (
        SELECT 1
          FROM organisation_members om
          WHERE p.organisation_id IS NOT NULL
            AND om.organisation_id = p.organisation_id
            AND om.user_id = $1
            AND om.status = 'active'
            AND om.role IN ('owner', 'admin')
      )
     ORDER BY "propertyId"`,
    [userId],
  );
  return result.rows.map((row) => row.propertyId);
}

// ============================================================================
// LISTING REPOSITORY
// ============================================================================

export interface Listing {
  id: string;
  propertyId: string;
  unitId: string | null;
  studentRoomId?: string | null;
  studentBedId?: string | null;
  title: string;
  description: string | null;
  status: string;
  rentAmount: number | null;
  depositAmount: number;
  pricingFrequency?: string;
  availabilityStatus?: string;
  availableFrom: Date | null;
  availableTo: Date | null;
  furnished: boolean;
  petPolicy: string | null;
  smokingAllowed: boolean;
  features: Record<string, unknown> | null;
  amenities: Record<string, unknown> | null;
  images: Record<string, unknown> | null;
  floorPlanUrl: string | null;
  virtualTourUrl: string | null;
  createdBy: string;
  updatedBy: string | null;
  publishedAt: Date | null;
  pausedAt: Date | null;
  withdrawnAt: Date | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function createListing(data: {
  propertyId: string;
  unitId: string | null;
  studentRoomId?: string | null;
  studentBedId?: string | null;
  title: string;
  description: string | null;
  rentAmount: number;
  depositAmount: number;
  pricingFrequency?: string;
  availabilityStatus?: string;
  availableFrom: Date | null;
  availableTo: Date | null;
  furnished: boolean;
  petPolicy: string | null;
  smokingAllowed: boolean;
  features: Record<string, unknown> | null;
  amenities: Record<string, unknown> | null;
  images: Record<string, unknown> | null;
  floorPlanUrl: string | null;
  virtualTourUrl: string | null;
  createdBy: string;
}): Promise<Listing> {
  const result = await pool.query<Listing>(
    `INSERT INTO property_listings (
      property_id, unit_id, student_room_id, student_bed_id, title, description, status, rent_amount, deposit_amount,
      pricing_frequency, availability_status,
      available_from, available_to, furnished, pet_policy, smoking_allowed,
      features, amenities, images, floor_plan_url, virtual_tour_url, created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, 'draft', $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21
    )
    RETURNING
      id, property_id as "propertyId", unit_id as "unitId",
      student_room_id as "studentRoomId", student_bed_id as "studentBedId",
      title, description, status,
      rent_amount as "rentAmount", deposit_amount as "depositAmount",
      pricing_frequency as "pricingFrequency", availability_status as "availabilityStatus",
      available_from as "availableFrom", available_to as "availableTo", furnished,
      pet_policy as "petPolicy", smoking_allowed as "smokingAllowed",
      features, amenities, images, floor_plan_url as "floorPlanUrl",
      virtual_tour_url as "virtualTourUrl", created_by as "createdBy",
      updated_by as "updatedBy", published_at as "publishedAt",
      paused_at as "pausedAt", withdrawn_at as "withdrawnAt",
      archived_at as "archivedAt", created_at as "createdAt", updated_at as "updatedAt"`,
    [
      data.propertyId, data.unitId, data.studentRoomId ?? null, data.studentBedId ?? null,
      data.title, data.description ?? null,
      data.rentAmount, data.depositAmount,
      data.pricingFrequency ?? 'monthly', data.availabilityStatus ?? 'available',
      data.availableFrom ?? null,
      data.availableTo ?? null, data.furnished, data.petPolicy ?? null,
      data.smokingAllowed, data.features ?? null, data.amenities ?? null,
      data.images ?? null, data.floorPlanUrl ?? null, data.virtualTourUrl ?? null,
      data.createdBy,
    ],
  );
  return result.rows[0]!;
}

// Task 16.3 — validate that a listing's inventory references belong to the
// same property (RMS unit via units.id, room via student_rooms.id, bed via
// student_beds.id). Cross-property references are rejected before persistence.
export async function assertListingInventoryBelongsToProperty(
  propertyId: string,
  refs: { unitId?: string | null; studentRoomId?: string | null; studentBedId?: string | null },
): Promise<void> {
  if (refs.unitId) {
    const r = await pool.query('SELECT property_id FROM units WHERE id = $1', [refs.unitId]);
    if (!r.rows[0] || r.rows[0].property_id !== propertyId) {
      throw new HttpError('unitId does not belong to the property', 422);
    }
  }
  if (refs.studentRoomId) {
    const r = await pool.query('SELECT property_id FROM student_rooms WHERE id = $1', [refs.studentRoomId]);
    if (!r.rows[0] || r.rows[0].property_id !== propertyId) {
      throw new HttpError('studentRoomId does not belong to the property', 422);
    }
  }
  if (refs.studentBedId) {
    const r = await pool.query('SELECT property_id FROM student_beds WHERE id = $1', [refs.studentBedId]);
    if (!r.rows[0] || r.rows[0].property_id !== propertyId) {
      throw new HttpError('studentBedId does not belong to the property', 422);
    }
  }
}

// Task 16.3 — a listing may only be published while its referenced inventory
// still exists and is eligible. Prevents advertising deleted/unavailable rooms,
// beds or units.
export async function assertListingInventoryPublishable(listingId: string): Promise<void> {
  const l = await pool.query(
    `SELECT unit_id, student_room_id, student_bed_id FROM property_listings WHERE id = $1`,
    [listingId],
  );
  const row = l.rows[0];
  if (!row) throw new HttpError('Listing not found', 404);
  if (row.student_room_id) {
    const r = await pool.query('SELECT status FROM student_rooms WHERE id = $1', [row.student_room_id]);
    if (!r.rows[0] || r.rows[0].status !== 'available') {
      throw new HttpError('The advertised room is no longer available', 422);
    }
  }
  if (row.student_bed_id) {
    const r = await pool.query('SELECT status FROM student_beds WHERE id = $1', [row.student_bed_id]);
    if (!r.rows[0] || r.rows[0].status !== 'available') {
      throw new HttpError('The advertised bed is no longer available', 422);
    }
  }
  if (row.unit_id) {
    const r = await pool.query('SELECT id FROM units WHERE id = $1', [row.unit_id]);
    if (!r.rows[0]) throw new HttpError('The advertised unit no longer exists', 422);
  }
}

export async function findListingById(listingId: string): Promise<Listing | undefined> {
  const result = await pool.query<Listing>(
    `SELECT
      id, property_id as "propertyId", unit_id as "unitId",
      student_room_id as "studentRoomId", student_bed_id as "studentBedId",
      title, description, status,
      rent_amount as "rentAmount", deposit_amount as "depositAmount",
      pricing_frequency as "pricingFrequency", availability_status as "availabilityStatus",
      available_from as "availableFrom", available_to as "availableTo", furnished,
      pet_policy as "petPolicy", smoking_allowed as "smokingAllowed",
      features, amenities, images, floor_plan_url as "floorPlanUrl",
      virtual_tour_url as "virtualTourUrl", created_by as "createdBy",
      updated_by as "updatedBy", published_at as "publishedAt",
      paused_at as "pausedAt", withdrawn_at as "withdrawnAt",
      archived_at as "archivedAt", created_at as "createdAt", updated_at as "updatedAt"
    FROM property_listings WHERE id = $1`,
    [listingId],
  );
  return result.rows[0];
}

export async function updateListing(
  listingId: string,
  data: Partial<{
    unitId: string | null;
    inventoryUnitId: string | null;
    studentRoomId: string | null;
    studentBedId: string | null;
    title: string;
    description: string | null;
    rentAmount: number;
    depositAmount: number;
    pricingFrequency: string;
    availabilityStatus: string;
    availableFrom: Date | null;
    availableTo: Date | null;
    furnished: boolean;
    petPolicy: string | null;
    smokingAllowed: boolean;
    features: Record<string, unknown> | null;
    amenities: Record<string, unknown> | null;
    images: Record<string, unknown> | null;
    floorPlanUrl: string | null;
    virtualTourUrl: string | null;
  }>,
  updatedBy: string,
): Promise<Listing | undefined> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  const columnMap: Record<string, string> = {
    unitId: 'unit_id',
    studentRoomId: 'student_room_id',
    studentBedId: 'student_bed_id',
    title: 'title',
    description: 'description',
    rentAmount: 'rent_amount',
    depositAmount: 'deposit_amount',
    pricingFrequency: 'pricing_frequency',
    availabilityStatus: 'availability_status',
    availableFrom: 'available_from',
    availableTo: 'available_to',
    furnished: 'furnished',
    petPolicy: 'pet_policy',
    smokingAllowed: 'smoking_allowed',
    features: 'features',
    amenities: 'amenities',
    images: 'images',
    floorPlanUrl: 'floor_plan_url',
    virtualTourUrl: 'virtual_tour_url',
  };

  for (const [key, column] of Object.entries(columnMap)) {
    const val = (data as Record<string, unknown>)[key];
    if (val !== undefined) {
      fields.push(`${column} = $${paramIndex++}`);
      values.push(val);
    }
  }

  if (fields.length === 0) return findListingById(listingId);

  fields.push(`updated_by = $${paramIndex++}`, `updated_at = NOW()`);
  values.push(updatedBy, listingId);

  const result = await pool.query<Listing>(
    `UPDATE property_listings SET ${fields.join(', ')} WHERE id = $${paramIndex}
    RETURNING
      id, property_id as "propertyId", unit_id as "unitId",
      student_room_id as "studentRoomId", student_bed_id as "studentBedId",
      title, description, status,
      rent_amount as "rentAmount", deposit_amount as "depositAmount",
      pricing_frequency as "pricingFrequency", availability_status as "availabilityStatus",
      available_from as "availableFrom", available_to as "availableTo", furnished,
      pet_policy as "petPolicy", smoking_allowed as "smokingAllowed",
      features, amenities, images, floor_plan_url as "floorPlanUrl",
      virtual_tour_url as "virtualTourUrl", created_by as "createdBy",
      updated_by as "updatedBy", published_at as "publishedAt",
      paused_at as "pausedAt", withdrawn_at as "withdrawnAt",
      archived_at as "archivedAt", created_at as "createdAt", updated_at as "updatedAt"`,
    values,
  );
  return result.rows[0];
}

export async function deleteListing(listingId: string): Promise<void> {
  await pool.query('DELETE FROM property_listings WHERE id = $1', [listingId]);
}

export async function setListingStatus(
  listingId: string,
  status: string,
  updatedBy: string,
  timestampField: 'published_at' | 'paused_at' | 'withdrawn_at' | 'archived_at' | null = null,
): Promise<Listing | undefined> {
  const fields: string[] = ['status = $1', 'updated_by = $2', 'updated_at = NOW()'];
  const values: unknown[] = [status, updatedBy];
  let paramIndex = 3;

  if (timestampField) {
    fields.push(`${timestampField} = $${paramIndex++}`);
    values.push(new Date());
  }

  values.push(listingId);

  const result = await pool.query<Listing>(
    `UPDATE property_listings SET ${fields.join(', ')} WHERE id = $${paramIndex}
    RETURNING
      id, property_id as "propertyId", unit_id as "unitId",
      student_room_id as "studentRoomId", student_bed_id as "studentBedId",
      title, description, status,
      rent_amount as "rentAmount", deposit_amount as "depositAmount",
      pricing_frequency as "pricingFrequency", availability_status as "availabilityStatus",
      available_from as "availableFrom", available_to as "availableTo", furnished,
      pet_policy as "petPolicy", smoking_allowed as "smokingAllowed",
      features, amenities, images, floor_plan_url as "floorPlanUrl",
      virtual_tour_url as "virtualTourUrl", created_by as "createdBy",
      updated_by as "updatedBy", published_at as "publishedAt",
      paused_at as "pausedAt", withdrawn_at as "withdrawnAt",
      archived_at as "archivedAt", created_at as "createdAt", updated_at as "updatedAt"`,
    values,
  );
  const listing = result.rows[0];

  // Trigger search-alert matching when a listing is published.
  if (status === 'published' && listing) {
    await enqueueSearchAlert(listing.id).catch((err) => {
      // Non-fatal: listing was published; alert processing failure should not block publication.
      console.error(`Failed to enqueue search alert for listing ${listing.id}:`, err);
    });
  }

  return listing;
}

// Task 16.8 — atomic publish: validate + transition in one transaction with a
// row lock so concurrent publish attempts cannot race. Throws a 422 HttpError
// carrying structured `details` when validation fails; the draft is preserved.
export async function publishListingAtomic(
  listingId: string,
  updatedBy: string,
): Promise<Listing | undefined> {
  return transaction(async (client) => {
    const current = await client.query(
      `SELECT id FROM property_listings WHERE id = $1 FOR UPDATE`,
      [listingId],
    );
    if (!current.rows[0]) return undefined;

    const validation = await validateListingPublication(client, listingId);
    if (!validation.ok) {
      throw new HttpError(
        'Listing does not meet publication requirements',
        422,
        validation.details,
        'PUBLICATION_VALIDATION_FAILED',
      );
    }

    const result = await client.query<Listing>(
      `UPDATE property_listings
          SET status = 'published', published_at = NOW(), updated_by = $2, updated_at = NOW()
        WHERE id = $1
        RETURNING
          id, property_id as "propertyId", unit_id as "unitId",
          student_room_id as "studentRoomId", student_bed_id as "studentBedId",
          title, description, status,
          rent_amount as "rentAmount", deposit_amount as "depositAmount",
          pricing_frequency as "pricingFrequency", availability_status as "availabilityStatus",
          available_from as "availableFrom", available_to as "availableTo", furnished,
          pet_policy as "petPolicy", smoking_allowed as "smokingAllowed",
          features, amenities, images, floor_plan_url as "floorPlanUrl",
          virtual_tour_url as "virtualTourUrl", created_by as "createdBy",
          updated_by as "updatedBy", published_at as "publishedAt",
          paused_at as "pausedAt", withdrawn_at as "withdrawnAt",
          archived_at as "archivedAt", created_at as "createdAt", updated_at as "updatedAt"`,
      [listingId, updatedBy],
    );
    return result.rows[0];
  });
}

// Task 16.11 — serialize moderation decisions and persist their audit atomically.
export async function decideListingModeration(
  listingId: string,
  reviewerId: string,
  decision: 'approved' | 'rejected',
  reason: string | null,
): Promise<Listing | undefined> {
  return transaction(async (client) => {
    const current = await client.query<{ id: string; status: string }>(
      `SELECT id, status FROM property_listings WHERE id = $1 FOR UPDATE`,
      [listingId],
    );
    if (!current.rows[0]) return undefined;
    if (current.rows[0].status !== 'pending_review') {
      throw new ConflictError(
        decision === 'approved'
          ? 'Only listings pending review can be approved'
          : 'Only listings pending review can be rejected',
      );
    }

    if (decision === 'approved') {
      const validation = await validateListingPublication(client, listingId);
      if (!validation.ok) {
        throw new HttpError(
          'Listing does not meet publication requirements',
          422,
          validation.details,
          'PUBLICATION_VALIDATION_FAILED',
        );
      }
    }

    const result = await client.query<Listing>(
      `UPDATE property_listings
          SET status = $3::listing_status,
              published_at = CASE WHEN $3::listing_status = 'published'::listing_status
                                   THEN NOW() ELSE published_at END,
              updated_by = $2,
              updated_at = NOW()
        WHERE id = $1 AND status = 'pending_review'
        RETURNING
          id, property_id as "propertyId", unit_id as "unitId",
          student_room_id as "studentRoomId", student_bed_id as "studentBedId",
          title, description, status,
          rent_amount as "rentAmount", deposit_amount as "depositAmount",
          pricing_frequency as "pricingFrequency", availability_status as "availabilityStatus",
          available_from as "availableFrom", available_to as "availableTo", furnished,
          pet_policy as "petPolicy", smoking_allowed as "smokingAllowed",
          features, amenities, images, floor_plan_url as "floorPlanUrl",
          virtual_tour_url as "virtualTourUrl", created_by as "createdBy",
          updated_by as "updatedBy", published_at as "publishedAt",
          paused_at as "pausedAt", withdrawn_at as "withdrawnAt",
          archived_at as "archivedAt", created_at as "createdAt", updated_at as "updatedAt"`,
      [listingId, reviewerId, decision === 'approved' ? 'published' : 'rejected'],
    );
    const listing = result.rows[0];
    if (!listing) {
      throw new ConflictError(
        decision === 'approved'
          ? 'Only listings pending review can be approved'
          : 'Only listings pending review can be rejected',
      );
    }

    await client.query(
      `INSERT INTO listing_moderation_reviews (listing_id, reviewer_id, decision, reason)
       VALUES ($1, $2, $3, $4)`,
      [listingId, reviewerId, decision, reason],
    );
    return listing;
  });
}

export async function findModerationReviews(listingId: string) {
  const result = await pool.query(
    `SELECT id, listing_id as "listingId", reviewer_id as "reviewerId",
            decision, reason, created_at as "createdAt"
       FROM listing_moderation_reviews
      WHERE listing_id = $1
      ORDER BY created_at DESC`,
    [listingId],
  );
  return result.rows;
}

// Task 16.11 — paginated moderation queue (pending_review by default). Never
// loads all listings; the client pages through this authorized endpoint.
const MODERATION_QUEUE_SELECT = `
  pl.id AS "listingId",
  pl.title,
  pl.description,
  pl.status,
  pl.rent_amount AS "rentAmount",
  pl.pricing_frequency AS "pricingFrequency",
  pl.created_at AS "createdAt",
  pl.updated_at AS "updatedAt",
  p.id AS "propertyId",
  p.title AS "propertyTitle",
  p.city,
  p.county,
  p.market_category AS "marketCategory",
  p.property_type_key AS "propertyTypeKey",
  p.listing_intent AS "listingIntent",
  p.intended_audience AS "intendedAudience",
  CASE
    WHEN pl.student_bed_id IS NOT NULL THEN 'bed'
    WHEN pl.student_room_id IS NOT NULL THEN 'room'
    WHEN pl.unit_id IS NOT NULL THEN 'unit'
    ELSE 'property' END AS "listingScope",
  (SELECT amount FROM property_pricing pp
     WHERE pp.property_id = p.id AND pp.status = 'active'
       AND pp.subject_type IN ('property', 'land')
       AND pp.subject_id IS NULL
     ORDER BY pp.created_at DESC LIMIT 1) AS "advertisedAmount",
  (SELECT currency FROM property_pricing pp
     WHERE pp.property_id = p.id AND pp.status = 'active'
       AND pp.subject_type IN ('property', 'land')
       AND pp.subject_id IS NULL
     ORDER BY pp.created_at DESC LIMIT 1) AS "advertisedCurrency"`;

export async function findModerationQueue(query: {
  status?: string;
  limit?: number;
  offset?: number;
}): Promise<{ items: unknown[]; total: number }> {
  const status = query.status ?? 'pending_review';
  const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
  const offset = Math.max(query.offset ?? 0, 0);
  const countRes = await pool.query<{ count: string }>(
    `SELECT COUNT(*) AS count FROM property_listings WHERE status = $1`,
    [status],
  );
  const total = Number(countRes.rows[0]?.count ?? 0);
  const result = await pool.query(
    `SELECT ${MODERATION_QUEUE_SELECT}
       FROM property_listings pl
       JOIN properties p ON p.id = pl.property_id
      WHERE pl.status = $1
      ORDER BY pl.updated_at DESC
      LIMIT $2 OFFSET $3`,
    [status, limit, offset],
  );
  return { items: result.rows, total };
}

// Task 16.11 — full listing + property + active pricing for moderator review.
export async function findListingForModeration(listingId: string) {
  const listing = await findListingById(listingId);
  if (!listing) return null;
  const property = await findPropertyById(listing.propertyId);
  const pricing = await pool.query(
    `SELECT id, property_id AS "propertyId", subject_type AS "subjectType",
            subject_id AS "subjectId", listing_intent AS "listingIntent",
            amount, currency, price_basis AS "priceBasis",
            price_frequency AS "priceFrequency", negotiable, status
       FROM property_pricing
      WHERE property_id = $1 AND status = 'active'
      ORDER BY created_at DESC`,
    [listing.propertyId],
  );
  const history = await findModerationReviews(listingId);
  return { listing, property, pricing: pricing.rows, history };
}

// Task 16.11 — run publication validation outside a request transaction so the
// moderator detail can surface actionable status without mutating anything.
export async function checkListingPublication(listingId: string) {
  return transaction(async (client) => validateListingPublication(client, listingId));
}

export async function findListings(query: {
  propertyId?: string;
  propertyIds?: string[];
  unitId?: string;
  status?: string;
  propertyType?: string;
  city?: string;
  county?: string;
  rentMin?: number;
  rentMax?: number;
  bedrooms?: number;
  furnished?: boolean;
  limit: number;
  offset: number;
}): Promise<Listing[]> {
  let sql = `
    SELECT
      pl.id, pl.property_id as "propertyId", pl.unit_id as "unitId", pl.title, pl.description,
      pl.status, pl.rent_amount as "rentAmount", pl.deposit_amount as "depositAmount",
      pl.available_from as "availableFrom", pl.available_to as "availableTo", pl.furnished,
      pl.pet_policy as "petPolicy", pl.smoking_allowed as "smokingAllowed",
      pl.features, pl.amenities, pl.images, pl.floor_plan_url as "floorPlanUrl",
      pl.virtual_tour_url as "virtualTourUrl", pl.created_by as "createdBy",
      pl.updated_by as "updatedBy", pl.published_at as "publishedAt",
      pl.paused_at as "pausedAt", pl.withdrawn_at as "withdrawnAt",
      pl.archived_at as "archivedAt", pl.created_at as "createdAt", pl.updated_at as "updatedAt"
    FROM property_listings pl
    JOIN properties p ON p.id = pl.property_id
    WHERE 1 = 1`;
  const params: unknown[] = [];
  let paramIndex = 1;

  if (query.propertyIds) {
    if (query.propertyIds.length === 0) return [];
    sql += ` AND pl.property_id = ANY($${paramIndex++}::uuid[])`;
    params.push(query.propertyIds);
  }
  if (query.propertyId) {
    sql += ` AND pl.property_id = $${paramIndex++}`;
    params.push(query.propertyId);
  }
  if (query.unitId) {
    sql += ` AND pl.unit_id = $${paramIndex++}`;
    params.push(query.unitId);
  }
  if (query.status) {
    sql += ` AND pl.status = $${paramIndex++}`;
    params.push(query.status);
  }
  if (query.propertyType) {
    sql += ` AND p.property_type = $${paramIndex++}`;
    params.push(query.propertyType);
  }
  if (query.city) {
    sql += ` AND p.city = $${paramIndex++}`;
    params.push(query.city);
  }
  if (query.county) {
    sql += ` AND p.county = $${paramIndex++}`;
    params.push(query.county);
  }
  if (query.rentMin !== undefined) {
    sql += ` AND pl.rent_amount >= $${paramIndex++}`;
    params.push(query.rentMin);
  }
  if (query.rentMax !== undefined) {
    sql += ` AND pl.rent_amount <= $${paramIndex++}`;
    params.push(query.rentMax);
  }
  if (query.bedrooms !== undefined) {
    sql += ` AND EXISTS (
      SELECT 1 FROM units u WHERE u.property_id = pl.property_id AND u.bedrooms >= $${paramIndex++}
    )`;
    params.push(query.bedrooms);
  }
  if (query.furnished !== undefined) {
    sql += ` AND pl.furnished = $${paramIndex++}`;
    params.push(query.furnished);
  }

  sql += ` ORDER BY pl.created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
  params.push(query.limit, query.offset);

  const result = await pool.query<Listing>(sql, params);
  return result.rows;
}

// ============================================================================
// SITE VISIT STATUS TRANSITIONS
// ============================================================================

export interface SiteVisit {
  id: string;
  propertyId: string;
  unitId: string | null;
  userId: string | null;
  visitorName: string;
  visitorEmail: string | null;
  visitorPhone: string;
  scheduledAt: Date;
  durationMinutes: number;
  status: string;
  hostedByUserId: string | null;
  hostedByOrganisationId: string | null;
  assignedToUserId: string | null;
  visitorNotes: string | null;
  hostNotes: string | null;
  outcome: string | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function findSiteVisitById(visitId: string): Promise<SiteVisit | undefined> {
  const result = await pool.query<SiteVisit>(
    `SELECT
      id, property_id as "propertyId", unit_id as "unitId", user_id as "userId",
      visitor_name as "visitorName", visitor_email as "visitorEmail",
      visitor_phone as "visitorPhone", scheduled_at as "scheduledAt",
      duration_minutes as "durationMinutes", status,
      hosted_by_user_id as "hostedByUserId",
      hosted_by_organisation_id as "hostedByOrganisationId",
      assigned_to_user_id as "assignedToUserId",
      visitor_notes as "visitorNotes", host_notes as "hostNotes", outcome,
      created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM site_visits WHERE id = $1`,
    [visitId],
  );
  return result.rows[0];
}

export async function findSiteVisits({
  propertyId,
  unitId,
  status,
  assignedToUserId,
  limit = 20,
  offset = 0,
}: {
  propertyId?: string;
  unitId?: string;
  status?: string;
  assignedToUserId?: string;
  limit?: number;
  offset?: number;
}): Promise<SiteVisit[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (propertyId) {
    conditions.push(`property_id = $${paramIndex++}`);
    values.push(propertyId);
  }
  if (unitId) {
    conditions.push(`unit_id = $${paramIndex++}`);
    values.push(unitId);
  }
  if (status) {
    conditions.push(`status = $${paramIndex++}`);
    values.push(status);
  }
  if (assignedToUserId) {
    conditions.push(`assigned_to_user_id = $${paramIndex++}`);
    values.push(assignedToUserId);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(limit, offset);

  const result = await pool.query<SiteVisit>(
    `SELECT
      id, property_id as "propertyId", unit_id as "unitId", user_id as "userId",
      visitor_name as "visitorName", visitor_email as "visitorEmail",
      visitor_phone as "visitorPhone", scheduled_at as "scheduledAt",
      duration_minutes as "durationMinutes", status,
      hosted_by_user_id as "hostedByUserId",
      hosted_by_organisation_id as "hostedByOrganisationId",
      assigned_to_user_id as "assignedToUserId",
      visitor_notes as "visitorNotes", host_notes as "hostNotes", outcome,
      created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM site_visits ${whereClause}
    ORDER BY created_at DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
    values,
  );
  return result.rows;
}

export async function updateSiteVisitStatus(
  visitId: string,
  status: string,
  updatedBy: string,
  updates: Partial<{
    hostNotes: string | null;
    outcome: string | null;
    scheduledAt: Date | null;
    durationMinutes: number | null;
    assignedToUserId: string | null;
  }> = {},
): Promise<SiteVisit | undefined> {
  const fields: string[] = ['status = $1', 'updated_by = $2', 'updated_at = NOW()'];
  const values: unknown[] = [status, updatedBy];
  let paramIndex = 3;

  if (updates.hostNotes !== undefined) {
    fields.push(`host_notes = $${paramIndex++}`);
    values.push(updates.hostNotes);
  }
  if (updates.outcome !== undefined) {
    fields.push(`outcome = $${paramIndex++}`);
    values.push(updates.outcome);
  }
  if (updates.scheduledAt !== undefined) {
    fields.push(`scheduled_at = $${paramIndex++}`);
    values.push(updates.scheduledAt);
  }
  if (updates.durationMinutes !== undefined) {
    fields.push(`duration_minutes = $${paramIndex++}`);
    values.push(updates.durationMinutes);
  }
  if (updates.assignedToUserId !== undefined) {
    fields.push(`assigned_to_user_id = $${paramIndex++}`);
    values.push(updates.assignedToUserId);
  }

  values.push(visitId);

  const result = await pool.query<SiteVisit>(
    `UPDATE site_visits SET ${fields.join(', ')} WHERE id = $${paramIndex}
    RETURNING
      id, property_id as "propertyId", unit_id as "unitId", user_id as "userId",
      visitor_name as "visitorName", visitor_email as "visitorEmail",
      visitor_phone as "visitorPhone", scheduled_at as "scheduledAt",
      duration_minutes as "durationMinutes", status,
      hosted_by_user_id as "hostedByUserId",
      hosted_by_organisation_id as "hostedByOrganisationId",
      assigned_to_user_id as "assignedToUserId",
      visitor_notes as "visitorNotes", host_notes as "hostNotes", outcome,
      created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"`,
    values,
  );
  return result.rows[0];
}

export async function insertSiteVisitHistory(
  visitId: string,
  action: string,
  previousStatus: string | null,
  newStatus: string,
  changedBy: string,
  changeReason: string | null = null,
): Promise<void> {
  await pool.query(
    `INSERT INTO site_visit_history (visit_id, action, previous_status, new_status, changed_by, change_reason)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [visitId, action, previousStatus, newStatus, changedBy, changeReason],
  );
}

// ---------------------------------------------------------------------------
// Availability rules and exceptions (landlord managed)
// ---------------------------------------------------------------------------

export interface AvailabilityRule {
  id: string;
  propertyId: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  bufferMinutes: number;
  maxBookingsPerSlot: number;
  isActive: boolean;
}

export interface AvailabilityException {
  id: string;
  propertyId: string;
  exceptionDate: string;
  reason: string | null;
  isUnavailable: boolean;
  startTime: string | null;
  endTime: string | null;
}

export async function listAvailabilityRules(propertyId: string): Promise<AvailabilityRule[]> {
  const result = await pool.query<AvailabilityRule>(
    `SELECT id, property_id AS "propertyId",
            day_of_week::text AS "dayOfWeek",
            to_char(start_time, 'HH24:MI') AS "startTime",
            to_char(end_time, 'HH24:MI') AS "endTime",
            slot_duration_minutes AS "slotDurationMinutes",
            buffer_minutes AS "bufferMinutes",
            max_bookings_per_slot AS "maxBookingsPerSlot",
            is_active AS "isActive"
       FROM site_visit_availability_rules
      WHERE property_id = $1
      ORDER BY day_of_week, start_time`,
    [propertyId],
  );
  return result.rows;
}

export async function upsertAvailabilityRule(
  propertyId: string,
  data: {
    dayOfWeek: string;
    startTime: string;
    endTime: string;
    slotDurationMinutes: number;
    bufferMinutes: number;
    maxBookingsPerSlot: number;
    isActive: boolean;
  },
): Promise<AvailabilityRule> {
  const result = await pool.query<AvailabilityRule>(
    `INSERT INTO site_visit_availability_rules
       (property_id, day_of_week, start_time, end_time, slot_duration_minutes,
        buffer_minutes, max_bookings_per_slot, is_active)
     VALUES ($1, $2::availability_day_of_week, $3::time, $4::time, $5, $6, $7, $8)
     ON CONFLICT (property_id, day_of_week) DO UPDATE
       SET start_time = EXCLUDED.start_time,
           end_time = EXCLUDED.end_time,
           slot_duration_minutes = EXCLUDED.slot_duration_minutes,
           buffer_minutes = EXCLUDED.buffer_minutes,
           max_bookings_per_slot = EXCLUDED.max_bookings_per_slot,
           is_active = EXCLUDED.is_active,
           updated_at = NOW()
     RETURNING id, property_id AS "propertyId",
               day_of_week::text AS "dayOfWeek",
               to_char(start_time, 'HH24:MI') AS "startTime",
               to_char(end_time, 'HH24:MI') AS "endTime",
               slot_duration_minutes AS "slotDurationMinutes",
               buffer_minutes AS "bufferMinutes",
               max_bookings_per_slot AS "maxBookingsPerSlot",
               is_active AS "isActive"`,
    [
      propertyId,
      data.dayOfWeek,
      data.startTime,
      data.endTime,
      data.slotDurationMinutes,
      data.bufferMinutes,
      data.maxBookingsPerSlot,
      data.isActive,
    ],
  );
  const row = result.rows[0]!;
  return row;
}

export async function deleteAvailabilityRule(propertyId: string, ruleId: string): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM site_visit_availability_rules WHERE id = $1 AND property_id = $2`,
    [ruleId, propertyId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function listAvailabilityExceptions(propertyId: string): Promise<AvailabilityException[]> {
  const result = await pool.query<AvailabilityException>(
    `SELECT id, property_id AS "propertyId",
            to_char(exception_date, 'YYYY-MM-DD') AS "exceptionDate",
            reason, is_unavailable AS "isUnavailable",
            to_char(start_time, 'HH24:MI') AS "startTime",
            to_char(end_time, 'HH24:MI') AS "endTime"
       FROM site_visit_availability_exceptions
      WHERE property_id = $1
      ORDER BY exception_date DESC`,
    [propertyId],
  );
  return result.rows;
}

export async function upsertAvailabilityException(
  propertyId: string,
  data: {
    exceptionDate: string;
    reason: string | null;
    isUnavailable: boolean;
    startTime: string | null;
    endTime: string | null;
  },
): Promise<AvailabilityException> {
  const result = await pool.query<AvailabilityException>(
    `INSERT INTO site_visit_availability_exceptions
       (property_id, exception_date, reason, is_unavailable, start_time, end_time)
     VALUES ($1, $2::date, $3, $4, $5::time, $6::time)
     ON CONFLICT (property_id, exception_date) DO UPDATE
       SET reason = EXCLUDED.reason,
           is_unavailable = EXCLUDED.is_unavailable,
           start_time = EXCLUDED.start_time,
           end_time = EXCLUDED.end_time,
           updated_at = NOW()
     RETURNING id, property_id AS "propertyId",
               to_char(exception_date, 'YYYY-MM-DD') AS "exceptionDate",
               reason, is_unavailable AS "isUnavailable",
               to_char(start_time, 'HH24:MI') AS "startTime",
               to_char(end_time, 'HH24:MI') AS "endTime"`,
    [
      propertyId,
      data.exceptionDate,
      data.reason ?? null,
      data.isUnavailable,
      data.startTime ?? null,
      data.endTime ?? null,
    ],
  );
  return result.rows[0]!;
}

export async function deleteAvailabilityException(
  propertyId: string,
  exceptionId: string,
): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM site_visit_availability_exceptions WHERE id = $1 AND property_id = $2`,
    [exceptionId, propertyId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function findSiteVisitsByLandlord(
  landlordUserId: string,
  options?: { status?: string; propertyId?: string; limit?: number; offset?: number }
): Promise<any[]> {
  const limit = options?.limit ?? 50;
  const offset = options?.offset ?? 0;
  const conditions: string[] = [`sv.property_id IN (
    SELECT property_id FROM property_ownerships WHERE user_id = $1 AND status = 'active'
    UNION
    SELECT property_id FROM property_assignments WHERE user_id = $1 AND status = 'active'
  )`];
  const values: unknown[] = [landlordUserId];
  let paramIndex = 2;

  if (options?.status) {
    conditions.push(`sv.status = $${paramIndex++}`);
    values.push(options.status);
  }
  if (options?.propertyId) {
    conditions.push(`sv.property_id = $${paramIndex++}`);
    values.push(options.propertyId);
  }

  values.push(limit, offset);

  const result = await pool.query(
    `SELECT
      sv.id, sv.property_id as "propertyId", sv.unit_id as "unitId", sv.user_id as "userId",
      sv.visitor_name as "visitorName", sv.visitor_email as "visitorEmail",
      sv.visitor_phone as "visitorPhone", sv.scheduled_at as "scheduledAt",
      sv.duration_minutes as "durationMinutes", sv.status,
      sv.hosted_by_user_id as "hostedByUserId",
      sv.hosted_by_organisation_id as "hostedByOrganisationId",
      sv.visitor_notes as "visitorNotes", sv.host_notes as "hostNotes", sv.outcome,
      sv.created_by as "createdBy", sv.updated_by as "updatedBy",
      sv.created_at as "createdAt", sv.updated_at as "updatedAt",
      sv.enquiry_id as "enquiryId", sv.assigned_to_user_id as "assignedToUserId"
    FROM site_visits sv
    WHERE ${conditions.join(' AND ')}
    ORDER BY sv.scheduled_at DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
    values,
  );
  return result.rows;
}

// ============================================================================
// TENANT REPOSITORY
// ============================================================================

export interface Tenant {
  id: string;
  userId: string | null;
  propertyId: string;
  unitId: string | null;
  tenancyId: string | null;
  fullName: string;
  email: string | null;
  phone: string;
  idNumber: string | null;
  idType: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  employerName: string | null;
  employerContact: string | null;
  monthlyIncome: number | null;
  previousLandlordName: string | null;
  previousLandlordContact: string | null;
  moveInDate: Date | null;
  moveOutDate: Date | null;
  status: string;
  notes: string | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function createTenant(data: {
  userId: string | null;
  propertyId: string;
  unitId: string | null;
  tenancyId: string | null;
  fullName: string;
  email: string | null;
  phone: string;
  idNumber: string | null;
  idType: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  employerName: string | null;
  employerContact: string | null;
  monthlyIncome: number | null;
  previousLandlordName: string | null;
  previousLandlordContact: string | null;
  moveInDate: Date | null;
  moveOutDate: Date | null;
  status: string;
  notes: string | null;
  createdBy: string;
}): Promise<Tenant> {
  const result = await pool.query<Tenant>(
    `INSERT INTO tenants (
      user_id, property_id, unit_id, tenancy_id, full_name, email, phone,
      id_number, id_type, emergency_contact_name, emergency_contact_phone,
      employer_name, employer_contact, monthly_income, previous_landlord_name,
      previous_landlord_contact, move_in_date, move_out_date, status, notes, created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21
    )
    RETURNING
      id, user_id as "userId", property_id as "propertyId", unit_id as "unitId",
      tenancy_id as "tenancyId", full_name as "fullName", email, phone,
      id_number as "idNumber", id_type as "idType",
      emergency_contact_name as "emergencyContactName",
      emergency_contact_phone as "emergencyContactPhone",
      employer_name as "employerName", employer_contact as "employerContact",
      monthly_income as "monthlyIncome",
      previous_landlord_name as "previousLandlordName",
      previous_landlord_contact as "previousLandlordContact",
      move_in_date as "moveInDate", move_out_date as "moveOutDate",
      status, notes, created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"`,
    [
      data.userId, data.propertyId, data.unitId, data.tenancyId,
      data.fullName, data.email, data.phone, data.idNumber, data.idType,
      data.emergencyContactName, data.emergencyContactPhone,
      data.employerName, data.employerContact, data.monthlyIncome,
      data.previousLandlordName, data.previousLandlordContact,
      data.moveInDate, data.moveOutDate, data.status, data.notes, data.createdBy,
    ],
  );
  return result.rows[0]!;
}

export async function findActiveTenantOnUnit(unitId: string): Promise<Tenant | undefined> {
  const result = await pool.query<Tenant>(
    `SELECT id, user_id as "userId", property_id as "propertyId", unit_id as "unitId",
      tenancy_id as "tenancyId", full_name as "fullName", email, phone, status
     FROM tenants WHERE unit_id = $1 AND status = 'active' LIMIT 1`,
    [unitId],
  );
  return result.rows[0];
}

export async function findActiveTenantOnUnitWithClient(
  client: PoolClient,
  unitId: string,
): Promise<Tenant | undefined> {
  const result = await client.query<Tenant>(
    `SELECT id, user_id as "userId", property_id as "propertyId", unit_id as "unitId",
      tenancy_id as "tenancyId", full_name as "fullName", email, phone, status
     FROM tenants WHERE unit_id = $1 AND status = 'active' LIMIT 1`,
    [unitId],
  );
  return result.rows[0];
}

export async function findTenantById(tenantId: string): Promise<Tenant | undefined> {
  const result = await pool.query<Tenant>(
    `SELECT
      id, user_id as "userId", property_id as "propertyId", unit_id as "unitId",
      tenancy_id as "tenancyId", full_name as "fullName", email, phone,
      id_number as "idNumber", id_type as "idType",
      emergency_contact_name as "emergencyContactName",
      emergency_contact_phone as "emergencyContactPhone",
      employer_name as "employerName", employer_contact as "employerContact",
      monthly_income as "monthlyIncome",
      previous_landlord_name as "previousLandlordName",
      previous_landlord_contact as "previousLandlordContact",
      move_in_date as "moveInDate", move_out_date as "moveOutDate",
      status, notes, created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM tenants WHERE id = $1`,
    [tenantId],
  );
  return result.rows[0];
}

export async function updateTenant(
  tenantId: string,
  data: Partial<{
    unitId: string | null;
    tenancyId: string | null;
    fullName: string;
    email: string | null;
    phone: string;
    idNumber: string | null;
    idType: string | null;
    emergencyContactName: string | null;
    emergencyContactPhone: string | null;
    employerName: string | null;
    employerContact: string | null;
    monthlyIncome: number | null;
    previousLandlordName: string | null;
    previousLandlordContact: string | null;
    moveInDate: Date | null;
    moveOutDate: Date | null;
    status: string;
    notes: string | null;
  }>,
  updatedBy: string,
): Promise<Tenant | undefined> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  const columnMap: Record<string, string> = {
    unitId: 'unit_id',
    tenancyId: 'tenancy_id',
    fullName: 'full_name',
    email: 'email',
    phone: 'phone',
    idNumber: 'id_number',
    idType: 'id_type',
    emergencyContactName: 'emergency_contact_name',
    emergencyContactPhone: 'emergency_contact_phone',
    employerName: 'employer_name',
    employerContact: 'employer_contact',
    monthlyIncome: 'monthly_income',
    previousLandlordName: 'previous_landlord_name',
    previousLandlordContact: 'previous_landlord_contact',
    moveInDate: 'move_in_date',
    moveOutDate: 'move_out_date',
    status: 'status',
    notes: 'notes',
  };

  for (const [key, column] of Object.entries(columnMap)) {
    const val = (data as Record<string, unknown>)[key];
    if (val !== undefined) {
      fields.push(`${column} = $${paramIndex++}`);
      values.push(val);
    }
  }

  if (fields.length === 0) return findTenantById(tenantId);

  fields.push(`updated_by = $${paramIndex++}`, `updated_at = NOW()`);
  values.push(updatedBy, tenantId);

  const result = await pool.query<Tenant>(
    `UPDATE tenants SET ${fields.join(', ')} WHERE id = $${paramIndex}
    RETURNING
      id, user_id as "userId", property_id as "propertyId", unit_id as "unitId",
      tenancy_id as "tenancyId", full_name as "fullName", email, phone,
      id_number as "idNumber", id_type as "idType",
      emergency_contact_name as "emergencyContactName",
      emergency_contact_phone as "emergencyContactPhone",
      employer_name as "employerName", employer_contact as "employerContact",
      monthly_income as "monthlyIncome",
      previous_landlord_name as "previousLandlordName",
      previous_landlord_contact as "previousLandlordContact",
      move_in_date as "moveInDate", move_out_date as "moveOutDate",
      status, notes, created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"`,
    values,
  );
  return result.rows[0];
}

export async function deleteTenant(tenantId: string): Promise<void> {
  await pool.query('DELETE FROM tenants WHERE id = $1', [tenantId]);
}

export async function findTenants(query: {
  propertyId?: string;
  propertyIds?: string[];
  unitId?: string;
  tenancyId?: string;
  status?: string;
  limit: number;
  offset: number;
}): Promise<Tenant[]> {
  if (query.propertyIds && query.propertyIds.length === 0) return [];

  let sql = `
    SELECT
      id, user_id as "userId", property_id as "propertyId", unit_id as "unitId",
      tenancy_id as "tenancyId", full_name as "fullName", email, phone,
      id_number as "idNumber", id_type as "idType",
      emergency_contact_name as "emergencyContactName",
      emergency_contact_phone as "emergencyContactPhone",
      employer_name as "employerName", employer_contact as "employerContact",
      monthly_income as "monthlyIncome",
      previous_landlord_name as "previousLandlordName",
      previous_landlord_contact as "previousLandlordContact",
      move_in_date as "moveInDate", move_out_date as "moveOutDate",
      status, notes, created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM tenants WHERE 1 = 1`;
  const params: unknown[] = [];
  let paramIndex = 1;

  if (query.propertyId) {
    sql += ` AND property_id = $${paramIndex++}`;
    params.push(query.propertyId);
  }
  if (query.propertyIds) {
    sql += ` AND property_id = ANY($${paramIndex++}::uuid[])`;
    params.push(query.propertyIds);
  }
  if (query.unitId) {
    sql += ` AND unit_id = $${paramIndex++}`;
    params.push(query.unitId);
  }
  if (query.tenancyId) {
    sql += ` AND tenancy_id = $${paramIndex++}`;
    params.push(query.tenancyId);
  }
  if (query.status) {
    sql += ` AND status = $${paramIndex++}`;
    params.push(query.status);
  }

  sql += ` ORDER BY created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
  params.push(query.limit, query.offset);

  const result = await pool.query<Tenant>(sql, params);
  return result.rows;
}

export async function findTenantPropertyIds(): Promise<string[]> {
  const result = await pool.query<{ propertyId: string }>(
    `SELECT DISTINCT property_id AS "propertyId" FROM tenants`,
  );
  return result.rows.map((row) => row.propertyId);
}

// ============================================================================
// GARBAGE PROVIDER REPOSITORY
// ============================================================================

export interface GarbageProvider {
  id: string;
  organisationId: string | null;
  name: string;
  contactPerson: string | null;
  contactPhone: string;
  contactEmail: string | null;
  address: string | null;
  serviceAreas: Record<string, unknown>[];
  status: string;
  rating: number | null;
  totalCollections: number;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function createGarbageProvider(data: {
  organisationId: string | null;
  name: string;
  contactPerson: string | null;
  contactPhone: string;
  contactEmail: string | null;
  address: string | null;
  serviceAreas: Record<string, unknown>[];
  status: string;
  rating: number | null;
  createdBy: string;
}): Promise<GarbageProvider> {
  const result = await pool.query<GarbageProvider>(
    `INSERT INTO garbage_providers (
      organisation_id, name, contact_person, contact_phone, contact_email,
      address, service_areas, status, rating, created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10
    )
    RETURNING
      id, organisation_id as "organisationId", name, contact_person as "contactPerson",
      contact_phone as "contactPhone", contact_email as "contactEmail", address,
      service_areas as "serviceAreas", status, rating,
      total_collections as "totalCollections",
      created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"`,
    [
      data.organisationId, data.name, data.contactPerson, data.contactPhone,
      data.contactEmail, data.address, JSON.stringify(data.serviceAreas),
      data.status, data.rating, data.createdBy,
    ],
  );
  return result.rows[0]!;
}

export async function findGarbageProviderById(providerId: string): Promise<GarbageProvider | undefined> {
  const result = await pool.query<GarbageProvider>(
    `SELECT
      id, organisation_id as "organisationId", name, contact_person as "contactPerson",
      contact_phone as "contactPhone", contact_email as "contactEmail", address,
      service_areas as "serviceAreas", status, rating,
      total_collections as "totalCollections",
      created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM garbage_providers WHERE id = $1`,
    [providerId],
  );
  return result.rows[0];
}

export async function updateGarbageProvider(
  providerId: string,
  data: Partial<{
    name: string;
    contactPerson: string | null;
    contactPhone: string;
    contactEmail: string | null;
    address: string | null;
    serviceAreas: Record<string, unknown>[];
    status: string;
    rating: number | null;
  }>,
  updatedBy: string,
): Promise<GarbageProvider | undefined> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  const columnMap: Record<string, string> = {
    name: 'name',
    contactPerson: 'contact_person',
    contactPhone: 'contact_phone',
    contactEmail: 'contact_email',
    address: 'address',
    serviceAreas: 'service_areas',
    status: 'status',
    rating: 'rating',
  };

  for (const [key, column] of Object.entries(columnMap)) {
    const val = (data as Record<string, unknown>)[key];
    if (val !== undefined) {
      if (column === 'service_areas') {
        fields.push(`${column} = $${paramIndex++}`);
        values.push(JSON.stringify(val));
      } else {
        fields.push(`${column} = $${paramIndex++}`);
        values.push(val);
      }
    }
  }

  if (fields.length === 0) return findGarbageProviderById(providerId);

  fields.push(`updated_by = $${paramIndex++}`, `updated_at = NOW()`);
  values.push(updatedBy, providerId);

  const result = await pool.query<GarbageProvider>(
    `UPDATE garbage_providers SET ${fields.join(', ')} WHERE id = $${paramIndex}
    RETURNING
      id, organisation_id as "organisationId", name, contact_person as "contactPerson",
      contact_phone as "contactPhone", contact_email as "contactEmail", address,
      service_areas as "serviceAreas", status, rating,
      total_collections as "totalCollections",
      created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"`,
    values,
  );
  return result.rows[0];
}

export async function deleteGarbageProvider(providerId: string): Promise<void> {
  await pool.query('DELETE FROM garbage_providers WHERE id = $1', [providerId]);
}

export async function findGarbageProviders(query: {
  status?: string;
  limit: number;
  offset: number;
}): Promise<GarbageProvider[]> {
  let sql = `
    SELECT
      id, organisation_id as "organisationId", name, contact_person as "contactPerson",
      contact_phone as "contactPhone", contact_email as "contactEmail", address,
      service_areas as "serviceAreas", status, rating,
      total_collections as "totalCollections",
      created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM garbage_providers WHERE 1 = 1`;
  const params: unknown[] = [];
  let paramIndex = 1;

  if (query.status) {
    sql += ` AND status = $${paramIndex++}`;
    params.push(query.status);
  }

  sql += ` ORDER BY created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
  params.push(query.limit, query.offset);

  const result = await pool.query<GarbageProvider>(sql, params);
  return result.rows;
}

// ============================================================================
// GARBAGE ASSIGNMENT REPOSITORY
// ============================================================================

export interface GarbageAssignment {
  id: string;
  propertyId: string;
  unitId: string | null;
  garbageProviderId: string;
  assignmentType: string;
  frequency: string;
  dayOfWeek: number | null;
  timeSlot: string | null;
  status: string;
  assignedBy: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function createGarbageAssignment(data: {
  propertyId: string;
  unitId: string | null;
  garbageProviderId: string;
  assignmentType: string;
  frequency: string;
  dayOfWeek: number | null;
  timeSlot: string | null;
  status: string;
  assignedBy: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  notes: string | null;
}): Promise<GarbageAssignment> {
  const result = await pool.query<GarbageAssignment>(
    `INSERT INTO garbage_provider_assignments (
      property_id, unit_id, garbage_provider_id, assignment_type, frequency,
      day_of_week, time_slot, status, assigned_by, effective_from, effective_to, notes
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
    )
    RETURNING
      id, property_id as "propertyId", unit_id as "unitId",
      garbage_provider_id as "garbageProviderId", assignment_type as "assignmentType",
      frequency, day_of_week as "dayOfWeek", time_slot as "timeSlot", status,
      assigned_by as "assignedBy", effective_from as "effectiveFrom",
      effective_to as "effectiveTo", notes, created_at as "createdAt", updated_at as "updatedAt"`,
    [
      data.propertyId, data.unitId, data.garbageProviderId, data.assignmentType,
      data.frequency, data.dayOfWeek, data.timeSlot, data.status, data.assignedBy,
      data.effectiveFrom, data.effectiveTo, data.notes,
    ],
  );
  return result.rows[0]!;
}

export async function findGarbageAssignmentById(assignmentId: string): Promise<GarbageAssignment | undefined> {
  const result = await pool.query<GarbageAssignment>(
    `SELECT
      id, property_id as "propertyId", unit_id as "unitId",
      garbage_provider_id as "garbageProviderId", assignment_type as "assignmentType",
      frequency, day_of_week as "dayOfWeek", time_slot as "timeSlot", status,
      assigned_by as "assignedBy", effective_from as "effectiveFrom",
      effective_to as "effectiveTo", notes, created_at as "createdAt", updated_at as "updatedAt"
    FROM garbage_provider_assignments WHERE id = $1`,
    [assignmentId],
  );
  return result.rows[0];
}

export async function updateGarbageAssignment(
  assignmentId: string,
  data: Partial<{
    unitId: string | null;
    garbageProviderId: string;
    assignmentType: string;
    frequency: string;
    dayOfWeek: number | null;
    timeSlot: string | null;
    status: string;
    effectiveFrom: Date;
    effectiveTo: Date | null;
    notes: string | null;
  }>,
): Promise<GarbageAssignment | undefined> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  const columnMap: Record<string, string> = {
    unitId: 'unit_id',
    garbageProviderId: 'garbage_provider_id',
    assignmentType: 'assignment_type',
    frequency: 'frequency',
    dayOfWeek: 'day_of_week',
    timeSlot: 'time_slot',
    status: 'status',
    effectiveFrom: 'effective_from',
    effectiveTo: 'effective_to',
    notes: 'notes',
  };

  for (const [key, column] of Object.entries(columnMap)) {
    const val = (data as Record<string, unknown>)[key];
    if (val !== undefined) {
      fields.push(`${column} = $${paramIndex++}`);
      values.push(val);
    }
  }

  if (fields.length === 0) return findGarbageAssignmentById(assignmentId);

  fields.push(`updated_at = NOW()`);
  values.push(assignmentId);

  const result = await pool.query<GarbageAssignment>(
    `UPDATE garbage_provider_assignments SET ${fields.join(', ')} WHERE id = $${paramIndex}
    RETURNING
      id, property_id as "propertyId", unit_id as "unitId",
      garbage_provider_id as "garbageProviderId", assignment_type as "assignmentType",
      frequency, day_of_week as "dayOfWeek", time_slot as "timeSlot", status,
      assigned_by as "assignedBy", effective_from as "effectiveFrom",
      effective_to as "effectiveTo", notes, created_at as "createdAt", updated_at as "updatedAt"`,
    values,
  );
  return result.rows[0];
}

export async function deleteGarbageAssignment(assignmentId: string): Promise<void> {
  await pool.query('DELETE FROM garbage_provider_assignments WHERE id = $1', [assignmentId]);
}

export async function findGarbageAssignments(query: {
  propertyId?: string;
  unitId?: string;
  garbageProviderId?: string;
  status?: string;
  limit: number;
  offset: number;
}): Promise<GarbageAssignment[]> {
  let sql = `
    SELECT
      id, property_id as "propertyId", unit_id as "unitId",
      garbage_provider_id as "garbageProviderId", assignment_type as "assignmentType",
      frequency, day_of_week as "dayOfWeek", time_slot as "timeSlot", status,
      assigned_by as "assignedBy", effective_from as "effectiveFrom",
      effective_to as "effectiveTo", notes, created_at as "createdAt", updated_at as "updatedAt"
    FROM garbage_provider_assignments WHERE 1 = 1`;
  const params: unknown[] = [];
  let paramIndex = 1;

  if (query.propertyId) {
    sql += ` AND property_id = $${paramIndex++}`;
    params.push(query.propertyId);
  }
  if (query.unitId) {
    sql += ` AND unit_id = $${paramIndex++}`;
    params.push(query.unitId);
  }
  if (query.garbageProviderId) {
    sql += ` AND garbage_provider_id = $${paramIndex++}`;
    params.push(query.garbageProviderId);
  }
  if (query.status) {
    sql += ` AND status = $${paramIndex++}`;
    params.push(query.status);
  }

  sql += ` ORDER BY created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
  params.push(query.limit, query.offset);

  const result = await pool.query<GarbageAssignment>(sql, params);
  return result.rows;
}

// ============================================================================
// GARBAGE COLLECTION REQUEST REPOSITORY
// ============================================================================

export interface GarbageCollectionRequest {
  id: string;
  propertyId: string;
  unitId: string | null;
  garbageProviderId: string | null;
  requestType: string;
  status: string;
  scheduledAt: Date | null;
  completedAt: Date | null;
  notes: string | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function createGarbageCollectionRequest(data: {
  propertyId: string;
  unitId: string | null;
  garbageProviderId: string | null;
  requestType: string;
  status: string;
  scheduledAt: Date | null;
  notes: string | null;
  createdBy: string;
}): Promise<GarbageCollectionRequest> {
  const result = await pool.query<GarbageCollectionRequest>(
    `INSERT INTO garbage_collection_requests (
      property_id, unit_id, garbage_provider_id, request_type, status,
      scheduled_at, notes, created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8
    )
    RETURNING
      id, property_id as "propertyId", unit_id as "unitId",
      garbage_provider_id as "garbageProviderId", request_type as "requestType",
      status, scheduled_at as "scheduledAt", completed_at as "completedAt",
      notes, created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"`,
    [
      data.propertyId, data.unitId, data.garbageProviderId, data.requestType,
      data.status, data.scheduledAt, data.notes, data.createdBy,
    ],
  );
  return result.rows[0]!;
}

export async function findGarbageCollectionRequestById(
  requestId: string,
): Promise<GarbageCollectionRequest | undefined> {
  const result = await pool.query<GarbageCollectionRequest>(
    `SELECT
      id, property_id as "propertyId", unit_id as "unitId",
      garbage_provider_id as "garbageProviderId", request_type as "requestType",
      status, scheduled_at as "scheduledAt", completed_at as "completedAt",
      notes, created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM garbage_collection_requests WHERE id = $1`,
    [requestId],
  );
  return result.rows[0];
}

export async function updateGarbageCollectionRequest(
  requestId: string,
  data: Partial<{
    garbageProviderId: string | null;
    requestType: string;
    status: string;
    scheduledAt: Date | null;
    completedAt: Date | null;
    notes: string | null;
  }>,
  updatedBy: string,
): Promise<GarbageCollectionRequest | undefined> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  const columnMap: Record<string, string> = {
    garbageProviderId: 'garbage_provider_id',
    requestType: 'request_type',
    status: 'status',
    scheduledAt: 'scheduled_at',
    completedAt: 'completed_at',
    notes: 'notes',
  };

  for (const [key, column] of Object.entries(columnMap)) {
    const val = (data as Record<string, unknown>)[key];
    if (val !== undefined) {
      fields.push(`${column} = $${paramIndex++}`);
      values.push(val);
    }
  }

  if (fields.length === 0) return findGarbageCollectionRequestById(requestId);

  fields.push(`updated_by = $${paramIndex++}`, `updated_at = NOW()`);
  values.push(updatedBy, requestId);

  const result = await pool.query<GarbageCollectionRequest>(
    `UPDATE garbage_collection_requests SET ${fields.join(', ')} WHERE id = $${paramIndex}
    RETURNING
      id, property_id as "propertyId", unit_id as "unitId",
      garbage_provider_id as "garbageProviderId", request_type as "requestType",
      status, scheduled_at as "scheduledAt", completed_at as "completedAt",
      notes, created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"`,
    values,
  );
  return result.rows[0];
}

export async function deleteGarbageCollectionRequest(requestId: string): Promise<void> {
  await pool.query('DELETE FROM garbage_collection_requests WHERE id = $1', [requestId]);
}

export async function findGarbageCollectionRequests(query: {
  propertyId?: string;
  unitId?: string;
  garbageProviderId?: string;
  status?: string;
  requestType?: string;
  fromDate?: Date;
  toDate?: Date;
  limit: number;
  offset: number;
}): Promise<GarbageCollectionRequest[]> {
  let sql = `
    SELECT
      id, property_id as "propertyId", unit_id as "unitId",
      garbage_provider_id as "garbageProviderId", request_type as "requestType",
      status, scheduled_at as "scheduledAt", completed_at as "completedAt",
      notes, created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM garbage_collection_requests WHERE 1 = 1`;
  const params: unknown[] = [];
  let paramIndex = 1;

  if (query.propertyId) {
    sql += ` AND property_id = $${paramIndex++}`;
    params.push(query.propertyId);
  }
  if (query.unitId) {
    sql += ` AND unit_id = $${paramIndex++}`;
    params.push(query.unitId);
  }
  if (query.garbageProviderId) {
    sql += ` AND garbage_provider_id = $${paramIndex++}`;
    params.push(query.garbageProviderId);
  }
  if (query.status) {
    sql += ` AND status = $${paramIndex++}`;
    params.push(query.status);
  }
  if (query.requestType) {
    sql += ` AND request_type = $${paramIndex++}`;
    params.push(query.requestType);
  }
  if (query.fromDate) {
    sql += ` AND scheduled_at >= $${paramIndex++}`;
    params.push(query.fromDate);
  }
  if (query.toDate) {
    sql += ` AND scheduled_at <= $${paramIndex++}`;
    params.push(query.toDate);
  }

  sql += ` ORDER BY created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
  params.push(query.limit, query.offset);

  const result = await pool.query<GarbageCollectionRequest>(sql, params);
  return result.rows;
}

// ============================================================================
// DASHBOARD REPOSITORY
// ============================================================================

export interface DashboardStats {
  totalProperties: number;
  totalListings: number;
  publishedListings: number;
  totalUnits: number;
  vacantUnits: number;
  occupiedUnits: number;
  activeTenancies: number;
  totalTenants: number;
  pendingSiteVisits: number;
  activeGarbageAssignments: number;
  pendingGarbageRequests: number;
}
export async function getDashboardStats(
  propertyId?: string,
  propertyIds?: string[],
): Promise<DashboardStats> {
  const propertyFilter = propertyId
    ? `AND property_id = $1`
    : propertyIds
      ? `AND property_id = ANY($1::uuid[])`
      : '';
  const idFilter = propertyId
    ? `AND id = $1`
    : propertyIds
      ? `AND id = ANY($1::uuid[])`
      : '';
  const params: unknown[] =
    propertyId ? [propertyId] : propertyIds ? [propertyIds] : [];

  const propertyResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM properties WHERE 1 = 1 ${idFilter}`,
    params,
  );
  const listingResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM property_listings WHERE 1 = 1 ${propertyFilter}`,
    params,
  );
  const publishedListingsResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM property_listings WHERE status = 'published' ${propertyFilter}`,
    params,
  );
  const unitResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM units WHERE 1 = 1 ${propertyFilter}`,
    params,
  );
  const vacantUnitsResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM units WHERE status = 'vacant' ${propertyFilter}`,
    params,
  );
  const occupiedUnitsResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM units WHERE status = 'occupied' ${propertyFilter}`,
    params,
  );
  const tenancyResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM tenancies WHERE status = 'active' ${propertyFilter}`,
    params,
  );
  const tenantResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM tenants WHERE 1 = 1 ${propertyFilter}`,
    params,
  );
  const siteVisitResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM site_visits WHERE status = 'scheduled' ${propertyFilter}`,
    params,
  );
  const garbageAssignmentResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM garbage_provider_assignments WHERE status = 'active' ${propertyFilter}`,
    params,
  );
  const garbageRequestResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM garbage_collection_requests WHERE status = 'pending' ${propertyFilter}`,
    params,
  );

  return {
    totalProperties: parseInt(propertyResult.rows[0]?.count || '0', 10),
    totalListings: parseInt(listingResult.rows[0]?.count || '0', 10),
    publishedListings: parseInt(publishedListingsResult.rows[0]?.count || '0', 10),
    totalUnits: parseInt(unitResult.rows[0]?.count || '0', 10),
    vacantUnits: parseInt(vacantUnitsResult.rows[0]?.count || '0', 10),
    occupiedUnits: parseInt(occupiedUnitsResult.rows[0]?.count || '0', 10),
    activeTenancies: parseInt(tenancyResult.rows[0]?.count || '0', 10),
    totalTenants: parseInt(tenantResult.rows[0]?.count || '0', 10),
    pendingSiteVisits: parseInt(siteVisitResult.rows[0]?.count || '0', 10),
    activeGarbageAssignments: parseInt(garbageAssignmentResult.rows[0]?.count || '0', 10),
    pendingGarbageRequests: parseInt(garbageRequestResult.rows[0]?.count || '0', 10),
  };
}

// ============================================================================
// PROPERTY REPOSITORY
// ============================================================================

export interface Property {
  id: string;
  organisationId: string | null;
  title: string;
  description: string | null;
  propertyType: string;
  status: string;
  address: string;
  city: string;
  county: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  totalUnits: number;
  amenities: Record<string, unknown> | null;
  features: Record<string, unknown> | null;
  images: Record<string, unknown> | null;
  createdBy: string;
  updatedBy: string | null;
  publishedAt: Date | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  listingIntent?: string;
  marketCategory?: string | null;
  propertyTypeKey?: string | null;
  intendedAudience?: string;
  residentialDetails?: Record<string, unknown> | null;
  commercialDetails?: Record<string, unknown> | null;
  studentDetails?: Record<string, unknown> | null;
  shortStayDetails?: Record<string, unknown> | null;
  landDetails?: Record<string, unknown> | null;
  isMixedUse?: boolean;
}

export async function createProperty(data: {
  title: string;
  description: string | null;
  propertyType: string;
  address: string;
  city: string;
  county: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  totalUnits: number;
  amenities: Record<string, unknown> | null;
  features: Record<string, unknown> | null;
  images: Record<string, unknown> | null;
  status: string;
  listingIntent?: string;
  marketCategory?: string | null;
  propertyTypeKey?: string | null;
  intendedAudience?: string;
  residentialDetails?: Record<string, unknown> | null;
  commercialDetails?: Record<string, unknown> | null;
  studentDetails?: Record<string, unknown> | null;
  shortStayDetails?: Record<string, unknown> | null;
  landDetails?: Record<string, unknown> | null;
  isMixedUse?: boolean;
  createdBy: string;
}): Promise<Property> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query<Property>(
      `INSERT INTO properties (
        title, description, property_type, status, address, city, county, country,
        latitude, longitude, total_units, amenities, features, images,
        listing_intent, market_category, property_type_key, intended_audience, residential_details, commercial_details, student_details, short_stay_details, land_details, is_mixed_use, created_by
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
        $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25
      )
      RETURNING
        id, organisation_id as "organisationId", title, description, property_type as "propertyType",
        status, address, city, county, country, latitude, longitude, total_units as "totalUnits",
        amenities, features, images, created_by as "createdBy", updated_by as "updatedBy",
        published_at as "publishedAt", archived_at as "archivedAt",
        listing_intent as "listingIntent", market_category as "marketCategory",
        property_type_key as "propertyTypeKey", intended_audience as "intendedAudience",
        residential_details as "residentialDetails", commercial_details as "commercialDetails",
        student_details as "studentDetails", short_stay_details as "shortStayDetails",
        land_details as "landDetails",
        is_mixed_use as "isMixedUse",
        created_at as "createdAt", updated_at as "updatedAt"`,
      [
        data.title, data.description, data.propertyType, data.status, data.address,
        data.city, data.county, data.country, data.latitude, data.longitude,
        data.totalUnits, data.amenities, data.features, data.images,
        data.listingIntent ?? 'rent', data.marketCategory ?? null,
        data.propertyTypeKey ?? null, data.intendedAudience ?? 'general',
        data.residentialDetails ?? null, data.commercialDetails ?? null, data.studentDetails ?? null,
        data.shortStayDetails ?? null, data.landDetails ?? null, data.isMixedUse ?? false, data.createdBy,
      ],
    );
    const property = result.rows[0]!;
    await client.query(
      `INSERT INTO property_ownerships (
        id, property_id, owner_type, user_id, ownership_share, status, created_by
      ) VALUES ($1, $2, 'individual', $3, 100.00, 'active', $3)`,
      [randomUUID(), property.id, data.createdBy],
    );
    await client.query('COMMIT');
    return property;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function findPropertyById(propertyId: string): Promise<Property | undefined> {
  const result = await pool.query<Property>(
    `SELECT
      id, organisation_id as "organisationId", title, description, property_type as "propertyType",
      status, address, city, county, country, latitude, longitude, total_units as "totalUnits",
      amenities, features, images, created_by as "createdBy", updated_by as "updatedBy",
      published_at as "publishedAt", archived_at as "archivedAt",
      listing_intent as "listingIntent", market_category as "marketCategory",
      property_type_key as "propertyTypeKey", intended_audience as "intendedAudience",
      residential_details as "residentialDetails", commercial_details as "commercialDetails",
        student_details as "studentDetails",
        short_stay_details as "shortStayDetails",
        land_details as "landDetails",
      is_mixed_use as "isMixedUse",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM properties WHERE id = $1`,
    [propertyId],
  );
  return result.rows[0];
}

export async function findProperties({
  userId,
  status,
  propertyType,
  city,
  county,
  limit = 20,
  offset = 0,
}: {
  userId: string;
  status?: string;
  propertyType?: string;
  city?: string;
  county?: string;
  limit?: number;
  offset?: number;
}): Promise<Property[]> {
  const conditions: string[] = [
    `(
      EXISTS (
        SELECT 1 FROM property_ownerships po
        WHERE po.property_id = p.id AND po.user_id = $1 AND po.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM property_assignments pa
        WHERE pa.property_id = p.id AND pa.user_id = $1 AND pa.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM units u
        JOIN unit_access_assignments uaa ON uaa.unit_id = u.id
        WHERE u.property_id = p.id AND uaa.user_id = $1 AND uaa.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM organisation_members om
        WHERE om.organisation_id = p.organisation_id
          AND om.user_id = $1 AND om.status = 'active'
      )
    )`,
  ];
  const values: unknown[] = [userId];
  let paramIndex = 2;

  if (status) {
    conditions.push(`p.status = $${paramIndex++}`);
    values.push(status);
  }
  if (propertyType) {
    conditions.push(`p.property_type = $${paramIndex++}`);
    values.push(propertyType);
  }
  if (city) {
    conditions.push(`p.city ILIKE $${paramIndex++}`);
    values.push(`%${city}%`);
  }
  if (county) {
    conditions.push(`p.county ILIKE $${paramIndex++}`);
    values.push(`%${county}%`);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  values.push(limit, offset);

  const result = await pool.query<Property>(
    `SELECT
      id, organisation_id as "organisationId", title, description, property_type as "propertyType",
      status, address, city, county, country, latitude, longitude, total_units as "totalUnits",
      amenities, features, images, created_by as "createdBy", updated_by as "updatedBy",
      published_at as "publishedAt", archived_at as "archivedAt",
      listing_intent as "listingIntent", market_category as "marketCategory",
      property_type_key as "propertyTypeKey", intended_audience as "intendedAudience",
      residential_details as "residentialDetails", commercial_details as "commercialDetails",
        student_details as "studentDetails",
        short_stay_details as "shortStayDetails",
        land_details as "landDetails",
      is_mixed_use as "isMixedUse",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM properties p ${whereClause}
    ORDER BY p.created_at DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
    values,
  );
  return result.rows;
}

export async function updateProperty(
  propertyId: string,
  data: Partial<{
    title: string;
    description: string | null;
    propertyType: string;
    address: string;
    city: string;
    county: string;
    country: string;
    latitude: number | null;
    longitude: number | null;
    totalUnits: number;
    amenities: Record<string, unknown> | null;
    features: Record<string, unknown> | null;
    images: Record<string, unknown> | null;
    status: string;
    listingIntent: string;
    marketCategory: string | null;
    propertyTypeKey: string | null;
    intendedAudience: string;
    residentialDetails: Record<string, unknown> | null;
    commercialDetails: Record<string, unknown> | null;
    studentDetails: Record<string, unknown> | null;
    shortStayDetails: Record<string, unknown> | null;
    landDetails: Record<string, unknown> | null;
    isMixedUse: boolean;
  }>,
  updatedBy: string,
): Promise<Property | undefined> {
  const fields: string[] = ['updated_by = $1', 'updated_at = NOW()'];
  const values: unknown[] = [updatedBy];
  let paramIndex = 2;

  const fieldMap: Record<string, string> = {
    title: 'title',
    description: 'description',
    propertyType: 'property_type',
    address: 'address',
    city: 'city',
    county: 'county',
    country: 'country',
    latitude: 'latitude',
    longitude: 'longitude',
    totalUnits: 'total_units',
    amenities: 'amenities',
    features: 'features',
    images: 'images',
    status: 'status',
    listingIntent: 'listing_intent',
    marketCategory: 'market_category',
    propertyTypeKey: 'property_type_key',
    intendedAudience: 'intended_audience',
    residentialDetails: 'residential_details',
    commercialDetails: 'commercial_details',
    studentDetails: 'student_details',
    shortStayDetails: 'short_stay_details',
    landDetails: 'land_details',
    isMixedUse: 'is_mixed_use',
  };

  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    const col = fieldMap[key];
    if (!col) continue;
    fields.push(`${col} = $${paramIndex++}`);
    values.push(value);
  }

  values.push(propertyId);
  const result = await pool.query<Property>(
    `UPDATE properties SET ${fields.join(', ')} WHERE id = $${paramIndex}
    RETURNING
      id, organisation_id as "organisationId", title, description, property_type as "propertyType",
      status, address, city, county, country, latitude, longitude, total_units as "totalUnits",
      amenities, features, images, created_by as "createdBy", updated_by as "updatedBy",
      published_at as "publishedAt", archived_at as "archivedAt",
      listing_intent as "listingIntent", market_category as "marketCategory",
      property_type_key as "propertyTypeKey", intended_audience as "intendedAudience",
      residential_details as "residentialDetails", commercial_details as "commercialDetails",
        student_details as "studentDetails",
        short_stay_details as "shortStayDetails",
        land_details as "landDetails",
      is_mixed_use as "isMixedUse",
      created_at as "createdAt", updated_at as "updatedAt"`,
    values,
  );
  return result.rows[0];
}

export async function deleteProperty(propertyId: string): Promise<void> {
  await pool.query('DELETE FROM properties WHERE id = $1', [propertyId]);
}

// ============================================================================
// UNIT REPOSITORY
// ============================================================================

export interface Unit {
  id: string;
  propertyId: string;
  unitNumber: string;
  building: string | null;
  floor: number | null;
  unitType: string;
  bedrooms: number | null;
  bathrooms: number | null;
  areaSqm: number | null;
  rentAmount: number | null;
  depositAmount: number;
  amenities: Record<string, unknown> | null;
  description: string | null;
  status: string;
  hasSeparateMeter: boolean;
  meterNumber: string | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function createUnit(data: {
  propertyId: string;
  unitNumber: string;
  building: string | null;
  floor: number | null;
  unitType: string;
  bedrooms: number | null;
  bathrooms: number | null;
  areaSqm: number | null;
  rentAmount: number | null;
  depositAmount: number;
  amenities: Record<string, unknown> | null;
  description: string | null;
  status: string;
  hasSeparateMeter: boolean;
  meterNumber: string | null;
  createdBy: string;
}): Promise<Unit> {
  const result = await pool.query<Unit>(
    `INSERT INTO units (
      property_id, unit_number, building, floor_number, unit_type, bedrooms, bathrooms,
      area_sqm, rent_amount, deposit_amount, amenities, description, status,
      has_separate_meter, meter_number, created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16
    )
    RETURNING
      id, property_id as "propertyId", unit_number as "unitNumber", building, floor_number as "floor",
      unit_type as "unitType", bedrooms, bathrooms, area_sqm as "areaSqm",
      rent_amount as "rentAmount", deposit_amount as "depositAmount", amenities, description,
      status, has_separate_meter as "hasSeparateMeter", meter_number as "meterNumber",
      created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"`,
    [
      data.propertyId, data.unitNumber, data.building, data.floor, data.unitType,
      data.bedrooms, data.bathrooms, data.areaSqm, data.rentAmount, data.depositAmount,
      data.amenities, data.description, data.status, data.hasSeparateMeter,
      data.meterNumber, data.createdBy,
    ],
  );
  return result.rows[0]!;
}

export async function findUnitById(unitId: string): Promise<Unit | undefined> {
  const result = await pool.query<Unit>(
    `SELECT
      id, property_id as "propertyId", unit_number as "unitNumber", building, floor_number as "floor",
      unit_type as "unitType", bedrooms, bathrooms, area_sqm as "areaSqm",
      rent_amount as "rentAmount", deposit_amount as "depositAmount", amenities, description,
      status, has_separate_meter as "hasSeparateMeter", meter_number as "meterNumber",
      created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM units WHERE id = $1`,
    [unitId],
  );
  return result.rows[0];
}

export async function findUnits({
  propertyId,
  status,
  unitType,
  limit = 20,
  offset = 0,
}: {
  propertyId?: string;
  status?: string;
  unitType?: string;
  limit?: number;
  offset?: number;
}): Promise<Unit[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (propertyId) {
    conditions.push(`property_id = $${paramIndex++}`);
    values.push(propertyId);
  }
  if (status) {
    conditions.push(`status = $${paramIndex++}`);
    values.push(status);
  }
  if (unitType) {
    conditions.push(`unit_type = $${paramIndex++}`);
    values.push(unitType);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(limit, offset);

  const result = await pool.query<Unit>(
    `SELECT
      id, property_id as "propertyId", unit_number as "unitNumber", building, floor_number as "floor",
      unit_type as "unitType", bedrooms, bathrooms, area_sqm as "areaSqm",
      rent_amount as "rentAmount", deposit_amount as "depositAmount", amenities, description,
      status, has_separate_meter as "hasSeparateMeter", meter_number as "meterNumber",
      created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM units ${whereClause}
    ORDER BY unit_number
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
    values,
  );
  return result.rows;
}

export async function updateUnit(
  unitId: string,
  data: Partial<{
    unitNumber: string;
    building: string | null;
    floor: number | null;
    unitType: string;
    bedrooms: number | null;
    bathrooms: number | null;
    areaSqm: number | null;
    rentAmount: number | null;
    depositAmount: number;
    amenities: Record<string, unknown> | null;
    description: string | null;
    status: string;
    hasSeparateMeter: boolean;
    meterNumber: string | null;
  }>,
  updatedBy: string,
): Promise<Unit | undefined> {
  const fields: string[] = ['updated_by = $1', 'updated_at = NOW()'];
  const values: unknown[] = [updatedBy];
  let paramIndex = 2;

  const fieldMap: Record<string, string> = {
    unitNumber: 'unit_number', building: 'building', floor: 'floor_number',
    unitType: 'unit_type', bedrooms: 'bedrooms', bathrooms: 'bathrooms',
    areaSqm: 'area_sqm', rentAmount: 'rent_amount', depositAmount: 'deposit_amount',
    amenities: 'amenities', description: 'description', status: 'status',
    hasSeparateMeter: 'has_separate_meter', meterNumber: 'meter_number',
  };

  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue;
    const col = fieldMap[key];
    if (!col) continue;
    fields.push(`${col} = $${paramIndex++}`);
    values.push(value);
  }

  values.push(unitId);
  const result = await pool.query<Unit>(
    `UPDATE units SET ${fields.join(', ')} WHERE id = $${paramIndex}
    RETURNING
      id, property_id as "propertyId", unit_number as "unitNumber", building, floor_number as "floor",
      unit_type as "unitType", bedrooms, bathrooms, area_sqm as "areaSqm",
      rent_amount as "rentAmount", deposit_amount as "depositAmount", amenities, description,
      status, has_separate_meter as "hasSeparateMeter", meter_number as "meterNumber",
      created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"`,
    values,
  );
  return result.rows[0];
}

export async function deleteUnit(unitId: string): Promise<void> {
  await pool.query('DELETE FROM units WHERE id = $1', [unitId]);
}

// ============================================================================
// STUDENT ACCOMMODATION ROOM + BED REPOSITORY (Task 15.4)
// ============================================================================

export interface StudentRoom {
  id: string;
  propertyId: string;
  unitId: string | null;
  inventoryUnitId: string | null;
  roomNumber: string | null;
  block: string | null;
  floor: number | null;
  occupancyType: string;
  maxOccupancy: number;
  totalBeds: number;
  availableBeds: number;
  occupiedBeds: number;
  reservedBeds: number;
  pricePerRoom: number | null;
  pricePerBed: number | null;
  priceUnit: string;
  priceFrequency: string;
  currency: string;
  status: string;
  characteristics: Record<string, unknown> | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface StudentBed {
  id: string;
  roomId: string;
  propertyId: string;
  inventoryUnitId: string | null;
  label: string | null;
  bedType: string | null;
  status: string;
  price: number | null;
  priceUnit: string | null;
  occupantRef: string | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const STUDENT_ROOM_COLUMNS = `
  id, property_id as "propertyId", unit_id as "unitId", inventory_unit_id as "inventoryUnitId",
  room_number as "roomNumber",
  block, floor_number as "floor", occupancy_type as "occupancyType",
  max_occupancy as "maxOccupancy", total_beds as "totalBeds",
  available_beds as "availableBeds", occupied_beds as "occupiedBeds", reserved_beds as "reservedBeds",
  price_per_room as "pricePerRoom", price_per_bed as "pricePerBed",
  price_unit as "priceUnit", price_frequency as "priceFrequency", currency, status,
  characteristics, created_by as "createdBy", updated_by as "updatedBy",
  created_at as "createdAt", updated_at as "updatedAt"`;

const STUDENT_BED_COLUMNS = `
  id, room_id as "roomId", property_id as "propertyId", inventory_unit_id as "inventoryUnitId",
  label, bed_type as "bedType",
  status, price, price_unit as "priceUnit", occupant_ref as "occupantRef",
  created_by as "createdBy", updated_by as "updatedBy",
  created_at as "createdAt", updated_at as "updatedAt"`;

export async function createStudentRoom(data: {
  propertyId: string;
  unitId: string | null;
  inventoryUnitId: string | null;
  roomNumber: string | null;
  block: string | null;
  floorNumber: number | null;
  occupancyType: string;
  maxOccupancy: number;
  totalBeds: number;
  availableBeds: number;
  occupiedBeds: number;
  reservedBeds: number;
  pricePerRoom: number | null;
  pricePerBed: number | null;
  priceUnit: string;
  priceFrequency: string;
  currency: string;
  status: string;
  characteristics: Record<string, unknown> | null;
  createdBy: string;
}): Promise<StudentRoom> {
  const result = await pool.query<StudentRoom>(
    `INSERT INTO student_rooms (
      property_id, unit_id, inventory_unit_id, room_number, block, floor_number, occupancy_type,
      max_occupancy, total_beds, available_beds, occupied_beds, reserved_beds,
      price_per_room, price_per_bed, price_unit, price_frequency, currency, status, characteristics, created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20
    )
    RETURNING ${STUDENT_ROOM_COLUMNS}`,
    [
      data.propertyId, data.unitId, data.inventoryUnitId, data.roomNumber, data.block, data.floorNumber, data.occupancyType,
      data.maxOccupancy, data.totalBeds, data.availableBeds, data.occupiedBeds, data.reservedBeds,
      data.pricePerRoom, data.pricePerBed, data.priceUnit, data.priceFrequency, data.currency,
      data.status, data.characteristics, data.createdBy,
    ],
  );
  return result.rows[0]!;
}

export async function findStudentRoomById(roomId: string): Promise<StudentRoom | undefined> {
  const result = await pool.query<StudentRoom>(
    `SELECT ${STUDENT_ROOM_COLUMNS} FROM student_rooms WHERE id = $1`,
    [roomId],
  );
  return result.rows[0];
}

export async function findStudentRooms(query: {
  propertyId?: string;
  limit?: number;
  offset?: number;
}): Promise<StudentRoom[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let i = 1;
  if (query.propertyId) {
    conditions.push(`property_id = $${i++}`);
    values.push(query.propertyId);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(query.limit ?? 50, query.offset ?? 0);
  const result = await pool.query<StudentRoom>(
    `SELECT ${STUDENT_ROOM_COLUMNS} FROM student_rooms ${where}
     ORDER BY created_at ASC
     LIMIT $${i++} OFFSET $${i++}`,
    values,
  );
  return result.rows;
}

export async function updateStudentRoom(
  roomId: string,
  data: Partial<{
    unitId: string | null;
    inventoryUnitId: string | null;
    roomNumber: string | null;
    block: string | null;
    floorNumber: number | null;
    occupancyType: string;
    maxOccupancy: number;
    totalBeds: number;
    availableBeds: number;
    occupiedBeds: number;
    reservedBeds: number;
    pricePerRoom: number | null;
    pricePerBed: number | null;
    priceUnit: string;
    priceFrequency: string;
    currency: string;
    status: string;
    characteristics: Record<string, unknown> | null;
  }>,
  updatedBy: string,
): Promise<StudentRoom | undefined> {
  const fields: string[] = ['updated_by = $1', 'updated_at = NOW()'];
  const values: unknown[] = [updatedBy];
  let i = 2;
  const fieldMap: Record<string, string> = {
    unitId: 'unit_id', inventoryUnitId: 'inventory_unit_id', roomNumber: 'room_number', block: 'block', floorNumber: 'floor_number',
    occupancyType: 'occupancy_type', maxOccupancy: 'max_occupancy', totalBeds: 'total_beds',
    availableBeds: 'available_beds', occupiedBeds: 'occupied_beds', reservedBeds: 'reserved_beds',
    pricePerRoom: 'price_per_room', pricePerBed: 'price_per_bed', priceUnit: 'price_unit',
    priceFrequency: 'price_frequency', currency: 'currency', status: 'status',
    characteristics: 'characteristics',
  };
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    const col = fieldMap[key];
    if (!col) continue;
    fields.push(`${col} = $${i++}`);
    values.push(value);
  }
  values.push(roomId);
  const result = await pool.query<StudentRoom>(
    `UPDATE student_rooms SET ${fields.join(', ')} WHERE id = $${i}
     RETURNING ${STUDENT_ROOM_COLUMNS}`,
    values,
  );
  return result.rows[0];
}

export async function deleteStudentRoom(roomId: string): Promise<void> {
  await pool.query('DELETE FROM student_rooms WHERE id = $1', [roomId]);
}

export async function createStudentBed(data: {
  roomId: string;
  propertyId: string;
  inventoryUnitId: string | null;
  label: string | null;
  bedType: string | null;
  status: string;
  price: number | null;
  priceUnit: string | null;
  occupantRef: string | null;
  createdBy: string;
}): Promise<StudentBed> {
  const result = await pool.query<StudentBed>(
    `INSERT INTO student_beds (
      room_id, property_id, inventory_unit_id, label, bed_type, status, price, price_unit, occupant_ref, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING ${STUDENT_BED_COLUMNS}`,
    [
      data.roomId, data.propertyId, data.inventoryUnitId, data.label, data.bedType, data.status,
      data.price, data.priceUnit, data.occupantRef, data.createdBy,
    ],
  );
  return result.rows[0]!;
}

export async function findStudentBedById(bedId: string): Promise<StudentBed | undefined> {
  const result = await pool.query<StudentBed>(
    `SELECT ${STUDENT_BED_COLUMNS} FROM student_beds WHERE id = $1`,
    [bedId],
  );
  return result.rows[0];
}

export async function findStudentBeds(query: {
  roomId?: string;
  propertyId?: string;
  status?: string;
  limit?: number;
  offset?: number;
}): Promise<StudentBed[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let i = 1;
  if (query.roomId) {
    conditions.push(`room_id = $${i++}`);
    values.push(query.roomId);
  }
  if (query.propertyId) {
    conditions.push(`property_id = $${i++}`);
    values.push(query.propertyId);
  }
  if (query.status) {
    conditions.push(`status = $${i++}`);
    values.push(query.status);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(query.limit ?? 100, query.offset ?? 0);
  const result = await pool.query<StudentBed>(
    `SELECT ${STUDENT_BED_COLUMNS} FROM student_beds ${where}
     ORDER BY created_at ASC
     LIMIT $${i++} OFFSET $${i++}`,
    values,
  );
  return result.rows;
}

export async function updateStudentBed(
  bedId: string,
  data: Partial<{
    label: string | null;
    inventoryUnitId: string | null;
    bedType: string | null;
    status: string;
    price: number | null;
    priceUnit: string | null;
    occupantRef: string | null;
  }>,
  updatedBy: string,
): Promise<StudentBed | undefined> {
  const fields: string[] = ['updated_by = $1', 'updated_at = NOW()'];
  const values: unknown[] = [updatedBy];
  let i = 2;
  const fieldMap: Record<string, string> = {
    label: 'label', inventoryUnitId: 'inventory_unit_id', bedType: 'bed_type', status: 'status', price: 'price',
    priceUnit: 'price_unit', occupantRef: 'occupant_ref',
  };
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    const col = fieldMap[key];
    if (!col) continue;
    fields.push(`${col} = $${i++}`);
    values.push(value);
  }
  values.push(bedId);
  const result = await pool.query<StudentBed>(
    `UPDATE student_beds SET ${fields.join(', ')} WHERE id = $${i}
     RETURNING ${STUDENT_BED_COLUMNS}`,
    values,
  );
  return result.rows[0];
}

export async function deleteStudentBed(bedId: string): Promise<void> {
  await pool.query('DELETE FROM student_beds WHERE id = $1', [bedId]);
}

// Aggregate available/occupied/reserved bed counts for a property's rooms.
export async function getStudentInventorySummary(propertyId: string): Promise<{
  roomCount: number;
  totalBeds: number;
  availableBeds: number;
  occupiedBeds: number;
  reservedBeds: number;
}> {
  const result = await pool.query(
    `SELECT
       count(*)::int AS "roomCount",
       COALESCE(sum(total_beds), 0)::int AS "totalBeds",
       COALESCE(sum(available_beds), 0)::int AS "availableBeds",
       COALESCE(sum(occupied_beds), 0)::int AS "occupiedBeds",
       COALESCE(sum(reserved_beds), 0)::int AS "reservedBeds"
     FROM student_rooms WHERE property_id = $1`,
    [propertyId],
  );
  return result.rows[0] as {
    roomCount: number;
    totalBeds: number;
    availableBeds: number;
    occupiedBeds: number;
    reservedBeds: number;
  };
}

// ============================================================================
// SHORT-STAY ADVERTISED AVAILABILITY REPOSITORY (Task 15.5)
// Marketing availability only — a row never represents a confirmed booking.
// ============================================================================

export interface ShortStayAvailability {
  id: string;
  propertyId: string;
  unitId: string | null;
  startDate: string;
  endDate: string;
  status: string;
  note: string | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const SHORT_STAY_AVAILABILITY_COLUMNS = `
  id, property_id as "propertyId", unit_id as "unitId",
  to_char(start_date, 'YYYY-MM-DD') as "startDate",
  to_char(end_date, 'YYYY-MM-DD') as "endDate",
  status, note, created_by as "createdBy", updated_by as "updatedBy",
  created_at as "createdAt", updated_at as "updatedAt"`;

export async function createShortStayAvailability(data: {
  propertyId: string;
  unitId: string | null;
  startDate: string;
  endDate: string;
  status: string;
  note: string | null;
  createdBy: string;
}): Promise<ShortStayAvailability> {
  const result = await pool.query<ShortStayAvailability>(
    `INSERT INTO short_stay_availability (
      property_id, unit_id, start_date, end_date, status, note, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING ${SHORT_STAY_AVAILABILITY_COLUMNS}`,
    [data.propertyId, data.unitId, data.startDate, data.endDate, data.status, data.note, data.createdBy],
  );
  return result.rows[0]!;
}

export async function findShortStayAvailabilityById(id: string): Promise<ShortStayAvailability | undefined> {
  const result = await pool.query<ShortStayAvailability>(
    `SELECT ${SHORT_STAY_AVAILABILITY_COLUMNS} FROM short_stay_availability WHERE id = $1`,
    [id],
  );
  return result.rows[0];
}

export async function findShortStayAvailability(query: {
  propertyId?: string;
  status?: string;
  limit?: number;
  offset?: number;
}): Promise<ShortStayAvailability[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let i = 1;
  if (query.propertyId) {
    conditions.push(`property_id = $${i++}`);
    values.push(query.propertyId);
  }
  if (query.status) {
    conditions.push(`status = $${i++}`);
    values.push(query.status);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(query.limit ?? 50, query.offset ?? 0);
  const result = await pool.query<ShortStayAvailability>(
    `SELECT ${SHORT_STAY_AVAILABILITY_COLUMNS} FROM short_stay_availability ${where}
     ORDER BY start_date ASC
     LIMIT $${i++} OFFSET $${i++}`,
    values,
  );
  return result.rows;
}

export async function updateShortStayAvailability(
  id: string,
  data: Partial<{
    unitId: string | null;
    startDate: string;
    endDate: string;
    status: string;
    note: string | null;
  }>,
  updatedBy: string,
): Promise<ShortStayAvailability | undefined> {
  const fields: string[] = ['updated_by = $1', 'updated_at = NOW()'];
  const values: unknown[] = [updatedBy];
  let i = 2;
  const fieldMap: Record<string, string> = {
    unitId: 'unit_id',
    startDate: 'start_date',
    endDate: 'end_date',
    status: 'status',
    note: 'note',
  };
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    const col = fieldMap[key];
    if (!col) continue;
    fields.push(`${col} = $${i++}`);
    values.push(value);
  }
  values.push(id);
  const result = await pool.query<ShortStayAvailability>(
    `UPDATE short_stay_availability SET ${fields.join(', ')} WHERE id = $${i}
     RETURNING ${SHORT_STAY_AVAILABILITY_COLUMNS}`,
    values,
  );
  return result.rows[0];
}

export async function deleteShortStayAvailability(id: string): Promise<void> {
  await pool.query('DELETE FROM short_stay_availability WHERE id = $1', [id]);
}

// ============================================================================
// PROPERTY DOCUMENT REPOSITORY
// ============================================================================

export interface PropertyDocument {
  id: string;
  propertyId: string;
  unitId: string | null;
  category: string;
  title: string;
  description: string | null;
  fileName: string;
  filePath: string;
  fileSizeBytes: number | null;
  mimeType: string | null;
  visibility: string;
  uploadedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export async function createPropertyDocument(data: {
  propertyId: string;
  unitId: string | null;
  category: string;
  title: string;
  description: string | null;
  fileName: string;
  filePath: string;
  fileSizeBytes: number | null;
  mimeType: string | null;
  visibility: string;
  uploadedBy: string;
}): Promise<PropertyDocument> {
  const result = await pool.query<PropertyDocument>(
    `INSERT INTO property_documents (
      property_id, unit_id, category, title, description, file_name, file_path,
      file_size_bytes, mime_type, visibility, uploaded_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
    )
    RETURNING
      id, property_id as "propertyId", unit_id as "unitId", category, title, description,
      file_name as "fileName", file_path as "filePath", file_size_bytes as "fileSizeBytes",
      mime_type as "mimeType", visibility, uploaded_by as "uploadedBy",
      created_at as "createdAt", updated_at as "updatedAt"`,
    [
      data.propertyId, data.unitId, data.category, data.title, data.description,
      data.fileName, data.filePath, data.fileSizeBytes, data.mimeType, data.visibility,
      data.uploadedBy,
    ],
  );
  return result.rows[0]!;
}

export async function findPropertyDocuments({
  propertyId,
  unitId,
  limit = 20,
  offset = 0,
}: {
  propertyId?: string;
  unitId?: string;
  limit?: number;
  offset?: number;
}): Promise<PropertyDocument[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (propertyId) {
    conditions.push(`property_id = $${paramIndex++}`);
    values.push(propertyId);
  }
  if (unitId) {
    conditions.push(`unit_id = $${paramIndex++}`);
    values.push(unitId);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(limit, offset);

  const result = await pool.query<PropertyDocument>(
    `SELECT
      id, property_id as "propertyId", unit_id as "unitId", category, title, description,
      file_name as "fileName", file_path as "filePath", file_size_bytes as "fileSizeBytes",
      mime_type as "mimeType", visibility, uploaded_by as "uploadedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM property_documents ${whereClause}
    ORDER BY created_at DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
    values,
  );
  return result.rows;
}

// ============================================================================
// ENQUIRY REPOSITORY
// ============================================================================

export interface Enquiry {
  id: string;
  propertyId: string;
  unitId: string | null;
  listingId: string | null;
  prospectiveRenterId: string | null;
  prospectiveRenterName: string;
  prospectiveRenterEmail: string | null;
  prospectiveRenterPhone: string;
  enquirySource: string;
  message: string | null;
  status: string;
  assignedToUserId: string | null;
  assignedToOrganisationId: string | null;
  followUpDate: Date | null;
  internalNotes: string | null;
  lastContactAt: Date | null;
  convertedToTenantId: string | null;
  convertedToTenancyId: string | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function createEnquiry(data: {
  propertyId: string;
  unitId: string | null;
  listingId: string | null;
  prospectiveRenterId: string | null;
  prospectiveRenterName: string;
  prospectiveRenterEmail: string | null;
  prospectiveRenterPhone: string;
  enquirySource: string;
  message: string | null;
  assignedToUserId: string | null;
  followUpDate: Date | null;
  internalNotes: string | null;
  createdBy: string;
}): Promise<Enquiry> {
  const result = await pool.query<Enquiry>(
    `INSERT INTO property_enquiries (
      property_id, unit_id, listing_id, prospective_renter_id, prospective_renter_name,
      prospective_renter_email, prospective_renter_phone, enquiry_source, message, status,
      assigned_to_user_id, follow_up_date, internal_notes, created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, 'new', $10, $11, $12, $13
    )
    RETURNING
      id, property_id as "propertyId", unit_id as "unitId", listing_id as "listingId",
      prospective_renter_id as "prospectiveRenterId", prospective_renter_name as "prospectiveRenterName",
      prospective_renter_email as "prospectiveRenterEmail", prospective_renter_phone as "prospectiveRenterPhone",
      enquiry_source as "enquirySource", message, status,
      assigned_to_user_id as "assignedToUserId", assigned_to_organisation_id as "assignedToOrganisationId",
      follow_up_date as "followUpDate", internal_notes as "internalNotes",
      last_contact_at as "lastContactAt", converted_to_tenant_id as "convertedToTenantId",
      converted_to_tenancy_id as "convertedToTenancyId", created_by as "createdBy",
      updated_by as "updatedBy", created_at as "createdAt", updated_at as "updatedAt"`,
    [
      data.propertyId, data.unitId, data.listingId, data.prospectiveRenterId,
      data.prospectiveRenterName, data.prospectiveRenterEmail, data.prospectiveRenterPhone,
      data.enquirySource, data.message, data.assignedToUserId, data.followUpDate,
      data.internalNotes, data.createdBy,
    ],
  );
  return result.rows[0]!;
}

export async function findEnquiryById(enquiryId: string): Promise<Enquiry | undefined> {
  const result = await pool.query<Enquiry>(
    `SELECT
      id, property_id as "propertyId", unit_id as "unitId", listing_id as "listingId",
      prospective_renter_id as "prospectiveRenterId", prospective_renter_name as "prospectiveRenterName",
      prospective_renter_email as "prospectiveRenterEmail", prospective_renter_phone as "prospectiveRenterPhone",
      enquiry_source as "enquirySource", message, status,
      assigned_to_user_id as "assignedToUserId", assigned_to_organisation_id as "assignedToOrganisationId",
      follow_up_date as "followUpDate", internal_notes as "internalNotes",
      last_contact_at as "lastContactAt", converted_to_tenant_id as "convertedToTenantId",
      converted_to_tenancy_id as "convertedToTenancyId", created_by as "createdBy",
      updated_by as "updatedBy", created_at as "createdAt", updated_at as "updatedAt"
    FROM property_enquiries WHERE id = $1`,
    [enquiryId],
  );
  return result.rows[0];
}

export async function findEnquiryByIdWithClient(
  client: PoolClient,
  enquiryId: string,
): Promise<Enquiry | undefined> {
  const result = await client.query<Enquiry>(
    `SELECT
      id, property_id as "propertyId", unit_id as "unitId", listing_id as "listingId",
      prospective_renter_id as "prospectiveRenterId", prospective_renter_name as "prospectiveRenterName",
      prospective_renter_email as "prospectiveRenterEmail", prospective_renter_phone as "prospectiveRenterPhone",
      enquiry_source as "enquirySource", message, status,
      assigned_to_user_id as "assignedToUserId", assigned_to_organisation_id as "assignedToOrganisationId",
      follow_up_date as "followUpDate", internal_notes as "internalNotes",
      last_contact_at as "lastContactAt", converted_to_tenant_id as "convertedToTenantId",
      converted_to_tenancy_id as "convertedToTenancyId", created_by as "createdBy",
      updated_by as "updatedBy", created_at as "createdAt", updated_at as "updatedAt"
    FROM property_enquiries WHERE id = $1 FOR UPDATE`,
    [enquiryId],
  );
  return result.rows[0];
}

export async function findEnquiries({
  propertyId,
  propertyIds,
  unitId,
  listingId,
  status,
  source,
  assignedToUserId,
  limit = 20,
  offset = 0,
}: {
  propertyId?: string;
  propertyIds?: string[];
  unitId?: string;
  listingId?: string;
  status?: string;
  source?: string;
  assignedToUserId?: string;
  limit?: number;
  offset?: number;
}): Promise<Enquiry[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (propertyIds) {
    if (propertyIds.length === 0) return [];
    conditions.push(`property_id = ANY($${paramIndex++}::uuid[])`);
    values.push(propertyIds);
  }
  if (propertyId) {
    conditions.push(`property_id = $${paramIndex++}`);
    values.push(propertyId);
  }
  if (unitId) {
    conditions.push(`unit_id = $${paramIndex++}`);
    values.push(unitId);
  }
  if (listingId) {
    conditions.push(`listing_id = $${paramIndex++}`);
    values.push(listingId);
  }
  if (status) {
    conditions.push(`status = $${paramIndex++}`);
    values.push(status);
  }
  if (source) {
    conditions.push(`enquiry_source = $${paramIndex++}`);
    values.push(source);
  }
  if (assignedToUserId) {
    conditions.push(`assigned_to_user_id = $${paramIndex++}`);
    values.push(assignedToUserId);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(limit, offset);

  const result = await pool.query<Enquiry>(
    `SELECT
      id, property_id as "propertyId", unit_id as "unitId", listing_id as "listingId",
      prospective_renter_id as "prospectiveRenterId", prospective_renter_name as "prospectiveRenterName",
      prospective_renter_email as "prospectiveRenterEmail", prospective_renter_phone as "prospectiveRenterPhone",
      enquiry_source as "enquirySource", message, status,
      assigned_to_user_id as "assignedToUserId", assigned_to_organisation_id as "assignedToOrganisationId",
      follow_up_date as "followUpDate", internal_notes as "internalNotes",
      last_contact_at as "lastContactAt", converted_to_tenant_id as "convertedToTenantId",
      converted_to_tenancy_id as "convertedToTenancyId", created_by as "createdBy",
      updated_by as "updatedBy", created_at as "createdAt", updated_at as "updatedAt"
    FROM property_enquiries ${whereClause}
    ORDER BY created_at DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
    values,
  );
  return result.rows;
}

export async function updateEnquiry(
  enquiryId: string,
  data: Partial<{
    unitId: string | null;
    listingId: string | null;
    prospectiveRenterName: string;
    prospectiveRenterEmail: string | null;
    prospectiveRenterPhone: string;
    enquirySource: string;
    message: string | null;
    status: string;
    assignedToUserId: string | null;
    followUpDate: Date | null;
    internalNotes: string | null;
  }>,
  updatedBy: string,
): Promise<Enquiry | undefined> {
  const fields: string[] = ['updated_by = $1', 'updated_at = NOW()'];
  const values: unknown[] = [updatedBy];
  let paramIndex = 2;

  const fieldMap: Record<string, string> = {
    unitId: 'unit_id', listingId: 'listing_id', prospectiveRenterName: 'prospective_renter_name',
    prospectiveRenterEmail: 'prospective_renter_email', prospectiveRenterPhone: 'prospective_renter_phone',
    enquirySource: 'enquiry_source', message: 'message', status: 'status',
    assignedToUserId: 'assigned_to_user_id', followUpDate: 'follow_up_date',
    internalNotes: 'internal_notes',
  };

  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue;
    const col = fieldMap[key];
    if (!col) continue;
    fields.push(`${col} = $${paramIndex++}`);
    values.push(value);
  }

  values.push(enquiryId);
  const result = await pool.query<Enquiry>(
    `UPDATE property_enquiries SET ${fields.join(', ')} WHERE id = $${paramIndex}
    RETURNING
      id, property_id as "propertyId", unit_id as "unitId", listing_id as "listingId",
      prospective_renter_id as "prospectiveRenterId", prospective_renter_name as "prospectiveRenterName",
      prospective_renter_email as "prospectiveRenterEmail", prospective_renter_phone as "prospectiveRenterPhone",
      enquiry_source as "enquirySource", message, status,
      assigned_to_user_id as "assignedToUserId", assigned_to_organisation_id as "assignedToOrganisationId",
      follow_up_date as "followUpDate", internal_notes as "internalNotes",
      last_contact_at as "lastContactAt", converted_to_tenant_id as "convertedToTenantId",
      converted_to_tenancy_id as "convertedToTenancyId", created_by as "createdBy",
      updated_by as "updatedBy", created_at as "createdAt", updated_at as "updatedAt"`,
    values,
  );
  return result.rows[0];
}

export async function updateEnquiryWithClient(
  client: PoolClient,
  enquiryId: string,
  data: Partial<{
    unitId: string | null;
    listingId: string | null;
    prospectiveRenterName: string;
    prospectiveRenterEmail: string | null;
    prospectiveRenterPhone: string;
    enquirySource: string;
    message: string | null;
    status: string;
    assignedToUserId: string | null;
    followUpDate: Date | null;
    internalNotes: string | null;
  }>,
  updatedBy: string,
): Promise<Enquiry | undefined> {
  const fields: string[] = ['updated_by = $1', 'updated_at = NOW()'];
  const values: unknown[] = [updatedBy];
  let paramIndex = 2;

  const fieldMap: Record<string, string> = {
    unitId: 'unit_id', listingId: 'listing_id', prospectiveRenterName: 'prospective_renter_name',
    prospectiveRenterEmail: 'prospective_renter_email', prospectiveRenterPhone: 'prospective_renter_phone',
    enquirySource: 'enquiry_source', message: 'message', status: 'status',
    assignedToUserId: 'assigned_to_user_id', followUpDate: 'follow_up_date',
    internalNotes: 'internal_notes',
  };

  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    const col = fieldMap[key];
    if (!col) continue;
    fields.push(`${col} = $${paramIndex++}`);
    values.push(value);
  }

  values.push(enquiryId);
  const result = await client.query<Enquiry>(
    `UPDATE property_enquiries SET ${fields.join(', ')} WHERE id = $${paramIndex}
    RETURNING
      id, property_id as "propertyId", unit_id as "unitId", listing_id as "listingId",
      prospective_renter_id as "prospectiveRenterId", prospective_renter_name as "prospectiveRenterName",
      prospective_renter_email as "prospectiveRenterEmail", prospective_renter_phone as "prospectiveRenterPhone",
      enquiry_source as "enquirySource", message, status,
      assigned_to_user_id as "assignedToUserId", assigned_to_organisation_id as "assignedToOrganisationId",
      follow_up_date as "followUpDate", internal_notes as "internalNotes",
      last_contact_at as "lastContactAt", converted_to_tenant_id as "convertedToTenantId",
      converted_to_tenancy_id as "convertedToTenancyId", created_by as "createdBy",
      updated_by as "updatedBy", created_at as "createdAt", updated_at as "updatedAt"`,
    values,
  );
  return result.rows[0];
}

export async function createEnquiryNote(data: {
  enquiryId: string;
  userId: string;
  note: string;
  isInternal: boolean;
}): Promise<void> {
  await pool.query(
    `INSERT INTO enquiry_notes (enquiry_id, user_id, note, is_internal)
     VALUES ($1, $2, $3, $4)`,
    [data.enquiryId, data.userId, data.note, data.isInternal],
  );
}

export async function findEnquiryNotes(enquiryId: string): Promise<any[]> {
  const result = await pool.query(
    `SELECT id, enquiry_id as "enquiryId", user_id as "userId", note, is_internal as "isInternal", created_at as "createdAt"
     FROM enquiry_notes WHERE enquiry_id = $1 ORDER BY created_at ASC`,
    [enquiryId],
  );
  return result.rows;
}

// ============================================================================
// CONVERSATION REPOSITORY
// ============================================================================

export interface Conversation {
  id: string;
  type: string;
  subject: string | null;
  propertyId: string | null;
  unitId: string | null;
  enquiryId: string | null;
  rentalProposalId: string | null;
  tenancyId: string | null;
  siteVisitId: string | null;
  createdBy: string;
  status: string;
  lastMessageAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function createConversation(data: {
  type: string;
  subject: string | null;
  propertyId: string | null;
  unitId: string | null;
  enquiryId: string | null;
  participantUserIds: string[];
  createdBy: string;
}): Promise<Conversation> {
  const result = await pool.query<Conversation>(
    `INSERT INTO conversations (type, subject, property_id, unit_id, enquiry_id, created_by)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING
       id, type, subject, property_id as "propertyId", unit_id as "unitId",
       enquiry_id as "enquiryId", rental_proposal_id as "rentalProposalId",
       tenancy_id as "tenancyId", site_visit_id as "siteVisitId", created_by as "createdBy",
       status, last_message_at as "lastMessageAt", created_at as "createdAt", updated_at as "updatedAt"`,
    [data.type, data.subject, data.propertyId, data.unitId, data.enquiryId, data.createdBy],
  );
  const conversation = result.rows[0]!;

  // Add participants (creator + others)
  const allParticipants = new Set([data.createdBy, ...data.participantUserIds]);
  for (const userId of allParticipants) {
    await pool.query(
      `INSERT INTO conversation_participants (conversation_id, user_id, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (conversation_id, user_id) DO NOTHING`,
      [conversation.id, userId, userId === data.createdBy ? 'owner' : 'participant'],
    );
  }

  return conversation;
}

export async function findConversations({
  type,
  propertyId,
  enquiryId,
  limit = 20,
  offset = 0,
}: {
  type?: string;
  propertyId?: string;
  enquiryId?: string;
  limit?: number;
  offset?: number;
}): Promise<Conversation[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (type) {
    conditions.push(`type = $${paramIndex++}`);
    values.push(type);
  }
  if (propertyId) {
    conditions.push(`property_id = $${paramIndex++}`);
    values.push(propertyId);
  }
  if (enquiryId) {
    conditions.push(`enquiry_id = $${paramIndex++}`);
    values.push(enquiryId);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(limit, offset);

  const result = await pool.query<Conversation>(
    `SELECT
      id, type, subject, property_id as "propertyId", unit_id as "unitId",
      enquiry_id as "enquiryId", rental_proposal_id as "rentalProposalId",
      tenancy_id as "tenancyId", site_visit_id as "siteVisitId", created_by as "createdBy",
      status, last_message_at as "lastMessageAt", created_at as "createdAt", updated_at as "updatedAt"
    FROM conversations ${whereClause}
    ORDER BY COALESCE(last_message_at, created_at) DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
    values,
  );
  return result.rows;
}

export async function findConversationById(conversationId: string): Promise<Conversation | undefined> {
  const result = await pool.query<Conversation>(
    `SELECT
      id, type, subject, property_id as "propertyId", unit_id as "unitId",
      enquiry_id as "enquiryId", rental_proposal_id as "rentalProposalId",
      tenancy_id as "tenancyId", site_visit_id as "siteVisitId", created_by as "createdBy",
      status, last_message_at as "lastMessageAt", created_at as "createdAt", updated_at as "updatedAt"
    FROM conversations WHERE id = $1`,
    [conversationId],
  );
  return result.rows[0];
}

export async function getConversationParticipants(conversationId: string): Promise<any[]> {
  const result = await pool.query(
    `SELECT cp.id, cp.conversation_id as "conversationId", cp.user_id as "userId",
            cp.role, cp.joined_at as "joinedAt", cp.left_at as "leftAt",
            cp.is_muted as "isMuted", cp.last_read_at as "lastReadAt",
            u.email, u.name, u.first_name as "firstName", u.last_name as "lastName"
     FROM conversation_participants cp
     JOIN users u ON u.id = cp.user_id
     WHERE cp.conversation_id = $1 AND cp.left_at IS NULL
     ORDER BY cp.joined_at ASC`,
    [conversationId],
  );
  return result.rows;
}

// ============================================================================
// MESSAGE REPOSITORY
// ============================================================================

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  type: string;
  content: string;
  status: string;
  replyToId: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export async function createMessage(data: {
  conversationId: string;
  senderId: string;
  type: string;
  content: string;
  replyToId: string | null;
}): Promise<Message> {
  const result = await pool.query<Message>(
    `INSERT INTO messages (conversation_id, sender_id, type, content, reply_to_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING
       id, conversation_id as "conversationId", sender_id as "senderId", type, content,
       status, reply_to_id as "replyToId", created_at as "createdAt",
       updated_at as "updatedAt", deleted_at as "deletedAt"`,
    [data.conversationId, data.senderId, data.type, data.content, data.replyToId],
  );
  return result.rows[0]!;
}

export async function findMessages({
  conversationId,
  limit = 50,
  offset = 0,
}: {
  conversationId: string;
  limit?: number;
  offset?: number;
}): Promise<Message[]> {
  const result = await pool.query<Message>(
    `SELECT
      id, conversation_id as "conversationId", sender_id as "senderId", type, content,
      status, reply_to_id as "replyToId", created_at as "createdAt",
      updated_at as "updatedAt", deleted_at as "deletedAt"
    FROM messages
    WHERE conversation_id = $1 AND deleted_at IS NULL
    ORDER BY created_at ASC
    LIMIT $2 OFFSET $3`,
    [conversationId, limit, offset],
  );
  return result.rows;
}

export async function markMessageAsRead(messageId: string, userId: string): Promise<void> {
  await pool.query(
    `INSERT INTO message_read_states (message_id, user_id)
     VALUES ($1, $2)
     ON CONFLICT (message_id, user_id) DO UPDATE SET read_at = NOW()`,
    [messageId, userId],
  );
}

export async function getUnreadMessageCount(conversationId: string, userId: string): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM messages m
     WHERE m.conversation_id = $1 AND m.deleted_at IS NULL
     AND NOT EXISTS (
       SELECT 1 FROM message_read_states mrs
       WHERE mrs.message_id = m.id AND mrs.user_id = $2
     )`,
    [conversationId, userId],
  );
  return parseInt(result.rows[0]?.count || '0', 10);
}

// ============================================================================
// RENTAL PROPOSAL REPOSITORY
// ============================================================================

export interface RentalProposal {
  id: string;
  enquiryId: string | null;
  conversationId: string | null;
  rentalApplicationId: string | null;
  propertyId: string;
  unitId: string | null;
  prospectiveRenterId: string;
  landlordUserId: string;
  type: string;
  status: string;
  proposedRentAmount: number;
  proposedDepositAmount: number;
  proposedStartDate: Date;
  proposedEndDate: Date | null;
  proposedRentDueDay: number;
  specialConditions: string | null;
  notes: string | null;
  expiresAt: Date;
  acceptedAt: Date | null;
  declinedAt: Date | null;
  withdrawnAt: Date | null;
  confirmedAt: Date | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function createRentalProposal(data: {
  enquiryId: string | null;
  rentalApplicationId: string | null;
  propertyId: string;
  unitId: string | null;
  prospectiveRenterId: string;
  landlordUserId: string;
  type: string;
  proposedRentAmount: number;
  proposedDepositAmount: number;
  proposedStartDate: Date;
  proposedEndDate: Date | null;
  proposedRentDueDay: number;
  specialConditions: string | null;
  notes: string | null;
  expiresAt: Date;
  createdBy: string;
}): Promise<RentalProposal> {
  const result = await pool.query<RentalProposal>(
    `INSERT INTO rental_proposals (
      enquiry_id, rental_application_id, property_id, unit_id, prospective_renter_id, landlord_user_id,
      type, status, proposed_rent_amount, proposed_deposit_amount, proposed_start_date,
      proposed_end_date, proposed_rent_due_day, special_conditions, notes, expires_at, created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, 'draft', $8, $9, $10, $11, $12, $13, $14, $15, $16
    )
    RETURNING
      id, enquiry_id as "enquiryId", conversation_id as "conversationId",
      rental_application_id as "rentalApplicationId",
      property_id as "propertyId", unit_id as "unitId",
      prospective_renter_id as "prospectiveRenterId", landlord_user_id as "landlordUserId",
      type, status, proposed_rent_amount as "proposedRentAmount",
      proposed_deposit_amount as "proposedDepositAmount",
      proposed_start_date as "proposedStartDate", proposed_end_date as "proposedEndDate",
      proposed_rent_due_day as "proposedRentDueDay", special_conditions as "specialConditions",
      notes, expires_at as "expiresAt", accepted_at as "acceptedAt",
      declined_at as "declinedAt", withdrawn_at as "withdrawnAt",
      confirmed_at as "confirmedAt", created_by as "createdBy",
      updated_by as "updatedBy", created_at as "createdAt", updated_at as "updatedAt"`,
    [
      data.enquiryId, data.rentalApplicationId, data.propertyId, data.unitId, data.prospectiveRenterId,
      data.landlordUserId, data.type, data.proposedRentAmount, data.proposedDepositAmount,
      data.proposedStartDate, data.proposedEndDate, data.proposedRentDueDay,
      data.specialConditions, data.notes, data.expiresAt, data.createdBy,
    ],
  );
  return result.rows[0]!;
}

export async function findRentalProposalById(proposalId: string): Promise<RentalProposal | undefined> {
  const result = await pool.query<RentalProposal>(
    `SELECT
      id, enquiry_id as "enquiryId", conversation_id as "conversationId",
      rental_application_id as "rentalApplicationId",
      property_id as "propertyId", unit_id as "unitId",
      prospective_renter_id as "prospectiveRenterId", landlord_user_id as "landlordUserId",
      type, status, proposed_rent_amount as "proposedRentAmount",
      proposed_deposit_amount as "proposedDepositAmount",
      proposed_start_date as "proposedStartDate", proposed_end_date as "proposedEndDate",
      proposed_rent_due_day as "proposedRentDueDay", special_conditions as "specialConditions",
      notes, expires_at as "expiresAt", accepted_at as "acceptedAt",
      declined_at as "declinedAt", withdrawn_at as "withdrawnAt",
      confirmed_at as "confirmedAt", created_by as "createdBy",
      updated_by as "updatedBy", created_at as "createdAt", updated_at as "updatedAt"
    FROM rental_proposals WHERE id = $1`,
    [proposalId],
  );
  return result.rows[0];
}

export async function findRentalProposals({
  propertyId,
  propertyIds,
  unitId,
  prospectiveRenterId,
  status,
  type,
  limit = 20,
  offset = 0,
}: {
  propertyId?: string;
  propertyIds?: string[];
  unitId?: string;
  prospectiveRenterId?: string;
  status?: string;
  type?: string;
  limit?: number;
  offset?: number;
}): Promise<RentalProposal[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (propertyIds) {
    if (propertyIds.length === 0) return [];
    conditions.push(`property_id = ANY($${paramIndex++}::uuid[])`);
    values.push(propertyIds);
  }
  if (propertyId) {
    conditions.push(`property_id = $${paramIndex++}`);
    values.push(propertyId);
  }
  if (unitId) {
    conditions.push(`unit_id = $${paramIndex++}`);
    values.push(unitId);
  }
  if (prospectiveRenterId) {
    conditions.push(`prospective_renter_id = $${paramIndex++}`);
    values.push(prospectiveRenterId);
  }
  if (status) {
    conditions.push(`status = $${paramIndex++}`);
    values.push(status);
  }
  if (type) {
    conditions.push(`type = $${paramIndex++}`);
    values.push(type);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(limit, offset);

  const result = await pool.query<RentalProposal>(
    `SELECT
      id, enquiry_id as "enquiryId", conversation_id as "conversationId",
      rental_application_id as "rentalApplicationId",
      property_id as "propertyId", unit_id as "unitId",
      prospective_renter_id as "prospectiveRenterId", landlord_user_id as "landlordUserId",
      type, status, proposed_rent_amount as "proposedRentAmount",
      proposed_deposit_amount as "proposedDepositAmount",
      proposed_start_date as "proposedStartDate", proposed_end_date as "proposedEndDate",
      proposed_rent_due_day as "proposedRentDueDay", special_conditions as "specialConditions",
      notes, expires_at as "expiresAt", accepted_at as "acceptedAt",
      declined_at as "declinedAt", withdrawn_at as "withdrawnAt",
      confirmed_at as "confirmedAt", created_by as "createdBy",
      updated_by as "updatedBy", created_at as "createdAt", updated_at as "updatedAt"
    FROM rental_proposals ${whereClause}
    ORDER BY created_at DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
    values,
  );
  return result.rows;
}

export async function updateRentalProposal(
  proposalId: string,
  data: Partial<{
    proposedRentAmount: number;
    proposedDepositAmount: number;
    proposedStartDate: Date;
    proposedEndDate: Date | null;
    proposedRentDueDay: number;
    specialConditions: string | null;
    notes: string | null;
    expiresAt: Date;
  }>,
  updatedBy: string,
): Promise<RentalProposal | undefined> {
  const fields: string[] = ['updated_by = $1', 'updated_at = NOW()'];
  const values: unknown[] = [updatedBy];
  let paramIndex = 2;

  const fieldMap: Record<string, string> = {
    proposedRentAmount: 'proposed_rent_amount', proposedDepositAmount: 'proposed_deposit_amount',
    proposedStartDate: 'proposed_start_date', proposedEndDate: 'proposed_end_date',
    proposedRentDueDay: 'proposed_rent_due_day', specialConditions: 'special_conditions',
    notes: 'notes', expiresAt: 'expires_at',
  };

  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue;
    const col = fieldMap[key];
    if (!col) continue;
    fields.push(`${col} = $${paramIndex++}`);
    values.push(value);
  }

  values.push(proposalId);
  const result = await pool.query<RentalProposal>(
    `UPDATE rental_proposals SET ${fields.join(', ')} WHERE id = $${paramIndex}
    RETURNING
      id, enquiry_id as "enquiryId", conversation_id as "conversationId",
      rental_application_id as "rentalApplicationId",
      property_id as "propertyId", unit_id as "unitId",
      prospective_renter_id as "prospectiveRenterId", landlord_user_id as "landlordUserId",
      type, status, proposed_rent_amount as "proposedRentAmount",
      proposed_deposit_amount as "proposedDepositAmount",
      proposed_start_date as "proposedStartDate", proposed_end_date as "proposedEndDate",
      proposed_rent_due_day as "proposedRentDueDay", special_conditions as "specialConditions",
      notes, expires_at as "expiresAt", accepted_at as "acceptedAt",
      declined_at as "declinedAt", withdrawn_at as "withdrawnAt",
      confirmed_at as "confirmedAt", created_by as "createdBy",
      updated_by as "updatedBy", created_at as "createdAt", updated_at as "updatedAt"`,
    values,
  );
  return result.rows[0];
}

/**
 * Resolve the authorized participants for a rental proposal: the landlord /
 * property managers (owners + assigned staff) and the prospective renter.
 * Used to target transactional outbox notifications for proposal events.
 */
async function resolveProposalRecipients(
  client: PoolClient | typeof pool,
  proposal: { propertyId: string | null; prospectiveRenterId: string | null; landlordUserId: string | null },
): Promise<string[]> {
  const recipients = new Set<string>();
  if (proposal.landlordUserId) recipients.add(proposal.landlordUserId);
  if (proposal.prospectiveRenterId) recipients.add(proposal.prospectiveRenterId);
  if (proposal.propertyId) {
    const managers = await client.query<{ user_id: string }>(
      `SELECT po.user_id AS user_id
         FROM property_ownerships po
        WHERE po.property_id = $1 AND po.status = 'active' AND po.user_id IS NOT NULL
          AND (po.effective_to IS NULL OR po.effective_to > NOW())
       UNION
       SELECT pa.user_id AS user_id
         FROM property_assignments pa
        WHERE pa.property_id = $1 AND pa.status = 'active' AND pa.user_id IS NOT NULL
          AND pa.assignment_type IN ('property_manager','letting_agent')
          AND (pa.effective_to IS NULL OR pa.effective_to > NOW())`,
      [proposal.propertyId],
    );
    managers.rows.forEach((r) => recipients.add(r.user_id));
  }
  return [...recipients];
}

export async function setRentalProposalStatus(
  proposalId: string,
  status: string,
  changedBy: string,
  changeReason: string | null,
  timestampField: 'accepted_at' | 'declined_at' | 'withdrawn_at' | 'confirmed_at' | null = null,
  notification?: { eventType: string; idempotencyKey: string },
): Promise<RentalProposal | undefined> {
  return transaction(async (client) => {
    // Capture the previous status BEFORE updating so the history row records
    // the true transition (previous_status -> new_status). Reading it after the
    // UPDATE would return the new status, defeating the purpose of the audit trail.
    const before = await client.query<{ status: string }>(
      `SELECT status FROM rental_proposals WHERE id = $1 FOR UPDATE`,
      [proposalId],
    );

    const fields: string[] = ['status = $1', 'updated_by = $2', 'updated_at = NOW()'];
    const values: unknown[] = [status, changedBy];
    let paramIndex = 3;

    if (timestampField) {
      fields.push(`${timestampField} = $${paramIndex++}`);
      values.push(new Date());
    }

    values.push(proposalId);
    const result = await client.query<RentalProposal>(
      `UPDATE rental_proposals SET ${fields.join(', ')} WHERE id = $${paramIndex}
      RETURNING
        id, enquiry_id as "enquiryId", conversation_id as "conversationId",
        rental_application_id as "rentalApplicationId",
        property_id as "propertyId", unit_id as "unitId",
        prospective_renter_id as "prospectiveRenterId", landlord_user_id as "landlordUserId",
        type, status, proposed_rent_amount as "proposedRentAmount",
        proposed_deposit_amount as "proposedDepositAmount",
        proposed_start_date as "proposedStartDate", proposed_end_date as "proposedEndDate",
        proposed_rent_due_day as "proposedRentDueDay", special_conditions as "specialConditions",
        notes, expires_at as "expiresAt", accepted_at as "acceptedAt",
        declined_at as "declinedAt", withdrawn_at as "withdrawnAt",
        confirmed_at as "confirmedAt", created_by as "createdBy",
        updated_by as "updatedBy", created_at as "createdAt", updated_at as "updatedAt"`,
      values,
    );

    const updated = result.rows[0];
    if (updated) {
      // Critical proposal lifecycle events are persisted atomically with the
      // status change. A failing outbox insert rolls the status change back.
      if (notification) {
        const recipients = await resolveProposalRecipients(client, updated);
        if (recipients.length > 0) {
          await enqueueOutboxEventTransactional(client, {
            idempotencyKey: notification.idempotencyKey,
            eventType: notification.eventType,
            category: 'operational',
            priority: 'normal',
            recipientUserIds: recipients,
            organisationId: null,
            resourceType: 'rental_proposal',
            resourceId: proposalId,
            payload: { proposalId, status },
            channels: ['in_app', 'email'],
            classification: classifyEventType(notification.eventType),
          });
        }
      }
    }

    return updated;
  });
}

/**
 * Lazily expire proposals whose `expires_at` has passed while still pending a
 * seeker response. Uses a single set-based UPDATE so it is safe to call on
 * every proposal list/detail read (no dedicated worker required). Returns the
 * number of proposals expired by this call.
 */
export async function expireOverdueProposals(): Promise<number> {
  // Atomic expiry: the status transition and its outbox event share one
  // transaction. A crash between them cannot leave an expired proposal
  // without its notification.
  //
  // Concurrency / repeated sweeps: the UPDATE only matches proposals still in
  // an actionable status (sent/under_review/changes_requested). Two concurrent
  // sweeps race on the same rows; in READ COMMITTED the loser re-evaluates the
  // predicate after the winner commits and matches nothing, so exactly one
  // sweep transitions each proposal and emits its event. The outbox insert is
  // additionally idempotent on `proposal.expired:<id>`, so even a redelivered
  // job cannot create a duplicate logical expiry event.
  return transaction(async (client) => {
    const result = await client.query<{ id: string; property_id: string | null; rental_application_id: string | null; prospective_renter_id: string | null; landlord_user_id: string | null }>(
      `UPDATE rental_proposals
          SET status = 'expired', updated_at = NOW()
        WHERE status IN ('sent', 'under_review', 'changes_requested')
          AND expires_at IS NOT NULL
          AND expires_at < NOW()
        RETURNING id, property_id, rental_application_id, prospective_renter_id, landlord_user_id`,
    );

    for (const row of result.rows) {
      const recipients = await resolveProposalRecipients(client, {
        propertyId: row.property_id,
        prospectiveRenterId: row.prospective_renter_id,
        landlordUserId: row.landlord_user_id,
      });
      if (recipients.length === 0) continue;
      await enqueueOutboxEventTransactional(client, {
        idempotencyKey: `proposal.expired:${row.id}`,
        eventType: 'proposal.expired',
        category: 'operational',
        priority: 'normal',
        recipientUserIds: recipients,
        organisationId: null,
        resourceType: 'rental_proposal',
        resourceId: row.id,
        payload: { proposalId: row.id },
        channels: ['in_app', 'email'],
        classification: classifyEventType('proposal.expired'),
      });
    }

    return result.rowCount ?? 0;
  });
}

export async function createRentalProposalVersion(data: {
  proposalId: string;
  versionNumber: number;
  proposedRentAmount: number;
  proposedDepositAmount: number;
  proposedStartDate: Date;
  proposedEndDate: Date | null;
  proposedRentDueDay: number;
  specialConditions: string | null;
  notes: string | null;
  createdBy: string;
}): Promise<void> {
  await pool.query(
    `INSERT INTO rental_proposal_versions (
      proposal_id, version_number, proposed_rent_amount, proposed_deposit_amount,
      proposed_start_date, proposed_end_date, proposed_rent_due_day,
      special_conditions, notes, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      data.proposalId, data.versionNumber, data.proposedRentAmount, data.proposedDepositAmount,
      data.proposedStartDate, data.proposedEndDate, data.proposedRentDueDay,
      data.specialConditions, data.notes, data.createdBy,
    ],
  );
}

// ============================================================================
// FINANCIAL REPOSITORY
// ============================================================================

export interface Invoice {
  id: string;
  invoiceNumber: string;
  propertyId: string;
  unitId: string | null;
  tenantId: string | null;
  tenancyId: string | null;
  status: string;
  currency: string;
  billingPeriodStart: Date;
  billingPeriodEnd: Date;
  dueDate: Date;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  amountPaid: number;
  amountOutstanding: number;
  notes: string | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function createInvoice(data: {
  invoiceNumber: string;
  propertyId: string;
  unitId: string | null;
  tenantId: string | null;
  tenancyId: string | null;
  currency?: string;
  billingPeriodStart: Date;
  billingPeriodEnd: Date;
  dueDate: Date;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  notes: string | null;
  createdBy: string;
}): Promise<Invoice> {
  const result = await pool.query<Invoice>(
    `INSERT INTO invoices (
      invoice_number, property_id, unit_id, tenant_id, tenancy_id, status,
      currency, billing_period_start, billing_period_end, due_date,
      subtotal, tax_amount, total_amount, amount_paid, amount_outstanding, notes, created_by
    ) VALUES (
      $1, $2, $3, $4, $5, 'draft', $6, $7, $8, $9, $10, $11, $12, 0, $12, $13, $14
    )
    RETURNING
      id, invoice_number as "invoiceNumber", property_id as "propertyId",
      unit_id as "unitId", tenant_id as "tenantId", tenancy_id as "tenancyId",
      status, currency, billing_period_start as "billingPeriodStart",
      billing_period_end as "billingPeriodEnd", due_date as "dueDate",
      subtotal, tax_amount as "taxAmount", total_amount as "totalAmount",
      amount_paid as "amountPaid", amount_outstanding as "amountOutstanding",
      notes, created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"`,
    [
      data.invoiceNumber, data.propertyId, data.unitId, data.tenantId, data.tenancyId,
      data.currency ?? 'KES', data.billingPeriodStart, data.billingPeriodEnd, data.dueDate,
      data.subtotal, data.taxAmount, data.totalAmount, data.notes, data.createdBy,
    ],
  );
  return result.rows[0]!;
}

export async function findInvoiceById(invoiceId: string): Promise<Invoice | undefined> {
  const result = await pool.query<Invoice>(
    `SELECT
      id, invoice_number as "invoiceNumber", property_id as "propertyId",
      unit_id as "unitId", tenant_id as "tenantId", tenancy_id as "tenancyId",
      status, currency, billing_period_start as "billingPeriodStart",
      billing_period_end as "billingPeriodEnd", due_date as "dueDate",
      subtotal, tax_amount as "taxAmount", total_amount as "totalAmount",
      amount_paid as "amountPaid", amount_outstanding as "amountOutstanding",
      notes, created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM invoices WHERE id = $1`,
    [invoiceId],
  );
  return result.rows[0];
}

export async function findInvoices({
  propertyId,
  propertyIds,
  unitId,
  tenantId,
  tenancyId,
  status,
  fromDate,
  toDate,
  limit = 20,
  offset = 0,
}: {
  propertyId?: string;
  propertyIds?: string[];
  unitId?: string;
  tenantId?: string;
  tenancyId?: string;
  status?: string;
  fromDate?: Date;
  toDate?: Date;
  limit?: number;
  offset?: number;
}): Promise<Invoice[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (propertyIds) {
    if (propertyIds.length === 0) return [];
    conditions.push(`property_id = ANY($${paramIndex++}::uuid[])`);
    values.push(propertyIds);
  }
  if (propertyId) {
    conditions.push(`property_id = $${paramIndex++}`);
    values.push(propertyId);
  }
  if (unitId) {
    conditions.push(`unit_id = $${paramIndex++}`);
    values.push(unitId);
  }
  if (tenantId) {
    conditions.push(`tenant_id = $${paramIndex++}`);
    values.push(tenantId);
  }
  if (tenancyId) {
    conditions.push(`tenancy_id = $${paramIndex++}`);
    values.push(tenancyId);
  }
  if (status) {
    conditions.push(`status = $${paramIndex++}`);
    values.push(status);
  }
  if (fromDate) {
    conditions.push(`due_date >= $${paramIndex++}`);
    values.push(fromDate);
  }
  if (toDate) {
    conditions.push(`due_date <= $${paramIndex++}`);
    values.push(toDate);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(limit, offset);

  const result = await pool.query<Invoice>(
    `SELECT
      id, invoice_number as "invoiceNumber", property_id as "propertyId",
      unit_id as "unitId", tenant_id as "tenantId", tenancy_id as "tenancyId",
      status, currency, billing_period_start as "billingPeriodStart",
      billing_period_end as "billingPeriodEnd", due_date as "dueDate",
      subtotal, tax_amount as "taxAmount", total_amount as "totalAmount",
      amount_paid as "amountPaid", amount_outstanding as "amountOutstanding",
      notes, created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM invoices ${whereClause}
    ORDER BY created_at DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
    values,
  );
  return result.rows;
}

export async function updateInvoiceStatus(
  invoiceId: string,
  status: string,
  amountPaid: number,
  amountOutstanding: number,
  updatedBy: string,
): Promise<Invoice | undefined> {
  const result = await pool.query<Invoice>(
    `UPDATE invoices SET status = $1, amount_paid = $2, amount_outstanding = $3,
     updated_by = $4, updated_at = NOW() WHERE id = $5
    RETURNING
      id, invoice_number as "invoiceNumber", property_id as "propertyId",
      unit_id as "unitId", tenant_id as "tenantId", tenancy_id as "tenancyId",
      status, currency, billing_period_start as "billingPeriodStart",
      billing_period_end as "billingPeriodEnd", due_date as "dueDate",
      subtotal, tax_amount as "taxAmount", total_amount as "totalAmount",
      amount_paid as "amountPaid", amount_outstanding as "amountOutstanding",
      notes, created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"`,
    [status, amountPaid, amountOutstanding, updatedBy, invoiceId],
  );
  return result.rows[0];
}

export interface PaymentTransaction {
  id: string;
  transactionReference: string;
  invoiceId: string | null;
  tenantId: string | null;
  propertyId: string;
  amount: number;
  currency: string;
  provider: string;
  providerTransactionId: string | null;
  status: string;
  paymentDate: Date;
  callbackPayload: Record<string, unknown> | null;
  callbackReceivedAt: Date | null;
  processedBy: string | null;
  failureReason: string | null;
  notes: string | null;
  idempotencyKey: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export async function createPaymentTransaction(data: {
  transactionReference: string;
  invoiceId: string | null;
  tenantId: string | null;
  propertyId: string;
  amount: number;
  currency: string;
  provider: string;
  providerTransactionId: string | null;
  status: string;
  paymentDate: Date | null;
  callbackPayload: Record<string, unknown> | null;
  idempotencyKey: string | null;
  createdBy: string;
}): Promise<PaymentTransaction> {
  const result = await pool.query<PaymentTransaction>(
    `INSERT INTO payment_transactions (
      transaction_reference, invoice_id, tenant_id, property_id, amount, currency,
      provider, provider_transaction_id, status, payment_date, callback_payload,
      idempotency_key, created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13
    )
    RETURNING
      id, transaction_reference as "transactionReference", invoice_id as "invoiceId",
      tenant_id as "tenantId", property_id as "propertyId", amount, currency, provider,
      provider_transaction_id as "providerTransactionId", status,
      payment_date as "paymentDate", callback_payload as "callbackPayload",
      callback_received_at as "callbackReceivedAt", processed_by as "processedBy",
      failure_reason as "failureReason", notes, idempotency_key as "idempotencyKey",
      created_by as "createdBy", created_at as "createdAt", updated_at as "updatedAt"`,
    [
      data.transactionReference, data.invoiceId, data.tenantId, data.propertyId,
      data.amount, data.currency, data.provider, data.providerTransactionId,
      data.status, data.paymentDate, data.callbackPayload, data.idempotencyKey,
      data.createdBy,
    ],
  );
  return result.rows[0]!;
}

export async function recordManualPayment(data: {
  invoiceId: string;
  propertyId: string;
  tenantId: string | null;
  tenancyId: string | null;
  unitId: string | null;
  amount: number;
  currency: string;
  provider: string;
  transactionReference: string;
  paymentDate: Date;
  idempotencyKey: string | null;
  notes: string | null;
  createdBy: string;
}): Promise<PaymentTransaction> {
  return transaction(async (client) => {
    if (!Number.isFinite(data.amount) || data.amount <= 0) {
      throw new HttpError('Payment amount must be positive', 422);
    }
    if (Math.abs(data.amount * 100 - Math.round(data.amount * 100)) > 1e-8) {
      throw new HttpError('Payment amount must use at most two decimal places', 422);
    }

    if (data.idempotencyKey) {
      const existing = await client.query<PaymentTransaction>(
        `SELECT id, transaction_reference as "transactionReference",
                invoice_id as "invoiceId", tenant_id as "tenantId",
                property_id as "propertyId", amount, currency, provider,
                provider_transaction_id as "providerTransactionId", status,
                payment_date as "paymentDate", callback_payload as "callbackPayload",
                idempotency_key as "idempotencyKey", created_by as "createdBy",
                created_at as "createdAt", updated_at as "updatedAt"
           FROM payment_transactions
          WHERE idempotency_key = $1
          LIMIT 1`,
        [data.idempotencyKey],
      );
      if (existing.rows[0]) {
        const row = existing.rows[0];
        if (
          row.invoiceId !== data.invoiceId ||
          row.propertyId !== data.propertyId ||
          Number(row.amount) !== data.amount
        ) {
          throw new ConflictError('Idempotency key was already used for a different payment');
        }
        return row;
      }
    }

    const invoice = await client.query<{
      id: string;
      propertyId: string;
      tenantId: string | null;
      tenancyId: string | null;
      unitId: string | null;
      currency: string;
      status: string;
      amountOutstanding: number;
      amountPaid: number;
    }>(
      `SELECT id, property_id as "propertyId", tenant_id as "tenantId",
              tenancy_id as "tenancyId", unit_id as "unitId", currency, status,
              amount_outstanding as "amountOutstanding", amount_paid as "amountPaid"
         FROM invoices
        WHERE id = $1
        FOR UPDATE`,
      [data.invoiceId],
    );
    const inv = invoice.rows[0];
    if (!inv) throw new HttpError('Invoice not found', 404);
    if (inv.propertyId !== data.propertyId) {
      throw new HttpError('Payment invoice does not belong to this property', 403);
    }
    const effectiveTenantId = data.tenantId ?? inv.tenantId;
    if (inv.tenantId && effectiveTenantId !== inv.tenantId) {
      throw new HttpError('Payment tenant does not match the invoice tenant', 422);
    }
    if (inv.status === 'cancelled' || inv.status === 'void' || inv.status === 'refunded') {
      throw new ConflictError(`Invoice is ${inv.status} and cannot be paid`);
    }
    if (inv.currency !== data.currency) {
      throw new HttpError('Payment currency does not match the invoice', 422);
    }
    const outstanding = Number(inv.amountOutstanding);
    if (!Number.isFinite(outstanding) || outstanding <= 0) {
      throw new ConflictError('Invoice has no outstanding balance');
    }
    if (data.amount > outstanding) {
      throw new HttpError(
        `Payment amount ${data.amount} exceeds outstanding balance ${outstanding}`,
        422,
      );
    }

    const payment = await client.query<PaymentTransaction>(
      `INSERT INTO payment_transactions (
        transaction_reference, invoice_id, tenant_id, property_id, amount, currency,
        provider, provider_transaction_id, status, payment_date, callback_payload,
        idempotency_key, notes, created_by
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, NULL, 'completed', $8, NULL,
        $9, $10, $11
      )
      ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL
      DO NOTHING
      RETURNING
        id, transaction_reference as "transactionReference",
        invoice_id as "invoiceId", tenant_id as "tenantId",
        property_id as "propertyId", amount, currency, provider,
        provider_transaction_id as "providerTransactionId", status,
        payment_date as "paymentDate", callback_payload as "callbackPayload",
        idempotency_key as "idempotencyKey", created_by as "createdBy",
        created_at as "createdAt", updated_at as "updatedAt"`,
      [
        data.transactionReference, data.invoiceId, data.tenantId ?? inv.tenantId,
        data.propertyId, data.amount, inv.currency, data.provider,
        data.paymentDate, data.idempotencyKey, data.notes, data.createdBy,
      ],
    );
    let recorded = payment.rows[0];
    if (!recorded) {
      const conflict = await client.query<PaymentTransaction>(
        `SELECT id, transaction_reference as "transactionReference",
                invoice_id as "invoiceId", tenant_id as "tenantId",
                property_id as "propertyId", amount, currency, provider,
                provider_transaction_id as "providerTransactionId", status,
                payment_date as "paymentDate", callback_payload as "callbackPayload",
                idempotency_key as "idempotencyKey", created_by as "createdBy",
                created_at as "createdAt", updated_at as "updatedAt"
           FROM payment_transactions
          WHERE idempotency_key = $1`,
        [data.idempotencyKey],
      );
      recorded = conflict.rows[0];
      if (!recorded) throw new ConflictError('Payment could not be recorded');
      if (recorded.invoiceId !== data.invoiceId || recorded.propertyId !== data.propertyId ||
          Number(recorded.amount) !== data.amount) {
        throw new ConflictError('Idempotency key was already used for a different payment');
      }
      return recorded;
    }

    const amountPaid = Number(inv.amountPaid) + data.amount;
    const amountOutstanding = Math.max(0, outstanding - data.amount);
    const status = amountOutstanding <= 0 ? 'paid' : 'partially_paid';

    await client.query(
      `UPDATE invoices
          SET status = $1, amount_paid = $2, amount_outstanding = $3,
              updated_by = $4, updated_at = NOW()
        WHERE id = $5`,
      [status, amountPaid, amountOutstanding, data.createdBy, data.invoiceId],
    );

    await client.query(
      `INSERT INTO payment_allocations (
        invoice_id, payment_transaction_id, amount_allocated, currency, status,
        idempotency_key, source_event, notes, allocated_by, allocated_at
      ) VALUES ($1, $2, $3, $4, 'active', $5, $6, $7, $8, NOW())
      ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING`,
      [
        data.invoiceId,
        recorded.id,
        data.amount,
        inv.currency,
        data.idempotencyKey,
        `manual-payment:${recorded.id}`,
        data.notes,
        data.createdBy,
      ],
    );

    const journal = await client.query<{ id: string }>(
      `INSERT INTO journal_entries (
        source_type, source_event_id, currency, description, posted_by
      ) VALUES ('manual', $1, $2, $3, $4)
      ON CONFLICT (source_type, source_event_id) DO NOTHING
      RETURNING id`,
      [
        recorded.id,
        inv.currency,
        `Manual payment for invoice ${data.invoiceId}`,
        data.createdBy,
      ],
    );
    if (journal.rows[0]) {
      await client.query(
        `INSERT INTO journal_entry_lines (
          journal_entry_id, account_code, debit, credit, currency, memo
        ) VALUES
          ($1, 'CASH', $2, 0, $3, 'Manual payment received'),
          ($1, 'RENTAL_RECEIVABLE', 0, $2, $3, 'Invoice balance reduced')`,
        [journal.rows[0].id, data.amount, inv.currency],
      );
    }

    return recorded;
  });
}

export interface RentLedgerEntry {
  id: string;
  tenancyId: string;
  tenantId: string;
  propertyId: string;
  unitId: string | null;
  invoiceId: string | null;
  entryType: string;
  amount: number;
  currency: string;
  billingPeriodStart: Date | null;
  billingPeriodEnd: Date | null;
  dueDate: Date | null;
  paymentDate: Date | null;
  reference: string | null;
  notes: string | null;
  createdBy: string;
  createdAt: Date;
}

export async function createRentLedgerEntry(data: {
  tenancyId: string;
  tenantId: string;
  propertyId: string;
  unitId: string | null;
  invoiceId: string | null;
  entryType: string;
  amount: number;
  currency: string;
  billingPeriodStart: Date | null;
  billingPeriodEnd: Date | null;
  dueDate: Date | null;
  paymentDate: Date | null;
  reference: string | null;
  notes: string | null;
  createdBy: string;
}): Promise<RentLedgerEntry> {
  const result = await pool.query<RentLedgerEntry>(
    `INSERT INTO rent_ledger_entries (
      tenancy_id, tenant_id, property_id, unit_id, invoice_id, entry_type,
      amount, currency, billing_period_start, billing_period_end, due_date,
      payment_date, reference, notes, created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15
    )
    RETURNING
      id, tenancy_id as "tenancyId", tenant_id as "tenantId",
      property_id as "propertyId", unit_id as "unitId", invoice_id as "invoiceId",
      entry_type as "entryType", amount, currency,
      billing_period_start as "billingPeriodStart",
      billing_period_end as "billingPeriodEnd", due_date as "dueDate",
      payment_date as "paymentDate", reference, notes,
      created_by as "createdBy", created_at as "createdAt"`,
    [
      data.tenancyId, data.tenantId, data.propertyId, data.unitId, data.invoiceId,
      data.entryType, data.amount, data.currency, data.billingPeriodStart,
      data.billingPeriodEnd, data.dueDate, data.paymentDate, data.reference,
      data.notes, data.createdBy,
    ],
  );
  return result.rows[0]!;
}

export async function findRentLedgerEntries({
  tenancyId,
  tenantId,
  propertyId,
  limit = 50,
  offset = 0,
}: {
  tenancyId?: string;
  tenantId?: string;
  propertyId?: string;
  limit?: number;
  offset?: number;
}): Promise<RentLedgerEntry[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (tenancyId) {
    conditions.push(`tenancy_id = $${paramIndex++}`);
    values.push(tenancyId);
  }
  if (tenantId) {
    conditions.push(`tenant_id = $${paramIndex++}`);
    values.push(tenantId);
  }
  if (propertyId) {
    conditions.push(`property_id = $${paramIndex++}`);
    values.push(propertyId);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(limit, offset);

  const result = await pool.query<RentLedgerEntry>(
    `SELECT
      id, tenancy_id as "tenancyId", tenant_id as "tenantId",
      property_id as "propertyId", unit_id as "unitId", invoice_id as "invoiceId",
      entry_type as "entryType", amount, currency,
      billing_period_start as "billingPeriodStart",
      billing_period_end as "billingPeriodEnd", due_date as "dueDate",
      payment_date as "paymentDate", reference, notes,
      created_by as "createdBy", created_at as "createdAt"
    FROM rent_ledger_entries ${whereClause}
    ORDER BY created_at DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
    values,
  );
  return result.rows;
}

// ============================================================================
// MAINTENANCE REPOSITORY
// ============================================================================

export interface PropertyIssue {
  id: string;
  propertyId: string;
  unitId: string | null;
  tenancyId: string | null;
  reporterId: string;
  reporterRole: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  assignedToUserId: string | null;
  assignedToOrganisationId: string | null;
  estimatedCost: number | null;
  actualCost: number | null;
  currency: string;
  resolutionNotes: string | null;
  resolvedAt: Date | null;
  closedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function reportIssue(data: {
  propertyId: string;
  unitId: string | null;
  tenancyId: string | null;
  reporterId: string;
  reporterRole: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  assignedToUserId: string | null;
}): Promise<PropertyIssue> {
  const result = await pool.query<PropertyIssue>(
    `INSERT INTO property_issues (
      property_id, unit_id, tenancy_id, reporter_id, reporter_role, title, description,
      category, priority, status, assigned_to_user_id
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, 'new', $10
    )
    RETURNING
      id, property_id as "propertyId", unit_id as "unitId", tenancy_id as "tenancyId",
      reporter_id as "reporterId", reporter_role as "reporterRole", title, description,
      category, priority, status,
      assigned_to_user_id as "assignedToUserId",
      assigned_to_organisation_id as "assignedToOrganisationId",
      estimated_cost as "estimatedCost", actual_cost as "actualCost", currency,
      resolution_notes as "resolutionNotes", resolved_at as "resolvedAt",
      closed_at as "closedAt", created_at as "createdAt", updated_at as "updatedAt"`,
    [
      data.propertyId, data.unitId, data.tenancyId, data.reporterId, data.reporterRole,
      data.title, data.description, data.category, data.priority, data.assignedToUserId,
    ],
  );
  return result.rows[0]!;
}

export async function findIssueById(issueId: string): Promise<PropertyIssue | undefined> {
  const result = await pool.query<PropertyIssue>(
    `SELECT
      id, property_id as "propertyId", unit_id as "unitId", tenancy_id as "tenancyId",
      reporter_id as "reporterId", reporter_role as "reporterRole", title, description,
      category, priority, status,
      assigned_to_user_id as "assignedToUserId",
      assigned_to_organisation_id as "assignedToOrganisationId",
      estimated_cost as "estimatedCost", actual_cost as "actualCost", currency,
      resolution_notes as "resolutionNotes", resolved_at as "resolvedAt",
      closed_at as "closedAt", created_at as "createdAt", updated_at as "updatedAt"
    FROM property_issues WHERE id = $1`,
    [issueId],
  );
  return result.rows[0];
}

export async function findIssuePropertyIds(): Promise<string[]> {
  const result = await pool.query<{ propertyId: string }>(
    `SELECT DISTINCT property_id AS "propertyId" FROM property_issues`,
  );
  return result.rows.map((row) => row.propertyId);
}

export async function findIssues({
  propertyId,
  propertyIds,
  unitId,
  tenancyId,
  category,
  priority,
  status,
  dateFrom,
  dateTo,
  limit = 20,
  offset = 0,
}: {
  propertyId?: string;
  propertyIds?: string[];
  unitId?: string;
  tenancyId?: string;
  category?: string;
  priority?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
  offset?: number;
}): Promise<PropertyIssue[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (propertyId) {
    conditions.push(`property_id = $${paramIndex++}`);
    values.push(propertyId);
  } else if (propertyIds) {
    if (propertyIds.length === 0) return [];
    conditions.push(`property_id = ANY($${paramIndex++}::uuid[])`);
    values.push(propertyIds);
  }
  if (unitId) {
    conditions.push(`unit_id = $${paramIndex++}`);
    values.push(unitId);
  }
  if (tenancyId) {
    conditions.push(`tenancy_id = $${paramIndex++}`);
    values.push(tenancyId);
  }
  if (category) {
    conditions.push(`category = $${paramIndex++}`);
    values.push(category);
  }
  if (priority) {
    conditions.push(`priority = $${paramIndex++}`);
    values.push(priority);
  }
  if (status) {
    conditions.push(`status = $${paramIndex++}`);
    values.push(status);
  }
  if (dateFrom) {
    conditions.push(`created_at >= $${paramIndex++}::timestamptz`);
    values.push(`${dateFrom}T00:00:00Z`);
  }
  if (dateTo) {
    conditions.push(`created_at < ($${paramIndex++}::date + INTERVAL '1 day')`);
    values.push(dateTo);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(limit, offset);

  const result = await pool.query<PropertyIssue>(
    `SELECT
      id, property_id as "propertyId", unit_id as "unitId", tenancy_id as "tenancyId",
      reporter_id as "reporterId", reporter_role as "reporterRole", title, description,
      category, priority, status,
      assigned_to_user_id as "assignedToUserId",
      assigned_to_organisation_id as "assignedToOrganisationId",
      estimated_cost as "estimatedCost", actual_cost as "actualCost", currency,
      resolution_notes as "resolutionNotes", resolved_at as "resolvedAt",
      closed_at as "closedAt", created_at as "createdAt", updated_at as "updatedAt"
    FROM property_issues ${whereClause}
    ORDER BY created_at DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
    values,
  );
  return result.rows;
}

export async function recordIssueAssignmentHistory(
  issueId: string,
  propertyId: string,
  assigneeUserId: string | null,
  assignedBy: string,
): Promise<void> {
  void propertyId;
  await transaction(async (client) => {
    const maintenanceRequest = await client.query<{ id: string }>(
      `SELECT id FROM maintenance_requests WHERE issue_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [issueId],
    );
    let maintenanceRequestId = maintenanceRequest.rows[0]?.id;
    if (!maintenanceRequestId) {
      const created = await client.query<{ id: string }>(
        `INSERT INTO maintenance_requests
           (issue_id, property_id, maintenance_type, description, status, assigned_to_user_id, created_by)
         SELECT id, property_id, 'repair', description,
                CASE WHEN $2::uuid IS NULL THEN status ELSE 'assigned' END,
                $2, $3
         FROM property_issues WHERE id = $1
         RETURNING id`,
        [issueId, assigneeUserId, assignedBy],
      );
      maintenanceRequestId = created.rows[0]?.id;
    } else if (assigneeUserId !== null) {
      await client.query(
        `UPDATE maintenance_requests SET assigned_to_user_id = $1, status = 'assigned', updated_by = $2, updated_at = NOW()
         WHERE id = $3`,
        [assigneeUserId, assignedBy, maintenanceRequestId],
      );
    } else {
      await client.query(
        `UPDATE maintenance_requests SET assigned_to_user_id = NULL, status = 'new', updated_by = $1, updated_at = NOW()
         WHERE id = $2`,
        [assignedBy, maintenanceRequestId],
      );
    }

    await client.query(
      `UPDATE maintenance_assignments
       SET revoked_at = NOW(), revoked_reason = 'Reassigned or unassigned'
       WHERE maintenance_request_id = $1 AND revoked_at IS NULL`,
      [maintenanceRequestId],
    );
    if (assigneeUserId) {
      await client.query(
        `INSERT INTO maintenance_assignments
           (maintenance_request_id, user_id, assigned_by)
         VALUES ($1,$2,$3)`,
        [maintenanceRequestId, assigneeUserId, assignedBy],
      );
    }
  });
}

export async function updateIssue(
  issueId: string,
  data: Partial<{
    title: string;
    description: string;
    category: string;
    priority: string;
    status: string;
    assignedToUserId: string | null;
    estimatedCost: number | null;
    actualCost: number | null;
    resolutionNotes: string | null;
  }>,
  updatedBy: string,
): Promise<PropertyIssue | undefined> {
  void updatedBy; // property_issues has no updated_by column
  const fields: string[] = ['updated_at = NOW()'];
  const values: unknown[] = [];
  let paramIndex = 1;

  const fieldMap: Record<string, string> = {
    title: 'title', description: 'description', category: 'category',
    priority: 'priority', status: 'status', assignedToUserId: 'assigned_to_user_id',
    estimatedCost: 'estimated_cost', actualCost: 'actual_cost',
    resolutionNotes: 'resolution_notes',
  };

  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue;
    const col = fieldMap[key];
    if (!col) continue;
    fields.push(`${col} = $${paramIndex++}`);
    values.push(value);
  }

  values.push(issueId);
  const result = await pool.query<PropertyIssue>(
    `UPDATE property_issues SET ${fields.join(', ')} WHERE id = $${paramIndex}
    RETURNING
      id, property_id as "propertyId", unit_id as "unitId", tenancy_id as "tenancyId",
      reporter_id as "reporterId", reporter_role as "reporterRole", title, description,
      category, priority, status,
      assigned_to_user_id as "assignedToUserId",
      assigned_to_organisation_id as "assignedToOrganisationId",
      estimated_cost as "estimatedCost", actual_cost as "actualCost", currency,
      resolution_notes as "resolutionNotes", resolved_at as "resolvedAt",
      closed_at as "closedAt", created_at as "createdAt", updated_at as "updatedAt"`,
    values,
  );
  return result.rows[0];
}

// ============================================================================
// LEASE / RENTAL AGREEMENT REPOSITORY
// ============================================================================

export interface RentalAgreement {
  id: string;
  tenancyId: string;
  agreementNumber: string;
  status: string;
  startDate: Date;
  endDate: Date | null;
  monthlyRent: number;
  depositAmount: number;
  rentDueDay: number;
  paymentMethod: string | null;
  specialConditions: string | null;
  documentUrl: string | null;
  signedByTenantAt: Date | null;
  signedByLandlordAt: Date | null;
  renewedFromAgreementId: string | null;
  terminatedAt: Date | null;
  terminationReason: string | null;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function createRentalAgreement(data: {
  tenancyId: string;
  tenantId: string;
  propertyId: string;
  unitId: string;
  agreementNumber: string;
  startDate: Date;
  endDate: Date | null;
  monthlyRent: number;
  depositAmount: number;
  rentDueDay: number;
  paymentMethod: string | null;
  specialConditions: string | null;
  createdBy: string;
}): Promise<RentalAgreement> {
  const result = await pool.query<RentalAgreement>(
    `INSERT INTO rental_agreements (
      tenancy_id, tenant_id, property_id, unit_id, agreement_number, start_date, end_date, monthly_rent,
      deposit_amount, rent_due_day, payment_method, special_conditions, created_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13
    )
    RETURNING
      id, tenancy_id as "tenancyId", agreement_number as "agreementNumber", status,
      start_date as "startDate", end_date as "endDate", monthly_rent as "monthlyRent",
      deposit_amount as "depositAmount", rent_due_day as "rentDueDay",
      payment_method as "paymentMethod", special_conditions as "specialConditions",
      document_url as "documentUrl", signed_by_tenant_at as "signedByTenantAt",
      signed_by_landlord_at as "signedByLandlordAt",
      renewed_from_agreement_id as "renewedFromAgreementId",
      terminated_at as "terminatedAt", termination_reason as "terminationReason",
      created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"`,
    [
      data.tenancyId, data.tenantId, data.propertyId, data.unitId, data.agreementNumber,
      data.startDate, data.endDate, data.monthlyRent, data.depositAmount, data.rentDueDay,
      data.paymentMethod, data.specialConditions, data.createdBy,
    ],
  );
  return result.rows[0]!;
}

export async function findTenantByTenancyId(tenancyId: string): Promise<{ id: string } | undefined> {
  const result = await pool.query<{ id: string }>(
    `SELECT id FROM tenants WHERE tenancy_id = $1 ORDER BY created_at ASC LIMIT 1`,
    [tenancyId],
  );
  return result.rows[0];
}

export async function findTenancyById(tenancyId: string): Promise<{ id: string; propertyId: string; unitId: string; status: string } | undefined> {
  const result = await pool.query<{ id: string; propertyId: string; unitId: string; status: string }>(
    `SELECT id, property_id as "propertyId", unit_id as "unitId", status FROM tenancies WHERE id = $1`,
    [tenancyId],
  );
  return result.rows[0];
}

export async function findRentalAgreementById(agreementId: string): Promise<RentalAgreement | undefined> {
  const result = await pool.query<RentalAgreement>(
    `SELECT
      id, tenancy_id as "tenancyId", agreement_number as "agreementNumber", status,
      start_date as "startDate", end_date as "endDate", monthly_rent as "monthlyRent",
      deposit_amount as "depositAmount", rent_due_day as "rentDueDay",
      payment_method as "paymentMethod", special_conditions as "specialConditions",
      document_url as "documentUrl", signed_by_tenant_at as "signedByTenantAt",
      signed_by_landlord_at as "signedByLandlordAt",
      renewed_from_agreement_id as "renewedFromAgreementId",
      terminated_at as "terminatedAt", termination_reason as "terminationReason",
      created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM rental_agreements WHERE id = $1`,
    [agreementId],
  );
  return result.rows[0];
}

export async function findRentalAgreements({
  tenancyId,
  propertyId,
  status,
  limit = 20,
  offset = 0,
}: {
  tenancyId?: string;
  propertyId?: string;
  status?: string;
  limit?: number;
  offset?: number;
}): Promise<RentalAgreement[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (tenancyId) {
    conditions.push(`tenancy_id = $${paramIndex++}`);
    values.push(tenancyId);
  }
  if (propertyId) {
    conditions.push(`property_id = $${paramIndex++}`);
    values.push(propertyId);
  }
  if (status) {
    conditions.push(`status = $${paramIndex++}`);
    values.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(limit, offset);

  const result = await pool.query<RentalAgreement>(
    `SELECT
      id, tenancy_id as "tenancyId", agreement_number as "agreementNumber", status,
      start_date as "startDate", end_date as "endDate", monthly_rent as "monthlyRent",
      deposit_amount as "depositAmount", rent_due_day as "rentDueDay",
      payment_method as "paymentMethod", special_conditions as "specialConditions",
      document_url as "documentUrl", signed_by_tenant_at as "signedByTenantAt",
      signed_by_landlord_at as "signedByLandlordAt",
      renewed_from_agreement_id as "renewedFromAgreementId",
      terminated_at as "terminatedAt", termination_reason as "terminationReason",
      created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM rental_agreements ${whereClause}
    ORDER BY created_at DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
    values,
  );
  return result.rows;
}

export async function updateRentalAgreement(
  agreementId: string,
  data: Partial<{
    endDate: Date | null;
    monthlyRent: number;
    depositAmount: number;
    rentDueDay: number;
    paymentMethod: string | null;
    specialConditions: string | null;
    status: string;
  }>,
  updatedBy: string,
): Promise<RentalAgreement | undefined> {
  const fields: string[] = ['updated_by = $1', 'updated_at = NOW()'];
  const values: unknown[] = [updatedBy];
  let paramIndex = 2;

  const fieldMap: Record<string, string> = {
    endDate: 'end_date', monthlyRent: 'monthly_rent', depositAmount: 'deposit_amount',
    rentDueDay: 'rent_due_day', paymentMethod: 'payment_method',
    specialConditions: 'special_conditions', status: 'status',
  };

  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue;
    const col = fieldMap[key];
    if (!col) continue;
    fields.push(`${col} = $${paramIndex++}`);
    values.push(value);
  }

  values.push(agreementId);
  const result = await pool.query<RentalAgreement>(
    `UPDATE rental_agreements SET ${fields.join(', ')} WHERE id = $${paramIndex}
    RETURNING
      id, tenancy_id as "tenancyId", agreement_number as "agreementNumber", status,
      start_date as "startDate", end_date as "endDate", monthly_rent as "monthlyRent",
      deposit_amount as "depositAmount", rent_due_day as "rentDueDay",
      payment_method as "paymentMethod", special_conditions as "specialConditions",
      document_url as "documentUrl", signed_by_tenant_at as "signedByTenantAt",
      signed_by_landlord_at as "signedByLandlordAt",
      renewed_from_agreement_id as "renewedFromAgreementId",
      terminated_at as "terminatedAt", termination_reason as "terminationReason",
      created_by as "createdBy", updated_by as "updatedBy",
      created_at as "createdAt", updated_at as "updatedAt"`,
    values,
  );
  return result.rows[0];
}

export interface LeaseDocument {
  id: string;
  rentalAgreementId: string | null;
  propertyId: string | null;
  unitId: string | null;
  tenancyId: string | null;
  tenantId: string | null;
  type: string;
  title: string;
  description: string | null;
  fileName: string;
  filePath: string;
  fileSizeBytes: number | null;
  mimeType: string | null;
  category: string | null;
  isPrivate: boolean;
  version: number;
  uploadedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export async function createLeaseDocument(data: {
  rentalAgreementId: string | null;
  propertyId: string | null;
  unitId: string | null;
  tenancyId: string | null;
  tenantId: string | null;
  type: string;
  title: string;
  description: string | null;
  fileName: string;
  filePath: string;
  fileSizeBytes: number | null;
  mimeType: string | null;
  category: string | null;
  isPrivate: boolean;
  uploadedBy: string;
}): Promise<LeaseDocument> {
  const result = await pool.query<LeaseDocument>(
    `INSERT INTO lease_documents (
      rental_agreement_id, property_id, unit_id, tenancy_id, tenant_id, type,
      title, description, file_name, file_path, file_size_bytes, mime_type,
      category, is_private, version, uploaded_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 1, $15
    )
    RETURNING
      id, rental_agreement_id as "rentalAgreementId", property_id as "propertyId",
      unit_id as "unitId", tenancy_id as "tenancyId", tenant_id as "tenantId", type,
      title, description, file_name as "fileName", file_path as "filePath",
      file_size_bytes as "fileSizeBytes", mime_type as "mimeType", category,
      is_private as "isPrivate", version, uploaded_by as "uploadedBy",
      created_at as "createdAt", updated_at as "updatedAt"`,
    [
      data.rentalAgreementId, data.propertyId, data.unitId, data.tenancyId,
      data.tenantId, data.type, data.title, data.description, data.fileName,
      data.filePath, data.fileSizeBytes, data.mimeType, data.category,
      data.isPrivate, data.uploadedBy,
    ],
  );
  return result.rows[0]!;
}

export async function findLeaseDocuments({
  rentalAgreementId,
  propertyId,
  unitId,
  tenancyId,
  limit = 20,
  offset = 0,
}: {
  rentalAgreementId?: string;
  propertyId?: string;
  unitId?: string;
  tenancyId?: string;
  limit?: number;
  offset?: number;
}): Promise<LeaseDocument[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (rentalAgreementId) {
    conditions.push(`rental_agreement_id = $${paramIndex++}`);
    values.push(rentalAgreementId);
  }
  if (propertyId) {
    conditions.push(`property_id = $${paramIndex++}`);
    values.push(propertyId);
  }
  if (unitId) {
    conditions.push(`unit_id = $${paramIndex++}`);
    values.push(unitId);
  }
  if (tenancyId) {
    conditions.push(`tenancy_id = $${paramIndex++}`);
    values.push(tenancyId);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(limit, offset);

  const result = await pool.query<LeaseDocument>(
    `SELECT
      id, rental_agreement_id as "rentalAgreementId", property_id as "propertyId",
      unit_id as "unitId", tenancy_id as "tenancyId", tenant_id as "tenantId", type,
      title, description, file_name as "fileName", file_path as "filePath",
      file_size_bytes as "fileSizeBytes", mime_type as "mimeType", category,
      is_private as "isPrivate", version, uploaded_by as "uploadedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM lease_documents ${whereClause}
    ORDER BY created_at DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
    values,
  );
  return result.rows;
}

// ============================================================================
// INSPECTION REPOSITORY
// ============================================================================

export interface MoveInInspection {
  id: string;
  tenancyId: string;
  unitId: string;
  inspectionDate: Date;
  inspectorId: string;
  overallCondition: string | null;
  meterReadings: Record<string, unknown> | null;
  keyHandover: boolean;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function createMoveInInspection(data: {
  tenancyId: string;
  tenantId: string;
  unitId: string;
  inspectionDate: Date;
  overallCondition: string | null;
  meterReadings: Record<string, unknown> | null;
  keyHandover: boolean;
  notes: string | null;
  inspectorId: string;
}): Promise<MoveInInspection> {
  const result = await pool.query<MoveInInspection>(
    `INSERT INTO move_in_inspections (
      tenancy_id, tenant_id, unit_id, inspection_date, inspector_id, overall_condition,
      meter_readings, key_handover, notes
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING
      id, tenancy_id as "tenancyId", unit_id as "unitId",
      inspection_date as "inspectionDate", inspector_id as "inspectorId",
      overall_condition as "overallCondition", meter_readings as "meterReadings",
      key_handover as "keyHandover", notes, created_at as "createdAt",
      updated_at as "updatedAt"`,
    [
      data.tenancyId, data.tenantId, data.unitId, data.inspectionDate, data.inspectorId,
      data.overallCondition, data.meterReadings, data.keyHandover, data.notes,
    ],
  );
  return result.rows[0]!;
}

export interface MoveOutInspection {
  id: string;
  tenancyId: string;
  unitId: string;
  inspectionDate: Date;
  inspectorId: string;
  overallCondition: string | null;
  meterReadings: Record<string, unknown> | null;
  keyReturned: boolean;
  damageNotes: string | null;
  cleaningRequired: boolean;
  cleaningCost: number | null;
  repairCost: number | null;
  currency: string;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function createMoveOutInspection(data: {
  tenancyId: string;
  tenantId: string;
  unitId: string;
  inspectionDate: Date;
  overallCondition: string | null;
  meterReadings: Record<string, unknown> | null;
  keyReturned: boolean;
  damageNotes: string | null;
  cleaningRequired: boolean;
  cleaningCost: number | null;
  repairCost: number | null;
  notes: string | null;
  inspectorId: string;
}): Promise<MoveOutInspection> {
  const result = await pool.query<MoveOutInspection>(
    `INSERT INTO move_out_inspections (
      tenancy_id, tenant_id, unit_id, inspection_date, inspector_id, overall_condition,
      meter_readings, key_returned, damage_notes, cleaning_required,
      cleaning_cost, repair_cost, notes
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    RETURNING
      id, tenancy_id as "tenancyId", unit_id as "unitId",
      inspection_date as "inspectionDate", inspector_id as "inspectorId",
      overall_condition as "overallCondition", meter_readings as "meterReadings",
      key_returned as "keyReturned", damage_notes as "damageNotes",
      cleaning_required as "cleaningRequired", cleaning_cost as "cleaningCost",
      repair_cost as "repairCost", currency, notes,
      created_at as "createdAt", updated_at as "updatedAt"`,
    [
      data.tenancyId, data.tenantId, data.unitId, data.inspectionDate, data.inspectorId,
      data.overallCondition, data.meterReadings, data.keyReturned, data.damageNotes,
      data.cleaningRequired, data.cleaningCost, data.repairCost, data.notes,
    ],
  );
  return result.rows[0]!;
}

export async function createInspectionItem(data: {
  inspectionId: string;
  itemCategory: string;
  itemName: string;
  conditionRating: string;
  notes: string | null;
  photoUrl: string | null;
}): Promise<void> {
  await pool.query(
    `INSERT INTO inspection_items (inspection_id, item_category, item_name, condition_rating, notes, photo_url)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [data.inspectionId, data.itemCategory, data.itemName, data.conditionRating, data.notes, data.photoUrl],
  );
}

export async function findInspectionItems(inspectionId: string): Promise<any[]> {
  const result = await pool.query(
    `SELECT id, inspection_id as "inspectionId", item_category as "itemCategory",
            item_name as "itemName", condition_rating as "conditionRating",
            notes, photo_url as "photoUrl", created_at as "createdAt"
     FROM inspection_items WHERE inspection_id = $1 ORDER BY created_at ASC`,
    [inspectionId],
  );
  return result.rows;
}

export async function findMoveInInspectionById(
  inspectionId: string,
): Promise<{ id: string; tenancyId: string; unitId: string } | undefined> {
  const result = await pool.query<{ id: string; tenancyId: string; unitId: string }>(
    `SELECT id, tenancy_id as "tenancyId", unit_id as "unitId"
     FROM move_in_inspections WHERE id = $1`,
    [inspectionId],
  );
  return result.rows[0];
}

// ============================================================================
// EXTENDED DASHBOARD STATS
// ============================================================================

export interface ExtendedDashboardStats {
  totalProperties: number;
  totalUnits: number;
  occupiedUnits: number;
  vacantUnits: number;
  activeListings: number;
  unpublishedListings: number;
  newEnquiries: number;
  activeTenancies: number;
  upcomingExpiries: number;
  pendingMaintenance: number;
  pendingGarbageRequests: number;
  expectedRent: number;
  collectedRent: number;
  outstandingRent: number;
}

export async function getExtendedDashboardStats(propertyId?: string): Promise<ExtendedDashboardStats> {
  const propertyFilter = propertyId ? `AND property_id = $1` : '';
  const idFilter = propertyId ? `AND id = $1` : '';
  const params: unknown[] = propertyId ? [propertyId] : [];

  const propertyResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM properties WHERE 1 = 1 ${idFilter}`,
    params,
  );
  const unitResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM units WHERE 1 = 1 ${propertyFilter}`,
    params,
  );
  const occupiedResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM units WHERE status = 'occupied' ${propertyFilter}`,
    params,
  );
  const vacantResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM units WHERE status = 'vacant' ${propertyFilter}`,
    params,
  );
  const listingResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM property_listings WHERE status = 'published' ${propertyFilter}`,
    params,
  );
  const unpublishedListingResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM property_listings WHERE status != 'published' ${propertyFilter}`,
    params,
  );
  const enquiryResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM property_enquiries WHERE status = 'new' ${propertyFilter}`,
    params,
  );
  const tenancyResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM tenancies WHERE status = 'active' ${propertyFilter}`,
    params,
  );
  const maintenanceResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM property_issues WHERE status IN ('new', 'acknowledged', 'under_assessment', 'approved', 'assigned', 'in_progress') ${propertyFilter}`,
    params,
  );
  const garbageResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM garbage_collection_requests WHERE status IN ('pending', 'assigned', 'in_progress') ${propertyFilter}`,
    params,
  );

  // Financial aggregates computed from invoices. "Rent" scopes to invoices that
  // carry at least one rent charge; expected = total billed, collected = amount
  // paid, outstanding = amount still owed (non-cancelled/void invoices).
  const financialResult = await pool.query<{
    expected: string | null;
    collected: string | null;
    outstanding: string | null;
  }>(
    `SELECT
        COALESCE(SUM(i.total_amount), 0) AS expected,
        COALESCE(SUM(i.amount_paid), 0) AS collected,
        COALESCE(SUM(i.amount_outstanding), 0) AS outstanding
       FROM invoices i
      WHERE i.status NOT IN ('draft', 'cancelled', 'void')
        ${propertyId ? 'AND i.property_id = $1' : ''}
        AND EXISTS (
          SELECT 1 FROM invoice_items ii
           WHERE ii.invoice_id = i.id AND ii.charge_type = 'rent'
        )`,
    params,
  );

  // Tenancies approaching expiry within the next 30 days.
  const expiryResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*) as count FROM tenancies
      WHERE status = 'active'
        AND end_date IS NOT NULL
        AND end_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days'
        ${propertyFilter}`,
    params,
  );

  const row = financialResult.rows[0];
  return {
    totalProperties: parseInt(propertyResult.rows[0]?.count || '0', 10),
    totalUnits: parseInt(unitResult.rows[0]?.count || '0', 10),
    occupiedUnits: parseInt(occupiedResult.rows[0]?.count || '0', 10),
    vacantUnits: parseInt(vacantResult.rows[0]?.count || '0', 10),
    activeListings: parseInt(listingResult.rows[0]?.count || '0', 10),
    unpublishedListings: parseInt(unpublishedListingResult.rows[0]?.count || '0', 10),
    newEnquiries: parseInt(enquiryResult.rows[0]?.count || '0', 10),
    activeTenancies: parseInt(tenancyResult.rows[0]?.count || '0', 10),
    upcomingExpiries: parseInt(expiryResult.rows[0]?.count || '0', 10),
    pendingMaintenance: parseInt(maintenanceResult.rows[0]?.count || '0', 10),
    pendingGarbageRequests: parseInt(garbageResult.rows[0]?.count || '0', 10),
    expectedRent: Number(row?.expected ?? 0),
    collectedRent: Number(row?.collected ?? 0),
    outstandingRent: Number(row?.outstanding ?? 0),
  };
}

// ============================================================================
// PROPERTY MEDIA
// ============================================================================

export interface PropertyMedia {
  id: string;
  propertyId: string;
  type: 'image' | 'video';
  url: string;
  publicId: string;
  mimeType: string | null;
  fileSizeBytes: number | null;
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  cover: boolean;
  sortOrder: number;
  uploadedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreatePropertyMediaInput {
  propertyId: string;
  type: 'image' | 'video';
  url: string;
  publicId: string;
  mimeType: string | null;
  fileSizeBytes: number | null;
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  cover: boolean;
  sortOrder: number;
  uploadedBy: string;
}

export interface UpdatePropertyMediaInput {
  cover?: boolean;
  sortOrder?: number;
}

export async function createPropertyMedia(
  data: CreatePropertyMediaInput,
  executor: PoolClient | typeof pool = pool,
): Promise<PropertyMedia> {
  await executor.query(
    `UPDATE properties SET managed_media_enabled = TRUE WHERE id = $1`,
    [data.propertyId],
  );
  const result = await executor.query<PropertyMedia>(
    `INSERT INTO property_media (
      property_id, type, url, public_id, mime_type, file_size_bytes,
      duration_seconds, width, height, cover, sort_order, uploaded_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
    )
    RETURNING
      id, property_id as "propertyId", type, url, public_id as "publicId",
      mime_type as "mimeType", file_size_bytes as "fileSizeBytes",
      duration_seconds as "durationSeconds", width, height, cover,
      sort_order as "sortOrder", uploaded_by as "uploadedBy",
      created_at as "createdAt", updated_at as "updatedAt"`,
    [
      data.propertyId, data.type, data.url, data.publicId, data.mimeType ?? null,
      data.fileSizeBytes ?? null, data.durationSeconds ?? null,
      data.width ?? null, data.height ?? null, data.cover, data.sortOrder,
      data.uploadedBy,
    ],
  );
  return result.rows[0]!;
}

export async function listPropertyMedia(
  propertyId: string,
  executor: PoolClient | typeof pool = pool,
): Promise<PropertyMedia[]> {
  const result = await executor.query<PropertyMedia>(
    `SELECT
      id, property_id as "propertyId", type, url, public_id as "publicId",
      mime_type as "mimeType", file_size_bytes as "fileSizeBytes",
      duration_seconds as "durationSeconds", width, height, cover,
      sort_order as "sortOrder", uploaded_by as "uploadedBy",
      created_at as "createdAt", updated_at as "updatedAt"
    FROM property_media
    WHERE property_id = $1
    ORDER BY type = 'video' ASC, sort_order ASC, created_at ASC`,
    [propertyId],
  );
  return result.rows;
}

export async function updatePropertyMedia(
  mediaId: string,
  propertyId: string,
  data: UpdatePropertyMediaInput,
): Promise<PropertyMedia | undefined> {
  return transaction(async (client) => {
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`property-media:${propertyId}`]);
    if (data.cover === true) {
      await client.query(
        `UPDATE property_media SET cover = FALSE
         WHERE property_id = $1 AND type = 'image' AND id <> $2`,
        [propertyId, mediaId],
      );
    }

  const sets: string[] = [];
  const params: unknown[] = [];
  let paramIndex = 1;

  if (data.cover !== undefined) {
    sets.push(`cover = $${paramIndex++}`);
    params.push(data.cover);
  }
  if (data.sortOrder !== undefined) {
    sets.push(`sort_order = $${paramIndex++}`);
    params.push(data.sortOrder);
  }
  if (sets.length === 0) return undefined;

  params.push(mediaId, propertyId);
  const result = await client.query<PropertyMedia>(
    `UPDATE property_media
     SET ${sets.join(', ')}
     WHERE id = $${paramIndex++} AND property_id = $${paramIndex++}
     RETURNING
       id, property_id as "propertyId", type, url, public_id as "publicId",
       mime_type as "mimeType", file_size_bytes as "fileSizeBytes",
       duration_seconds as "durationSeconds", width, height, cover,
       sort_order as "sortOrder", uploaded_by as "uploadedBy",
       created_at as "createdAt", updated_at as "updatedAt"`,
    params,
  );
    return result.rows[0];
  });
}

export async function deletePropertyMedia(mediaId: string, propertyId: string): Promise<PropertyMedia | undefined> {
  const result = await pool.query<PropertyMedia>(
    `DELETE FROM property_media
     WHERE id = $1 AND property_id = $2
     RETURNING
       id, property_id as "propertyId", type, url, public_id as "publicId",
       mime_type as "mimeType", file_size_bytes as "fileSizeBytes",
       duration_seconds as "durationSeconds", width, height, cover,
       sort_order as "sortOrder", uploaded_by as "uploadedBy",
       created_at as "createdAt", updated_at as "updatedAt"`,
    [mediaId, propertyId],
  );
  return result.rows[0];
}

export async function getPropertyMediaAsset(mediaId: string): Promise<{ publicId: string; type: 'image' | 'video'; propertyId: string } | undefined> {
  const result = await pool.query<{ publicId: string; type: 'image' | 'video'; propertyId: string }>(
    `SELECT public_id as "publicId", type, property_id as "propertyId"
     FROM property_media
     WHERE id = $1`,
    [mediaId],
  );
  return result.rows[0];
}

// ============================================================================
// UNIFIED PROPERTY INVENTORY REPOSITORY (Task 15.6)
// Physical inventory: sections (floors/blocks) + rentable/manageable units.
// Additive layer; RMS `units` remain the canonical operational rentable record
// and are linked via property_inventory_units.rms_unit_id (never duplicated).
// ============================================================================

export interface InventorySection {
  id: string;
  propertyId: string;
  sectionType: string;
  name: string;
  label: string | null;
  floor: number | null;
  sortOrder: number;
  status: string;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface InventoryUnit {
  id: string;
  propertyId: string;
  sectionId: string | null;
  rmsUnitId: string | null;
  category: string;
  unitType: string | null;
  label: string;
  block: string | null;
  floor: number | null;
  status: string;
  availabilityStatus: string;
  details: Record<string, unknown> | null;
  sortOrder: number;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const INVENTORY_SECTION_COLUMNS = `
  id, property_id as "propertyId", section_type as "sectionType", name, label,
  floor_number as "floor", sort_order as "sortOrder", status,
  created_by as "createdBy", updated_by as "updatedBy",
  created_at as "createdAt", updated_at as "updatedAt"`;

const INVENTORY_UNIT_COLUMNS = `
  id, property_id as "propertyId", section_id as "sectionId", rms_unit_id as "rmsUnitId",
  category, unit_type as "unitType", label, block, floor_number as "floor",
  status, availability_status as "availabilityStatus", details, sort_order as "sortOrder",
  created_by as "createdBy", updated_by as "updatedBy",
  created_at as "createdAt", updated_at as "updatedAt"`;

export async function createInventorySection(data: {
  propertyId: string;
  sectionType: string;
  name: string;
  label: string | null;
  floor: number | null;
  sortOrder: number;
  status: string;
  createdBy: string;
}): Promise<InventorySection> {
  const result = await pool.query<InventorySection>(
    `INSERT INTO property_inventory_sections (
      property_id, section_type, name, label, floor_number, sort_order, status, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING ${INVENTORY_SECTION_COLUMNS}`,
    [data.propertyId, data.sectionType, data.name, data.label, data.floor, data.sortOrder, data.status, data.createdBy],
  );
  return result.rows[0]!;
}

export async function findInventorySectionById(sectionId: string): Promise<InventorySection | undefined> {
  const result = await pool.query<InventorySection>(
    `SELECT ${INVENTORY_SECTION_COLUMNS} FROM property_inventory_sections WHERE id = $1`,
    [sectionId],
  );
  return result.rows[0];
}

export async function findInventorySections({
  propertyId,
  status,
  limit = 50,
  offset = 0,
}: {
  propertyId?: string;
  status?: string;
  limit?: number;
  offset?: number;
}): Promise<InventorySection[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let i = 1;
  if (propertyId) { conditions.push(`property_id = $${i++}`); values.push(propertyId); }
  if (status) { conditions.push(`status = $${i++}`); values.push(status); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(limit, offset);
  const result = await pool.query<InventorySection>(
    `SELECT ${INVENTORY_SECTION_COLUMNS} FROM property_inventory_sections ${where}
     ORDER BY sort_order, name LIMIT $${i++} OFFSET $${i++}`,
    values,
  );
  return result.rows;
}

export async function updateInventorySection(
  sectionId: string,
  data: Partial<{
    sectionType: string;
    name: string;
    label: string | null;
    floor: number | null;
    sortOrder: number;
    status: string;
  }>,
  updatedBy: string,
): Promise<InventorySection | undefined> {
  const fields: string[] = ['updated_by = $1', 'updated_at = NOW()'];
  const values: unknown[] = [updatedBy];
  let i = 2;
  const map: Record<string, string> = {
    sectionType: 'section_type', name: 'name', label: 'label',
    floor: 'floor_number', sortOrder: 'sort_order', status: 'status',
  };
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    const col = map[key];
    if (!col) continue;
    fields.push(`${col} = $${i++}`);
    values.push(value);
  }
  values.push(sectionId);
  const result = await pool.query<InventorySection>(
    `UPDATE property_inventory_sections SET ${fields.join(', ')} WHERE id = $${i}
     RETURNING ${INVENTORY_SECTION_COLUMNS}`,
    values,
  );
  return result.rows[0];
}

export async function deleteInventorySection(sectionId: string): Promise<void> {
  // Sections are referenced by units via ON DELETE SET NULL, so deleting a
  // section never destroys units or tenancy/financial records.
  await pool.query('DELETE FROM property_inventory_sections WHERE id = $1', [sectionId]);
}

export async function createInventoryUnit(data: {
  propertyId: string;
  sectionId: string | null;
  rmsUnitId: string | null;
  category: string;
  unitType: string | null;
  label: string;
  block: string | null;
  floor: number | null;
  status: string;
  availabilityStatus: string;
  details: Record<string, unknown> | null;
  sortOrder: number;
  createdBy: string;
}): Promise<InventoryUnit> {
  const result = await pool.query<InventoryUnit>(
    `INSERT INTO property_inventory_units (
      property_id, section_id, rms_unit_id, category, unit_type, label, block,
      floor_number, status, availability_status, details, sort_order, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    RETURNING ${INVENTORY_UNIT_COLUMNS}`,
    [
      data.propertyId, data.sectionId, data.rmsUnitId, data.category, data.unitType,
      data.label, data.block, data.floor, data.status, data.availabilityStatus,
      data.details, data.sortOrder, data.createdBy,
    ],
  );
  return result.rows[0]!;
}

export async function findInventoryUnitById(unitId: string): Promise<InventoryUnit | undefined> {
  const result = await pool.query<InventoryUnit>(
    `SELECT ${INVENTORY_UNIT_COLUMNS} FROM property_inventory_units WHERE id = $1`,
    [unitId],
  );
  return result.rows[0];
}

export async function findInventoryUnits({
  propertyId,
  sectionId,
  category,
  status,
  limit = 50,
  offset = 0,
}: {
  propertyId?: string;
  sectionId?: string;
  category?: string;
  status?: string;
  limit?: number;
  offset?: number;
}): Promise<InventoryUnit[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let i = 1;
  if (propertyId) { conditions.push(`property_id = $${i++}`); values.push(propertyId); }
  if (sectionId) { conditions.push(`section_id = $${i++}`); values.push(sectionId); }
  if (category) { conditions.push(`category = $${i++}`); values.push(category); }
  if (status) { conditions.push(`status = $${i++}`); values.push(status); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(limit, offset);
  const result = await pool.query<InventoryUnit>(
    `SELECT ${INVENTORY_UNIT_COLUMNS} FROM property_inventory_units ${where}
     ORDER BY sort_order, label LIMIT $${i++} OFFSET $${i++}`,
    values,
  );
  return result.rows;
}

export async function updateInventoryUnit(
  unitId: string,
  data: Partial<{
    sectionId: string | null;
    rmsUnitId: string | null;
    category: string;
    unitType: string | null;
    label: string;
    block: string | null;
    floor: number | null;
    status: string;
    availabilityStatus: string;
    details: Record<string, unknown> | null;
    sortOrder: number;
  }>,
  updatedBy: string,
): Promise<InventoryUnit | undefined> {
  const fields: string[] = ['updated_by = $1', 'updated_at = NOW()'];
  const values: unknown[] = [updatedBy];
  let i = 2;
  const map: Record<string, string> = {
    sectionId: 'section_id', rmsUnitId: 'rms_unit_id', category: 'category',
    unitType: 'unit_type', label: 'label', block: 'block', floor: 'floor_number',
    status: 'status', availabilityStatus: 'availability_status', details: 'details',
    sortOrder: 'sort_order',
  };
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    const col = map[key];
    if (!col) continue;
    fields.push(`${col} = $${i++}`);
    values.push(value);
  }
  values.push(unitId);
  const result = await pool.query<InventoryUnit>(
    `UPDATE property_inventory_units SET ${fields.join(', ')} WHERE id = $${i}
     RETURNING ${INVENTORY_UNIT_COLUMNS}`,
    values,
  );
  return result.rows[0];
}

export async function deleteInventoryUnit(unitId: string): Promise<void> {
  // Hard delete is safe: rms_unit_id is ON DELETE SET NULL on the unit side and
  // the inventory row is the physical catalog only. Tenancy/financial records
  // live on `units`/`tenancies` and are never cascaded from here.
  await pool.query('DELETE FROM property_inventory_units WHERE id = $1', [unitId]);
}

// Full inventory overview for a property: sections + units + counts by category
// and status. Used by the provider inventory screen.
export async function getPropertyInventoryOverview(propertyId: string): Promise<{
  sections: InventorySection[];
  units: InventoryUnit[];
  counts: { total: number; active: number; byCategory: Record<string, number> };
}> {
  const [sections, units] = await Promise.all([
    findInventorySections({ propertyId, limit: 200 }),
    findInventoryUnits({ propertyId, limit: 500 }),
  ]);
  const byCategory: Record<string, number> = {};
  let active = 0;
  for (const u of units) {
    byCategory[u.category] = (byCategory[u.category] ?? 0) + 1;
    if (u.status === 'active') active += 1;
  }
  return { sections, units, counts: { total: units.length, active, byCategory } };
}

// ============================================================================
// ADVERTISED PROPERTY PRICING REPOSITORY (Task 15.7)
// Inventory-scoped advertised pricing + structured charges + utilities.
// Never writes to tenancies/invoices/payments/units; not a financial record.
// ============================================================================

export interface PropertyPricing {
  id: string;
  propertyId: string;
  subjectType: string;
  subjectId: string | null;
  listingIntent: string;
  amount: number;
  currency: string;
  priceBasis: string;
  priceFrequency: string;
  negotiable: boolean;
  charges: Record<string, unknown>[] | null;
  utilities: Record<string, unknown> | null;
  notes: string | null;
  status: string;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const PRICING_COLUMNS = `
  id, property_id as "propertyId", subject_type as "subjectType", subject_id as "subjectId",
  listing_intent as "listingIntent", amount, currency, price_basis as "priceBasis",
  price_frequency as "priceFrequency", negotiable, charges, utilities, notes, status,
  created_by as "createdBy", updated_by as "updatedBy",
  created_at as "createdAt", updated_at as "updatedAt"`;

export async function createPropertyPricing(data: {
  propertyId: string;
  subjectType: string;
  subjectId: string | null;
  listingIntent: string;
  amount: number;
  currency: string;
  priceBasis: string;
  priceFrequency: string;
  negotiable: boolean;
  charges: Record<string, unknown>[] | null;
  utilities: Record<string, unknown> | null;
  notes: string | null;
  createdBy: string;
}): Promise<PropertyPricing> {
  const result = await pool.query<PropertyPricing>(
    `INSERT INTO property_pricing (
      property_id, subject_type, subject_id, listing_intent, amount, currency,
      price_basis, price_frequency, negotiable, charges, utilities, notes, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    RETURNING ${PRICING_COLUMNS}`,
    [
      data.propertyId, data.subjectType, data.subjectId, data.listingIntent,
      data.amount, data.currency, data.priceBasis, data.priceFrequency,
      data.negotiable,
      data.charges === null ? null : JSON.stringify(data.charges),
      data.utilities === null ? null : JSON.stringify(data.utilities),
      data.notes, data.createdBy,
    ],
  );
  return result.rows[0]!;
}

export async function findPropertyPricingById(id: string): Promise<PropertyPricing | undefined> {
  const result = await pool.query<PropertyPricing>(
    `SELECT ${PRICING_COLUMNS} FROM property_pricing WHERE id = $1`,
    [id],
  );
  return result.rows[0];
}

export async function findPropertyPricing({
  propertyId,
  subjectType,
  listingIntent,
  status,
  limit = 50,
  offset = 0,
}: {
  propertyId?: string;
  subjectType?: string;
  listingIntent?: string;
  status?: string;
  limit?: number;
  offset?: number;
}): Promise<PropertyPricing[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let i = 1;
  if (propertyId) { conditions.push(`property_id = $${i++}`); values.push(propertyId); }
  if (subjectType) { conditions.push(`subject_type = $${i++}`); values.push(subjectType); }
  if (listingIntent) { conditions.push(`listing_intent = $${i++}`); values.push(listingIntent); }
  if (status) { conditions.push(`status = $${i++}`); values.push(status); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(limit, offset);
  const result = await pool.query<PropertyPricing>(
    `SELECT ${PRICING_COLUMNS} FROM property_pricing ${where}
     ORDER BY created_at DESC LIMIT $${i++} OFFSET $${i++}`,
    values,
  );
  return result.rows;
}

export async function updatePropertyPricing(
  id: string,
  data: Partial<{
    subjectType: string;
    subjectId: string | null;
    listingIntent: string;
    amount: number;
    currency: string;
    priceBasis: string;
    priceFrequency: string;
    negotiable: boolean;
    charges: Record<string, unknown>[] | null;
    utilities: Record<string, unknown> | null;
    notes: string | null;
    status: string;
  }>,
  updatedBy: string,
): Promise<PropertyPricing | undefined> {
  const fields: string[] = ['updated_by = $1', 'updated_at = NOW()'];
  const values: unknown[] = [updatedBy];
  let i = 2;
  const map: Record<string, string> = {
    subjectType: 'subject_type', subjectId: 'subject_id', listingIntent: 'listing_intent',
    amount: 'amount', currency: 'currency', priceBasis: 'price_basis',
    priceFrequency: 'price_frequency', negotiable: 'negotiable', charges: 'charges',
    utilities: 'utilities', notes: 'notes', status: 'status',
  };
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    const col = map[key];
    if (!col) continue;
    fields.push(`${col} = $${i++}`);
    // JSONB columns must be stringified (pg treats raw arrays/objects as arrays).
    if (key === 'charges' || key === 'utilities') {
      values.push(value === null ? null : JSON.stringify(value));
    } else {
      values.push(value);
    }
  }
  values.push(id);
  const result = await pool.query<PropertyPricing>(
    `UPDATE property_pricing SET ${fields.join(', ')} WHERE id = $${i}
     RETURNING ${PRICING_COLUMNS}`,
    values,
  );
  return result.rows[0];
}

export async function deletePropertyPricing(id: string): Promise<void> {
  await pool.query('DELETE FROM property_pricing WHERE id = $1', [id]);
}
