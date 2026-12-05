# Get Keja — Phase 1 Moderator to Central Web Admin Consolidation

## Status

Phase 1 implementation completed.

Listing moderation now has canonical routes inside the existing Admin workspace. Existing listing queue, detail, decision, bulk-action and history workflows are reused rather than duplicated. Legacy `/moderator/**` routes redirect to `/admin/moderation/**`.

No database records, migrations or backend authorization contracts were changed.

## Repository preservation

- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Existing dirty worktree state was preserved.
- No reset, clean, stash, revert, discard, stage, unstage, commit or push was performed.

## Implemented routes

### Canonical Admin routes

- `/admin/moderation`
- `/admin/moderation/listings`
- `/admin/moderation/listings/:listingId`
- `/admin/moderation/listings/:listingId/history`
- `/admin/moderation/history`
- `/admin/moderation/profile`

The route files re-export the existing Moderator listing-workflow components. No moderation API or data model was duplicated.

### Legacy redirects

- `/moderator` → `/admin/moderation`
- `/moderator/dashboard` → `/admin/moderation`
- `/moderator/listings` → `/admin/moderation/listings`
- `/moderator/listings/:listingId` → `/admin/moderation/listings/:listingId`
- `/moderator/listings/:listingId/history` → `/admin/moderation/listings/:listingId/history`
- `/moderator/history` → `/admin/moderation/history`
- `/moderator/profile` → `/admin/moderation/profile`

Redirect configuration is in [next.config.ts](../../Client/next.config.ts).

## Navigation and authorization

[admin-workspace.tsx](../../Client/src/components/admin-workspace.tsx) now:

- Shows a `Listing moderation` destination for `super_admin` or users with `property.moderate`.
- Allows a moderator into the moderation routes only.
- Redirects a moderation-only moderator from `/admin` to `/admin/moderation`.
- Prevents moderators from directly opening user, role, audit, rental or finance routes.
- Prevents legacy/specialized roles listed as `platform_admin`, `support_admin`, `security_admin` and `compliance_officer` from entering the Central Admin shell.
- Allows a user with an explicit supported finance permission to use its matching finance route.
- Keeps backend authorization authoritative.

The login redirect sends moderators to `/admin/moderation`.

## Preserved functionality

The existing implementation continues to provide:

- Pending listing queue and pagination
- Listing detail
- Publication validation
- Approve/reject confirmation
- Required rejection reason
- Bulk approve/reject
- Immutable listing moderation history
- Duplicate-submit/409 handling
- Existing `property.moderate` API checks

No reports or appeals workflows were added in this phase.

## Backend authorization evidence

No backend route or permission definitions were changed. Existing moderation endpoints remain:

- `GET /api/v1/landlord/moderation/queue`
- `GET /api/v1/landlord/moderation/listings/:listingId`
- `POST /api/v1/landlord/listings/:listingId/moderation/approve`
- `POST /api/v1/landlord/listings/:listingId/moderation/reject`
- `POST /api/v1/landlord/moderation/bulk/approve`
- `POST /api/v1/landlord/moderation/bulk/reject`

All retain the existing `property.moderate` and authentication checks.

## Verification

| Command | Result |
|---|---|
| `cd Client && npm test -- 'src/components/admin-workspace.test.tsx' 'src/app/(portal)/moderator/moderator-workflow.test.tsx' 'src/app/(portal)/moderator/layout.test.tsx'` | 35 tests passed across 3 files |
| `cd Client && npx tsc --noEmit` | Passed |
| `cd Client && npm run lint` | Passed |
| `cd Client && npm run build` | Passed; all `/admin/moderation/**` routes generated |
| `git diff --check` | Passed |
| Disposable PostgreSQL/Redis `task-1c-mfa-http-authorization.integration.test.ts` | 6/6 passed |

The backend suite confirms the existing MFA and canonical Admin/moderator authorization behavior against disposable infrastructure.

## Remaining work

- Remove or retire the legacy source route implementations after all clients and bookmarks have migrated.
- Add direct URL tests for every newly restricted `/admin/**` module.
- Add report and appeal modules in later phases.
- Consolidate Mobile moderation navigation into the Central Admin concept.
- Replace old Moderator workspace layout labels and navigation once legacy route compatibility is no longer required.

## Final state

Phase 1 is implemented and verified. Existing dirty work was preserved, and the separate Moderator routes are redirect compatibility routes rather than a second management implementation.

## Phase 2 — Central Admin access and navigation

### Implementation

The `/admin` layout now uses one exported permission-to-route access matrix rather than role-name decisions:

- `super_admin` receives full Central Admin access.
- `property.moderate` enables listing moderation routes only.
- `admin.users.view`, `admin.roles.manage`, `admin.audit.view` enable their matching modules.
- `rental.operations.view` enables rental module routes.
- Individual `finance.*.view` permissions enable only their matching finance routes.
- Providers, organization verification and complaints remain `super_admin`-only.
- Legacy roles do not gain access from role identity alone. Effective permissions remain authoritative in the client hint and backend middleware remains authoritative.

