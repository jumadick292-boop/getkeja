import { pool } from '../../db/pool.js';
import type { ProviderDiscoveryQuery } from './provider-discovery.schema.js';

const providerCategories = [
  'moving_service_provider',
  'garbage_collection_provider',
  'laundry_service_provider',
  'cleaning_service_provider',
  'network_service_provider',
  'solar_service_provider',
  'finishing_service_provider',
  'technical_installation_service_provider',
  'pest_control_service_provider',
];

function domainsForCategory(category: string | null): string[] | null {
  switch (category) {
    case 'moving_service_provider':
      return ['moving'];
    case 'garbage_collection_provider':
      return ['garbage'];
    case 'laundry_service_provider':
      return ['laundry'];
    case 'cleaning_service_provider':
      return ['cleaning', 'landscaping'];
    case 'network_service_provider':
      return ['networking'];
    case 'solar_service_provider':
      return ['solar'];
    case 'finishing_service_provider':
      return null;
    case 'technical_installation_service_provider':
      return ['technical_installation'];
    case 'pest_control_service_provider':
      return ['pest_control'];
    default:
      return null;
  }
}

export async function findProviders(query: ProviderDiscoveryQuery) {
  const domains = domainsForCategory(query.category ?? null);
  const radiusExpression = `6371 * acos(LEAST(1, GREATEST(-1,
    cos(radians($1)) * cos(radians(area.latitude::double precision)) *
    cos(radians(area.longitude::double precision) - radians($2)) +
    sin(radians($1)) * sin(radians(area.latitude::double precision))
  )))`;
  const result = await pool.query(
    `SELECT sp.id AS "profileId", sp.profile_category AS "profileCategory",
            o.id AS "organizationId",
            COALESCE(NULLIF(sp.business_name, ''), NULLIF(o.name, ''),
                     NULLIF(sp.display_name, ''), sp.full_name) AS "businessName",
            sp.full_name AS "providerName",
            COALESCE(sp.business_logo_url, sp.profile_photo_url, o.logo_url) AS "profilePhotoUrl",
            o.name AS "organizationName",
            COALESCE((
              SELECT pm.url
                FROM provider_portfolio_media pm
               WHERE pm.organization_id = o.id
                 AND pm.media_type = 'cover'
                 AND pm.publish_status = 'published'
               ORDER BY pm.updated_at DESC
               LIMIT 1
            ), (
              SELECT pm.url
                FROM provider_portfolio_media pm
               WHERE pm.specialized_profile_id = sp.id
                 AND pm.media_type = 'cover'
                 AND pm.publish_status = 'published'
               ORDER BY pm.updated_at DESC
               LIMIT 1
            ), sp.cover_image_url, o.cover_image_url) AS "coverImageUrl",
            COALESCE((
              SELECT jsonb_agg(
                jsonb_build_object(
                  'id', preview.id,
                  'url', preview.url,
                  'thumbnailUrl', preview.thumbnail_url,
                  'mimeType', preview.mime_type,
                  'width', preview.width,
                  'height', preview.height,
                  'caption', preview.caption,
                  'categoryId', preview.category_id,
                  'sortOrder', preview.sort_order
                )
              )
              FROM (
                SELECT pm.*
                  FROM provider_portfolio_media pm
                 WHERE pm.organization_id = o.id
                   AND pm.media_type = 'photo'
                   AND pm.publish_status = 'published'
                 ORDER BY pm.sort_order ASC, pm.created_at ASC
                 LIMIT 3
              ) preview
            ), (
              SELECT jsonb_agg(
                jsonb_build_object(
                  'id', preview.id,
                  'url', preview.url,
                  'thumbnailUrl', preview.thumbnail_url,
                  'mimeType', preview.mime_type,
                  'width', preview.width,
                  'height', preview.height,
                  'caption', preview.caption,
                  'categoryId', preview.category_id,
                  'sortOrder', preview.sort_order
                )
              )
              FROM (
                SELECT pm.*
                  FROM provider_portfolio_media pm
                 WHERE pm.specialized_profile_id = sp.id
                   AND pm.media_type = 'photo'
                   AND pm.publish_status = 'published'
                 ORDER BY pm.sort_order ASC, pm.created_at ASC
                 LIMIT 3
              ) preview
            ), '[]'::jsonb) AS "portfolioPhotos",
            COALESCE((
              SELECT jsonb_agg(
                jsonb_build_object(
                  'id', preview.id,
                  'url', preview.url,
                  'thumbnailUrl', preview.thumbnail_url,
                  'mimeType', preview.mime_type,
                  'durationSeconds', preview.duration_seconds,
                  'caption', preview.caption,
                  'categoryId', preview.category_id,
                  'sortOrder', preview.sort_order
                )
              )
              FROM (
                SELECT pm.*
                  FROM provider_portfolio_media pm
                 WHERE pm.organization_id = o.id
                   AND pm.media_type = 'video'
                   AND pm.publish_status = 'published'
                 ORDER BY pm.sort_order ASC, pm.created_at ASC
                 LIMIT 3
              ) preview
            ), (
              SELECT jsonb_agg(
                jsonb_build_object(
                  'id', preview.id,
                  'url', preview.url,
                  'thumbnailUrl', preview.thumbnail_url,
                  'mimeType', preview.mime_type,
                  'durationSeconds', preview.duration_seconds,
                  'caption', preview.caption,
                  'categoryId', preview.category_id,
                  'sortOrder', preview.sort_order
                )
              )
              FROM (
                SELECT pm.*
                  FROM provider_portfolio_media pm
                 WHERE pm.specialized_profile_id = sp.id
                   AND pm.media_type = 'video'
                   AND pm.publish_status = 'published'
                 ORDER BY pm.sort_order ASC, pm.created_at ASC
                 LIMIT 3
              ) preview
            ), '[]'::jsonb) AS "portfolioVideos",
            COALESCE((
              SELECT COUNT(*)::integer
                FROM provider_portfolio_media pm
               WHERE pm.organization_id = o.id
                 AND pm.publish_status = 'published'
            ), (
              SELECT COUNT(*)::integer
                FROM provider_portfolio_media pm
               WHERE pm.specialized_profile_id = sp.id
                 AND pm.publish_status = 'published'
            ), 0)::integer AS "portfolioItemCount",
            COALESCE((
              SELECT COUNT(*)::integer
                FROM provider_portfolio_media pm
               WHERE pm.organization_id = o.id
                 AND pm.media_type = 'photo'
                 AND pm.publish_status = 'published'
            ), (
              SELECT COUNT(*)::integer
                FROM provider_portfolio_media pm
               WHERE pm.specialized_profile_id = sp.id
                 AND pm.media_type = 'photo'
                 AND pm.publish_status = 'published'
            ), 0)::integer AS "portfolioPhotoCount",
            COALESCE((
              SELECT COUNT(*)::integer
                FROM provider_portfolio_media pm
               WHERE pm.organization_id = o.id
                 AND pm.media_type = 'video'
                 AND pm.publish_status = 'published'
            ), (
              SELECT COUNT(*)::integer
                FROM provider_portfolio_media pm
               WHERE pm.specialized_profile_id = sp.id
                 AND pm.media_type = 'video'
                 AND pm.publish_status = 'published'
            ), 0)::integer AS "portfolioVideoCount",
            CASE
              WHEN o.id IS NOT NULL AND o.public_call_enabled
                AND length(btrim(o.contact_phone)) BETWEEN 7 AND 20
                AND btrim(o.contact_phone) ~ '^\\+?[0-9][0-9 ()-]*$'
                THEN NULLIF(btrim(o.contact_phone), '')
              WHEN o.id IS NULL AND sp.public_call_enabled
                AND length(btrim(sp.public_call_phone)) BETWEEN 7 AND 20
                AND btrim(sp.public_call_phone) ~ '^\\+?[0-9][0-9 ()-]*$'
                THEN NULLIF(btrim(sp.public_call_phone), '')
              ELSE NULL
            END AS "publicCallPhone",
            (sp.verification_status = 'approved') AS "providerProfileVerified",
            (o.is_verified IS TRUE AND o.verification_status = 'verified') AS "organizationVerified",
            CASE
              WHEN sp.organisation_id IS NULL THEN sp.verification_status = 'approved'
              ELSE o.is_verified IS TRUE AND o.verification_status = 'verified'
            END AS "isVerified",
            sp.description,
            round(coverage."distanceKm"::numeric, 1)::double precision AS "distanceKm",
            coverage.city, coverage.county, coverage."areaDescription",
            COALESCE(reviews."averageRating", 0)::double precision AS "averageRating",
            COALESCE(reviews."reviewCount", 0)::integer AS "reviewCount",
            'confirm_with_provider'::text AS "availabilityStatus",
            COALESCE((
              SELECT jsonb_agg(
                jsonb_build_object(
                  'id', o.id,
                  'title', o.title,
                  'description', o.description,
                  'categoryId', o.category_id,
                  'domain', o.domain::text,
                  'categoryName', sc.name,
                  'capabilities', COALESCE((
                    SELECT jsonb_agg(
                      jsonb_build_object(
                        'id', c.id,
                        'name', c.name,
                        'detail', oc.detail
                      )
                    )
                    FROM provider_service_offering_capabilities oc
                    JOIN service_capabilities c ON c.id = oc.capability_id
                    WHERE oc.offering_id = o.id
                      AND oc.enabled = TRUE AND c.is_active = TRUE
                  ), '[]'::jsonb),
                  'pricing', (
                    SELECT jsonb_build_object(
                      'pricingModel', p.pricing_model,
                      'currency', p.currency,
                      'baseAmount', p.base_amount,
                      'minimumCharge', p.minimum_charge,
                      'unitLabel', p.unit_label,
                      'quotationRequired', p.quotation_required,
                      'isIndicative', p.is_indicative,
                      'priceNotes', p.price_notes
                    )
                    FROM provider_service_pricing p
                    WHERE p.offering_id = o.id
                  )
                )
                ORDER BY sc.name
              )
              FROM provider_service_offerings o
              JOIN service_categories sc ON sc.id = o.category_id
              WHERE o.specialized_profile_id = sp.id
                AND (o.status = 'active' OR (o.status = 'unavailable' AND o.temporary_unavailable_to IS NOT NULL AND o.temporary_unavailable_to < CURRENT_DATE))
                AND sc.is_active = TRUE
                AND ($7::text IS NULL OR o.category_id = $7)
            ), '[]'::jsonb) AS offerings
       FROM specialized_profiles sp
       JOIN users u ON u.id = sp.user_id
       LEFT JOIN organisations o ON o.id = sp.organisation_id
       JOIN LATERAL (
         SELECT area.city, area.county,
                area.area_description AS "areaDescription",
                CASE WHEN $1::double precision IS NULL THEN NULL
                     ELSE ${radiusExpression} END AS "distanceKm"
           FROM provider_service_areas area
          WHERE area.specialized_profile_id = sp.id
            AND area.is_active = TRUE
            AND (
              area.offering_id IS NULL
              OR EXISTS (
                SELECT 1
                  FROM provider_service_offerings area_offering
                  JOIN service_categories area_category
                    ON area_category.id = area_offering.category_id
                 WHERE area_offering.id = area.offering_id
                   AND area_offering.specialized_profile_id = sp.id
                   AND (area_offering.status = 'active' OR (area_offering.status = 'unavailable' AND area_offering.temporary_unavailable_to IS NOT NULL AND area_offering.temporary_unavailable_to < CURRENT_DATE))
                   AND area_category.is_active = TRUE
                   AND ($7::text IS NULL OR area_offering.category_id = $7)
                   AND ($6::text[] IS NULL OR area_offering.domain = ANY($6::service_domain[]))
              )
            )
            AND (
              ($1::double precision IS NOT NULL
                AND area.latitude IS NOT NULL AND area.longitude IS NOT NULL
                AND area.radius_km IS NOT NULL
                AND ${radiusExpression} <= area.radius_km
                AND ($14::double precision IS NULL OR ${radiusExpression} <= $14))
              OR
              ($1::double precision IS NULL
                AND ($10::text IS NULL OR area.county ILIKE $10)
                AND ($11::text IS NULL OR area.city ILIKE $11))
            )
          ORDER BY CASE WHEN $1::double precision IS NULL THEN 0
                        ELSE ${radiusExpression} END ASC
          LIMIT 1
       ) coverage ON TRUE
       LEFT JOIN LATERAL (
         SELECT AVG(r.overall_rating)::numeric AS "averageRating",
                COUNT(*)::integer AS "reviewCount"
           FROM provider_reviews r
          WHERE r.provider_profile_id = sp.id
            AND r.status = 'published'
       ) reviews ON TRUE
      WHERE sp.verification_status = 'approved'
        AND u.is_active = TRUE AND u.account_status = 'active'
        AND sp.profile_category = ANY($3::profile_category[])
        AND ($4::profile_category IS NULL OR sp.profile_category = $4)
        AND ($7::text IS NULL OR EXISTS (
          SELECT 1
            FROM provider_service_offerings exact_offering
            JOIN service_categories exact_category
              ON exact_category.id = exact_offering.category_id
           WHERE exact_offering.specialized_profile_id = sp.id
             AND exact_offering.category_id = $7
             AND exact_offering.domain::text = $8
              AND (exact_offering.status = 'active' OR (exact_offering.status = 'unavailable' AND exact_offering.temporary_unavailable_to IS NOT NULL AND exact_offering.temporary_unavailable_to < CURRENT_DATE))
             AND exact_category.is_active = TRUE
        ))
        AND ($7::text IS NOT NULL OR (
          NOT EXISTS (
            SELECT 1 FROM provider_service_offerings existing
             WHERE existing.specialized_profile_id = sp.id
          )
          OR EXISTS (
            SELECT 1
              FROM provider_service_offerings active_offering
              JOIN service_categories active_category
                ON active_category.id = active_offering.category_id
             WHERE active_offering.specialized_profile_id = sp.id
                AND (active_offering.status = 'active' OR (active_offering.status = 'unavailable' AND active_offering.temporary_unavailable_to IS NOT NULL AND active_offering.temporary_unavailable_to < CURRENT_DATE))
               AND active_category.is_active = TRUE
               AND ($6::text[] IS NULL OR active_offering.domain = ANY($6::service_domain[]))
          )
        ))
        AND ($12::numeric IS NULL OR reviews."averageRating" >= $12)
        AND ($9::text IS NULL OR (
          COALESCE(sp.business_name, '') ILIKE '%' || $9 || '%'
          OR COALESCE(o.name, '') ILIKE '%' || $9 || '%'
          OR COALESCE(sp.display_name, '') ILIKE '%' || $9 || '%'
          OR COALESCE(sp.full_name, '') ILIKE '%' || $9 || '%'
          OR COALESCE(sp.description, '') ILIKE '%' || $9 || '%'
          OR EXISTS (
            SELECT 1
              FROM provider_service_offerings search_offering
              JOIN service_categories search_category
                ON search_category.id = search_offering.category_id
             WHERE search_offering.specialized_profile_id = sp.id
               AND search_offering.status = 'active'
               AND search_category.is_active = TRUE
               AND ($7::text IS NULL OR search_offering.category_id = $7)
               AND (
                 search_offering.title ILIKE '%' || $9 || '%'
                 OR search_offering.description ILIKE '%' || $9 || '%'
                 OR search_category.name ILIKE '%' || $9 || '%'
                 OR EXISTS (
                   SELECT 1
                     FROM provider_service_offering_capabilities search_capability
                     JOIN service_capabilities capability
                       ON capability.id = search_capability.capability_id
                    WHERE search_capability.offering_id = search_offering.id
                      AND search_capability.enabled = TRUE
                      AND capability.is_active = TRUE
                      AND capability.name ILIKE '%' || $9 || '%'
                 )
               )
          )
        ))
      ORDER BY
        CASE WHEN $13 = 'highest_rated' THEN reviews."averageRating" END DESC NULLS LAST,
        CASE WHEN $13 = 'nearest' THEN coverage."distanceKm" END ASC NULLS LAST,
        CASE WHEN $13 = 'name' THEN COALESCE(NULLIF(sp.business_name, ''), sp.display_name, sp.full_name) END ASC NULLS LAST,
        coverage."distanceKm" ASC NULLS LAST,
        reviews."averageRating" DESC NULLS LAST,
        sp.business_name ASC
      LIMIT $5 + 1 OFFSET $15`,
    [
      query.latitude ?? null,
      query.longitude ?? null,
      providerCategories,
      query.category ?? null,
      query.limit,
      domains,
      query.categoryId ?? null,
      query.domain ?? null,
      query.search || null,
      query.county ? `%${query.county}%` : null,
      query.city ? `%${query.city}%` : null,
      query.minRating ?? null,
      query.sortBy,
      query.radiusKm ?? null,
      query.offset,
    ],
  );
  return {
    rows: result.rows.slice(0, query.limit),
    hasMore: result.rows.length > query.limit,
  };
}
