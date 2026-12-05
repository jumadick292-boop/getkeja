# Task 14.13 — Tenant Marketplace Continuity and Service Ordering Integration

## A. Final verdict

**COMPLETE.**

An active tenant can, under the same authenticated account and without any new
or duplicated subsystem, (1) search House Seeker listings, (2) order services
from the unified service marketplace, and (3) discover service providers — while
the existing House Seeker, Marketplace, Provider, Payments, Messaging and
Notification systems are reused unchanged. Backend integration tests and Flutter
widget tests pass; existing suites remain green.

No backend production code was required: the audit confirmed the existing
endpoints are already `requireAuth`-only (no role gate) and therefore reachable
by an active tenant. The work is wiring + verification, not reconstruction.

## B. Audit findings (what was reused, not rebuilt)

- **House Seeker** backend + Flutter are fully built; every route is guarded only
  by `requireAuth`, so an active tenant can already use them.
  `POST /api/v1/house-seeker/applications` inserts a `rental_applications` row
  (`status='submitted'`, `tenancy_id=NULL`); it does **not** create a tenant or
  tenancy. Only manager-side `rental-applications` `initiateOnboarding` creates a
  tenancy. Continuity therefore holds: searching/applying never spawns a parallel
  tenancy.
- **Service marketplace** is the authoritative ordering path:
  `service_requests` (migration `109_service_marketplace.sql`),
  `service_quotations` + `service_quotation_items`, create via
  `POST /api/v1/marketplace/requests`, quotations via
  `POST /api/v1/marketplace/provider/requests/:id/quotations`.
- **Discovery**: `GET /api/v1/provider/discovery`
  (`provider.routes.ts:130` → `provider.controller.ts:99`), schema
  `providerDiscoveryQuerySchema` (`provider.schemas.ts:23`); categories limited
  to `moving_service_provider | garbage_collection_provider |
  laundry_service_provider`; requires lat+long OR county/city; limit 1–50.
- **Categories**: enum `service_domain` (migration `108`) + seed `109`
  (18 categories). Laundry/moving/internet remain legacy specialized modules, not
  marketplace categories — left intact.

## C. Flutter changes

- `provider_remote_datasource.dart`: added `discoverProviders({category,
  latitude, longitude, county, city, limit})` → `GET /api/v1/provider/discovery`.
- `provider_state.dart`: added `providerDiscoveryProvider`
  (`FutureProvider.family` keyed by `category|county|city|lat|lng`).
- **New** `provider/presentation/pages/provider_discovery_page.dart`: customer
  discovery screen (category dropdown + county/city, results list with
  distance, link to the existing marketplace). Uses a non-scrollable loading
  indicator to avoid nested scrollables.
- `app_router.dart`: added guarded route `/services/providers`.
- `tenancies/.../tenant_home_page.dart`: added three dashboard actions —
  **Find another home** (`/house-seeker`), **Service providers**
  (`/services/providers`), **My service requests** (`/marketplace/requests`).
- `marketplace_request_detail_page.dart`: when `status == 'completed'`, shows a
  **Review provider** shortcut → `/reviews/mine?domain=marketplace&resourceId=…`
  (reuses the existing provider-platform review flow).

## D. Backend changes

- No production code change. Added integration test
  `server/src/modules/marketplace/task-14-13-continuity.test.ts` proving:
  - **A** active tenant searches House Seeker listings → 200, sees the listing.
  - **B** creating a marketplace request → 201 and the tenant's tenancy /
    participant rows are unchanged (no parallel tenancy).
  - **C** tenant discovers providers by county → 200 with results; missing
    location → 400.
  - **D** a tenant cannot read another tenant's request → 403/404.

## E. Tests

- Flutter: `test/features/provider/provider_discovery_test.dart` (2),
  `test/features/marketplace/marketplace_test.dart` (review shortcut ±, 2 new),
  `test/features/tenant_lifecycle/tenant_lifecycle_test.dart` (6).
  `flutter test test/features/provider test/features/marketplace
  test/features/tenant_lifecycle` → **16 passed**.
- Backend: `task-14-13-continuity.test.ts` → **4 passed**. Combined
  `marketplace + house-seeker + provider + tenant` → **143 passed**.
- `flutter analyze` on changed files: only the repo-wide
  `package:flutter/material.dart` deprecation info; no errors.
- Server `tsc --noEmit` (with `--max-old-space-size=8192`; the default heap
  OOMs on this repo): only **pre-existing** errors in
  `landlord-r2-integration.test.ts`, `rms/statements/*`, `tenant.repository.ts`.
  None in the files touched by this task.

## F. Limitations (non-blocking)

- New Flutter screens use literal strings pending l10n extraction (consistent
  with the rest of the in-flight tenant work).
- Discovery intentionally surfaces only the three location-based categories
  (moving / garbage / laundry); the full 18-category catalogue is reached via
  the marketplace browse screen.
- No commits were made; changes are staged in the working tree alongside the
  broader in-flight Task 14.x work.