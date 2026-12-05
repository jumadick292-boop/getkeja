# Phase 7B.3 — Garbage Collection Provider Workflow Implementation

**Mode:** Targeted implementation  
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`  
**Branch / HEAD:** `main` / `ae828a56698f8d5bd168220d3e9de0a650d036b8`

## 1. Preflight

- Repository root: `/home/jamal/Desktop/collab/get-keja-repo`
- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Before staged paths: 6
- Before unstaged paths: 332
- Before untracked paths: 960
- Existing work was preserved; no reset, clean, stash, revert, stage, unstage, commit or push was performed.
- Final staged paths: 6
- Final unstaged paths: 341
- Final untracked paths: 960

## 2. Existing functionality inspected

The existing implementation already contained:

- Garbage provider profiles and marketplace offerings
- Accepted-quotation to one-time Garbage job creation
- Recurring agreement proposals, customer acceptance and idempotent occurrence generation
- Garbage lifecycle and status transition validation
- Customer/provider job lists and detail pages
- Scheduling fields and history
- Checklist, missed, failed, cancellation and completion APIs
- Customer completion confirmation and exception reporting
- Organization and provider authorization
- Customer/provider contextual messaging

Relevant source:

- `server/src/modules/garbage/garbage.routes.ts`
- `server/src/modules/garbage/garbage.controller.ts`
- `server/src/modules/garbage/garbage.service.ts`
- `server/src/modules/garbage/garbage.repository.ts`
- `server/src/modules/garbage/garbage.schemas.ts`
- `server/src/modules/garbage/garbage.lifecycle.ts`
- `server/src/modules/garbage/garbage.test.ts`
- `server/src/db/migrations/115_garbage_operations.sql`
- `Mobile/lib/features/garbage/data/datasources/garbage_ops_remote_datasource.dart`
- `Mobile/lib/features/garbage/data/repositories/garbage_ops_repository_impl.dart`
- `Mobile/lib/features/garbage/presentation/state/garbage_ops_state.dart`
- `Mobile/lib/features/garbage/presentation/pages/garbage_jobs_page.dart`
- `Mobile/lib/features/garbage/presentation/pages/garbage_job_detail_page.dart`
- `Mobile/lib/features/garbage/presentation/pages/provider_garbage_jobs_page.dart`
- `Mobile/lib/features/garbage/presentation/pages/provider_garbage_job_detail_page.dart`

## 3. Actual gaps identified

The following genuine implementation gaps were corrected:

1. Provider routes inconsistently accepted organization context only through query parameters while the rest of the platform also uses `x-organization-id`.
2. A saved collection location supplied by one customer could be attached to another customer's job.
3. Provider cancellation relied on generic cancellation logic and did not consistently enforce `provider.garbage.update_progress`.
4. Repeated recurring-agreement proposals could create duplicate proposed/active agreements for the same source.
5. The provider detail UI exposed only normal progress and completion; reschedule, missed, failed and cancellation controls were absent.
6. The customer detail UI lacked visible completion rejection and exception details.
7. The Flutter datasource/repository/state stack omitted several already-supported provider and customer operations.

## 4. Implementation summary

### Backend

- Unified organization context resolution for all Garbage provider routes:
  - Reads `x-organization-id`
  - Falls back to the existing `organizationId` query parameter
- Hardened saved-location ownership:
  - A `locationId` must belong to the customer from the accepted service request.
  - The canonical saved location address is used instead of the client-address value.
- Hardened provider cancellation:
  - Requires provider context
  - Enforces `provider.garbage.update_progress`
- Added duplicate recurring-agreement prevention:
  - Rejects a new proposal while a proposed or active agreement exists for the same provider/customer and quotation or service request.
- Preserved the existing lifecycle engine, recurring-occurrence generator and accepted quotation contracts.

No migration was required.

### Flutter

- Added datasource methods for:
  - Customer exception reporting
  - Customer completion rejection metadata
  - Provider missed
  - Provider failed
  - Provider cancellation
  - Provider rescheduling
  - Provider checklist updates
- Added repository and Riverpod notifier methods for those operations.
- Added provider detail controls for:
  - Reschedule collection
  - Mark missed
  - Fail collection
  - Cancel collection
- Added customer detail controls for:
  - Confirm completion
  - Reject completion with a completion exception
- Preserved existing provider/customer job lists and routing.

No duplicate Garbage lifecycle or marketplace architecture was introduced.

## 5. Security and authorization evidence

- Customer job access remains scoped to `customerUserId`.
- Cross-customer and cross-provider detail access are covered by isolated tests.
- Saved collection locations are now ownership-checked against the accepted request customer.
- Provider operations resolve the approved provider profile and organization context.
- Provider cancellation now requires update-progress permission.
- Organization owner/admin and provider permission behavior remains in the existing provider authorization helpers.
- Lifecycle transitions remain enforced exclusively in the backend lifecycle matrix.
- Duplicate one-time jobs remain protected by the unique request and occurrence indexes.
- Duplicate recurring agreements are prevented at the service boundary for active/proposed sources.

## 6. Tests

### Backend

Disposable PostgreSQL and Redis:

- PostgreSQL: `127.0.0.1:55432`
- Database: `phase6c4`
- Redis: `127.0.0.1:6389`
- Redis database: `/0`
- Compose project: `phase7b3-garbage-test`

Migration command:

```bash
cd server
DATABASE_URL='postgres://getkeja_test:phase6c4_isolated@127.0.0.1:55432/phase6c4'
TEST_DATABASE_URL='postgres://getkeja_test:phase6c4_isolated@127.0.0.1:55432/phase6c4'
TEST_DATABASE_ISOLATED=true
MIGRATION_TARGET_KIND=disposable-test
MIGRATION_TARGET_CONFIRM='127.0.0.1:55432/phase6c4'
npm run migrate -- up
```

Migration result:

- 179 migrations applied.

Focused test command:

```bash
cd server
TEST_DATABASE_URL='postgres://getkeja_test:phase6c4_isolated@127.0.0.1:55432/phase6c4'
TEST_DATABASE_ISOLATED=true
TEST_REDIS_URL='redis://127.0.0.1:6389/0'
TEST_REDIS_ISOLATED=true
npm test -- src/modules/garbage/garbage.test.ts
```

Result:

- 1 test file passed
- 7 tests passed
- 0 failed

Coverage includes:

- Duplicate one-time job prevention
- Full customer confirmation lifecycle
- Idempotent recurring occurrence generation
- Cross-customer access
- Cross-provider access
- Location privacy
- Invalid lifecycle transitions
- Cross-customer saved-location rejection
- Duplicate recurring-agreement rejection

### Flutter

Command:

```bash
cd Mobile
flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 \
  test/features/garbage/garbage_ops_test.dart
