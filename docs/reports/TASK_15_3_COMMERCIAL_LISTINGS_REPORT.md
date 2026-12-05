# Task 15.3 — Commercial Property Listings: Commercial Spaces, Business Premises, Attributes & Management

**Date:** 2026-11-28
**Verdict:** COMPLETE
**Migration:** `161_commercial_listing_details.sql` (applied)

## 1. Final verdict

COMPLETE. An authorized commercial property owner can create, edit and publish a
fully detailed commercial listing through Flutter, backed by real persisted data,
with commercial-specific attributes, facilities, pricing, location and media, and
correct public discovery, with preserved RMS compatibility.

## 2. Existing architecture discovered (reused)

- **Classification (15.1):** `classification.ts` + `GET /api/v1/listings/classification`; extended with `shared_office` and `coworking_space` commercial types.
- **Residential (15.2):** `residential_details` JSONB + `residential.ts` + wizard — reused as the pattern; commercial kept fully separate.
- **Properties/property_listings** tables, ownership, status lifecycle, `pricing_frequency` (084), `availability_status` (160).
- **Media** (Cloudinary `property-media.service.ts`, `property_media`) reused unchanged.
- **Location** (`latitude`/`longitude`, `PropertyLocationPickerPage`) reused.
- **RMS** units/tenancies reference `property_id`; untouched.
- **House-seeker discovery** `property_listings ⋈ properties ⋈ units`.

No duplicate tables, routers, repositories, upload services or clients.

## 3. Commercial categories & attributes implemented

New `commercial_details` JSONB (coexists with `residential_details`; never cross-written):

- **Basic:** condition, furnished status, availability, permitted uses, suitable activities, business restrictions.
- **Space (conditional by type via `applicableSpaceFields`):** floor area + unit, number of floors, floor number, office rooms, private offices, open-plan area, meeting/conference rooms, reception, boardroom, storage rooms, loading docks/areas, shopfront, display area, customer service area, kitchenette, toilets, ceiling height, layout, internal layout.
  - Office → office/reception/meeting attributes; Shop → shopfront/display; Warehouse → storage/loading/ceiling height; Showroom → display/customer; Restaurant → kitchen/customer.
- **Facilities:** 28-key structured commercial taxonomy (utilities, safety, security, access, amenity), stored as a key array + mirrored into `amenities` JSONB.
- **Location/access:** business district, road frontage, main-road access, public transport, nearby landmarks (reuses geo location).
- **Compliance (informational):** zoning, fire-safety info, accessibility info, business restrictions — explicitly not a compliance guarantee.
- **Pricing:** advertised price + frequency (monthly/annual/sale/per_sqm/per_sqft/one_time) + currency + service charge + negotiable. Marketing-only; RMS owns billing.

Server-side validation (`validateCommercialDetails`): rejects non-commercial types, unknown facilities/uses, missing price frequency, negative counts; type-specific applicability enforced.

## 4. Database migrations

- `161_commercial_listing_details.sql`: `properties.commercial_details JSONB` + GIN index. Additive only; `residential_details` untouched.

## 5. Backend endpoints & validation

- `POST/PATCH /api/v1/landlord/properties` accept `commercialDetails` (Zod + `validateCommercialDetails`).
- `GET /api/v1/listings/classification` now returns a `commercial` section (facilities, conditions, permitted uses, size units, price frequencies, layouts, availability, furnished).
- House-seeker `getPublicListingById` returns `commercialDetails` (+ existing classification/availability).
- Listing pricing/availability reuse existing `pricingFrequency`/`availabilityStatus`.

## 6. Flutter screens & workflows

`create_property_page.dart` branches by market category: commercial listings show Space, Facilities, Use & Compliance, and commercial Pricing steps (no residential room fields). Edit mode pre-fills from `commercialDetails`. `commercialDetails` threaded through datasource → repository → usecase → notifier → entity/model. Backend taxonomy drives all dropdowns/checkboxes.

