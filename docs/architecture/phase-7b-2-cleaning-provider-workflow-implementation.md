# Phase 7B.2 — Cleaning Provider Workflow Implementation

**Mode:** Targeted implementation with source verification
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`
**Branch / HEAD:** `main` / `ae828a56698f8d5bd168220d3e9de0a650d036b8`

## 1. Preflight

Before implementation:

- Repository root: `/home/jamal/Desktop/collab/get-keja-repo`
- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Staged paths: 6
- Unstaged paths: 304
- Untracked paths: 954
- Pre-existing staged, unstaged and untracked work was preserved.
- No reset, clean, stash, revert, stage, unstage, commit or push was performed.

Final worktree:

- Staged paths: 6
- Unstaged paths: 327
- Untracked paths: 957
- The staged and pre-existing worktree content was not altered as part of this phase.
- The reported unstaged/untracked growth consists of Phase 7B.2 implementation and test/report files plus generated localization output.

## 2. Phase 7A and 7B.1 findings used

The implementation used the following existing sources of truth:

- `docs/architecture/phase-7a-service-provider-portal-full-catalogue-audit.md`
- `docs/architecture/phase-7b1-service-provider-foundation-verification.md`
- `docs/architecture/phase-7b-1a-provider-marketplace-route-reconciliation.md`
- Existing provider onboarding, unified marketplace, quotation, scheduling and operations patterns.

The existing Cleaning catalogue is limited to:

- `clean_home`
- `clean_deep`
- `clean_office`

No new catalogue identity or capability was added.

## 3. Existing Cleaning implementation discovered

The provider foundation already contained shared catalogue, profile, marketplace request, quotation and scheduling infrastructure. Cleaning-specific work was missing or incomplete in operational lifecycle, provider navigation and organization permission projection.

Existing shared contracts reused include:

- Provider profile and eligibility catalogue
- Unified provider marketplace inbox
- Marketplace quotation submission and acceptance
- Provider service offerings
- Shared scheduling activities
- Saved profile locations

The existing cleaning detail model is represented by `cleaningDetailsSchema`; the implementation does not invent a second Cleaning catalogue or marketplace.

## 4. Functional gaps established before implementation

The following gaps were addressed or verified:

- Cleaning provider identity and migration support
- Individual and organization-owned Cleaning profile support
- Cleaning eligible-catalogue display
- Cleaning dashboard operation navigation
- Saved-location reuse for Cleaning requests
- Accepted-quotation-to-job handoff
- Cleaning request details and provider visibility
- Cleaning assessment, checklist, areas, materials and permitted lifecycle actions
- Cleaning scheduling through shared scheduling activities
- Organization cleaning permission projection
- Idempotent job creation from accepted quotations

The following areas remain incomplete or unverified:

- Evidence upload UI is not fully wired to the backend document workflow.
- Staff assignment UI is not wired to an established staff-directory flow.
- The customer-side material approval workflow is present only where supported by existing APIs and needs product/runtime verification.
- Full provider execution evidence capture is not established as a complete upload workflow.

## 5. Completed workflow

### Customer discovery and request

- Customer requests are submitted through the existing unified marketplace.
- Cleaning requests use the existing Cleaning category IDs and `cleaningDetailsSchema`.
- Supported request details include property type, cleaning type, approximate size, rooms, areas, condition, frequency, requested tasks, supplied materials, preferred date and access instructions.
- Customers can reuse an existing personal residential or business office saved location.
- The backend verifies saved-location ownership and projects canonical stored address and coordinates.

### Quotation and job handoff

- Providers submit quotations through the existing marketplace quotation contract.
- Customer acceptance creates or opens the Cleaning job.
- Job creation is idempotent and scoped by accepted quotation.
- Customer detail navigation links accepted Cleaning work to Cleaning job tracking.

### Provider operations

- Provider inbox/detail and unified marketplace behavior remain on the existing marketplace architecture.
- Cleaning providers can view incoming and active jobs, detail, checklist and lifecycle information.
- Permitted actions are projected per job for assessment, schedule, progress, evidence, staff assignment and proposed changes.
- Providers can use the shared scheduling contract for `domain: cleaning` with the job UUID as `resourceId`.
- Scheduling uses the Nairobi timezone contract established by the shared scheduling module.
- Provider UI includes loading, retry, empty and status presentation where implemented.

## 6. Backend changes

Principal source files:

- `server/src/db/migrations/180_add_cleaning_provider_identity.sql`
- `server/src/modules/provider/provider.types.ts`
- `server/src/modules/provider/provider.schemas.ts`
- `server/src/modules/provider/provider.service.ts`
- `server/src/modules/provider/provider.repository.ts`
- `server/src/modules/provider/provider.authorization.ts`
- `server/src/modules/provider/provider-catalogue.service.ts`
- `server/src/modules/provider/provider-catalogue.controller.ts`
- `server/src/modules/provider/provider.routes.ts`
- `server/src/modules/marketplace/marketplace.schemas.ts`
- `server/src/modules/marketplace/marketplace.service.ts`
- `server/src/modules/cleaning-operations/cleaning-operations.repository.ts`
- `server/src/modules/cleaning-operations/cleaning-operations.service.ts`
- `server/src/modules/cleaning-operations/cleaning-operations.test.ts`
- `server/src/modules/scheduling/scheduling.service.ts`

Migration `180_add_cleaning_provider_identity.sql`:

- Adds `cleaning_service_provider` to the existing `profile_category` enum without changing historical migrations.
- Adds `provider.cleaning.manage_jobs`.
- Grants that permission to the existing `service_provider` role.

The migration was applied successfully to the disposable PostgreSQL database.

Security and authorization:

- Provider operations remain scoped to authenticated provider profile ownership.
- Individual and organization-owned profiles are resolved through existing provider authorization logic.
- Organization access is permission-based; ordinary active membership alone is not treated as Cleaning job access.
- Saved locations are ownership-checked before request creation.
- Accepted quotation and job creation do not trust client-supplied provider approval or ownership state.
- Lifecycle transitions and action permissions are checked in the Cleaning operations service.

## 7. Mobile changes

Principal source files:

- `Mobile/lib/features/provider/presentation/pages/provider_onboarding_page.dart`
- `Mobile/lib/features/provider/presentation/pages/provider_dashboard_page.dart`
- `Mobile/lib/features/provider/presentation/pages/provider_services_page.dart`
- `Mobile/lib/features/provider/presentation/state/provider_state.dart`
- `Mobile/lib/features/provider/domain/entities/provider_dashboard.dart`
- `Mobile/lib/features/provider/data/datasources/provider_remote_datasource.dart`
- `Mobile/lib/features/provider/data/repositories/provider_repository_impl.dart`
- `Mobile/lib/features/marketplace/presentation/pages/marketplace_request_form_page.dart`
- `Mobile/lib/features/marketplace/presentation/pages/marketplace_request_detail_page.dart`
- `Mobile/lib/features/marketplace/presentation/pages/provider_marketplace_detail_page.dart`
- `Mobile/lib/features/cleaning_operations/data/datasources/cleaning_operations_remote_datasource.dart`
- `Mobile/lib/features/cleaning_operations/presentation/pages/provider_cleaning_jobs_page.dart`
- `Mobile/lib/features/scheduling/presentation/pages/provider_calendar_page.dart`
- `Mobile/lib/l10n/app_en.arb`
- `Mobile/lib/l10n/app_sw.arb`
- Generated localization files under `Mobile/lib/l10n/generated/`

The Flutter implementation reuses Riverpod 3, GoRouter, existing API/repository/datasource providers and the existing design system. It does not introduce another marketplace or provider portal.

## 8. Database and isolated test readiness

The Phase 7B.2 disposable environment used:

- PostgreSQL: `127.0.0.1:55433`
- Database: `getkeja_cleaning_phase7b2`
- Redis: `127.0.0.1:6390`
- Redis database: `/0`
- Compose project: `phase7b2-cleaning-test`
- Temporary override: `/tmp/docker-compose.phase7b2-cleaning-override.yml`

Migration execution applied 178 migrations, including migration 180, only to the disposable database.

The test isolation guards require:

- `TEST_DATABASE_URL`
- `TEST_DATABASE_ISOLATED=true`
- `TEST_REDIS_URL`
- `TEST_REDIS_ISOLATED=true`

The services were stopped and removed, and the temporary Compose override was deleted after validation.

## 9. Test and validation results

### Backend integration

Command:

```bash
cd server
TEST_DATABASE_URL='postgres://getkeja_test:phase6c4_isolated@127.0.0.1:55433/getkeja_cleaning_phase7b2'
TEST_DATABASE_ISOLATED=true
TEST_REDIS_URL='redis://127.0.0.1:6390/0'
TEST_REDIS_ISOLATED=true
npm test -- src/modules/cleaning-operations/cleaning-operations.test.ts
```

Result:

- 1 test file passed
- 10 tests passed

The suite previously returned 401 for all cases. The demonstrated cause was test setup not completing MFA and not obtaining a valid session. The suite now provisions a verified TOTP session for each test user and validates it through `/api/v1/auth/mfa/verify`.

### Flutter focused tests

Command:

```bash
cd Mobile
flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 \
  test/features/cleaning_operations/cleaning_marketplace_flow_test.dart \
  test/features/provider/provider_dashboard_cleaning_test.dart \
  test/features/provider/provider_onboarding_test.dart \
  test/features/provider/provider_catalogue_test.dart \
  test/features/cleaning_operations/cleaning_operations_test.dart