The layout now protects direct URL refresh and nested route prefixes:

- `/admin/moderation/**`
- `/admin/users/**`
- `/admin/access/**`
- `/admin/audit/**`
- `/admin/rentals/**`
- `/admin/finance/**`
- `/admin/providers/**`
- `/admin/organisations/**`
- `/admin/complaints/**`

The separate Moderator layout was replaced by a redirect-only compatibility layout. The Next.js configuration redirects legacy `/moderator/**` paths into the matching `/admin/moderation/**` path.

Login routing now uses effective permissions:

- `super_admin` → `/admin`
- Moderator/property-moderation permission → `/admin/moderation`
- Other staff → the first explicitly granted module route
- No granted module permission → `/forbidden`

Navigation entries are filtered by effective permission. Moderator-only sessions use Central Admin branding and see only moderation, while staff with individual permissions see only those explicitly granted modules.

### Changed files

- [admin-workspace.tsx](../../Client/src/components/admin-workspace.tsx)
- [admin-workspace.test.tsx](../../Client/src/components/admin-workspace.test.tsx)
- [login/page.tsx](../../Client/src/app/(auth)/login/page.tsx)
- [next.config.ts](../../Client/next.config.ts)
- [moderator/layout.tsx](../../Client/src/app/(portal)/moderator/layout.tsx)
- [moderator/layout.test.tsx](../../Client/src/app/(portal)/moderator/layout.test.tsx)

Existing moderation queue, detail, decision, bulk action and history components remain reused.

### Phase 2 verification

| Command | Result |
|---|---|
| `cd Client && npm test -- 'src/components/admin-workspace.test.tsx' 'src/app/(portal)/moderator/moderator-workflow.test.tsx' 'src/app/(portal)/moderator/layout.test.tsx'` | 41/41 tests passed across 3 files |
| `cd Client && npx tsc --noEmit` | Passed |
| `cd Client && npm run lint` | Passed |
| `cd Client && npm run build` | Passed; `/admin/moderation/**` and legacy `/moderator/**` routes generated |
| `git diff --check` | Passed |
| Disposable MFA/Admin authorization integration test | 6/6 passed |

The route matrix test verifies direct and nested moderator denials, moderation-only access, staff individual permissions, canonical super-admin access, legacy role denial without explicit permissions, and legacy route redirects.

### Remaining work

- Mobile Central Admin navigation remains a separate follow-on consolidation step.
- Reports and appeals are still outside Phase 2.
- Legacy `/moderator/**` source route pages remain only for compatibility and are superseded by Next redirects.
- Backend authorization remains the deployment security boundary and was not weakened.

## Phase 3 — Flutter Central Management consolidation

### Implementation

Flutter moderation now uses permission-driven Central Management routing and the existing queue/detail pages:

- `/management` selects the first currently supported management module.
- `/management/moderation` displays the existing listing review queue.
- `/management/moderation/listings/:listingId` displays the existing detail, decision and review-history workflow.
- `/moderator`, `/moderator/dashboard` and `/moderator/listings/:listingId` remain guarded compatibility redirects to their Central Management equivalents.
- The legacy `moderator()` dashboard menu was removed. Central Management navigation is built from effective permissions; the moderation module appears only with `property.moderate`.
- `moderator`, `platform_admin` and `super_admin` role names do not grant moderation navigation by themselves. Super Admin access to this module follows its effective `property.moderate` permission; no role is promoted to another role.
- Post-authentication and session-restoration navigation uses the same permission-based route selection. Existing MFA challenge/enrollment flow was not changed.
- Existing moderation providers, APIs, queue/detail pages and decision actions are reused. The backend remains authoritative for every moderation operation.

### Phase 3 files

- `Mobile/lib/app/router/app_router.dart`
- `Mobile/lib/core/widgets/dashboard_shell.dart`
- `Mobile/lib/features/authentication/domain/central_management_access.dart`
- `Mobile/lib/features/authentication/presentation/state/auth_navigation.dart`
- `Mobile/lib/features/moderation/presentation/pages/moderator_queue_page.dart`
- `Mobile/lib/features/messaging/presentation/pages/messaging_inbox_page.dart`
- `Mobile/lib/features/property_management/presentation/pages/landlord_dashboard_page.dart`
- `Mobile/test/features/authentication/role_routing_test.dart`
- `Mobile/test/features/dashboard/dashboard_shell_test.dart`
- `Mobile/test/features/moderation/moderation_test.dart`
- `Mobile/test/features/moderation/bulk_moderation_test.dart`
- `Mobile/test/support/test_auth_notifier.dart`
- `docs/reports/GET_KEJA_PHASE1_MODERATOR_ADMIN_CONSOLIDATION_REPORT.md`