## 7. Media & document integration

Reused Cloudinary media endpoints and `PropertyLocationPickerPage` unchanged. Compliance documents remain private via existing document infrastructure (not exposed publicly).

## 8. House-seeker discovery

Published commercial listings surface via existing search. Detail page renders a "Property details" section with commercial type, intent, floor area, floors, office/meeting rooms, condition, layout, permitted-use/facility counts, availability. Residential listings get no commercial attributes (and vice versa).

## 9. RMS compatibility evidence

- `commercial_details`/`availability_status` additive; units/tenancies/invoices untouched.
- Advertised pricing is marketing-only.
- Existing landlord/unit/tenancy tests green.
- A commercial building can still contain multiple units (units reference property_id; unchanged).

## 10. Authorization & security

- Create/update/delete gated by `assertPropertyAccess` (owner/delegated scope); unchanged.
- Public discovery returns only published rows; private compliance documents never included.
- Server-side classification + commercial validation cannot be bypassed by the client.

## 11. Test commands & counts

Backend:
```
NODE_OPTIONS=--max-old-space-size=8192 npx vitest run \
  src/modules/landlord src/modules/listings src/modules/house-seeker \
  src/modules/agent src/modules/property
→ 10 files, 255 tests passed
```
New `src/modules/property/task-15-3-commercial.test.ts` → 10 tests.

Flutter:
```
flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 \
  test/features/property_management/ test/features/house_seeker/
→ 133 tests passed
```
New `test/features/property_management/commercial_form_test.dart` → 5 tests.

Static analysis: `flutter analyze lib/features/property_management lib/features/house_seeker` → 0 errors; `tsc --noEmit` clean for changed files (pre-existing RMS/tenant errors unrelated).

## 12. Known limitations

- Full multi-unit commercial building allocation, commercial tenancy contracts, complete pricing engine, sale transactions and commercial billing are out of scope (later tasks).
- Advertised price stored for marketing; RMS owns contractual charges.
- No full end-to-end widget test of the commercial wizard (nested-Scaffold layout is fragile under the test harness); pure space-applicability logic and taxonomy parsing are unit-tested, persistence/validation covered by backend tests.

## 13. Files changed

Backend:
- `server/src/db/migrations/161_commercial_listing_details.sql` (new, applied)
- `server/src/modules/property/commercial.ts` (new)
- `server/src/modules/property/task-15-3-commercial.test.ts` (new)
- `server/src/modules/property/classification.ts`
- `server/src/modules/landlord/landlord.schema.ts`
- `server/src/modules/landlord/landlord.repository.ts`
- `server/src/modules/landlord/landlord.controller.ts`
- `server/src/modules/listings/listings.controller.ts`
- `server/src/modules/house-seeker/house-seeker.repository.ts`

Flutter:
- `Mobile/lib/features/property_management/presentation/state/commercial_form_logic.dart` (new)
- `Mobile/lib/features/property_management/presentation/state/classification_state.dart`
- `Mobile/lib/features/property_management/presentation/pages/create_property_page.dart`
- `Mobile/lib/features/property_management/data/datasources/property_remote_datasource.dart`
- `Mobile/lib/features/property_management/data/repositories/property_repository_impl.dart`
- `Mobile/lib/features/property_management/domain/repositories/property_repository.dart`
- `Mobile/lib/features/property_management/domain/usecases/create_property.dart`
- `Mobile/lib/features/property_management/presentation/state/property_state.dart`
- `Mobile/lib/features/property_management/domain/entities/property.dart`
- `Mobile/lib/features/property_management/data/models/property_model.dart`
- `Mobile/lib/features/house_seeker/domain/entities/house_seeker_models.dart`
- `Mobile/lib/features/house_seeker/presentation/pages/house_seeker_listing_detail_page.dart`
- `Mobile/test/features/property_management/commercial_form_test.dart` (new)

## 14. No commits

No commits were made.