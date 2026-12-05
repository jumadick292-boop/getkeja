# Task 15.5 — Short-Stay Accommodation (Serviced Apartments, Holiday Homes, Guest Houses, Rooms & Advertised Availability)

**Status:** Complete
**Date:** 2026-11-29
**Scope:** Additive short-stay accommodation listing workflow across backend (Express 5 / TS / PostgreSQL / Zod) and Flutter (Riverpod / Dio / GoRouter), with structured serviced/holiday/guest-house attributes, a structured amenity + service catalogue, real persisted advertised availability ranges, discovery surfacing, tests, and no changes to the existing property / tenant / tenancy / payment / booking systems. No commits made.

---

## 1. Objective

Implement short-stay accommodation as a first-class, distinct listing concept without collapsing it into residential/commercial/student or inventing a booking/reservation system:

- Short-stay taxonomy (serviced apartments, holiday homes, guest houses, private guest rooms, short-stay rooms, serviced studios).
- Structured `short_stay_details` attributes (furnished status, condition, bedrooms/bathrooms/beds, guest capacity, kitchen type, guest suitability, grouped amenities, service-inclusion states, guest-rule policies, cancellation policy, pricing unit/frequency, advertised availability status).
- Real, persisted advertised availability ranges in a dedicated table (marketing availability only — never a confirmed booking).
- Discovery surfacing (price basis, furnished status, guest capacity) in public listings and the house-seeker app.
- Server-side validation regardless of client validation; per-property vs per-room vs per-person price-basis integrity; inverted-range rejection.

Built on the completed classification (15.1), residential (15.2), commercial (15.3) and student (15.4) foundations.

---

## 2. Architecture Decision

The existing `units` table carries tenancy meaning (rent, deposit, status, meter). A short-stay accommodation is a **marketing listing over a physical property/unit, not a tenancy**, and advertised availability must never be represented as a confirmed booking. Compromising `units` or inventing reservations would damage tenancy semantics and the RMS.

**Decision:** short-stay details persist as JSONB (`properties.short_stay_details`, migration 163) and advertised availability persists in a dedicated `short_stay_availability` table referencing `property_id` (with an optional, nullable `unit_id` reserved for future RMS linkage in a later task). No duplicate property / listing / tenant / tenancy / payment / booking system is introduced. Documented in `shortStay.ts` and the migration 163 header.

Four distinct concepts are never collapsed:
- listing intent (`rent | sale | short_stay`)
- market category (`residential | commercial | student | short_stay | land`)
- property type (per-category taxonomy)
- intended audience (`general | students | professionals | families | tourists`)

---

## 3. Categories & Taxonomy

Short-stay property-type keys resolve via `getPropertyType(...).category === 'short_stay'` (`shortStay.ts`):
`serviced_apartment`, `holiday_home`, `guest_house`, `private_guest_room`, `short_stay_room`, `serviced_studio`, etc.

Structured option catalogues (`shortStay.ts`, single source of truth):
- `FURNISHED_STATUSES` — unfurnished / semi_furnished / furnished.
- `SHORT_STAY_CONDITIONS` — new / excellent / good / fair / poor / under_renovation.
- `AVAILABILITY_STATUSES` — available / unavailable / temporarily_unavailable / under_maintenance (advertised only).
- `GUEST_SUITABILITY` — individuals / couples / families / business_travellers / groups / students.
- `KITCHEN_TYPES` — separate / open_plan / studioette / none.
- `SHORT_STAY_FACILITIES` — 30 grouped amenities (furniture, appliances, utilities, convenience, security, recreation, accessibility).
- `SERVICE_KEYS` + `SERVICE_INCLUSIONS` — housekeeping, breakfast, etc., each `included | optional | unavailable` (a facility existing does not imply the service is included).
- `PRICE_UNITS` — per_property / per_room / per_person / per_bed (a per-person rate is never displayed as per-property).
- `PRICE_FREQUENCIES` — nightly / weekly / monthly.
- `CANCELLATION_POLICIES`, `DISTANCE_UNITS`.

