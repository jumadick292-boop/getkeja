// Moving company marketplace repository (Task 14.18).
// Raw SQL via the shared pool / PoolClient, matching existing conventions.
import { pool } from '../../../db/pool.js';
import type { PoolClient } from 'pg';

export interface CompanyProfileRow {
  id: string;
  provider_profile_id: string;
  display_name: string | null;
  tagline: string | null;
  description: string | null;
  logo_url: string | null;
  cover_image_url: string | null;
  portfolio_urls: unknown;
  years_operating: number | null;
  publication_status: string;
  is_verified: boolean;
  rating_avg: string;
  rating_count: number;
}

export async function findCompanyProfile(providerProfileId: string): Promise<CompanyProfileRow | null> {
  const r = await pool.query<CompanyProfileRow>(
    `SELECT * FROM moving_company_profiles WHERE provider_profile_id = $1`,
    [providerProfileId],
  );
  return r.rows[0] ?? null;
}

export async function upsertCompanyProfile(row: {
  providerProfileId: string;
  displayName?: string | null;
  tagline?: string | null;
  description?: string | null;
  logoUrl?: string | null;
  coverImageUrl?: string | null;
  portfolioUrls?: string[];
  yearsOperating?: number | null;
  depositType?: string;
  depositValue?: number;
}): Promise<CompanyProfileRow> {
  const r = await pool.query<CompanyProfileRow>(
    `INSERT INTO moving_company_profiles
       (provider_profile_id, display_name, tagline, description, logo_url, cover_image_url, portfolio_urls, years_operating, deposit_type, deposit_value)
     VALUES ($1,$2,$3,$4,$5,$6,COALESCE($7::jsonb,'[]'::jsonb),$8,COALESCE($9::moving_deposit_type,'none'),COALESCE($10,0))
     ON CONFLICT (provider_profile_id) DO UPDATE
       SET display_name = COALESCE($2, moving_company_profiles.display_name),
           tagline = COALESCE($3, moving_company_profiles.tagline),
           description = COALESCE($4, moving_company_profiles.description),
           logo_url = COALESCE($5, moving_company_profiles.logo_url),
           cover_image_url = COALESCE($6, moving_company_profiles.cover_image_url),
           portfolio_urls = CASE WHEN $7::text IS NULL THEN moving_company_profiles.portfolio_urls ELSE $7::jsonb END,
           years_operating = COALESCE($8, moving_company_profiles.years_operating),
           deposit_type = COALESCE($9::moving_deposit_type, moving_company_profiles.deposit_type),
           deposit_value = COALESCE($10, moving_company_profiles.deposit_value)
     RETURNING *`,
    [
      row.providerProfileId, row.displayName ?? null, row.tagline ?? null,
      row.description ?? null, row.logoUrl ?? null, row.coverImageUrl ?? null,
      row.portfolioUrls ? JSON.stringify(row.portfolioUrls) : null,
      row.yearsOperating ?? null, row.depositType ?? null, row.depositValue ?? null,
    ],
  );
  return r.rows[0]!;
}

export async function setCompanyPublicationStatus(providerProfileId: string, status: string): Promise<void> {
  await pool.query(
    `UPDATE moving_company_profiles SET publication_status = $2::moving_profile_publication_status WHERE provider_profile_id = $1`,
    [providerProfileId, status],
  );
}

// ---- Coverage routes ----
export async function listCoverageRoutes(providerProfileId: string) {
  const r = await pool.query(
    `SELECT * FROM moving_coverage_routes WHERE provider_profile_id = $1 ORDER BY created_at DESC`,
    [providerProfileId],
  );
  return r.rows;
}

export async function insertCoverageRoute(client: PoolClient | null, row: Record<string, unknown>) {
  const db = client ?? pool;
  const r = await db.query(
    `INSERT INTO moving_coverage_routes
       (provider_profile_id, offering_id, origin_county, origin_city, origin_latitude, origin_longitude,
        destination_county, destination_city, destination_latitude, destination_longitude, route_kind, return_journey)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::moving_route_kind,$12)
     RETURNING *`,
    [
      row.profileId, row.offeringId ?? null, row.originCounty ?? null, row.originCity ?? null,
      row.originLatitude ?? null, row.originLongitude ?? null, row.destinationCounty ?? null,
      row.destinationCity ?? null, row.destinationLatitude ?? null, row.destinationLongitude ?? null,
      row.routeKind ?? 'inter_county', row.returnJourney ?? false,
    ],
  );
  return r.rows[0];
}

