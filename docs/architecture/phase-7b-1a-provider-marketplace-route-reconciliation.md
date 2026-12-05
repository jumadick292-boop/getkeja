# Phase 7B.1A — Provider Marketplace Route Reconciliation

**Mode:** Targeted investigation and implementation  
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`  
**Branch / HEAD:** `main` / `ae828a56698f8d5bd168220d3e9de0a650d036b8`

## Summary

The duplicate path represented two separate workflows, not duplicate screens:

- `/provider/marketplace` is the unified provider service-request inbox.
- The other registration was Moving-only marketplace management: pricing rules,
  publication and coverage routes for one `profileId`.

The unified route remains unchanged. Moving marketplace management now uses
`/provider/moving/marketplace` (`provider-moving-marketplace`), and the Moving
fleet action supplies the existing `profileId` query parameter to that route.
Both routes remain subject to the existing authentication redirect and global
provider-role guard.

## Preflight and preservation

| Snapshot | Staged | Unstaged | Untracked |
|---|---:|---:|---:|
| Before work | 6 | 304 | 952 |
| After work and report | 6 | 304 | 954 |

- Repository root verified as `/home/jamal/Desktop/collab/get-keja-repo`.
- Branch and HEAD verified as `main` / `ae828a56698f8d5bd168220d3e9de0a650d036b8`.
- Preflight path lists were captured outside the repository before edits.
- No stage, unstage, commit, push, reset, clean, stash or revert was performed.
- Existing dirty files were preserved. The two additional untracked paths are
  this report and the new route regression test.

## Original registrations and intended purposes

| Original registration | Page and behavior | Evidence |
|---|---|---|
| `/provider/marketplace`, name `provider-marketplace-inbox` | `ProviderMarketplaceInboxPage` loads open provider service requests and links to `/provider/marketplace/requests/:requestId`. | `Mobile/lib/app/router/app_router.dart`; `Mobile/lib/features/marketplace/presentation/pages/provider_marketplace_inbox_page.dart` |
| `/provider/marketplace`, name `provider-marketplace` | `ProviderMarketplacePage` requires `profileId` and manages Moving pricing rules, publication and coverage routes. | `Mobile/lib/app/router/app_router.dart`; `Mobile/lib/features/moving/presentation/pages/provider_marketplace_page.dart` |

The screen implementation and caller behavior establish these as separate
destinations. The Moving screen's controls and profile-scoped data distinguish
it from the shared request inbox; the fleet toolbar passes its selected profile.

## Navigation reference inventory

| Reference | Destination / role |
|---|---|
| `Mobile/lib/features/provider/presentation/pages/provider_dashboard_page.dart` | “Unified marketplace” uses `/provider/marketplace`. |
| `Mobile/lib/features/provider_platform/presentation/pages/provider_dashboard_page.dart` | Provider requests action uses `/provider/marketplace`. |
| `Mobile/lib/core/widgets/dashboard_shell.dart` | Provider “Requests” destination uses `/provider/marketplace`. |
| `Mobile/lib/features/moving/presentation/pages/provider_fleet_page.dart` | Moving fleet toolbar now pushes `provider-moving-marketplace` with `profileId`. |
| `Mobile/lib/features/marketplace/presentation/pages/provider_marketplace_inbox_page.dart` | Inbox detail links remain `/provider/marketplace/requests/:requestId`. |
| `Mobile/test/features/moving/moving_marketplace_test.dart` | Tests the Moving page directly; it does not depend on the old colliding route. |
| `Mobile/test/features/dashboard/provider_marketplace_routes_test.dart` | New actual-router path, destination, profile-query and back-navigation regression tests. |

Repository-wide Dart/reference searches found no other callers of the old
Moving route name or the old Moving page URL. Documentation references describe
the shared marketplace route. External/deployed deep links were not observable;
an old Moving URL using `/provider/marketplace?profileId=...` now resolves to the
unified inbox. No compatibility redirect was added because that URL is now the
canonical shared inbox route.

## Chosen route contract and authorization

- Unified inbox: `/provider/marketplace`, name `provider-marketplace-inbox`.
- Moving marketplace management: `/provider/moving/marketplace`, name
  `provider-moving-marketplace`.
- The Moving route continues to pass `state.uri.queryParameters['profileId']`
  into `ProviderMarketplacePage`; the fleet caller continues to supply the
  current profile ID.
- Route-level authentication redirects are retained.
- The global `canAccessDashboardRoute` guard continues to restrict `/provider/*`
  to provider dashboard roles. The test fixture uses the established
  `service_provider` role.
- No provider identity, profile eligibility, API, backend authorization or
  workflow behavior was changed. The Moving page's existing server-side access
  checks remain responsible for authorizing the supplied profile.
- Both routes are top-level sibling routes. Neither uses a new redirect, parent
  route or placeholder page.

## Changes

1. `Mobile/lib/app/router/app_router.dart`
   - Reassigned the Moving-specific page from the duplicate path/name to
     `/provider/moving/marketplace` / `provider-moving-marketplace`.
   - Left the shared inbox path and all existing authentication redirects intact.
2. `Mobile/lib/features/moving/presentation/pages/provider_fleet_page.dart`
   - Updated the fleet toolbar to push the new Moving route name, retaining the
     `profileId` query parameter.
3. `Mobile/test/features/dashboard/provider_marketplace_routes_test.dart`
   - Added tests for distinct path/name resolution, actual page destinations,
     profile-query route construction, and pop/back behavior from the Moving
     page to the inbox.

## Test and validation evidence

| Command | Result |
|---|---|
| `cd Mobile && dart format test/features/dashboard/provider_marketplace_routes_test.dart` | Passed; formatted the new test. |
| `cd Mobile && flutter test test/features/dashboard/provider_marketplace_routes_test.dart --reporter compact` | **2 passed.** The actual app router resolves the shared URL to “Service requests”; the distinct Moving route renders its pricing/coverage screen; pushing then popping returns to the inbox. |
| `cd Mobile && flutter test test/features/dashboard/provider_navigation_test.dart --reporter compact` | **0 passed, 5 failed.** Existing dirty test setup constructs `ApiClient` without `API_BASE_URL`, causing the dashboard's auth provider to enter an error state and subsequent finder/tap failures. This suite does not exercise the changed Moving route. |
| `cd Mobile && flutter test test/features/moving/moving_marketplace_test.dart --reporter compact` | **0 passed, 2 failed.** Existing direct-page test fixture did not render its expected `Acme Movers` and `fixed` fixture rows. The route reconciliation did not modify this test or either page workflow. |
| `cd Mobile && flutter test test/features/dashboard/provider_marketplace_routes_test.dart test/features/dashboard/provider_navigation_test.dart test/features/moving/moving_marketplace_test.dart --reporter expanded` | **2 passed, 7 failed**, with the same existing dashboard API-config and Moving fixture failures described above. |
| `cd Mobile && flutter analyze lib/app/router/app_router.dart lib/features/moving/presentation/pages/provider_fleet_page.dart test/features/dashboard/provider_marketplace_routes_test.dart` | Exit 1: 38 info-level diagnostics, no errors or warnings. Most are existing diagnostics in the already-dirty router/fleet files; the new test has the repository's existing Flutter Material import deprecation info. |
| `git diff --check` | Passed. |

The standalone runs above are the current worktree evidence. In particular,
the existing Moving marketplace suite's current failures differ from the
Phase 7B.1 report's earlier combined-suite pass; the earlier result does not
reproduce with the present dirty worktree and toolchain. This phase did not
modify that suite or its page implementation.

No API server, database, Redis service or production system was used. The route
regression test supplies deterministic in-memory HTTP responses.

## Remaining limitations

- The pre-existing provider-navigation and Moving marketplace test suites need
  their own fixture/configuration repair before they can provide passing
  regression evidence; those unrelated tests were not changed here.
- External deep links to the old ambiguous Moving URL could not be enumerated.
- No emulator or live backend journey was run. Route resolution, page identity,
  query generation and in-app back-stack behavior were verified in Flutter
  widget tests.

## Final preservation evidence

Final staged and unstaged path counts match preflight (6 and 304). The untracked
count increased from 952 to 954 solely for the new regression test and this
report. The existing untracked `provider_fleet_page.dart` was edited narrowly to
update the route name; it remains untracked. No pre-existing path was removed,
staged, unstaged, reverted, or otherwise discarded.
