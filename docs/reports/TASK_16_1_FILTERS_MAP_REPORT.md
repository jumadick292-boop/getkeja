# Task 16.1 — Category-Specific Property Search Filters & Flutter Map Discovery

**Final verdict: PARTIAL**

Category-specific backend + Flutter filters are implemented and tested, and the
Flutter map-discovery interface is implemented and unit-tested (notifier, marker
logic, states, filter reuse). The map cannot be *operationally* verified because
**no real Google Maps API key is configured** (wiring exists; key missing), so the
native map tiles/markers cannot render on a device in this environment. Per the
task rule ("a feature that cannot be fully verified must remain PARTIAL"), the
verdict is PARTIAL. No commits/pushes were made.

## 1. Initial audit findings
- Backend `GET /listings` + `/listings/map` existed with intent/marketCategory
  (15.9) but **no category-specific attribute filters**.
- Flutter `HouseSeekerFilter` and both datasource methods **did not send**
  intent/category; no category selector; no house-seeker map route/screen.
- `google_maps_flutter ^2.19.0` + `geolocator` present; Android (Gradle
  placeholder → manifest meta-data) and iOS (Info.plist `$(GOOGLE_MAPS_API_KEY)`
  → AppDelegate) wiring fully scaffolded, but **no key** in `local.properties`
  or Xcode build settings. An existing full map page exists in `property_search`
  (reused patterns, not duplicated).
- Persisted keys confirmed: `commercial_details.floorArea/facilities`,
  `student_details.priceUnit/facilities`, `short_stay_details.maxGuests/priceUnit/
  facilities`, `student_rooms.available_beds`. **No land area column** exists.

## 2. Backend changes / endpoint behavior
- `searchQuerySchema` + `mapBoundsQuerySchema` gained (Zod-validated):
  `floorAreaMin/Max`, `maxGuestsMin/Max`, `minAvailableBeds`,
  `studentPriceBasis`, `shortStayPriceBasis`, `facilities` (enum/int/string),
  with `min<=max` superRefine. Invalid values → 400 (not silently ignored).
- `house-seeker.repository.ts`: new `categoryFilterPredicates()` (parameterized,
  over real columns only) applied to **both** search and map; map also gained
  `furnished`. Published-only (`pl.status='published'`) preserved; filters applied
  before pagination with accurate `total`.
- Unsupported fields (not invented): land area (no column), per-category
  availability beyond `student_rooms.available_beds`.

## 3. Category-specific filters implemented
- Residential: bedrooms, bathrooms (model), furnished, propertyType, price,
  amenities (existing) + intent/category.
- Commercial: floorArea min/max, facilities, furnished, price, intent/category.
- Student: studentPriceBasis, minAvailableBeds (real inventory), facilities.
- Short-stay: maxGuests min/max, shortStayPriceBasis, facilities, furnished.
- Land: intent (sale/rent) + category; **area unsupported** (no persisted field).

## 4. Flutter screens/routes/state
- `HouseSeekerFilter` extended (intent, marketCategory, floorArea, maxGuests,
  minAvailableBeds, student/shortStay price basis, facilities) across
  constructor/copyWith/toCriteria/fromCriteria/activeCount; repo+datasource send
  them; notifier forwards them.
- `_FilterSheet`: intent + category chips; category-specific controls
  (commercial floor area; student price basis + min beds; short-stay guests +
  price basis; facilities) shown only for the selected category; clear/apply.
- New `HouseSeekerMapPage` (`/house-seeker/map`, `house-seeker-map`): GoogleMap,
  bbox search via `getVisibleRegion`, 400ms debounce, markers only for
  `mappableListings` (valid coords), selectable marker → preview card → open
  detail, loading/empty/error+retry, map↔list toggle preserving the shared
  filter. Map button added to search app bar; filters persist across map/list.

## 5. Map configuration status
- **No real API key available.** Required setup (documented, not hardcoded):
  - Android: `android/local.properties` → `GOOGLE_MAPS_API_KEY=YOUR_KEY`
    (read by `build.gradle.kts` → `manifestPlaceholders` → manifest meta-data).
  - iOS: Xcode build setting `GOOGLE_MAPS_API_KEY` (Info.plist
    `$(GOOGLE_MAPS_API_KEY)` → `AppDelegate` `GMSServices.provideAPIKey`).
  - Key must enable Maps SDK for Android + iOS. No secret was invented.

## 6. Security & performance
- Published-only enforced; parameterized SQL in repositories; no SQL in
  controllers; no private data exposed; missing coordinates never fabricated.
- **No indexes added** — no EXPLAIN evidence gathered; existing access paths
  unchanged (speculative indexes avoided per instructions).

## 7. Migrations/indexes
- None.

## 8. Test commands / results
- Backend (new): `npx vitest run src/modules/house-seeker/task-16-1-filters.test.ts` → **12 passed**.
- Backend (regression): `npx vitest run src/modules/house-seeker/ src/modules/landlord/landlord.test.ts` → **176 passed**.
- Backend typecheck: `npx tsc --noEmit` → **0 errors**.
- Flutter (new): `flutter test test/features/house_seeker/category_filter_logic_test.dart test/features/house_seeker/house_seeker_map_notifier_test.dart test/features/house_seeker/house_seeker_category_filters_test.dart` → **12 passed**.
- Flutter (regression): `flutter test test/features/house_seeker/` → **137 passed**.

## 9. Analyzer results
- tsc: 0 errors. `flutter analyze lib/features/house_seeker/ lib/app/router/app_router.dart`: 0 errors (133 pre-existing infos/warnings only).

## 10. Changed files
Backend: `house-seeker.schema.ts`, `house-seeker.repository.ts`,
`task-16-1-filters.test.ts` (new).
Flutter: `house_seeker_state.dart`, `house_seeker_remote_datasource.dart`,
`house_seeker_repository_impl.dart`, `house_seeker_repository.dart`,
`house_seeker_search_page.dart`, `house_seeker_map_page.dart` (new),
`app_router.dart`; test fakes updated (test_utils + 6) and 3 new test files.

## 11. Remaining limitations
- Map tiles/markers not device-verified (missing API key) → PARTIAL.
- Land area filter unsupported (no persisted column).
- Residential bathrooms not exposed in the sheet UI (model-only, pre-existing).
- No category-specific Flutter map widget test (GoogleMap needs platform/key);
  map logic covered via notifier + mappableListings tests.

## 12. Updated consolidated remediation register (carry-forward)
- Add Google Maps API key (Android `local.properties`, iOS build setting) and
  verify map on device — **open**.
- Land listing form + land area attribute — **open** (excluded here).
- Residential bathrooms filter UI — **open** (minor).
- Student room/bed tenancy & semester billing; short-stay reservation/payment;
  channel-manager/iCal; bulk import/export; occupancy forecasting; commercial
  lease mgmt; rent collection/settlement; publish-time moderation; audience
  redesign; service-provider marketplace — **open** (unchanged from 15.9).
- 15.9 items (structured cards, legacy safety, edit prefill) — **done**.

## 13. No commits
No git commits, staged changes, or pushes were made.