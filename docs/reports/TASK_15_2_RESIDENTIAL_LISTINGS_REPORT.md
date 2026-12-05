# Task 15.2 — Residential Property Listings: Complete Listing Forms, Attributes & Management

**Date:** 2026-11-28
**Verdict:** COMPLETE
**Migration:** `160_residential_listing_details.sql` (applied)

## 1. Final verdict

COMPLETE. An authorized landlord can create, edit and publish a complete
residential listing through Flutter with real backend persistence, valid
classification, structured property attributes, location and media, and correct
display to house seekers, without breaking existing RMS workflows.

## 2. Existing functionality discovered (reused, not duplicated)

- **Classification (Task 15.1):** `classification.ts` taxonomy + `GET /api/v1/listings/classification`.
- **Properties table** (`039`) with `amenities`/`features`/`images` JSONB, status lifecycle, ownership.
- **Property listings** (`069`) with `rent_amount`, `deposit_amount`, `pricing_frequency` (`084`), `furnished`, `pet_policy`, `smoking_allowed`, status history.
- **Media** (`147` + `property-media.service.ts`): Cloudinary uploads, ownership checks, ordering, cover, `property_media` table. Reused unchanged.
- **Location:** `latitude`/`longitude` on properties + `PropertyLocationPickerPage`.
- **RMS:** units/tenancies reference `property_id`; classification lives on the property, never the unit.
- **House-seeker discovery:** `property_listings` ⋈ `properties` ⋈ `units` search/detail.
- **Flutter:** `create_property_page.dart` wizard, `property_classification_selector.dart`, design system.

No new tables, routers, repositories, upload systems or duplicate clients were created.

## 3. Residential listing attributes implemented

Structured, type-aware attributes persisted as JSONB `residential_details`:

- **Basic:** condition, construction status, availability status, furnished status (all taxonomy-driven).
- **Rooms/building (conditional by type):** bedrooms, bathrooms, toilets, living rooms, kitchens + kitchen type, dining area, balcony, study, servant's quarters, storage, floor number, total floors, building/block name, property size + unit, plot size.
- **Amenities:** 23-key structured catalog (utilities, security, safety, recreation, convenience, accessibility) stored as a key array and mirrored into the property `amenities` JSONB for discovery filtering. Extensible via one entry.
- **Utilities:** water/electricity billing, separate meters, internet, service charge, other recurring charges (stored, not billed — RMS owns billing).
- **Rules:** pets, smoking, visitor policy, noise, occupancy limit, other rules.
- **Pricing/availability:** advertised price + frequency (monthly/weekly/daily/annual/sale/one_time) + currency; availability is marketing-only and never overwrites tenancy occupancy.

Type-specific validation (server-side, `validateResidentialDetails`):
- Bedsitter/single/shared room → no bedroom/living-room count forced.
- Apartments/houses → bedrooms required (≥1).
- Land/non-residential → no room fields.
- Unknown amenities, bad pricing, missing price frequency rejected.

Audience is independent of property type (families/professionals for residential; students/tourists for their categories).

## 4. Database changes

- `160_residential_listing_details.sql`:
  - `properties.residential_details JSONB` (+ GIN index).
  - `property_listings.availability_status VARCHAR(30) DEFAULT 'available'` with CHECK.
  - Additive only; no existing column/record altered.

## 5. Backend endpoints & validation

- `POST/PATCH /api/v1/landlord/properties` — accept `residentialDetails`, validated by Zod + `validateResidentialDetails` (type-specific).
- `POST/PATCH /api/v1/landlord/listings` — accept `pricingFrequency` + `availabilityStatus` (enum-validated).
- `GET /api/v1/listings/classification` — now also returns `residential` taxonomy (amenities, conditions, statuses, units, frequencies, kitchen types) so Flutter uses the backend as the single source.
- House-seeker `getPublicListingById` returns `residentialDetails` + classification + availability; card columns include `marketCategory`, `propertyTypeKey`, `listingIntent`, `intendedAudience`, `availabilityStatus`.

## 6. Flutter screens & workflows

`create_property_page.dart` extended to an 8-step wizard: Details, Rooms, Amenities, Utilities, Pricing, Location, Media, Review.
- Dynamic room fields via `applicableRoomFields` (mirrors backend).
- Amenities grouped by category from backend taxonomy.
- Edit mode (`CreatePropertyPage(property: …)`) wired from the property detail app bar; pre-fills all fields.
- Form-state preserved across steps; backend validation errors surfaced via `AppNotice`.
- `residentialDetails` threaded through datasource → repository → usecase → notifier → entity/model.

