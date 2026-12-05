# Task 15.9 — Unified Property Discovery, Search, Listing Management & Provider Operations

**Final verdict: PARTIAL**

The unified public discovery endpoint, structured-pricing cards, category/intent
filters, legacy-classification safety and edit-prefill preservation are
implemented and tested. Several larger capabilities (inventory-unit/room/bed
public listings, category-specific filters, map UI, land form, publish
moderation, full Flutter category experiences) are **deferred** to the
post-15.9 remediation phase and are preserved verbatim in the carry-forward
register (§16). No commits were made.

---

## 1. Initial audit findings
Two read-only audits (backend + Flutter) traced the real data paths. Key gaps:
- Search (`GET /api/v1/house-seeker/listings`) is **one** endpoint but
  rent-amount-centric: no `intent`/`marketCategory` filter; cards carried only
  legacy `rentAmount` (no structured pricing).
- Structured `property_pricing` was joined **only** on the detail view, not cards.
- `mapLegacyPropertyType` **invented** classification (`apartment`→one-bedroom,
  `land`→residential plot), violating Task 15.9 safety.
- Flutter cards rendered a hard-coded `/mo`; the `Property` entity dropped
  classification, so edit never prefilled it (a re-save would wipe it).
- Inventory-unit/room/bed listings, category-specific filters, map UI, land form
  and publish moderation were absent (deferred).

## 2. Unified discovery API and query behavior
- Single endpoint `GET /api/v1/house-seeker/listings` (unchanged), now accepts
  `intent` (`rent|sale|short_stay`) and `marketCategory`
  (`residential|commercial|student|short_stay|land`) in addition to existing
  filters. Published-only predicate remains `pl.status = 'published'`.
- Map endpoint `GET /listings/map` gained the same `intent`/`marketCategory`
  filters; bbox + published-only preserved.
- Filters are server-side, parameterized, paginated (`limit`/`offset`), with a
  consistent `total`.

