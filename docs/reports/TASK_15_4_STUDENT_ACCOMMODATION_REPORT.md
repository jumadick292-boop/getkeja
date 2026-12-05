# Task 15.4 — Student Accommodation (Hostels, Student Rooms, Shared Rooms, Bed-Space Inventory & Discovery)

**Status:** Complete
**Date:** 2026-11-28
**Scope:** Additive student-accommodation listing workflow across backend (Express 5 / TS / PostgreSQL / Zod) and Flutter (Riverpod / Dio / GoRouter), with structured room + bed-space inventory, discovery surfacing, tests, and no changes to the existing property / tenant / tenancy / payment systems. No commits made.

---

## 1. Objective

Implement student accommodation as a first-class, distinct listing concept without collapsing it into residential/commercial or duplicating RMS systems:

- Student-specific taxonomy (hostels, student residences, single/shared student rooms, studios, bedsitters, apartments, bed spaces).
- Structured `student_details` attributes (gender policy, furnished status, condition, institution/campus, distance, facilities, house rules, pricing basis).
- Real, persisted room and bed-space inventory (capacity accounting with availability/occupied/reserved invariants).
- Discovery surfacing (available bed spaces, price basis) in public listings and the house-seeker app.
- Server-side validation regardless of client validation; cross-property ownership checks; duplicate active occupant prevention.

Built on the completed classification (15.1), residential (15.2) and commercial (15.3) foundations.

---

## 2. Architecture Decision

The existing `units` table carries tenancy meaning (rent, deposit, status, meter). A hostel room is finer-grained than a unit, and an individual bed is finer still. Compromising `units` would damage tenancy semantics and the RMS.

**Decision:** student inventory uses dedicated `student_rooms` + `student_beds` tables referencing `property_id` (with an optional, nullable `unit_id` reserved for future RMS linkage in Task 15.6). Structured attributes persist as JSONB (`properties.student_details`). No duplicate property / listing / tenant / tenancy / payment system is introduced. Documented in `student.ts` and migration 162 headers.

Four distinct concepts are never collapsed:
- listing intent (`rent | sale | short_stay`)
- market category (`residential | commercial | student | short_stay | land`)
- property type (per-category taxonomy)
- intended audience (`general | students | professionals | families | tourists`)

---

## 3. Categories & Taxonomy

Student property-type keys (`student.ts`):
`student_hostel`, `student_residence`, `single_student_room`, `shared_student_room`, `student_studio`, `student_bedsitter`, `student_apartment`, `student_bed_space`.

- `isStudentType(key)` — true when the type's category is `student`.
- `isMultiRoomStudentType(key)` — hostels, residences, apartments (vs single rentable rooms / bed spaces).
- `applicableRoomCharacteristics(key)` — room characteristics that apply per type (single rooms expose ensuite/studyDesk/wardrobe/storage/window; multi-room types additionally expose private/shared kitchen + bathroom).
- Option sets: gender policies, furnished statuses, conditions, availability statuses, stay units, price units (`per_property | per_room | per_person | per_bed`), price frequencies, room occupancy types (`single | shared`), bed statuses, and student facilities.

Flutter mirrors this logic in `student_form_logic.dart` and parses the backend taxonomy via `GET /api/v1/listings/classification` (`StudentTaxonomy` in `classification_state.dart`); taxonomy is never hardcoded in the UI.

---

## 4. Data Model

`properties.student_details` (JSONB, GIN-indexed) — structured student attributes.

`student_rooms`:
- `property_id` (FK, cascade), optional `unit_id` (FK, set null).
- `room_number`, `block`, `floor_number`, `occupancy_type` (`single|shared`), `max_occupancy`.
- Bed accounting: `total_beds`, `available_beds`, `occupied_beds`, `reserved_beds`.
- Pricing: `price_per_room`, `price_per_bed`, `price_unit`, `price_frequency`, `currency`.
- `status`, `characteristics` (JSONB), audit columns (`created_by`/`updated_by`).