## 7. Media & location integration

Reused existing Cloudinary media endpoints and `PropertyLocationPickerPage` unchanged. Images/video attach after create; coordinates persist on the property.

## 8. House-seeker discovery integration

Published listings already surface via existing search. Detail page now renders a "Property details" section (type, intent, audience, rooms, condition, furnishing, size, availability, amenity count) from `residentialDetails`. Unpublished/private data is not exposed (only published listings are returned).

## 9. RMS compatibility evidence

- `residential_details` and `availability_status` are additive; units/tenancies/invoices untouched.
- Advertised pricing is marketing-only and never writes to invoices/tenancies.
- Existing landlord/unit/tenancy tests remain green (see counts).

## 10. Security & authorization

- Property create/update/delete and listing create/update all call `assertPropertyAccess` (owner/delegated scope); unchanged.
- Media endpoints retain ownership checks.
- Public discovery returns only `status = 'published'` rows; private documents never included.
- Server-side validation cannot be bypassed by client requests.

## 11. Test commands & counts

Backend:
```
NODE_OPTIONS=--max-old-space-size=8192 npx vitest run \
  src/modules/landlord src/modules/listings src/modules/house-seeker \
  src/modules/agent src/modules/property
→ 9 files, 245 tests passed
```
New: `src/modules/property/task-15-2-residential.test.ts` → 9 tests (taxonomy, type-specific validation, persistence, update, listing pricing/availability, invalid status).

Flutter:
```
flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 \
  test/features/property_management/ test/features/house_seeker/
→ 128 tests passed
```
New: `test/features/property_management/residential_form_test.dart` → 5 tests (room applicability, residential taxonomy parsing).

Static analysis:
- `flutter analyze lib/features/property_management lib/features/house_seeker` → 0 errors.
- `tsc --noEmit` → no errors in Task 15.2 files (pre-existing RMS/tenant errors remain, unrelated).

## 12. Known limitations

- Full multi-unit/bed-space/tenancy architecture and the complete rental pricing engine are out of scope (later tasks).
- The advertised price is stored on the property for marketing; the dedicated rental-pricing task will own the full engine.
- A full end-to-end widget test of the 8-step wizard was not added because the page's nested-Scaffold layout is fragile under the test harness; the pure room-applicability logic and taxonomy parsing are unit-tested, and persistence/validation are covered by backend tests.

## 13. Files changed

Backend:
- `server/src/db/migrations/160_residential_listing_details.sql` (new, applied)
- `server/src/modules/property/residential.ts` (new)
- `server/src/modules/property/task-15-2-residential.test.ts` (new)
- `server/src/modules/landlord/landlord.schema.ts`
- `server/src/modules/landlord/landlord.repository.ts`
- `server/src/modules/landlord/landlord.controller.ts`
- `server/src/modules/listings/listings.controller.ts`
- `server/src/modules/house-seeker/house-seeker.repository.ts`

Flutter:
- `Mobile/lib/features/property_management/presentation/state/residential_form_logic.dart` (new)
- `Mobile/lib/features/property_management/presentation/state/classification_state.dart`
- `Mobile/lib/features/property_management/presentation/pages/create_property_page.dart`
- `Mobile/lib/features/property_management/presentation/pages/property_detail_page.dart`
- `Mobile/lib/features/property_management/domain/entities/property.dart`
- `Mobile/lib/features/property_management/data/models/property_model.dart`
- `Mobile/lib/features/property_management/data/datasources/property_remote_datasource.dart`
- `Mobile/lib/features/property_management/data/repositories/property_repository_impl.dart`
- `Mobile/lib/features/property_management/domain/repositories/property_repository.dart`
- `Mobile/lib/features/property_management/domain/usecases/create_property.dart`
- `Mobile/lib/features/property_management/presentation/state/property_state.dart`
- `Mobile/lib/features/house_seeker/domain/entities/house_seeker_models.dart`
- `Mobile/lib/features/house_seeker/presentation/pages/house_seeker_listing_detail_page.dart`
- `Mobile/test/features/property_management/residential_form_test.dart` (new)

## 14. No commits

No commits were made.