export async function updateCoverageRoute(routeId: string, row: Record<string, unknown>) {
  const r = await pool.query(
    `UPDATE moving_coverage_routes SET
       offering_id = COALESCE($2, offering_id),
       origin_county = COALESCE($3, origin_county),
       origin_city = COALESCE($4, origin_city),
       origin_latitude = COALESCE($5, origin_latitude),
       origin_longitude = COALESCE($6, origin_longitude),
       destination_county = COALESCE($7, destination_county),
       destination_city = COALESCE($8, destination_city),
       destination_latitude = COALESCE($9, destination_latitude),
       destination_longitude = COALESCE($10, destination_longitude),
       route_kind = COALESCE($11::moving_route_kind, route_kind),
       return_journey = COALESCE($12, return_journey),
       is_active = COALESCE($13, is_active)
     WHERE id = $1 RETURNING *`,
    [
      routeId, row.offeringId ?? null, row.originCounty ?? null, row.originCity ?? null,
      row.originLatitude ?? null, row.originLongitude ?? null, row.destinationCounty ?? null,
      row.destinationCity ?? null, row.destinationLatitude ?? null, row.destinationLongitude ?? null,
      row.routeKind ?? null, row.returnJourney ?? null, row.isActive ?? null,
    ],
  );
  return r.rows[0] ?? null;
}

export async function deleteCoverageRoute(routeId: string): Promise<void> {
  await pool.query(`DELETE FROM moving_coverage_routes WHERE id = $1`, [routeId]);
}

// ---- Pricing rules ----
export async function listPricingRules(providerProfileId: string) {
  const r = await pool.query(
    `SELECT * FROM moving_pricing_rules WHERE provider_profile_id = $1 ORDER BY created_at DESC`,
    [providerProfileId],
  );
  return r.rows;
}

export async function insertPricingRule(client: PoolClient | null, row: Record<string, unknown>) {
  const db = client ?? pool;
  const r = await db.query(
    `INSERT INTO moving_pricing_rules
       (provider_profile_id, offering_id, rule_type, base_amount, per_unit_amount, minimum_charge,
        unit_label, currency, tax_treatment)
     VALUES ($1,$2,$3::moving_pricing_rule_type,$4,$5,$6,$7,$8,$9::moving_tax_treatment)
     RETURNING *`,
    [
      row.profileId, row.offeringId ?? null, row.ruleType, row.baseAmount ?? 0,
      row.perUnitAmount ?? 0, row.minimumCharge ?? 0, row.unitLabel ?? null,
      row.currency ?? 'KES', row.taxTreatment ?? 'not_configured',
    ],
  );
  return r.rows[0];
}

export async function updatePricingRule(ruleId: string, row: Record<string, unknown>) {
  const r = await pool.query(
    `UPDATE moving_pricing_rules SET
       offering_id = COALESCE($2, offering_id),
       rule_type = COALESCE($3::moving_pricing_rule_type, rule_type),
       base_amount = COALESCE($4, base_amount),
       per_unit_amount = COALESCE($5, per_unit_amount),
       minimum_charge = COALESCE($6, minimum_charge),
       unit_label = COALESCE($7, unit_label),
       currency = COALESCE($8, currency),
       tax_treatment = COALESCE($9::moving_tax_treatment, tax_treatment),
       is_active = COALESCE($10, is_active)
     WHERE id = $1 RETURNING *`,
    [
      ruleId, row.offeringId ?? null, row.ruleType ?? null, row.baseAmount ?? null,
      row.perUnitAmount ?? null, row.minimumCharge ?? null, row.unitLabel ?? null,
      row.currency ?? null, row.taxTreatment ?? null, row.isActive ?? null,
    ],
  );
  return r.rows[0] ?? null;
}