```

Result:

- 24 tests passed
- 0 failed

This covers Cleaning saved-location submission, accepted customer/provider handoff, dashboard Cleaning navigation, onboarding, catalogue, provider jobs and permission-gated lifecycle UI.

One earlier isolated run failed because the test process omitted `API_BASE_URL`; rerunning with the same API define used by mobile CI passed. The test setup was not weakened.

### Flutter analysis

Changed-file analysis was run across 24 provider/Cleaning source and test files.

Result:

- 94 existing lint/info findings
- No reported `error` or `warning` status is inferred as a clean result; changed-file analysis exited non-zero and remains not clean.
- Findings include deprecated material imports, `curly_braces_in_flow_control_structures`, null-aware element suggestions and unnecessary underscore patterns.

### Backend typecheck

Command:

```bash
cd server
NODE_OPTIONS=--max-old-space-size=4096 npm run typecheck
```

Result:

- Typecheck completed but failed with 34 errors outside the focused Cleaning implementation.
- The errors are in Redis/auth/landlord/RMS/tenant modules and test helpers.
- These were not compared against a pre-implementation clean baseline, so they are reported as existing/out-of-scope rather than proven regressions.

### Diff validation

```bash
git diff --check
```

Result: passed with no whitespace errors.

## 10. Security and ownership verification

Verified:

- Provider operations require authenticated sessions.
- Provider profile ownership is resolved by existing provider authorization.
- Organization Cleaning access is permission-gated.
- Active ordinary organization membership alone does not grant Cleaning job operations.
- Saved locations must belong to the requesting customer.
- Accepted quotations create jobs exactly once.
- Provider action UI is gated by backend permission projections.
- Cross-provider and invalid lifecycle cases are covered by the 10-test backend integration suite.

Not verified end-to-end:

- Real provider document/evidence upload storage flow
- Real staff-directory assignment UI
- Customer-material approval UI in a running backend/customer environment
- Production payment/dispute integration

## 11. Remaining limitations

Completed:

- Cleaning profile/onboarding foundation
- Eligible catalogue
- Cleaning marketplace request fields and saved-location reuse
- Quotation-to-job handoff
- Provider job operations and permission projection
- Cleaning scheduling/navigation
- Focused backend and Flutter tests

Partially completed:

- Evidence and staff operations exist at API/permission boundaries but lack complete reusable mobile workflows.
- Customer material decisions require further runtime/product verification.

Unverified:

- End-to-end payment/dispute behavior after service completion
- Real document upload and private media exposure behavior
- Full production runtime beyond disposable tests

## 12. Final worktree

- Branch remained `main`
- HEAD remained `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Final staged count: 6
- Final unstaged count: 327
- Final untracked count: 957
- `git diff --check`: passed
- Disposable PostgreSQL and Redis containers and volumes: removed
- Temporary Compose override: removed

**Final status:** Cleaning implementation is implemented and covered by focused isolated backend tests and passing focused Flutter tests, but it is **not claimed production-ready** because full evidence/staff workflows, full Flutter analysis cleanliness and baseline-clean backend typecheck remain incomplete.