### Phase 3 verification

| Command | Result |
|---|---|
| `cd Mobile && flutter test test/features/authentication/role_routing_test.dart test/features/dashboard/dashboard_shell_test.dart test/features/moderation/moderation_test.dart test/features/moderation/bulk_moderation_test.dart` | Passed, 55/55 tests |
| `cd Mobile && flutter analyze lib/features/authentication/domain/central_management_access.dart lib/features/authentication/presentation/state/auth_navigation.dart lib/core/widgets/dashboard_shell.dart lib/features/moderation/presentation/pages/moderator_queue_page.dart lib/features/messaging/presentation/pages/messaging_inbox_page.dart lib/features/property_management/presentation/pages/landlord_dashboard_page.dart lib/app/router/app_router.dart test/features/dashboard/dashboard_shell_test.dart test/features/authentication/role_routing_test.dart test/features/moderation/moderation_test.dart test/features/moderation/bulk_moderation_test.dart test/support/test_auth_notifier.dart` | Exit 1; 45 info-level diagnostics in the selected files (deprecation/style lints), no analyzer errors or warnings |
| `git diff --check` | Passed |

Regression coverage includes role-name non-grants for moderator and legacy `platform_admin`, permission-filtered navigation, nested moderation deep-link access checks, unknown management route denial, post-session-restoration navigation, moderation queue rendering, approval/rejection behavior and bulk actions. Existing moderation action behavior remained covered by the focused suite.

### Remaining work and limitations

- Only listing moderation is currently implemented as a Mobile Central Management module. Other Admin modules are not exposed by this phase; no unsupported mobile workflows or role-based module grants were added.
- Backend authorization and MFA enforcement remain authoritative. Client route checks are defense-in-depth and are not a substitute for backend checks.
- The targeted Flutter analyzer command is not clean because it reports 44 info-level diagnostics, including existing Material import deprecations and style lints in the selected files. No unrelated cleanup was performed.
- Reports and appeals remain outside this phase.

The pre-existing dirty worktree was preserved. No files were staged, committed, reset, cleaned, stashed, reverted or discarded.

## Final targeted closure verification

### Effective permission assignment

- Migration `169_listing_moderation.sql` seeds `property.moderate` and grants it to the `moderator` role.
- Migration `210_canonical_super_admin.sql` establishes `super_admin` as the sole full-admin role. It does not need a separate `role_permissions` row for every permission: the canonical authorization resolver adds the complete permission catalog for a global `super_admin`.
- Verified against a fresh disposable PostgreSQL database: the `property.moderate` permission is present in the catalog; there is no direct `super_admin`/`property.moderate` role grant; the resolver returns it in the canonical global Super Admin's effective permissions. A separate MFA-authenticated request to the existing moderation queue returned HTTP 200.
- Legacy `platform_admin` does not receive effective access by role name alone. Explicit module permissions can still authorize only their matching module.

### Role and route fixture results

- Web fixtures cover Super Admin with the intended effective permission set, moderator with moderation-only permission, `platform_admin` without explicit permissions, staff with an individual finance permission, and staff with no management permissions.
- Web direct/nested Admin route tests verify moderation-only access, denial for users, roles, finance and other unauthorized modules, per-permission invoice access, session-expiry redirect, and nested listing history access.
- Flutter fixtures cover Super Admin/moderator effective permissions, legacy `platform_admin` without permissions, individual-module staff, and no-permission staff. GoRouter tests exercise an actual legacy listing deep link to its canonical route and deny an unauthorized direct Central Management deep link. A restored authenticated moderation session routes to Central Management.
- Next.js redirects and the redirect-only Moderator compatibility layout preserve the existing `/moderator/**` bookmarks. Flutter's three previously registered `/moderator` route forms (`/moderator`, `/moderator/dashboard`, `/moderator/listings/:listingId`) are guarded compatibility redirects. Neither client renders a second Moderator workspace.
- Reports and appeals are not implemented and are outside this closure scope.

### Final closure commands and outcomes

