# Phase 6B.3 — House Seeker Search and Saved-Search Contract Audit

**Mode:** Read-only audit. No application source, tests, migrations, or existing worktree changes were modified.

## Executive summary

Live listing discovery is substantially implemented on both Mobile and the backend, but the client/backend contract is not complete end to end:

1. The filter model and UI support a neighborhood value, and the backend accepts and applies `neighbourhood`; the Mobile search repository/datasource never serializes it. The selected filter therefore has no effect on live results.
2. `HouseSeekerFilter.toCriteria()` serializes category-specific live-search fields that the strict saved-search schema rejects. Saving a search with intent/category or category-specific filters fails rather than preserving those criteria.
3. Filter-sheet Reset clears local controls, but applying the reset sends nulls through a `copyWith` that treats null as “keep the old value.” The cleared values are retained. The search-box clear action has the same null-coalescing defect. The separate empty-results “Clear filters” path does reset state and issue a new search.
4. The backend featured endpoint returns both `featured` and `recent` in one response. Mobile has two methods that separately request the same endpoint, but current production Home usage only watches the featured provider; `getRecentlyPublished()` has no production caller. There is no evidence of duplicate requests in the active Home UI today, but the separate API methods make duplication possible if both are later used.
5. Mobile parses the `/saved-searches/:id/run` listing-results response as a `SavedSearchModel`. The response is `{items,total,limit,offset}`, so the required `id` and `name` are absent; the Mobile parser throws after a successful response and the UI reports that the run failed.
6. The prior Phase 6B.2 report claims the authentication transport repair passed, but the current interceptor still sends the literal `******` on initial requests and refresh retries. This is a separate, higher-level blocker to runtime verification of authenticated search requests.

**Decision:** Phase 6B.3 is **not ready for end-to-end implementation acceptance** until the saved-search contract decision is made: should saved searches preserve every live-search criterion, or should the UI explicitly restrict saveable criteria to the narrower backend schema? The current saved-search API cannot faithfully persist all visible category filters. Neighborhood serialization, reset behavior, and the run-response type can be corrected independently once the intended saved-search contract is agreed. The Phase 6B.2 transport defect must also be resolved before authenticated runtime behavior can be validated.

## 1. Preflight and preservation

- Repository root: `/home/jamal/Desktop/collab/get-keja-repo`
- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Preflight status counts: 6 staged entries, 299 unstaged entries, and 933 untracked paths; 1,234 porcelain entries (1,235 lines including the branch header).
- The Phase 6B.2 `api_client.dart` and `api_client_test.dart` changes remain present; `docs/architecture/phase-6b-2-mobile-auth-transport.md` exists.
- Preflight snapshots are present at `/tmp/phase-6b-3-preflight-{status,porcelain,staged,unstaged,untracked}.txt`.
- The Phase 6B.2 report says the transport repair passed, but `Mobile/lib/core/api/api_client.dart` currently assigns `'******'` at lines 38 and 130. The report and source are inconsistent. This audit did not edit or reconcile that report.

The only new worktree path from this audit is this report. Final preservation comparison is recorded in §9.

## 2. Architecture and request flow

### Live discovery

`HouseSeekerSearchPage` initializes a search, observes `houseSeekerSearchProvider`, and invokes `HouseSeekerSearchNotifier.search()` for first load, filter application, sort changes, refresh, and pagination. The notifier forwards its `HouseSeekerFilter` to `HouseSeekerRepository.searchListings`; `HouseSeekerRepositoryImpl` delegates to `HouseSeekerRemoteDataSource.searchListings`; the datasource issues:

```text
GET {ApiConfig.baseUrl}/api/v1/house-seeker/listings
```