---

## 4. Data Model & Migration

`server/src/db/migrations/163_short_stay_accommodation.sql` (new, applied):
- `ALTER TABLE properties ADD COLUMN IF NOT EXISTS short_stay_details JSONB` + GIN index.
- `short_stay_availability` table: `property_id` (FK, cascade), optional `unit_id` (FK, set null), `start_date`/`end_date` with `CHECK (end_date >= start_date)` (rejects inverted ranges), `status` (advertised), `note`, audit columns, `updated_at` trigger.
- Indexes on `property_id` and `(property_id, start_date, end_date)`.
- No existing columns/records altered or dropped.

---

## 5. Backend Validation (`shortStay.ts`)

- `isShortStayType(key)` — category check.
- `validateShortStayDetails(details, propertyTypeKey)` — validates every enum field against its catalogue, facility keys against `SHORT_STAY_FACILITIES`, service keys/inclusions, time/date formats, non-negative additional charges (cleaning fee, security deposit), `minGuests <= maxGuests`, and price-unit presence when a price is set.
- `validateAvailabilityRange(input)` — date format, `end >= start`, valid status.
- Server-side validation runs regardless of client validation; strict schemas reject unknown keys.

---

## 6. API Surface

- `landlord.schema.ts` — `shortStayDetails` (validated via `validateShortStayDetails`) on property create/update; `createShortStayAvailabilitySchema`, `updateShortStayAvailabilitySchema`, `shortStayAvailabilityQuerySchema`.
- `landlord.repository.ts` — persists/reads `short_stay_details`; CRUD for `short_stay_availability`.
- `landlord.controller.ts` / `landlord.routes.ts` — `createShortStayAvailability`, `getShortStayAvailability`, `listShortStayAvailability`, `updateShortStayAvailability`, `deleteShortStayAvailability` (ownership-scoped).
- `listings.controller.ts` — public taxonomy endpoint exposes short-stay catalogues (facilities, furnished/condition/availability, kitchen, price units/frequencies, service keys).
- `house-seeker.repository.ts` — public discovery surfaces `shortStayPriceUnit`, `shortStayFurnished`, `shortStayMaxGuests`, and full `shortStayDetails`.

---

## 7. Flutter (House-Seeker App)

- `short_stay_form_logic.dart` (new) — `isShortStayType`, `isSelfContainedShortStayType`, `isRoomOnlyShortStayType`, `defaultPriceUnit` (room-only → per_room, self-contained → per_property), `applicableShortStayFields` (room-only types omit kitchen/living fields), `validateShortStayForm` (mirrors server rules).
- `classification_state.dart` (new) — parses the short-stay taxonomy from the public endpoint.
- `house_seeker_models.dart` — `ListingDetailModel.shortStayDetails` + `shortStayPriceUnit` / `shortStayFurnished` / `shortStayMaxGuests` + `shortStayDetails` constructor param.
- `house_seeker_listing_detail_page.dart` — `_shortStayRows(...)` renders a short-stay detail section (accommodation, furnishing, condition, bedrooms/bathrooms/beds, guest capacity, kitchen, suitable-for, amenities, services, check-in/out, cancellation, price basis, cleaning fee, deposit, availability).

---

## 8. Discovery Integrity

- Price basis (`per_property` / `per_room` / `per_person` / `per_bed`) is always surfaced so a per-person rate is never shown as a per-property rate.
- Advertised availability is marketing-only and never overwrites tenancy occupancy or represents a confirmed booking.
- Furnished status and guest capacity surfaced in public listings and the house-seeker detail view.

---

## 9. RMS / Legacy Preservation Evidence

- `units` / `tenancies` / payments / bookings untouched; short-stay data isolated in a JSONB column + dedicated availability table with optional future `unit_id` linkage.
- Legacy rows keep `market_category` NULL + original `property_type`.
- Backend regression (11 files / 282 tests) passes, including RMS/legacy preservation assertions.

