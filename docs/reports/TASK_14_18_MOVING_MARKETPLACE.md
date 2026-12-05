# Task 14.18 — Moving Company Marketplace, Service Areas, Pricing, Charges & Quotations

## A. Final verdict

**PARTIAL.**

The real, database-backed workflow is implemented and proven end-to-end through
the API + DB (integration tests): a moving company publishes a marketplace
profile and multiple services, defines local/radius/inter-county coverage,
configures flexible pricing + add-ons + surcharges, a customer discovers
companies by pickup/destination, receives a transparent itemised estimate (or a
quotation-required state), the company submits a quotation, the customer accepts,
and a single moving job is created with an immutable agreed price that a later
price-list change cannot alter. Tasks 14.14–14.17 remain intact.

It is PARTIAL (not COMPLETE) because two breadth items are intentionally not
built: (1) custom coverage **polygons** (no PostGIS in this DB — radius/area +
explicit routes are used instead), and (2) the **Flutter customer
estimate/accept screens** (the estimate → quotation → accept → job flow is
proven via the API/DB tests; Flutter currently ships company discovery + provider
marketplace management). Auto-invoicing through the existing billing module is
wired at the schema level (FK columns) but not triggered on acceptance.

## B. Initial audit & gap matrix (evidence)

Reusable (file:line):
- `provider_service_offerings` + `provider_service_pricing` + capabilities —
  migration `107_provider_service_catalogue.sql:59-146`; CRUD `provider.routes.ts:166-177`.
- `provider_service_areas` (country/county/city/neighbourhood + lat/long +
  radius_km) — migration `059`; reused for coverage (no new location tables).
- `service_requests` + `service_quotations` + `service_quotation_items`
  (statuses, `valid_until`, `version_number`, `supersedes_id`) — migration `109`.
- `acceptQuotation` (row-locked, single winner, expiry + version) —
  `marketplace.service.ts:322-409`.
- `moving_jobs` (`service_request_id` UNIQUE, `quotation_id`, `quotation_version`,
  `agreed_price`) + `createJobFromQuotation` snapshot — `114_moving_operations.sql`,
  `moving.service.ts:137-222`.
- Google Routes `calculateRoute` — `listings.repository.ts:130`; `buildRouteEstimate`
  `moving.service.ts:1531`.
- `moving_vehicles`/`moving_drivers` capacity — `150_moving_fleet_and_tracking.sql`.
- Provider authz `resolveProviderContext` — `provider.authorization.ts:30`.
- Reviews/rating summary — `129_provider_reviews`, `reviews.repository.ts`.
- Cloudinary public image upload — `profile-image-upload.service.ts`; private S3 docs.

Missing / partial / conflicts:
- No public provider profile concept, no moving pricing/charge tables, no
  estimate snapshot, no route-based coverage, no PostGIS, no configurable tax
  rates, no `order_id` on invoices. `service_domain` enum extended by 108/109.
- Conflict (pre-existing, see §K): migration `107` grants `service_provider`
  `provider.catalogue.manage`, so `provider-catalogue.test.ts` test 19 fails.

## C. Migrations added
- `155_moving_marketplace.sql` (applied): enums
  `moving_profile_publication_status`, `moving_route_kind`,
  `moving_pricing_rule_type`, `moving_tax_treatment`, `moving_surcharge_type`,
  `moving_estimate_status`; tables `moving_company_profiles`,
  `moving_coverage_routes`, `moving_pricing_rules`, `moving_add_ons`,
  `moving_surcharges`, `moving_estimates` (immutable JSONB line items);
  additive `invoices.moving_job_id/service_request_id` and
  `payment_transactions.moving_job_id` FK columns; `set_updated_at` triggers.

## D. Backend files changed
- New: `server/src/modules/moving/marketplace/{moving-marketplace.schemas,
  .repository,.service,.controller,.routes}.ts`.
- `server/src/app.ts` (mount `/api/v1/moving/marketplace`).
- `server/src/modules/marketplace/marketplace.schemas.ts` (`movingDetailsSchema`
  + `moving*` category mapping).
- New test: `server/src/modules/moving/task-14-18-marketplace.test.ts`.

## E. API endpoints added
Customer: `GET /moving/marketplace/search`,
`POST /moving/marketplace/requests/:id/estimate`,
`GET .../estimates`, `POST .../accept-and-book`.
Company: `GET|POST /company/profile`, `POST /company/profile/publish`,
`GET|POST|PATCH|DELETE /company/coverage-routes`,
`/company/pricing-rules`, `/company/add-ons`, `/company/surcharges`.

## F. Listing lifecycle
`moving_company_profiles.publication_status`: draft → pending_review →
published → suspended/archived (publish requires ≥1 active offering; only
published + approved appear in search).

## G. Operating-area & route implementation
Local: `provider_service_areas` county/city match + lat/long bounding-box radius.
Inter-county/long-distance: `moving_coverage_routes` (origin/destination county
or coords, `route_kind`, `return_journey`). Coverage validation rejects pickup
outside coverage and destination not served unless an explicit route exists;
radius never implies route acceptance.

## H. Pricing models & calculation
`moving_pricing_rule_type` ∈ fixed, starting, per_km, per_hour, per_vehicle,
per_room, per_bedroom, load_volume, load_weight, zone_to_zone, quotation_only.
Estimate = base + per-unit×distance|hours|rooms|bedrooms, clamped to
minimum_charge; add-ons + surcharges summed; tax never hardcoded (taxable with
no rate / not_configured → requires_confirmation). Example (test): fixed 15000
+ packing 3000 + weekend 1500 = 19500, tax “not configured” flagged.

## I. Quotation lifecycle & price integrity
Reuses `service_quotations` (submitted/revised/accepted/declined/expired) with
`version_number`/`supersedes_id`. `accept-and-book` calls `acceptQuotation`
(row-locked, expiry + version, single winner) then creates exactly one
`moving_jobs` row snapshotting `agreed_price` + `quotation_version`; duplicate
acceptance/job creation is refused; later price-list edits do not change the
accepted total.

## J. Security test results (all pass)
Cross-company pricing edit → 403; driver (non-provider) manage → 403;
unpublished not discoverable; pickup outside coverage → 400; unsupported route
→ 400; duplicate acceptance → ≥400; only published+approved discoverable.

## K. Test results
- `task-14-18-marketplace.test.ts`: 9/9.
- Full moving + marketplace backend: 55/55.
- Flutter `test/features/moving/`: 13/13.
- `flutter analyze` (moving + router): no errors.
- Pre-existing failure investigated (not suppressed): `provider-catalogue.test.ts`
  test 19 “permission-cache invalidation” expects 403 for a `service_provider`
  member, but migration `107_provider_service_catalogue.sql:313-318` grants
  `service_provider` `provider.catalogue.manage`, so the request returns 201.
  This predates 14.18 (no provider/org permission code changed here); provider
  suite 61/62.

## L. External configuration
`GOOGLE_MAPS_SERVER_API_KEY` / `GOOGLE_ROUTES_API_KEY` for distance; without
them per_km/per_hour estimates return `quotation_required` (no fabricated
distance). Cloudinary for public images; private S3 for sensitive docs.

## M. Known limitations
No PostGIS polygons; no auto-invoice on acceptance (FK columns only); Flutter
customer estimate/accept screens not built (API/DB proven); tax rates not
configurable (flagged for confirmation).

## N. Tasks 14.14–14.17 intact
Moving suite (fleet, driver accounts, compliance, tracking) 42/42 green.

## O. No commits made.