## 3. Category-specific filters and validation
- Added intent + market-category filters (validated by Zod enums) covering all
  categories. Category-specific attribute filters (commercial area, student
  room/bed, short-stay nightly) are **deferred** (carry-forward #D).

## 4. Pricing-card and detail integration
- A shared `PRICING_SUBQUERY` now resolves structured pricing (inventory-unit
  subject first, else whole property) and is included in `LISTING_CARD_COLUMNS`,
  so **cards and detail** both return `pricing` (amount, currency, priceBasis,
  priceFrequency, negotiable, charges, utilities). The duplicate detail subquery
  was removed.
- Flutter: new `StructuredPricing` model + `cardPriceLabel` helper renders the
  correct basis/frequency (per bed/month, per room/semester, per night, per sqm,
  for sale, per acre) and discloses negotiability. Precedence structured →
  legacy → "Price on request"; never invents a price or shows sale as rent.

## 5. Legacy classification and price compatibility
- `mapLegacyPropertyType` no longer infers bedrooms/land-use: `apartment`,
  `house`, `commercial`, `land` map to category with `propertyTypeKey: null`;
  ambiguous values stay `null`. Task 15.1 test updated accordingly.
- Price precedence documented and enforced in presentation: structured when
  present, else legacy `rent_amount`/unit rent, else none. No contradictory
  display (consumer prefers structured).

## 6. Inventory-aware and mixed-use discovery
- Unit-specific structured pricing resolves via
  `property_inventory_units.rms_unit_id = pl.unit_id` (tested). Public
  inventory-unit/room/bed **listings** and mixed-use per-unit discovery are
  **deferred** (carry-forward #F).

## 7. Location/map integration
- Stored `properties.latitude/longitude` + bbox map endpoint retained and now
  intent/category-aware; unpublished excluded (tested). Flutter map UI is
  **deferred** (no Google Maps key; datasource `getMapListings` already exists).

## 8. Provider listing management and publication lifecycle
- Existing owner/assignment authorization (`assertPropertyAccess`) and
  create/edit/publish/pause/resume/withdraw/archive retained; cross-owner IDOR
  blocked (tested); archival preserves historical applications (tested).
- Publish-time category moderation is **deferred** (carry-forward #I).

## 9. Saved searches and alert integration
- Existing saved-searches + `search_alert_deduplication` (UNIQUE
  saved_search_id,listing_id + ON CONFLICT) verified; dedup tested. No second
  notification system introduced.

## 10. Flutter screens, routes, providers, workflows
- Extended existing discovery (no duplicate screens): structured price on cards,
  classification prefill on property edit. Category-specific filters, map UI and
  land form are **deferred**.

## 11. Security and performance
- Published-only enforced; provider ops authorized; IDOR blocked; parameterized
  SQL in repositories; no private tenant/applicant data exposed. No new indexes
  added (existing access paths unchanged); index review deferred.

## 12. Migrations and indexes
- **None added this task.** Reused existing schema (159/162/163/164/165). No new
  tables, no ORM, no SQL in controllers.

## 13. Exact test commands/results
- Backend (new): `npx vitest run src/modules/house-seeker/task-15-9-discovery.test.ts` → **16 passed**.
- Backend (regression): `npx vitest run src/modules/house-seeker/house-seeker.test.ts src/modules/landlord/landlord.test.ts src/modules/property/task-15-1-classification.test.ts` → **160 passed**.
- Backend typecheck: `npx tsc --noEmit` → **0 errors**.
- Flutter (new): `flutter test test/features/house_seeker/price_label_logic_test.dart` → **10 passed**.
- Flutter (regression): `flutter test test/features/house_seeker/ test/features/property_management/` → **204 passed**.
- Flutter analyze (changed files): only pre-existing infos/warnings (library names, deprecated material import); no new errors.

## 14. TypeScript and Flutter analyzer results
- tsc: 0 errors. `flutter analyze` on changed files: 0 errors (pre-existing
  style/deprecation infos only; removed one pre-existing dead import).

## 15. Carry-forward register (status + evidence)
Classification/forms:
1. Audience for families/professionals/tourists — **partial**: validation accepts them (tested); UI audience selector still student-only. Deferred UI.
2. Safe legacy mapping (no bedroom/land-use inference) — **DONE** (classification.ts + test).
3. Edit classification/audience prefill & preservation — **DONE** (Property fields + create_property_page prefill).
4. Full residential wizard E2E — deferred.
5. Full commercial wizard E2E — deferred.

Inventory/discovery:
6. Student room/bed→RMS tenancy lifecycle — deferred.
7. Student semester billing — deferred.
8. Mixed-use inventory category/label visibility — deferred.
9. Short-stay per-unit availability calendars — deferred.
10. Short-stay booking/reservation lifecycle — deferred.
11. Short-stay payment capture — deferred.
12. Channel-manager/iCal sync — deferred.
13. Bulk inventory import/export — deferred.
14. Occupancy forecasting — deferred.
15. Commercial multi-unit allocation/lease mgmt — deferred.

Pricing/financial:
16. EN/SW localization — deferred.
17. Legacy→structured pricing backfill — deferred (precedence implemented; backfill not).
18. Structured pricing on discovery cards — **DONE** (backend + Flutter + tests).
19. Rent collection/recurring invoices — deferred.
20. Deposit holding/refund lifecycle — deferred.
21. Dynamic short-stay pricing — deferred.
22. Booking payments — deferred.
23. Sale settlement/conveyancing — deferred.
24. Commercial lease accounting — deferred.
25. Tax settlement — deferred.
26. New payment gateways — deferred.

RMS/onboarding:
27. Tenant invitation/activation email — deferred.
28. Richer Flutter tenancy-conversion screens — deferred.
29. Caretaker HTTP-level authz coverage — deferred (MFA blocks token).

Engineering:
30. Pre-existing TS errors — **0** currently (tsc clean), improved from 20.
31. Additional incomplete tests — category filters/map/land/publish-moderation Flutter+backend deferred.

## 16. Changed files
Backend:
- `server/src/modules/property/classification.ts`
- `server/src/modules/property/task-15-1-classification.test.ts`
- `server/src/modules/house-seeker/house-seeker.schema.ts`
- `server/src/modules/house-seeker/house-seeker.repository.ts`
- `server/src/modules/house-seeker/task-15-9-discovery.test.ts` (new)
Flutter:
- `Mobile/lib/features/house_seeker/domain/entities/house_seeker_models.dart`
- `Mobile/lib/features/house_seeker/presentation/widgets/price_label_logic.dart` (new)
- `Mobile/lib/features/house_seeker/presentation/widgets/listing_card.dart`
- `Mobile/lib/features/property_management/domain/entities/property.dart`
- `Mobile/lib/features/property_management/data/models/property_model.dart`
- `Mobile/lib/features/property_management/presentation/pages/create_property_page.dart`
- `Mobile/test/features/house_seeker/price_label_logic_test.dart` (new)

## 17. No commits
No git commits, staged changes, or pushes were made.

## 18. Closing note
Task 15.9 does **not** mark the property expansion fully remediated. All
outstanding items above are preserved for the separate consolidated remediation
sequence.