with a query-parameter map, then parses `SearchResultModel` (`items`, `total`, `limit`, `offset`). Pagination uses `limit: 20`; append uses the currently loaded item count as `offset`. Sources: [search page](../../Mobile/lib/features/house_seeker/presentation/pages/house_seeker_search_page.dart#L27), [filter/state and notifier](../../Mobile/lib/features/house_seeker/presentation/state/house_seeker_state.dart#L24), [repository API](../../Mobile/lib/features/house_seeker/domain/repositories/house_seeker_repository.dart#L4), [datasource](../../Mobile/lib/features/house_seeker/data/datasources/house_seeker_remote_datasource.dart#L77), [repository implementation](../../Mobile/lib/features/house_seeker/data/repositories/house_seeker_repository_impl.dart#L4).

The Express application mounts this router at `/api/v1/house-seeker`. The router applies `requireAuth` to all routes; the list route validates query parameters with `searchQuerySchema`, and the handler calls `repo.searchListings`. The repository uses parameterized SQL, restricts results to published listings, applies criteria predicates, and returns paginated results. Sources: `server/src/app.ts:102`, [routes](../../server/src/modules/house-seeker/house-seeker.routes.ts#L45), [controller](../../server/src/modules/house-seeker/house-seeker.controller.ts#L29), [query implementation](../../server/src/modules/house-seeker/house-seeker.repository.ts#L212).

### Map discovery

The map page reads the same search filter state and calls `HouseSeekerMapNotifier.search()`. Mobile issues `GET .../listings/map` with viewport bounds plus a subset of filter fields; the backend validates `mapBoundsQuerySchema` and applies viewport and supported filter predicates. Sources: [map notifier](../../Mobile/lib/features/house_seeker/presentation/state/house_seeker_state.dart#L443), [map datasource](../../Mobile/lib/features/house_seeker/data/datasources/house_seeker_remote_datasource.dart#L173), [map route](../../server/src/modules/house-seeker/house-seeker.routes.ts#L73), [map SQL](../../server/src/modules/house-seeker/house-seeker.repository.ts#L370).

The map contract intentionally differs from list search: it accepts geographic bounds and omits `city`, `county`, `neighbourhood`, `bathrooms`, and `amenities`. Mobile also does not forward those fields from the filter state. Map filtering therefore is not fully equivalent to list filtering.

### Featured and recent

`GET .../listings/featured` returns `{featured: [...], recent: [...]}`; the controller obtains both arrays in parallel. Each Mobile datasource method independently requests this same URL and parses a different response key. Current Home UI watches only `houseSeekerFeaturedProvider`; repository searches show no production call to `getRecentlyPublished()`. Thus there is no active duplicate request demonstrated by the current Home page; the recent collection is fetched and discarded by the featured call, while the separate recent method would make a second identical request if a caller were added. Sources: [controller response](../../server/src/modules/house-seeker/house-seeker.controller.ts#L35), [Mobile methods](../../Mobile/lib/features/house_seeker/data/datasources/house_seeker_remote_datasource.dart#L151), [provider](../../Mobile/lib/features/house_seeker/presentation/state/house_seeker_state.dart#L503), [Home usage](../../Mobile/lib/features/house_seeker/presentation/pages/house_seeker_home_page.dart#L214).

## 3. Backend request contracts

### Live list search: `searchQuerySchema`

`GET /api/v1/house-seeker/listings` accepts:

- Strings: `q`, `city`, `county`, `neighbourhood`, `propertyType`, `amenities`, `facilities`.
- Enums: `intent` (`rent|sale|short_stay`), `marketCategory` (`residential|commercial|student|short_stay|land`), `intendedAudience` (`general|students|professionals|families|tourists`), `furnished` (`true|false`), `studentPriceBasis`, `shortStayPriceBasis`, `landAreaUnit`, `scope`, `inventoryCategory`, and `sort` (`relevance|newest|price_asc|price_desc`).
- Numeric/coerced values: `rentMin`, `rentMax`, `bedrooms`, `bathrooms`, `floorAreaMin`, `floorAreaMax`, `maxGuestsMin`, `maxGuestsMax`, `minAvailableBeds`, `landAreaMin`, `landAreaMax`, `limit`, and `offset`.
- Defaults: `sort=relevance`, `limit=20` (range 1–50), `offset=0` (range 0–10,000). Paired ranges are checked so min does not exceed max.

The object is `.strict()`: unknown query keys are rejected, not silently stripped. Numeric query strings are coerced. Optional string fields are not nullable; explicit `null` is invalid. The string schemas trim but do not require non-empty strings, so an explicit empty string can pass validation, although Mobile omits empty strings. Exact schema: [search schema](../../server/src/modules/house-seeker/house-seeker.schema.ts#L87).

The SQL implementation applies `q` across listing title/description and property address/city/county; city/county use `ILIKE`; neighborhood uses `p.address ILIKE`; intent/category/audience/property type are exact filters; rent uses effective listing-or-unit rent; bedrooms are exact while bathrooms are a minimum; furnished is boolean; amenities use JSONB membership; category-specific filters use persisted details; land bounds normalize to square metres; and scope/inventory category are filtered. SQL values are bound parameters. `relevance` currently falls through to the same `published_at DESC` ordering as newest; it is not relevance ranking. Sources: [base predicates](../../server/src/modules/house-seeker/house-seeker.repository.ts#L212), [category predicates](../../server/src/modules/house-seeker/house-seeker.repository.ts#L257), [sort](../../server/src/modules/house-seeker/house-seeker.repository.ts#L298), [pagination/result](../../server/src/modules/house-seeker/house-seeker.repository.ts#L323).

### Map search: `mapBoundsQuerySchema`

Map requires finite `north`, `south`, `east`, and `west` coordinates in latitude/longitude ranges; `north > south`. It supports `q`, intent, market category, audience, property type, furnished, category facets, land facets, scope/inventory category, rent bounds, bedrooms, and `limit` (1–200, default 100). It is strict and does not accept structured city/county/neighborhood, bathrooms, or amenities. Backend SQL applies viewport, publication, and supported predicates. Sources: [map schema](../../server/src/modules/house-seeker/house-seeker.schema.ts#L138), [map query](../../server/src/modules/house-seeker/house-seeker.repository.ts#L370).

### Saved-search schemas

Create is `POST /saved-searches` with `{name, criteria, alertsEnabled?, alertFrequency?}`. `name` is trimmed, required, and 1–160 characters; `criteria` is required; `alertsEnabled` defaults true; `alertFrequency` defaults `immediate` and accepts `immediate|daily|weekly`. Update is `PATCH /saved-searches/:searchId`; each top-level field is optional. Its `criteria`, if present, must still satisfy the same strict criteria schema. Run is `GET /saved-searches/:searchId/run` with optional/coerced `limit` (1–50, default 20) and `offset` (0–10,000, default 0). All three request schemas are strict. Sources: [saved criteria/create/update/run schemas](../../server/src/modules/house-seeker/house-seeker.schema.ts#L222), [routes](../../server/src/modules/house-seeker/house-seeker.routes.ts#L88).

Saved criteria accept only:

```text
q, city, county, neighbourhood, propertyType, intendedAudience,
rentMin, rentMax, bedrooms, bathrooms, furnished, amenities,
landAreaMin, landAreaMax, landAreaUnit, sort
```

Those fields are optional, not nullable. Arrays are not accepted. An omitted `criteria` on update leaves the stored criteria unchanged; `criteria: {}` replaces it with an empty object; `criteria: null` is invalid. Empty strings can pass the string schema after trimming, but Mobile omits empty text values. Migrations 083 and 085 create the JSONB criteria storage, alert frequency, and alert deduplication table: [migration 083](../../server/src/db/migrations/083_create_house_seeker_tables.sql#L54), [migration 085](../../server/src/db/migrations/085_add_alert_frequency_to_saved_searches.sql#L1).

The Mobile model serializes all active filters plus `sort`. These fields are not in the backend saved-criteria schema and therefore cause strict validation failure when present: `intent`, `marketCategory`, `floorAreaMin`, `floorAreaMax`, `maxGuestsMin`, `maxGuestsMax`, `minAvailableBeds`, `studentPriceBasis`, `shortStayPriceBasis`, and `facilities`. The mismatch is not merely a field-name difference: these criteria are represented in the live API/SQL but have no saved-search storage/run mapping. Sources: [Mobile serialization](../../Mobile/lib/features/house_seeker/presentation/state/house_seeker_state.dart#L190), [backend saved criteria](../../server/src/modules/house-seeker/house-seeker.schema.ts#L222).

### Saved-search CRUD, run, and alerts

Create/list/update/delete SQL uses `user_id` scoping. The route has `requireAuth`; controller extracts the authenticated user and passes that ID to the repository. Manual run loads by `(id,user_id)`, maps only supported saved fields into `SearchQuery`, updates `last_run_at`, then returns the normal paginated listing result. Sources: [saved handlers](../../server/src/modules/house-seeker/house-seeker.controller.ts#L98), [CRUD SQL](../../server/src/modules/house-seeker/house-seeker.repository.ts#L600), [run mapping](../../server/src/modules/house-seeker/house-seeker.repository.ts#L667).

Automated alert matching is not equivalent to the live/manual-run SQL contract. `listingMatchesCriteria` checks q, city, county, neighborhood, property type, rent, beds/baths, furnished, and amenities, but does not check `intendedAudience` or land-area criteria. Category-specific criteria cannot reach it through the current strict schema at all. The alert service has its own matching semantics, so a saved criterion accepted by the API is not necessarily applied to notifications. Source: [alert matcher](../../server/src/modules/house-seeker/search-alert.service.ts#L33).

## 4. Filter-by-filter contract matrix

“List” means the Mobile `/listings` query and server `searchQuerySchema`/SQL. “Map” means `/listings/map`. “Saved” means the strict saved criteria schema, not merely the JSONB column.

| Filter / control | UI and Mobile state | List request and backend behavior | Map behavior | Saved-search behavior |
|---|---|---|---|---|
| Keyword / suburb text (`q`) | Visible search field; stored in `HouseSeekerFilter.q`. | Serialized; backend searches title, description, address, city, county. | Serialized; backend applies same text scope. | Accepted and applied in manual run and alert matching. Search-box clear is defective; see §5C. |
| City | State/model field; no direct city control in the filter sheet. | Datasource can serialize it; backend applies `p.city ILIKE`. | Not in map schema or Mobile map params. | Accepted, applied in manual run; alert matcher has weaker missing-value behavior. |
| County | Visible facet dropdown; state and datasource support it. | Serialized; backend applies `p.county ILIKE`. | Not supported/forwarded as a dedicated map criterion. | Accepted and applied in manual run and alert matching. |
| Neighborhood | Visible text field; model and `toCriteria()` retain it. | **Not serialized:** repository/datasource signatures and query map omit it. Backend accepts it and filters `p.address ILIKE`. | No structured map parameter; Mobile does not forward it. | Accepted and applied by manual run and alert matcher. |
| Listing intent | Visible chips: rent, sale, short stay. | Serialized and applied exactly to `p.listing_intent`. | Serialized and applied. | Serialized by Mobile but rejected by strict saved schema. |
| Market category | Visible category chips. | Serialized and applied to property category. | Serialized and applied. | Serialized by Mobile but rejected by strict saved schema. |
| Intended audience | Visible category-dependent choices, localized labels. | Serialized and exact-match filtered against stored audience. Migration 159 adds the enum/column; 168 adds an index. | Serialized and exact-match filtered. | Accepted and applied by manual run, but not checked by the alert matcher. |
| Property type | Visible facets returned by `/listings/filters`. | Serialized and exact-match filtered. | Serialized and exact-match filtered. | Accepted and applied by manual run and alert matcher. |
| Price min/max | Visible KES inputs. | Serialized; filters effective listing/unit rent. Min/max relationship validated. | Serialized and applied. | Accepted and applied by manual run and alert matching. |
| Bedrooms | Visible chips. | Serialized; exact unit-bedroom match. | Serialized and applied. | Accepted; manual run uses exact search predicate, while alert matcher uses `>=`. This is a semantic discrepancy. |
| Bathrooms | Present in state/API and saved schema, but not exposed as a control in the inspected filter sheet. | Serialized when populated; backend treats it as a minimum. | Not supported/forwarded. | Accepted/applied in manual run; alert matcher uses minimum semantics. |
| Furnished | Visible choices. | Serialized as `'true'|'false'`; backend converts to boolean. | Serialized and applied. | Accepted/applied in manual run and alerts. |
| Amenities | Visible comma-separated text input. | Serialized; backend requires each comma-separated value to exist in the persisted amenities JSONB. | Not supported by map schema or Mobile map params. | Accepted/applied in manual run; alert matcher separately inspects amenities. |
| Commercial floor area | Conditional visible min/max controls. | Serialized; backend filters persisted `commercial_details.floorArea`. | Serialized and supported. | Mobile serializes it; strict saved schema rejects it. Migration 161 adds `commercial_details`. |
| Student price basis / available beds | Conditional visible price-basis chips and minimum-bed input. | Serialized; backend filters `student_details.priceUnit` and summed `student_rooms.available_beds`. | Serialized and supported. | Mobile serializes both; strict saved schema rejects both. Migration 162 adds student details. |
| Short-stay guest capacity / price basis | Conditional visible min/max guest and price-basis controls. | Serialized; backend filters `short_stay_details.maxGuests` and `priceUnit`. | Serialized and supported. | Mobile serializes these; strict saved schema rejects them. Migration 163 adds short-stay details. |
| Category facilities | Conditional visible comma-separated text. | Serialized; backend checks persisted facilities in commercial/student/short-stay JSONB details. | Serialized and supported. | Mobile serializes it; strict saved schema rejects it. |
| Land area and unit | Conditional visible min/max and unit choices. | Serialized; backend normalizes stored area to square metres before comparison. Migration 170 adds `land_details`. | Serialized and supported. | Accepted and applied in manual run; alert matching ignores land bounds. |
| Sort | Visible sort bar; default `relevance`. | Serialized; accepted enum. Backend currently treats relevance like newest. | No sort control/parameter; map sorts by publish time. | Accepted and used by manual run; alert matcher does not use sort. |
| Scope / inventory category | Not exposed in the inspected filter sheet/state. | Backend accepts and applies these fields, but Mobile does not serialize them. | Backend supports both; Mobile does not serialize them. | Not accepted by saved criteria. |

Supported structured data is persisted in property/listing records: intent/category/property data in `properties` and `property_listings`; audience in migration 159; commercial/student/short-stay JSONB details in migrations 161–163; land details in migration 170; beds in `student_rooms`; amenities in listing/property JSONB. These are source-level schema and SQL observations, not live-database verification.

## 5. Four reported defects and contract reconciliation

### A. Neighborhood filter — confirmed

The UI stores a neighborhood and serializes it to saved criteria. `HouseSeekerSearchNotifier.search()` does not pass `neighbourhood` to the repository; the repository interface and datasource have no such argument, and the query map omits it. The strict backend list schema accepts `neighbourhood`, and `buildSearchWhere()` applies it to `p.address`. Therefore the backend supports the intended filter, but Mobile live search drops it before HTTP serialization. It is not a backend data/schema dependency. Map search has no structured neighborhood parameter.

### B. Saved-search serialization — confirmed and broader than a naming issue

The Mobile `toCriteria()` includes `intent`, `marketCategory`, and category facets that live search supports. The backend `searchCriteriaSchema` is strict and excludes them. Any save/update containing one of those fields returns validation failure; this includes common category choices, not just rare fields. Criteria omitted by the accepted schema cannot be reconstructed on reopening or manual run. The backend’s manual-run mapping only maps accepted saved fields.

The backend contract needs an explicit product decision:

- **Full-fidelity saved search:** extend the criteria schema, manual-run mapping, and alert matcher to support all intended live criteria; or
- **Restricted saved search:** have Mobile serialize only supported criteria and clearly communicate which selected filters are not saved.

Silently dropping unknown criteria is not appropriate because it would falsely imply the search is saved faithfully.

### C. Filter reset and clearing — confirmed

`HouseSeekerFilter.copyWith()` uses `providedValue ?? this.value` for nullable fields. The filter sheet’s Reset button clears local text controllers and local variables, then Apply passes nulls to `widget.initial.copyWith(...)`; nulls restore the previous values. The sheet does not reset `q`, and the clear-search control calls `_submitSearch('')`, which also passes null to `copyWith(q: ...)`; an existing query remains in state and is searched again. The existing model test only proves `copyWith(clear: true)` works; it does not exercise the filter-sheet Reset or search-field clear request.

There is a separate working reset path: empty-results “Clear filters” calls `clearFilter()`, which sets a fresh default filter and invokes `search()` with it. So not every reset surface is broken; the sheet Reset and search-field clear are.

### D. Featured and recent requests — partially confirmed; suspected active duplicate is not

Backend controller already responds with both collections from one `/listings/featured` handler call; the repository selects 8 featured and 12 recent rows. Mobile `getFeatured()` and `getRecentlyPublished()` each issue a new GET to the same route and parse a different key. However, the current Home page only watches the featured provider, and no production caller of `getRecentlyPublished()` was found. Consequently:

- No duplicate simultaneous request from the current Home UI is established.
- The featured request receives the `recent` array but Mobile discards it.
- The recent collection is not currently surfaced through a production provider/page.
- If both methods are used later, the same endpoint will be called twice.

The contract-compatible approach is to consume both response collections from one request if both are needed, or retain only the collection actually used.

## 6. Additional findings and priorities

| Priority | Finding | Evidence / impact |
|---|---|---|
| **P0** | Auth transport still sends literal placeholder credentials. | `api_client.dart:38,130` sets `Authorization: ******`, rather than the stored token. Backend House Seeker routes require auth. This is outside the search implementation scope but blocks real authenticated API validation and contradicts the Phase 6B.2 report. |
| **P1** | Saved-search contract mismatch rejects UI filters. | `toCriteria()` emits multiple keys excluded by strict `searchCriteriaSchema`; category-specific searches cannot be saved faithfully. |
| **P1** | Neighborhood is not sent by live Mobile search. | UI/state and backend support it, but notifier/repository/datasource omit it. |
| **P1** | Filter-sheet Reset and search-field clear retain old criteria. | `copyWith(null)` retains the previous field; current tests do not assert request criteria after either UI action. |
| **P1** | Mobile saved-search run parser expects the wrong response type. | Backend returns paginated listings; Mobile parses it as `SavedSearchModel`. The saved-search page catches the resulting parse exception and reports a run failure. |
| **P2** | Map does not preserve all list filters. | Structured city/county/neighborhood, bathrooms, and amenities are outside map schema and/or omitted by Mobile map forwarding. |
| **P2** | Alert matcher applies a subset of accepted saved criteria. | `intendedAudience` and land-area filters are not checked; bedroom matching differs (`>=` in alerts vs exact in live/manual SQL). |
| **P2** | Recent collection is not surfaced; split methods can duplicate transport. | Response already includes both collections, but current UI only consumes featured. |
| **P3** | `relevance` sort is not relevance-ranked. | It falls through to publication-time descending, effectively newest. |

## 7. Classification

| Capability | Classification | Evidence and dependency |
|---|---|---|
| Live backend listing search and supported SQL filters | **Implemented but insufficiently tested** | Strict schema, parameterized filters, and backend test cases exist. Backend DB-backed tests were not run in this audit. |
| Mobile live list search/filter experience | **Partially implemented** | Visible controls/state mostly map to supported query fields, but neighborhood is omitted and auth transport currently sends a placeholder. |
| Neighborhood list filter | **Partially implemented** | UI/model and backend schema/SQL exist; Mobile query serialization is missing. |
| Filter-sheet reset and search-field clear | **Partially implemented** | Controls exist, but null-coalescing `copyWith` retains the values they attempt to clear. |
| Basic saved-search CRUD for schema-supported criteria | **Implemented but insufficiently tested** | API, user-scoped SQL, Mobile methods, and mocked CRUD widget tests exist; tests do not exercise actual serialization against strict backend validation. |
| Save/reopen category-specific searches | **Partially implemented** | UI and live search expose these criteria, but the backend saved schema rejects them. Dependency: saved-search contract decision and corresponding backend support or explicit Mobile restriction. |
| Manual run saved search | **Partially implemented** | Backend executes and returns paginated listings, but Mobile parses the response as a saved-search entity. |
| Alert matching for all supported saved criteria | **Partially implemented** | Alert service exists but ignores audience/land criteria and uses different bedroom semantics. |
| Featured homes | **Implemented but insufficiently tested** | Backend and Mobile mapping exist; targeted Home test had one failure described below. Auth prevents valid runtime verification. |
| Recent homes surface | **Missing** | Backend returns `recent` and Mobile has an unused datasource method, but no production provider or Home UI use was found. No external dependency; UI/provider integration is absent. |
| Map parity with list filters | **Partially implemented** | Map is functional for a subset, but location/amenity/bathroom criteria are unavailable or not forwarded. |
| Authenticated runtime verification of any search endpoint | **Partially implemented** | The routes and client exist, but authenticated runtime behavior is not demonstrated because the current Mobile interceptor sends `******`. This is an observed Phase 6B.2 client defect, not a backend dependency; no source-level backend bypass was found or attempted. |

No capability was classified as a UI-only prototype: the principal search surfaces have real backend contracts and SQL. That does not establish that the current authenticated Mobile requests work.

## 8. Tests and runtime evidence

### Tests executed

1. **Passed, exit code 0**

   ```sh
   cd Mobile && flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 test/features/house_seeker/house_seeker_search_test.dart test/features/house_seeker/house_seeker_saved_searches_page_test.dart test/features/house_seeker/house_seeker_audience_filter_test.dart test/features/house_seeker/category_filter_logic_test.dart
   ```

   Output ended `All tests passed!` at `+37`. These are Mobile model/widget tests with fake repositories. They do not verify actual Dio query serialization or backend contract behavior.

2. **Failed, exit code 1**

   ```sh
   cd Mobile && flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 test/features/house_seeker/house_seeker_category_filters_test.dart test/features/house_seeker/house_seeker_home_page_test.dart
   ```

   The Home-page test `house seeker home shows the empty state when no featured homes` failed with `Bad state: Too many elements` from `Iterable.single`, during `WidgetController.dragUntilVisible`; stack points to `house_seeker_home_page_test.dart:447`. The test failure concerns the widget test’s scroll lookup, not a source edit from this audit. This audit did not establish whether the failure predates the current worktree.

3. **Passed, exit code 0**

   ```sh
   cd Mobile && flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 test/features/house_seeker/house_seeker_category_filters_test.dart
   ```

   Output: all four category-filter tests passed.

### Existing tests inspected but not executed

- Mobile search tests cover filter model basics, criteria round-trip, generic result rendering, and some widget states. The “clear button clears search text” test only checks text entry; it does not tap the clear button or assert a cleared request.
- Mobile audience tests cover audience serialization/forwarding and English/Swahili rendering.
- Mobile category tests cover conditional visibility for commercial, student, short-stay, and land controls.
- Saved-search widget tests use a fake repository for list/create/edit/delete/run/alert paths. They cannot catch strict-schema rejection or the Dio run-response parser mismatch.
- Backend `house-seeker.test.ts` contains DB-backed search, map, saved CRUD, ownership, manual-run, and pagination cases. Its setup inserts fixtures and `afterEach` invokes cleanup; it was not run to avoid changing shared database state.
- No migration, database seed, live API request, or authenticated runtime test was executed.

### Source-level security and runtime distinction

The House Seeker router has `requireAuth`, and saved-search SQL scopes reads, updates, deletes, and runs by authenticated `user_id`. These are source-level controls. Backend tests for saved-search ownership exist but were not executed here. Mobile fake-repository tests are not security tests. Runtime authorization and search behavior remain unverified; the current placeholder Authorization header makes the transport unable to satisfy the observed bearer-token requirement.

## 9. Proposed implementation sequence and acceptance criteria

1. **Resolve the saved-search contract before changing serialization.**
   - Decide whether saved searches must retain all visible live criteria or only the current restricted subset.
   - If full fidelity is required, align create/update schema, manual-run mapping, and alert matching with the chosen live fields. If restricted, serialize only accepted fields and provide a clear UI indication of exclusions.
   - Acceptance: every submitted criterion is either validated, persisted, applied on manual run, and applied to alerts, or is explicitly unavailable for saving. Unknown keys continue to be rejected.

2. **Reconcile Phase 6B.2 transport separately.**
   - Repair/verify the Bearer token path without weakening backend auth.
   - Acceptance: authenticated requests use stored non-empty tokens and a real authenticated search request reaches the route; do not infer this from mocked tests.

3. **Restore list neighborhood and decide map behavior.**
   - Add neighborhood through the state → repository interface → implementation → datasource query map. Decide whether map needs a structured neighborhood filter or whether viewport plus `q` is sufficient.
   - Acceptance: a datasource-level test asserts the exact query key/value, backend test confirms the result predicate, and map behavior is explicit.

4. **Fix filter clearing and add UI regressions.**
   - Make clearing nullable fields explicit; ensure Reset applies a genuinely empty filter (including q if intended) and triggers exactly one search with cleared criteria.
   - Acceptance: widget tests begin with populated criteria, press Reset/apply, and assert notifier/repository receives no old values; search-field clear similarly sends no q.

5. **Correct saved-search run response typing.**
   - Model/return `SearchResultModel` for run results (or change the endpoint contract deliberately); do not parse listing results as a saved-search entity.
   - Acceptance: a datasource test parses `{items,total,limit,offset}` and a UI test shows success for a valid result and an explicit error for a failed request.

6. **Align alert matching and featured/recent consumption.**
   - Add regression coverage for every accepted criterion that alerts claim to match; resolve bedroom exact/minimum semantics. Reuse the one featured endpoint response if the UI needs both lists; otherwise remove the unused recent fetch path.
   - Acceptance: alerts and manual runs agree for all persisted criteria; at most one featured endpoint request supplies both collections.

7. **Add contract tests without shared-database risk.**
   - Add isolated schema/serialization tests for strict unknown fields, null/omitted values, category criteria, neighborhood, map parity, and run response shape. Keep DB integration tests in an explicitly isolated test database.

## 10. Final worktree comparison

Final verification:

- `git diff --check` — exit 0; no output.
- Staged snapshot — exact match: 6 entries.
- Unstaged snapshot — exact match: 299 entries.
- Untracked snapshot — 933 preflight paths and 934 final paths; the only additional path is `docs/architecture/phase-6b-3-house-seeker-search-contract-audit.md`.
- Porcelain snapshot — exact baseline plus this report: 1,234 preflight entries and 1,235 final entries.
- Final `git status --porcelain=v1 -uall` counts: 6 staged entries, 299 unstaged entries, 934 untracked paths.

No source code, tests, migrations, configuration, or existing worktree changes were modified. No file was staged, unstaged, committed, pushed, stashed, reset, cleaned, or reverted during this audit.
