# Task 16.2 — Inventory-Aware Public Property Discovery, Unit Listings & Mixed-Use Support

**Final verdict: PARTIAL**

Whole-property, inventory-unit, student-room and student-bed public discovery,
mixed-use category resolution, inventory-aware pricing, filters, map consistency
and Flutter rendering are implemented and tested. Discovery is complete; the
**provider-side create/edit UI to publish a room/bed listing is not implemented**
(only direct DB can set `student_room_id`/`student_bed_id`), so room/bed
advertising is not yet reachable through the product UI → PARTIAL. No commits.

## 1. Audit & relationship diagram
```
properties(id) 1─* property_listings(id, property_id, unit_id?, student_room_id?, student_bed_id?)
properties(id) 1─* units(id)                         (RMS operational)
property_listings.unit_id ──▶ units.id
property_inventory_units(id, property_id, rms_unit_id?)   rms_unit_id ──▶ units.id
   → listing ↔ inventory unit joins via  pinu.rms_unit_id = pl.unit_id  (NEVER pinu.id = pl.unit_id)
student_rooms(id, property_id, unit_id?, inventory_unit_id?)  inventory_unit_id ──▶ property_inventory_units.id
student_beds(id, room_id, property_id)   room_id ──▶ student_rooms.id
property_pricing(property_id, subject_type['property'|'inventory_unit'], subject_id)
```
Verified distinct IDs (property/listing/inventory/rms/room/bed) are never
interchanged. Audit found **no listing→room/bed link**, so independent room/bed
advertising required a minimal, justified extension (migration 167).

## 2. Public listing types supported
Whole property (`scope=property`), residential/commercial inventory unit
(`scope=unit`), student room (`scope=room`), student bed (`scope=bed`), mixed-use
unit (effective category from the unit), short-stay unit (existing). Unpublished
never exposed.

## 3. Database changes (migration 167, applied)
- `property_listings.student_room_id`, `student_bed_id` (nullable FKs, ON DELETE
  SET NULL).
- `chk_property_listings_inventory_exclusive`: at most one of
  unit_id/student_room_id/student_bed_id.
- Trigger `enforce_listing_inventory_property_consistency`: room/bed must belong
  to the listing's property (cross-property rejected).
- Indexes on the new FKs. No duplicate RMS/room/bed/tenancy/financial tables; no
  ORM; additive/repeatable.

## 4. API response & filter changes
- Card/detail now include: `listingScope`, `effectiveCategory`,
  `inventoryUnitId/Label/Category/UnitType/Availability`, `studentRoomId`,
  `studentBedId`, `roomLabel/OccupancyType/AvailableBeds/Price/PriceUnit/
  PriceFrequency`, `bedLabel/Status/Price/PriceUnit`.
- New filters (Zod): `scope` (property|unit|room|bed), `inventoryCategory`.
  Applied to search **and** map; published-only preserved; accurate totals.
- `baseFrom()` joins inventory/room/bed; saved-listings query updated to match.

## 5. Pricing resolution
Structured `property_pricing` (inventory-unit subject first, else property) →
room price (`student_rooms.price_per_room` + unit/frequency) → bed price
(`student_beds.price` + unit) → legacy `rent_amount` → none. Never a whole-
property price shown as a bed/room price; never converted to contractual rent.

## 6. Mixed-use
`effectiveCategory = COALESCE(pinu.category, p.market_category)` — the unit's
explicit category wins; parent category is fallback; never invented.
`properties.is_mixed_use` preserved; siblings never exposed.

## 7. Student room/bed support & limitation
Rooms/beds discoverable via published listings referencing them; labels, room
type/occupancy, available beds (real `student_rooms.available_beds`), price basis
shown. Limitation: no provider UI to create room/bed listings yet (migration
enables it; create path deferred). Beds are not bookings; no tenancy/financial
side effects.

## 8. Flutter
`ListingCardModel` extended (scope, inventory, room, bed fields) + `fromJson`;
`inventoryPriceLabel` (structured→bed→room→legacy); card shows inventory/room/bed
label + correct price/basis; detail page shows scope, advertised unit, category.
Legacy listings (null inventory) render safely. No duplicate models/screens.

## 9. Security & data integrity
Published-only enforced; unpublished siblings excluded; cross-property room/bed
rejected by trigger; public cards exclude landlord/tenant/applicant fields
(tested); existing authz untouched.

## 10. Test commands / results
- Backend (new): `npx vitest run src/modules/house-seeker/task-16-2-inventory.test.ts` → **13 passed**.
- Backend (regression): `npx vitest run src/modules/house-seeker/` → **98 passed**.
- Backend typecheck: `npx tsc --noEmit` → **0 errors**.
- Flutter (new): `flutter test test/features/house_seeker/inventory_discovery_test.dart` → **8 passed**.
- Flutter (regression): `flutter test test/features/house_seeker/` → **145 passed**.

## 11. Analyzer
tsc 0 errors; `flutter analyze lib/features/house_seeker/` 0 errors (100 pre-existing infos).

## 12. Changed files
Backend: `db/migrations/167_listing_inventory_scope.sql`, `house-seeker.schema.ts`,
`house-seeker.repository.ts`, `task-16-2-inventory.test.ts` (new).
Flutter: `house_seeker_models.dart`, `price_label_logic.dart`, `listing_card.dart`,
`house_seeker_listing_detail_page.dart`, `inventory_discovery_test.dart` (new).

## 13. Consolidated remediation register (updated)
- Provider create/edit UI for room/bed (and unit) listings incl. classification
  prefill — **open** (migration ready).
- Student room/bed tenancy conversion; semester billing — open.
- Short-stay reservation/payment/calendar; channel-manager/iCal — open.
- Bulk import/export; occupancy forecasting; commercial lease mgmt — open.
- Rent collection/deposit lifecycle; sale settlement; tax — open.
- Land listing form + land area — open.
- Publish-time category moderation; audience-selector redesign — open.
- Google Maps API key + device map verification (16.1) — open.
- Done: 15.9 structured cards/legacy safety/edit prefill; 16.1 filters/map logic;
  16.2 inventory-aware discovery (this task).

## 14. No commits
No git commits, staged changes, or pushes were made.