| Command | Outcome |
|---|---|
| `cd Client && npm test -- 'src/components/admin-workspace.test.tsx' 'src/app/(portal)/moderator/layout.test.tsx' 'src/app/(portal)/moderator/moderator-workflow.test.tsx'` | Passed: 46 tests across 3 files |
| `cd Client && npx tsc --noEmit` | Passed |
| `cd Client && npm run lint -- 'src/components/admin-workspace.tsx' 'src/components/admin-workspace.test.tsx' 'src/app/(portal)/moderator/layout.tsx' 'src/app/(portal)/moderator/layout.test.tsx'` | Passed |
| `cd Client && npm run build` | Passed; Admin moderation and compatibility routes built |
| `cd Mobile && flutter test test/features/authentication/role_routing_test.dart test/features/dashboard/dashboard_shell_test.dart test/features/moderation/moderation_test.dart test/features/moderation/bulk_moderation_test.dart` | Passed: 58 tests |
| Same targeted `flutter analyze` command listed above | Exit 1 due 45 info-level diagnostics only; no errors or warnings. `flutter analyze --no-fatal-infos` passed with those informational diagnostics. |
| `cd server && TEST_DATABASE_URL=... TEST_DATABASE_ISOLATED=true TEST_REDIS_URL=... TEST_REDIS_ISOLATED=true npx vitest run src/modules/auth/authorization.service.platform-admin.test.ts src/modules/auth/task-1c-mfa-http-authorization.integration.test.ts` | Passed: 11 tests, using disposable PostgreSQL/Redis; includes actual Super Admin effective permission and MFA-authenticated moderation queue check |
| `cd server && ... npx vitest run src/modules/landlord/task-16-11-moderation.test.ts` | Initially 13/18 passed. After correcting the shared fixture to satisfy current publication requirements, the complete suite passed: 18/18. |
| Fresh disposable database migration command (`MIGRATION_TARGET_KIND=disposable-test`, explicit confirmation) | Passed: 214 migrations applied |
| `git diff --check` | Passed |

### Changed files for this closure check

- `Client/src/components/admin-workspace.test.tsx`
- `Client/src/app/(portal)/moderator/layout.test.tsx`
- `Mobile/test/features/authentication/role_routing_test.dart`
- `Mobile/test/support/test_auth_notifier.dart`
- `server/src/modules/auth/authorization.service.platform-admin.test.ts`
- `server/src/modules/auth/task-1c-mfa-http-authorization.integration.test.ts`
- This report

No backend authorization or MFA implementation was changed. Existing API permission middleware and MFA session enforcement were exercised by the disposable integration tests. The Web production build succeeded. Flutter analyzer informational diagnostics remain; the moderation workflow suite's fixture failures were subsequently resolved as documented below.

### Final decision

The targeted Central Management permission, direct-route, nested/deep-link, legacy-redirect, session-restoration and backend authorization/MFA checks passed. The moderation workflow integration suite is now 18/18 after the test-fixture correction below. Flutter analyzer informational diagnostics remain, so the broader report's overall release-closure caveat is unchanged.

Closure verification used disposable PostgreSQL on `127.0.0.1:55433` and Redis on `127.0.0.1:56389`. The repository HEAD remained `ae828a56698f8d5bd168220d3e9de0a650d036b8` on `main`; existing dirty and untracked work was preserved. No staging, commit, push, reset, clean, stash, revert or discard was performed.

## Moderation workflow fixture reconciliation — 2026-12-04

The five failures in `server/src/modules/landlord/task-16-11-moderation.test.ts` shared one fixture cause: `createListing` inserted `images: []`, while publication validation requires at least two valid property photographs. This caused the detail test's `publication.ok` assertion and approval/concurrency tests to stop at HTTP 422 instead of reaching their intended successful or stale-decision outcomes. The validator and moderation expectations were correct.

The shared test helper now supplies the two valid image URLs already used by the publication workflow tests. No production code, publication rules, moderation assertions, authorization behavior or database migrations were changed.

### Verification on fresh disposable infrastructure

- Created a fresh disposable PostgreSQL database at `127.0.0.1:55433/getkeja_moderation_test` and isolated Redis at `127.0.0.1:56389/0`.
- Applied all 214 existing migrations to that disposable PostgreSQL database; no migration files were added or modified.
- Moderation suite command: `cd server && TEST_DATABASE_URL=<disposable PostgreSQL URL> TEST_DATABASE_ISOLATED=true TEST_REDIS_URL=<disposable Redis URL> TEST_REDIS_ISOLATED=true npx vitest run src/modules/landlord/task-16-11-moderation.test.ts` — **passed, 18/18 tests**.
- Authorization/MFA command: `cd server && TEST_DATABASE_URL=<disposable PostgreSQL URL> TEST_DATABASE_ISOLATED=true TEST_REDIS_URL=<disposable Redis URL> TEST_REDIS_ISOLATED=true npx vitest run src/modules/auth/authorization.service.platform-admin.test.ts src/modules/auth/task-1c-mfa-http-authorization.integration.test.ts` — **passed, 11/11 tests across 2 files**.
- `git diff --check` — passed.

Files changed for this reconciliation:

- `server/src/modules/landlord/task-16-11-moderation.test.ts` — fixture-only correction.
- `docs/reports/GET_KEJA_PHASE1_MODERATOR_ADMIN_CONSOLIDATION_REPORT.md` — results and root-cause update.

Both disposable services were started only for these test runs. No shared or production database/Redis was used.