```

Result:

- 4 tests passed
- 0 failed

Coverage includes:

- Customer jobs list
- Provider jobs list
- Customer completion reject/confirm controls
- Provider reschedule/missed/cancel controls

### Changed-file analysis

Changed Garbage source and test files were analyzed.

Result:

- 9 info findings
- 0 errors
- 0 warnings
- The analyzer exits non-zero because of info-level findings.
- Findings are existing/deprecated material import and null-aware style patterns.

### Backend typecheck

Command:

```bash
cd server
NODE_OPTIONS=--max-old-space-size=4096 npm run typecheck
```

Result:

- No remaining error in the touched Garbage module.
- The full backend typecheck still fails on existing Redis, auth, landlord, RMS and tenant errors outside this phase.
- It is not claimed as a clean full-project typecheck.

### Diff check

```bash
git diff --check
```

Result: passed.

## 7. Validation cleanup

- Disposable PostgreSQL and Redis containers and volume were removed.
- The `phase7b3-garbage-test` Compose network was removed.
- No migration or database-backed test was run against shared/developer services.

## 8. Remaining limitations and dependencies

No concrete in-scope blocker requires another implementation phase.

Existing product boundaries remain:

- No payment, payout or settlement contract was added.
- No staff-directory discovery contract was added.
- The existing job-level staff assignment contract remains source of truth.
- Evidence document references remain based on existing private-document infrastructure.
- Complaint/dispute resolution remains shared-platform infrastructure and was not rebuilt for Garbage.

Provider organization context in Flutter should use the existing organization-context/header pattern when the active organization is known.

## 9. Final completion assessment

**Garbage Collection workflow implementation is complete within the established product contracts.**

Implemented gaps are covered by focused Flutter and isolated backend tests. Existing working behavior remains intact, with no change to Cleaning, Laundry or Moving workflows.
