# Task 15.6 — Unified Property Units, Multi-Unit Buildings, Mixed-Use Properties & Inventory Architecture

**Status:** Complete
**Date:** 2026-11-29
**Scope:** Additive, database-backed shared property-inventory architecture connecting single-unit properties, multi-unit buildings and mixed-use properties across residential, commercial, student and short-stay categories, with safe optional linkage to existing RMS `units`, authorized provider management, and correct public discovery. No duplicate property / listing / tenant / tenancy / payment / RMS / booking system introduced. No commits made.

---

## 1. Final Verdict

**COMPLETE.** Get Keja now has a coherent, persisted property-inventory architecture (`property_inventory_sections` + `property_inventory_units`) supporting single-unit, multi-unit and mixed-use buildings; it connects category-specific inventory without destroying its distinct semantics; it integrates safely with existing RMS `units` via an optional validated `rms_unit_id` link; and it supports authorized provider management and correct published-only public discovery. Student room/bed inventory and short-stay availability remain valid and are not misrepresented as RMS occupancy or confirmed bookings.

---

## 2. Initial Architecture Assessment (audit before schema change)

Audited migrations 159–163, `properties`, `property_listings`, `units`, `tenancies`, `student_rooms`/`student_beds`, `short_stay_availability`, landlord/RMS/tenant/listings/house-seeker repos, ownership/authz, location/media, and Flutter property management. Key findings (file:line):

- `properties` (039 + ALTERs 159–163): `market_category`, `property_type_key`, `listing_intent`, `intended_audience`, JSONB detail columns, location, media. **No sections/floors concept.**
- `units` (042): tenancy-bearing — `rent_amount`, `deposit_amount`, `status` (vacant/occupied/…), meter fields, `UNIQUE(property_id, unit_number)`, `property_id` FK. **Canonical RMS rentable-unit.**
- `property_listings` (069): already has `unit_id` FK → units (ON DELETE SET NULL), `status listing_status` (draft/published/paused/withdrawn/archived), `published_at`, `availability_status` (160). **Unit-level listings already supported at schema level.**
- `student_rooms`/`student_beds` (162): `property_id` NOT NULL; `student_rooms.unit_id` optional FK→units. Preserve.
- `short_stay_availability` (163): `property_id` NOT NULL, `unit_id` optional FK→units. Marketing only.
- Authz: `assertPropertyAccess` (owner/assignment/org) + `assertUnitAccess` via `authz.canAccessUnit` (landlord.controller.ts:57,119). Ownership in `property_ownerships`/`property_assignments`.

**RMS reuse decision:** The RMS `units` table carries tenancy/financial meaning and **remains the canonical operational rentable-unit**. It cannot safely represent non-rentable sections, short-stay accommodation units, or mixed-use category variance. Therefore a **physical-inventory abstraction** was added as the unified catalog, with an **optional validated `rms_unit_id` FK** to the existing RMS unit — no second RMS system, no duplicate inventory rows (one inventory row per physical space; the RMS unit stays the financial/tenancy record).

---

## 3. Final Architecture & Data Relationships

```
properties (1)───< property_inventory_sections (floors/blocks/wings, optional)
     │                      │ (section_id, ON DELETE SET NULL)
     │                      ▼
     └───< property_inventory_units ──(rms_unit_id, optional, ON DELETE SET NULL)──> units (RMS)
                    │ (inventory_unit_id, nullable)
                    ├──> student_rooms / student_beds (preserved, 162)
                    └──> short_stay_availability (preserved, 163)

property_listings (property_id + optional unit_id→units) — property- and unit-level ads
```

- A property may have one whole-property listing, multiple unit-level listings, or both.
- Mixed-use: a unit's `category` may differ from the property's primary `market_category`; `properties.is_mixed_use` flags it.
- Specialized inventory (student rooms/beds, short-stay availability) is preserved and may link to an inventory unit via nullable `inventory_unit_id`.

---

## 4. Migration Names & Application Status

