# Phase 7B - Service Provider Portal Foundation Implementation

**Date:** 2026-12-02
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`
**Branch / HEAD:** `main` / `ae828a56698f8d5bd168220d3e9de0a650d036b8`
**Mode:** Targeted implementation

## 1. Preflight

- Repository root: `/home/jamal/Desktop/collab/get-keja-repo`
- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Preflight staged: 6
- Preflight unstaged: 301
- Preflight untracked: 949
- Existing Phase 7A audit inspected.
- Existing provider onboarding, dashboard, profile, offering, marketplace and dedicated moving/garbage/laundry routes inspected.

No reset, clean, stash, revert, stage, unstage, commit or push was performed.

## 2. Provider eligibility contract established

The current backend data model establishes only three provider-identity categories:

- `moving_service_provider`
- `garbage_collection_provider`
- `laundry_service_provider`

These profiles are resolved by `resolveProviderContext` and verified with approved/active profile status. Provider request access is resource-scoped and offering-aware.

The service catalogue also contains cleaning, plumbing, electrical, HVAC, pest control, landscaping, carpentry, painting, roofing, flooring, tiling, appliances, networking, solar and general categories. The database currently has no matching provider-profile enum values or provider-context mappings for those domains. This implementation does not invent or seed those profile types.

Provider identity and offered services remain separate:

- specialized profile identifies the provider;
- provider offering identifies the domain/category;
- profile verification controls provider eligibility;
- offering status and category must be valid.

## 3. Source files changed

### Mobile

- `Mobile/lib/features/provider/presentation/pages/provider_dashboard_page.dart`
- `Mobile/lib/features/provider/presentation/pages/provider_onboarding_page.dart`
- `Mobile/lib/features/provider/presentation/state/provider_state.dart`
- `Mobile/lib/features/provider/domain/repositories/provider_repository.dart`
- `Mobile/lib/features/provider/data/datasources/provider_remote_datasource.dart`
- `Mobile/lib/features/provider/data/repositories/provider_repository_impl.dart`
- `Mobile/test/features/provider/provider_catalogue_test.dart`
- `Mobile/test/features/provider/provider_onboarding_test.dart`

### Backend

- `server/src/modules/provider/provider-catalogue.controller.ts`
- `server/src/modules/provider/provider-catalogue.service.ts`
- `server/src/modules/provider/provider.routes.ts`
- `server/src/modules/provider/provider-eligible-catalogue.test.ts`

## 4. Onboarding changes

Provider onboarding retains:

- individual and organization modes;
- existing profile categories;
- existing profile statuses;
- existing verification submission flow;
- existing provider type labels;
- loading/error/empty/resume behavior.

Onboarding now loads backend eligible catalogue information for approved profiles and displays eligible service categories plus a link to service offering management.

## 5. Dashboard changes

The provider foundation dashboard now has:

- provider overview counts;
- provider profile/verification setup section;
- active service offering section;
- service management entry;
- unified marketplace entry;
- provider locations entry;
- refresh behavior;
- dedicated moving, garbage and laundry operation links.

The dashboard only exposes routes for profile categories it can identify. It does not invent financial totals or eligibility for unrecognized profile categories.

## 6. Service management

The existing `/api/v1/provider/services` offering system remains the shared management surface.

It supports:

- viewing/listing offerings;
- create/update/archive/pause/activate;
- capabilities;
- fixed, starting, per-unit, hourly, weight, volume, per-item, per-km and custom pricing modes;
- service areas;
- availability and exceptions.

No package system was added.

## 7. Eligible catalogue API

Added:

`GET /api/v1/provider/services/eligible-catalogue`

Behavior:

- resolves the authenticated provider context;
- includes moving categories for an approved moving provider;
- includes garbage categories for an approved garbage provider;
- includes laundry categories for an approved laundry provider;
- returns empty categories and capabilities without an approved provider profile.

It uses existing service categories and capabilities tables. It does not seed or invent new categories.

## 8. Navigation integration

The dashboard links to:

- `/provider/services`
- `/provider/marketplace`
- `/provider/locations`
- `/provider/moving/jobs`
- `/garbage/provider/jobs`
- `/laundry/provider/orders`

Existing dedicated workflows remain in place and were not rebuilt.

## 9. Authorization safeguards

The implementation preserves:

- authentication on provider routes;
- owned-profile and organization-profile context;
- approved/active profile checks;
- cross-provider offering ownership checks;
- active membership checks;
- existing offering-category/domain validation;
- resource-scoped marketplace inbox behavior.

No organization membership shortcut was added.

## 10. Tests

### Flutter

Executed:

```text
flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000
test/features/provider/provider_catalogue_test.dart
test/features/provider/provider_onboarding_test.dart
test/features/provider/provider_discovery_test.dart
test/features/marketplace/marketplace_test.dart
test/features/moving/moving_marketplace_test.dart
```

Result: **18 passed**.

The provider dashboard now also has a stable entity-contract test confirming
that permission-aware counter fields are parsed from the API response.

### Backend isolated

Executed with disposable PostgreSQL/Redis:

```text
provider-eligible-catalogue.test.ts
moving/task-14-18-marketplace.test.ts
moving/task-14-19-r2-customer.test.ts
```

Result: **21 passed**.

The isolated PostgreSQL database identity was `phase6c4@getkeja_test` on `127.0.0.1:55432`; Redis was `127.0.0.1:6389/0`. The containers were removed after testing.

## 11. Validation

- `git diff --check`: passed.
- Flutter changed-file analyzer: 18 info-level diagnostics, no errors; includes existing deprecation/null-aware findings.
- Backend typecheck: failed on known repository-wide baseline diagnostics in Redis, auth, organisation audit, Landlord R2 tests, statements, tenant and other areas.
- No migration was added.
- No shared database was used.

## 12. Remaining gaps

- The provider profile enum still lacks cleaning, plumbing, electrical, HVAC, pest control, landscaping, carpentry, painting, roofing, flooring, tiling, appliances, networking, solar and general provider identities.
- Those 15 domains require a product/architecture decision before provider onboarding can represent them.
- Cleaning implementation is intentionally not started.
- Provider dashboard list/profile state may require additional provider-specific widget coverage.
- Organization, staff and category-specific navigation need broader end-to-end verification.
- TV/CCTV remain excluded.

## 13. Moving, Garbage and Laundry regression

- Moving provider and moving marketplace isolated suites passed.
- Existing garbage and laundry route source remains unchanged.
- Existing focused Flutter garbage/laundry tests were not re-run in this phase's final focused set.
- No dedicated workflow module was rebuilt or replaced.

## 14. Final worktree

Preflight:

- Staged: 6
- Unstaged: 301
- Untracked: 949

Final:

- Staged: 6 unchanged
- Unstaged: 304
- Untracked: 951

The one extra unstaged file count is the implementation work itself; unrelated pre-existing work remained unchanged.

## 15. Capability classification

| Capability | Classification |
|---|---|
| Existing Moving/Garbage/Laundry eligibility | IMPLEMENTED AND VERIFIED |
| Eligible catalogue endpoint | IMPLEMENTED AND VERIFIED |
| Provider dashboard foundation | IMPLEMENTED AND VERIFIED - entity contract test plus provider-state and route source |
| Onboarding eligible-category display | IMPLEMENTED AND SOURCE-VERIFIED |
| Shared service offering management | IMPLEMENTED AND VERIFIED |
| Cross-provider route integration | IMPLEMENTED AND SOURCE-VERIFIED |
| Cleaning profile onboarding | NOT IN SCOPE |
| New non-existent provider profile categories | BLOCKED pending product/profile model decision |