`student_beds`:
- `room_id` (FK, cascade), `property_id` (FK, cascade).
- `bed_label`, `status` (`available|occupied|reserved|under_maintenance|unavailable`), `occupant_ref`, audit columns.

Indexes: `idx_properties_student_details` (GIN), `idx_student_rooms_property_id`, `idx_student_rooms_status`, `idx_student_beds_room_id`, `idx_student_beds_property_id`, `idx_student_beds_status`. `updated_at` triggers on both tables.

Partial unique index `uq_student_beds_active_occupant ON student_beds (occupant_ref)` prevents one occupant holding two active beds (PostgreSQL unique violation `23505` mapped to `409 ConflictError`).

---

## 5. Migrations

- `162_student_accommodation.sql` — **applied successfully**. Additive only: `ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `CREATE TRIGGER` (guarded). No existing columns/records altered or dropped.

---

## 6. Endpoints & Validation

Routes (`landlord.routes.ts`):
- `GET /properties/:propertyId/student-inventory` — aggregated room/bed summary.
- `POST /student-rooms`, `GET /student-rooms`, `GET/PATCH/DELETE /student-rooms/:roomId`.
- `POST /student-rooms/:roomId/beds`.
- `GET /student-beds`, `GET/PATCH/DELETE /student-beds/:bedId`.

Validation (`landlord.schema.ts`, `student.ts`):
- `studentDetailsSchema` (strict), room/bed create/update/query schemas.
- `validateStudentDetails`, `validateRoomInventory`, `validateBedInventory`.
- Invariants: `available + occupied + reserved ≤ total`; `available ≤ total`; `max_occupancy ≤ total`; price required at the level matching `priceUnit` (`per_room`/`per_property` → `pricePerRoom`; `per_bed`/`per_person` → `pricePerBed`); occupied bed requires `occupantRef`, non-occupied must not.
- Cross-property access → `403 Forbidden`. Ownership enforced server-side.

---

## 7. Flutter Workflow

`create_property_page.dart` gains a student branch:
- Details step: student name, gender policy, furnished status, condition, institution/campus, distance-to-campus + unit, facilities, house rules.
- Rooms step: add/edit/remove room drafts (`_RoomDraft`) with occupancy type, bed counts, pricing basis/frequency.
- Facilities / rules / pricing review steps and a review summary (hostel name, room count, institution, facilities).
- Submit builds `studentDetails` and persists rooms/beds via `createStudentRoom` / `createStudentBed`.

Student taxonomy and room-characteristic applicability come from the backend classification endpoint (no hardcoded taxonomy).

---

## 8. Provider Inventory Management

Room and bed CRUD flow through `landlord.controller.ts` → `landlord.repository.ts` (`createStudentRoom`, `findStudentRoomById`, `findStudentRooms`, `updateStudentRoom`, `deleteStudentRoom`, `createStudentBed`, `findStudentBedById`, `findStudentBeds`, `updateStudentBed`, `deleteStudentBed`, `getStudentInventorySummary`). Room bed-counts are denormalised for fast discovery and kept consistent with `student_beds` by the repository layer.

---

## 9. Discovery

- `listings.controller.ts` classification response includes a `student` section (facilities, gender policies, stay units, price units, room-characteristic map, etc.).
- `house-seeker.repository.ts` card columns add `availableBeds`, `totalBeds`, `studentPriceUnit`; detail adds `studentDetails`.
- House-seeker `listing_card.dart` surfaces bed-space availability and price basis chips.
- House-seeker detail page renders a student section (accommodation type, hostel/residence name, gender policy, furnishing, condition, institution/campus, distance, facilities, house rules, price basis, available bed spaces, availability).

---

## 10. RMS / Legacy Preservation Evidence

- `units` / `tenancies` / payments untouched; student inventory isolated in dedicated tables with optional future `unit_id` linkage (Task 15.6).
- Legacy rows keep `market_category` NULL + original `property_type`.
- Backend regression (264 tests across landlord/listings/house-seeker/property) passes, including RMS/legacy preservation assertions in `task-15-4-student.test.ts`.

---

## 11. Security

- Server-side validation independent of client; strict schemas reject unknown keys.
- Ownership/cross-property checks (403).
- Active-occupant uniqueness enforced at the DB level (409 on conflict).
- No secrets logged; audit columns (`created_by`/`updated_by`) recorded.

---

## 12. Test Commands & Counts

Backend:
```
cd server && NODE_OPTIONS=--max-old-space-size=8192 npx vitest run \
  src/modules/landlord src/modules/listings src/modules/house-seeker src/modules/property