- `164_property_inventory.sql` — **applied** (`npm run migrate up` → "Applied 1 migration(s): property_inventory"). Additive and repeatable (IF NOT EXISTS / ADD COLUMN IF NOT EXISTS). Adds:
  - `properties.is_mixed_use BOOLEAN NOT NULL DEFAULT FALSE`.
  - `property_inventory_sections` (section_type section/floor/block/wing, name, label, floor_number, sort_order, status, audit) + partial unique index on active (property_id, section_type, name).
  - `property_inventory_units` (property_id, section_id, rms_unit_id, category, unit_type, label, block, floor_number, status, availability_status, details JSONB, sort_order, audit) + partial unique index on active (property_id, COALESCE(section_id, zero-uuid), label) + partial unique index on active rms_unit_id.
  - Trigger `enforce_inventory_unit_property_consistency` (section & rms_unit must belong to the unit's property).
  - `student_rooms.inventory_unit_id` + `short_stay_availability.inventory_unit_id` (nullable FKs, ON DELETE SET NULL) + indexes.
  - No existing columns/records dropped.

---

## 5. Existing RMS Unit Reuse / Integration Decision

RMS `units` are **reused unchanged** as the canonical operational rentable-unit. The inventory layer links to them via `property_inventory_units.rms_unit_id` (optional, ON DELETE SET NULL). A partial unique index guarantees at most one active inventory row per RMS unit (no duplicate representation of the same rentable space). Creating an inventory unit never creates or mutates a tenancy, rent, deposit, meter or invoice. Verified by test: RMS unit `rent_amount`/`status` unchanged after linking; zero tenancies created.

---

## 6. Property-to-Section-to-Unit Relationships

- `property_inventory_sections` belong to a property (FK, CASCADE). Optional — simple properties need none.
- `property_inventory_units.section_id` → section (ON DELETE SET NULL). Deleting a section never destroys units (verified).
- A unit's section must belong to the same property (trigger + controller pre-check → 400). Cross-property section reference rejected at both app and DB level (verified).
- No circular hierarchy is possible (sections are flat under a property; units reference at most one section).

---

## 7. Student Room/Bed Integration

`student_rooms`/`student_beds` (162) are preserved unchanged and remain valid. `student_rooms.inventory_unit_id` (nullable) optionally links a room to a shared inventory unit. Beds are not promoted to RMS units or ordinary apartments. Bed availability/occupant-uniqueness invariants (162) are untouched. Verified: student room creation still works alongside inventory.

---

## 8. Short-Stay Integration

`short_stay_availability` (163) is preserved; advertised ranges remain marketing-only (never a booking). `short_stay_availability.inventory_unit_id` (nullable) optionally links a range to an inventory unit. Short-stay pricing basis and details are untouched. Verified: short-stay availability creation still works; an inventory unit can coexist on a short-stay property.

---

## 9. Residential & Commercial Integration

- Residential: a building may contain several apartment units, each with its own inventory row (category `residential`); property-level `residential_details` preserved; the physical property is not duplicated per apartment.
- Commercial: offices/shops/warehouses are inventory units (category `commercial`) with distinct labels/floors; `commercial_details` preserved; no residential bedroom assumptions applied.
- Mixed-use: one property with `is_mixed_use=true` holds units of different categories (verified: commercial + residential units in one property).

---

## 10. Backend Endpoints & Authorization

New routes (landlord.routes.ts), all behind `assertPropertyAccess` (owner / active assignment / org membership; IDOR-safe):
- `GET /properties/:propertyId/inventory` — overview (sections + units + counts).
- `POST/GET/PATCH/DELETE /inventory-sections[/:sectionId]`.
- `POST/GET/PATCH/DELETE /inventory-units[/:unitId]`.

Controller pre-checks `sectionId`/`rmsUnitId` belong to the same property (400); DB trigger enforces the same. Duplicate active label / RMS link → 409 (unique-violation mapped to `ConflictError`). Cross-property access → 403 (verified). `isMixedUse` added to property create/update.

---

## 11. Flutter Screens & Workflows

- `inventory_remote_datasource.dart` — models (`InventorySectionModel`, `InventoryUnitModel`, `InventoryOverviewModel`, `InventoryCountsModel`) + methods (`getInventory`, `createUnit`, `updateUnit`, `deleteUnit`, `createSection`, `deleteSection`) with error mapping (403→Forbidden, 409/404→ServerException).
- `inventory_state.dart` — `inventoryRemoteDataSourceProvider`, `inventoryOverviewProvider` (FutureProvider.family).
- `property_inventory_page.dart` — overview stats, by-category chips, add-unit form (category dropdown), unit list with status chips + RMS-linked badge + archive action; loading/error/empty states; progressive (empty state for simple properties).
- Route `/landlord/properties/:propertyId/inventory` (auth-guarded).
- Uses existing Riverpod/Dio/GoRouter/design system; does not duplicate the property-creation wizard; does not alter 15.1–15.5 forms.

---

## 12. Discovery Behavior

Existing discovery (house-seeker) already supports property-level and unit-level published listings via `property_listings.unit_id` and filters `status = 'published'`. Verified: whole-building listing exposes `unitId=null`; unit-level listing exposes `unitId`/`unitNumber`; unpublished listings are 404 publicly; the same listing is not duplicated across search paths (card id = `listingId`, appears exactly once). No discovery regression.

---

## 13. Data Integrity & Security Checks

- FKs: property/section/rms_unit/unit; cascade/set-null as documented.
- Unique constraints: active section name per property+type; active unit label per property+section; one active inventory row per RMS unit.
- Check constraints: valid states, category enum, availability enum, non-negative sort/floor.
- Trigger: section/rms_unit property consistency.
- Inactive/archived inventory excluded from active counts; archived units free their label.
- Deletion never cascades to tenancy/financial records.
- Authz: ownership + delegated assignment; cross-property IDOR blocked (403); client-supplied property/unit IDs verified server-side.
- Advertised availability never overwrites tenancy occupancy.

---

## 14. Exact Test Commands & Results

Backend (new):
```
cd server && NODE_OPTIONS=--max-old-space-size=8192 npx vitest run src/modules/property/task-15-6-inventory.test.ts
```
Result: **16 tests passed** (schema/migration, single-unit, multi-unit+sections, cross-property section rejection, duplicate label 409, DB-level parent-child rejection, mixed-use, RMS linkage + single-active-per-RMS, cross-property RMS rejection, IDOR 403, archive frees label, section delete preserves units, student+short-stay compatibility, property+unit-level published discovery, no duplicate search, RMS/tenancy preservation).

Backend (full regression):
```
cd server && NODE_OPTIONS=--max-old-space-size=8192 npx vitest run \
  src/modules/landlord src/modules/listings src/modules/house-seeker src/modules/property
```
Result: **12 files, 298 tests passed** (was 282; +16).

Flutter (new):
```
cd Mobile && flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 \
  test/features/property_management/inventory_test.dart
```
Result: **8 tests passed** (overview parsing, empty overview, getInventory, createUnit, archive, 409→ServerException, 403→ForbiddenException, category coverage).

Flutter (full regression):
```
cd Mobile && flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 \
  test/features/property_management/ test/features/house_seeker/
```
Result: **163 tests passed** (was 155; +8).

---

## 15. TypeScript & Flutter Analyzer Results

- `flutter analyze` on new inventory files: **no errors** (remaining items are pre-existing style infos: `unnecessary_library_name`, `use_null_aware_elements`, deprecated `material.dart` import — consistent with the rest of the codebase).
- `tsc --noEmit`: **0 errors in Task 15.6 files** (landlord schema/repository/controller/routes, task-15-6 test). 16 pre-existing errors remain in unrelated files (`landlord-r2-integration.test.ts`, `rms/statements/*`, `tenant/tenant.repository.ts`) — same set noted in 15.4/15.5, not introduced here. (tsc is slow; verified 0 new errors across multiple checks.)

---

## 16. Known Limitations & Carry-Forward

- **Localization:** inventory labels are hardcoded English (mirrors 15.2–15.5); en/sw localization deferred.
- **Deferred (not implemented here):** full student tenancy/semester billing, RMS `unit_id` tenancy lifecycle for student rooms/beds; full short-stay booking/reservation lifecycle, payment capture, per-unit calendars, channel-manager/iCal sync; advanced commercial lease management; bulk import/export; occupancy forecasting.
- **RMS linkage for student beds:** `student_beds.occupant_ref` remains opaque; room/bed→RMS tenancy linkage is documented follow-up.
- Discovery does not yet surface inventory-unit label/category on cards (existing `unit_id` path used); additive enhancement deferred.
- Pre-existing TS errors in `landlord-r2-integration.test.ts`, `rms`, `tenant` are unrelated (noted previously).
- Carry-forward register from 15.1–15.5 retained (audience applicability, legacy classification mapping, listing-edit classification verification, residential/commercial wizard e2e, student/short-stay localization, RMS/semester/billing follow-ups).

---

## 17. Changed Files

Backend:
- `server/src/db/migrations/164_property_inventory.sql` (new, applied)
- `server/src/modules/property/task-15-6-inventory.test.ts` (new)
- `server/src/modules/landlord/landlord.schema.ts` (inventory schemas + isMixedUse)
- `server/src/modules/landlord/landlord.repository.ts` (inventory CRUD + overview + isMixedUse)
- `server/src/modules/landlord/landlord.controller.ts` (inventory controllers + isMixedUse)
- `server/src/modules/landlord/landlord.routes.ts` (inventory routes)

Flutter:
- `Mobile/lib/features/property_management/data/datasources/inventory_remote_datasource.dart` (new)
- `Mobile/lib/features/property_management/presentation/state/inventory_state.dart` (new)
- `Mobile/lib/features/property_management/presentation/pages/property_inventory_page.dart` (new)
- `Mobile/lib/app/router/app_router.dart` (inventory route + import)
- `Mobile/test/features/property_management/inventory_test.dart` (new)

---

## 18. Confirmation

No commits were made. All changes are additive; existing RMS `units`, `tenancies`, student inventory and short-stay availability remain valid and unaltered. No architectural placeholders are marked as completed functionality.