---

## 10. Test Commands & Counts

Backend:
```
cd server && NODE_OPTIONS=--max-old-space-size=8192 npx vitest run \
  src/modules/landlord src/modules/listings src/modules/house-seeker src/modules/property
```
Result: **11 files, 282 tests passed.** Includes `task-15-5-short-stay.test.ts` (**18 tests**): taxonomy, facility/service/price-unit catalogues, `validateShortStayDetails` (enum + facility + service + non-negative charge + min/max guests + time format + price-unit-required), `validateAvailabilityRange` (inverted range, bad status), property create with `shortStayDetails`, availability CRUD, per-property vs per-room pricing, public discovery (`shortStayPriceUnit`/`shortStayFurnished`/`shortStayMaxGuests`), RMS/legacy preservation.

Flutter:
```
cd Mobile && flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 \
  test/features/property_management/short_stay_form_test.dart
```
Result: **14 tests passed** (`isShortStayType`, `isSelfContainedShortStayType`, `isRoomOnlyShortStayType`, `defaultPriceUnit`, `applicableShortStayFields`, `validateShortStayForm`, classification provider parsing of short-stay taxonomy).

Full Flutter regression:
```
cd Mobile && flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 \
  test/features/property_management/ test/features/house_seeker/
```
Result: **155 tests passed.**

Analyze:
```
cd Mobile && flutter analyze lib/features/house_seeker lib/features/property_management
```
Result: **no errors** in changed files (remaining analyzer items are pre-existing infos/warnings).

Typecheck:
```
cd server && NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit
```
Result: **0 errors in Task 15.5 files.** 16 pre-existing errors remain in unrelated files (`landlord-r2-integration.test.ts`, `rms/statements/*`, `tenant/tenant.repository.ts`) — same set noted in 15.4, not introduced here.

---

## 11. Security

- Server-side validation independent of client; strict schemas reject unknown keys.
- Ownership/cross-property checks (403) on availability CRUD.
- Inverted availability ranges rejected at the DB level (CHECK) and in validation.
- No secrets logged; audit columns (`created_by`/`updated_by`) recorded.

---

## 12. Limitations / Carry-Forward

- **Localization:** short-stay wizard/detail labels are hardcoded English (mirrors the accepted 15.2–15.4 approach); en/sw localization is a known limitation.
- **Deferred to a later task (RMS linkage):** full short-stay booking/reservation engine, payment capture, and RMS `unit_id` linkage on `short_stay_availability`. Advertised availability remains marketing-only.
- **Deferred:** per-unit availability calendars and channel-manager/iCal sync.
- Availability status is marketing-only and never overwrites tenancy occupancy.
- Pre-existing TS errors in `landlord-r2-integration.test.ts`, `rms`, `tenant` are unrelated to this work (noted previously).

---

## 13. Files Changed (Task 15.5)

Backend:
- `server/src/modules/property/shortStay.ts` (new)
- `server/src/db/migrations/163_short_stay_accommodation.sql` (new, applied)
- `server/src/modules/property/task-15-5-short-stay.test.ts` (new)
- `server/src/modules/landlord/landlord.schema.ts`
- `server/src/modules/landlord/landlord.repository.ts`
- `server/src/modules/landlord/landlord.controller.ts`
- `server/src/modules/landlord/landlord.routes.ts`
- `server/src/modules/listings/listings.controller.ts`
- `server/src/modules/house-seeker/house-seeker.repository.ts`

Flutter:
- `Mobile/lib/features/property_management/presentation/state/short_stay_form_logic.dart` (new)
- `Mobile/lib/features/property_management/presentation/state/classification_state.dart` (new)
- `Mobile/lib/features/house_seeker/domain/entities/house_seeker_models.dart`
- `Mobile/lib/features/house_seeker/presentation/pages/house_seeker_listing_detail_page.dart`
- `Mobile/test/features/property_management/short_stay_form_test.dart` (new)