export async function deletePricingRule(ruleId: string): Promise<void> {
  await pool.query(`DELETE FROM moving_pricing_rules WHERE id = $1`, [ruleId]);
}

// ---- Add-ons ----
export async function listAddOns(providerProfileId: string) {
  const r = await pool.query(
    `SELECT * FROM moving_add_ons WHERE provider_profile_id = $1 ORDER BY created_at DESC`,
    [providerProfileId],
  );
  return r.rows;
}

export async function insertAddOn(client: PoolClient | null, row: Record<string, unknown>) {
  const db = client ?? pool;
  const r = await db.query(
    `INSERT INTO moving_add_ons (provider_profile_id, offering_id, name, description, price, quotation_required)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [row.profileId, row.offeringId ?? null, row.name, row.description ?? null, row.price ?? 0, row.quotationRequired ?? false],
  );
  return r.rows[0];
}

export async function updateAddOn(addOnId: string, row: Record<string, unknown>) {
  const r = await pool.query(
    `UPDATE moving_add_ons SET
       offering_id = COALESCE($2, offering_id),
       name = COALESCE($3, name),
       description = COALESCE($4, description),
       price = COALESCE($5, price),
       quotation_required = COALESCE($6, quotation_required),
       is_active = COALESCE($7, is_active)
     WHERE id = $1 RETURNING *`,
    [addOnId, row.offeringId ?? null, row.name ?? null, row.description ?? null, row.price ?? null, row.quotationRequired ?? null, row.isActive ?? null],
  );
  return r.rows[0] ?? null;
}

export async function deleteAddOn(addOnId: string): Promise<void> {
  await pool.query(`DELETE FROM moving_add_ons WHERE id = $1`, [addOnId]);
}

// ---- Surcharges ----
export async function listSurcharges(providerProfileId: string) {
  const r = await pool.query(
    `SELECT * FROM moving_surcharges WHERE provider_profile_id = $1 ORDER BY created_at DESC`,
    [providerProfileId],
  );
  return r.rows;
}

export async function insertSurcharge(client: PoolClient | null, row: Record<string, unknown>) {
  const db = client ?? pool;
  const r = await db.query(
    `INSERT INTO moving_surcharges (provider_profile_id, name, surcharge_type, amount)
     VALUES ($1,$2,$3::moving_surcharge_type,$4) RETURNING *`,
    [row.profileId, row.name, row.surchargeType, row.amount ?? 0],
  );
  return r.rows[0];
}

export async function updateSurcharge(surchargeId: string, row: Record<string, unknown>) {
  const r = await pool.query(
    `UPDATE moving_surcharges SET
       name = COALESCE($2, name),
       surcharge_type = COALESCE($3::moving_surcharge_type, surcharge_type),
       amount = COALESCE($4, amount),
       is_active = COALESCE($5, is_active)
     WHERE id = $1 RETURNING *`,
    [surchargeId, row.name ?? null, row.surchargeType ?? null, row.amount ?? null, row.isActive ?? null],
  );
  return r.rows[0] ?? null;
}

export async function deleteSurcharge(surchargeId: string): Promise<void> {
  await pool.query(`DELETE FROM moving_surcharges WHERE id = $1`, [surchargeId]);
}

// ---- Coverage validation ----
export interface CoverageContext {
  pickupLat?: number | null;
  pickupLng?: number | null;
  pickupCounty?: string | null;
  destLat?: number | null;
  destLng?: number | null;
  destCounty?: string | null;
}

export async function pickupCoveredByArea(providerProfileId: string, ctx: CoverageContext): Promise<boolean> {
  if (ctx.pickupCounty) {
    const r = await pool.query(
      `SELECT 1 FROM provider_service_areas
        WHERE specialized_profile_id = $1 AND is_active
          AND (county ILIKE $2 OR city ILIKE $2)
        LIMIT 1`,
      [providerProfileId, ctx.pickupCounty],
    );
    if (r.rowCount) return true;
  }
  if (ctx.pickupLat != null && ctx.pickupLng != null) {
    const r = await pool.query(
      `SELECT 1 FROM provider_service_areas
        WHERE specialized_profile_id = $1 AND is_active
          AND latitude IS NOT NULL AND longitude IS NOT NULL AND radius_km IS NOT NULL
          AND 6371 * acos(LEAST(1, GREATEST(-1,
                cos(radians($2::double precision)) * cos(radians(latitude::double precision)) *
                cos(radians(longitude::double precision) - radians($3::double precision)) +
                sin(radians($2::double precision)) * sin(radians(latitude::double precision))
              ))) <= radius_km
        LIMIT 1`,
      [providerProfileId, ctx.pickupLat, ctx.pickupLng],
    );
    if (r.rowCount) return true;
  }
  return false;
}

export async function destinationCoveredByArea(providerProfileId: string, ctx: CoverageContext): Promise<boolean> {
  if (ctx.destCounty) {
    const r = await pool.query(
      `SELECT 1 FROM provider_service_areas
        WHERE specialized_profile_id = $1 AND is_active
          AND (county ILIKE $2 OR city ILIKE $2)
        LIMIT 1`,
      [providerProfileId, ctx.destCounty],
    );
    if (r.rowCount) return true;
  }
  if (ctx.destLat != null && ctx.destLng != null) {
    const r = await pool.query(
      `SELECT 1 FROM provider_service_areas
        WHERE specialized_profile_id = $1 AND is_active
          AND latitude IS NOT NULL AND longitude IS NOT NULL AND radius_km IS NOT NULL
          AND 6371 * acos(LEAST(1, GREATEST(-1,
                cos(radians($2::double precision)) * cos(radians(latitude::double precision)) *
                cos(radians(longitude::double precision) - radians($3::double precision)) +
                sin(radians($2::double precision)) * sin(radians(latitude::double precision))
              ))) <= radius_km
        LIMIT 1`,
      [providerProfileId, ctx.destLat, ctx.destLng],
    );
    if (r.rowCount) return true;
  }
  return false;
}

// A route is explicitly accepted if a matching inter-county/long-distance row exists.
export async function routeAccepted(providerProfileId: string, ctx: CoverageContext): Promise<boolean> {
  const r = await pool.query(
    `SELECT 1 FROM moving_coverage_routes
      WHERE provider_profile_id = $1 AND is_active
        AND (
          ($2::text IS NOT NULL AND origin_county ILIKE $2)
          OR ($3::text IS NOT NULL AND destination_county ILIKE $3)
          OR ($2::text IS NOT NULL AND $3::text IS NOT NULL)
        )
      LIMIT 1`,
    [providerProfileId, ctx.pickupCounty ?? null, ctx.destCounty ?? null],
  );
  return (r.rowCount ?? 0) > 0;
}

// ---- Estimates ----
export async function insertEstimate(client: PoolClient | null, row: Record<string, unknown>) {
  const db = client ?? pool;
  const r = await db.query(
    `INSERT INTO moving_estimates
       (service_request_id, provider_profile_id, offering_id, distance_meters, duration_seconds,
        line_items, subtotal_amount, taxes_amount, total_amount, currency, tax_treatment, status,
        requires_confirmation, valid_until)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::moving_tax_treatment,$12::moving_estimate_status,$13,$14)
     RETURNING *`,
    [
      row.serviceRequestId, row.providerProfileId, row.offeringId ?? null,
      row.distanceMeters ?? null, row.durationSeconds ?? null,
      JSON.stringify(row.lineItems ?? []), row.subtotalAmount ?? 0, row.taxesAmount ?? 0,
      row.totalAmount ?? 0, row.currency ?? 'KES', row.taxTreatment ?? 'not_configured',
      row.status ?? 'estimate', JSON.stringify(row.requiresConfirmation ?? []), row.validUntil,
    ],
  );
  return r.rows[0];
}

export async function listEstimates(serviceRequestId: string) {
  const r = await pool.query(
    `SELECT * FROM moving_estimates WHERE service_request_id = $1 ORDER BY created_at DESC`,
    [serviceRequestId],
  );
  return r.rows;
}

// ---- Discovery search ----
export async function searchPublishedProviders(params: {
  pickupCounty?: string | null;
  destCounty?: string | null;
  limit: number;
}) {
  const r = await pool.query(
    `SELECT p.id AS profile_id, p.business_name, p.verification_status,
            m.display_name, m.tagline, m.description, m.logo_url, m.cover_image_url,
            m.rating_avg, m.rating_count, m.is_verified
       FROM moving_company_profiles m
       JOIN specialized_profiles p ON p.id = m.provider_profile_id
      WHERE m.publication_status = 'published'
        AND p.verification_status = 'approved'
        AND (
          ($1::text IS NULL AND $2::text IS NULL)
          OR EXISTS (
            SELECT 1 FROM provider_service_areas a
             WHERE a.specialized_profile_id = p.id AND a.is_active
               AND ($1::text IS NULL OR a.county ILIKE $1 OR a.city ILIKE $1)
          )
          OR EXISTS (
            SELECT 1 FROM moving_coverage_routes r
             WHERE r.provider_profile_id = p.id AND r.is_active
               AND ($1::text IS NULL OR r.origin_county ILIKE $1 OR r.destination_county ILIKE $1)
               AND ($2::text IS NULL OR r.destination_county ILIKE $2 OR r.origin_county ILIKE $2 OR $2::text IS NULL)
          )
        )
      ORDER BY m.is_verified DESC, m.rating_avg DESC, m.rating_count DESC
      LIMIT $3`,
    [params.pickupCounty ?? null, params.destCounty ?? null, params.limit],
  );
  return r.rows;
}

export async function findPublishedOffering(providerProfileId: string, offeringId?: string | null) {
  const r = await pool.query(
    `SELECT * FROM provider_service_offerings
      WHERE specialized_profile_id = $1 AND status = 'active'
        AND ($2::uuid IS NULL OR id = $2)
      ORDER BY created_at DESC LIMIT 1`,
    [providerProfileId, offeringId ?? null],
  );
  return r.rows[0] ?? null;
}
// ---- Provider accepted quotations + linked job + invoice/payment status ----
export async function listProviderAcceptedQuotations(providerProfileIds: string[]) {
  if (providerProfileIds.length === 0) return [];
  const r = await pool.query(
    `SELECT q.id, q.service_request_id AS "serviceRequestId", q.total_amount::text AS total,
            q.currency, q.version_number AS version, q.valid_until AS "validUntil",
            j.id AS "jobId", j.status AS "jobStatus",
            i.id AS "invoiceId", i.status AS "invoiceStatus",
            i.amount_outstanding::text AS "outstanding"
       FROM service_quotations q
       JOIN moving_jobs j ON j.quotation_id = q.id
       LEFT JOIN invoices i ON i.moving_job_id = j.id
      WHERE q.status = 'accepted' AND q.provider_profile_id = ANY($1::uuid[])
      ORDER BY q.updated_at DESC`,
    [providerProfileIds],
  );
  return r.rows;
}

// ---- Customer moving quotation inbox (Task 14.19-R2) ----
// Returns the CURRENT live version per company for the customer's moving
// requests, enriched with company display info. Status is the backend source
// of truth; the client never derives accepted/expired locally.
export async function listCustomerMovingQuotations(customerUserId: string) {
  const r = await pool.query(
    `SELECT q.id, q.service_request_id AS "serviceRequestId",
            sr.title AS "requestTitle", sr.status AS "requestStatus",
            q.provider_profile_id AS "providerProfileId",
            COALESCE(cp.display_name, sp.business_name) AS "companyName",
            cp.logo_url AS "companyLogo", cp.is_verified AS "isVerified",
            cp.rating_avg AS "ratingAvg", cp.rating_count AS "ratingCount",
            q.version_number AS "versionNumber", q.status::text AS status,
            q.currency, q.subtotal_amount::text AS "subtotalAmount",
            q.total_amount::text AS "totalAmount",
            q.valid_until AS "validUntil", q.terms, q.notes,
            q.supersedes_id AS "supersedesId",
            q.estimated_start AS "estimatedStart",
            q.estimated_completion AS "estimatedCompletion",
            q.created_at AS "createdAt", q.updated_at AS "updatedAt"
       FROM service_quotations q
       JOIN service_requests sr ON sr.id = q.service_request_id
       LEFT JOIN specialized_profiles sp ON sp.id = q.provider_profile_id
       LEFT JOIN moving_company_profiles cp ON cp.provider_profile_id = q.provider_profile_id
      WHERE sr.customer_user_id = $1
        AND sr.domain = 'moving'
        AND q.status::text = ANY($2::text[])
      ORDER BY q.created_at DESC`,
    [customerUserId, ['submitted', 'revised', 'accepted', 'declined', 'expired', 'superseded', 'withdrawn']],
  );
  return r.rows;
}

// A single quotation with its full version chain (for revision history).
export async function getQuotationWithVersions(quotationId: string) {
  const q = await pool.query(
    `SELECT id, service_request_id AS "serviceRequestId", provider_profile_id AS "providerProfileId",
            version_number AS "versionNumber", status::text AS status, currency,
            subtotal_amount::text AS "subtotalAmount", total_amount::text AS "totalAmount",
            valid_until AS "validUntil", terms, notes, supersedes_id AS "supersedesId",
            estimated_start AS "estimatedStart", estimated_completion AS "estimatedCompletion",
            created_at AS "createdAt"
       FROM service_quotations WHERE id = $1`,
    [quotationId],
  );
  if (!q.rows[0]) return null;
  const versions = await pool.query(
    `SELECT id, version_number AS "versionNumber", status::text AS status, currency,
            subtotal_amount::text AS "subtotalAmount", total_amount::text AS "totalAmount",
            valid_until AS "validUntil", terms, notes, supersedes_id AS "supersedesId",
            created_at AS "createdAt"
       FROM service_quotations
      WHERE service_request_id = $1 AND provider_profile_id = $2
      ORDER BY version_number ASC`,
    [q.rows[0].serviceRequestId, q.rows[0].providerProfileId],
  );
  const items = await pool.query(
    `SELECT id, description, quantity::text AS quantity, unit_price::text AS "unitPrice",
            amount::text AS amount, sort_order AS "sortOrder"
       FROM service_quotation_items WHERE quotation_id = $1 ORDER BY sort_order, id`,
    [quotationId],
  );
  return { ...q.rows[0], versions: versions.rows, items: items.rows };
}

export async function listQuotationItems(quotationId: string) {
  const r = await pool.query(
    `SELECT id, description, quantity::text AS quantity, unit_price::text AS "unitPrice",
            amount::text AS amount, sort_order AS "sortOrder"
       FROM service_quotation_items WHERE quotation_id = $1 ORDER BY sort_order, id`,
    [quotationId],
  );
  return r.rows;
}

// Current live quotations for a request (one per company), for comparison.
export async function listCurrentQuotationsForRequest(requestId: string) {
  const r = await pool.query(
    `SELECT q.id, q.provider_profile_id AS "providerProfileId",
            COALESCE(cp.display_name, sp.business_name) AS "companyName",
            cp.logo_url AS "companyLogo", cp.is_verified AS "isVerified",
            cp.rating_avg AS "ratingAvg", cp.rating_count AS "ratingCount",
            q.version_number AS "versionNumber", q.status::text AS status,
            q.currency, q.subtotal_amount::text AS "subtotalAmount",
            q.total_amount::text AS "totalAmount",
            q.valid_until AS "validUntil", q.terms,
            q.estimated_start AS "estimatedStart",
            q.estimated_completion AS "estimatedCompletion"
       FROM service_quotations q
       LEFT JOIN specialized_profiles sp ON sp.id = q.provider_profile_id
       LEFT JOIN moving_company_profiles cp ON cp.provider_profile_id = q.provider_profile_id
      WHERE q.service_request_id = $1 AND q.status::text = ANY($2::text[])
      ORDER BY q.total_amount ASC`,
    [requestId, ['submitted', 'revised']],
  );
  return r.rows;
}