```
Result: **10 files, 264 tests passed.** Includes `task-15-4-student.test.ts` (**15 tests**): taxonomy, validation, property create with `studentDetails`, room/bed create, capacity overflow (400), per-room vs per-bed pricing, duplicate occupant (409), cross-property (403), public discovery (`availableBeds`/`studentPriceUnit`), RMS/legacy preservation.

Flutter:
```
cd Mobile && flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 \
  test/features/property_management/student_form_test.dart
```
Result: **8 tests passed** (`isStudentType`, `isMultiRoomStudentType`, `applicableRoomCharacteristics`, classification provider parsing of student taxonomy).

Analyze:
```
cd Mobile && flutter analyze lib/features/house_seeker lib/features/property_management
```
Result: **no errors** in changed files (remaining analyzer items are pre-existing infos/warnings: library names, deprecated `material.dart` imports).

---

## 13. Limitations

- **Localization:** student wizard labels are hardcoded English (mirrors the accepted 15.2 / 15.3 approach); en/sw localization for the student wizard is a known limitation.
- **Deferred to Task 15.6:** full student tenancy / semester billing, booking deposits, university verification, and RMS `unit_id` linkage.
- Availability status is marketing-only and never overwrites tenancy occupancy.
- Pre-existing TS errors in `landlord-r2-integration.test.ts`, `rms`, `tenant` are unrelated to this work (noted previously).

---

## 14. Files Changed (Task 15.4)

Backend:
- `server/src/modules/property/student.ts` (new)
- `server/src/db/migrations/162_student_accommodation.sql` (new, applied)
- `server/src/modules/property/task-15-4-student.test.ts` (new)
- `server/src/modules/landlord/landlord.schema.ts`
- `server/src/modules/landlord/landlord.repository.ts`
- `server/src/modules/landlord/landlord.controller.ts`
- `server/src/modules/landlord/landlord.routes.ts`
- `server/src/modules/listings/listings.controller.ts`
- `server/src/modules/house-seeker/house-seeker.repository.ts`

Flutter:
- `Mobile/lib/features/property_management/presentation/state/classification_state.dart` (new — student taxonomy)
- `Mobile/lib/features/property_management/presentation/state/student_form_logic.dart` (new)
- `Mobile/lib/features/property_management/presentation/pages/create_property_page.dart`
- `Mobile/lib/features/property_management/presentation/state/property_state.dart`
- `Mobile/lib/features/property_management/data/datasources/property_remote_datasource.dart`
- `Mobile/lib/features/property_management/data/repositories/property_repository_impl.dart`
- `Mobile/lib/features/property_management/domain/repositories/property_repository.dart`
- `Mobile/lib/features/property_management/domain/entities/property.dart`
- `Mobile/lib/features/property_management/data/models/property_model.dart`
- `Mobile/lib/features/property_management/domain/usecases/create_property.dart`
- `Mobile/lib/features/house_seeker/domain/entities/house_seeker_models.dart`
- `Mobile/lib/features/house_seeker/presentation/pages/house_seeker_listing_detail_page.dart`
- `Mobile/lib/features/house_seeker/presentation/widgets/listing_card.dart`
- `Mobile/test/features/property_management/student_form_test.dart` (new)

---

## 15. Commits

No commits made (per instructions).