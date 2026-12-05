# Phase 7B.7 — Home Maintenance Provider and Customer Workflow Implementation

**Mode:** Full category implementation using existing shared platform infrastructure  
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`  
**Branch / HEAD:** `main` / `ae828a56698f8d5bd168220d3e9de0a650d036b8`

## 1. Repository preflight

- Repository root: `/home/jamal/Desktop/collab/get-keja-repo`
- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Before implementation:
  - Staged paths: 6
  - Unstaged paths: 359
  - Untracked paths: 966
- Final worktree:
  - Staged paths: 6
  - Unstaged paths: 366
  - Untracked paths: 966
- Existing dirty work was preserved.
- No reset, clean, stash, revert, stage, unstage, commit or push was performed.

## 2. Starting implementation level

Home Maintenance already had a substantial implementation:

- A dedicated `home-maintenance` backend module
- Migration-backed jobs, inspections, work plans, parts, staff, amendments, exceptions and attachments
- Accepted-quotation-to-job creation with request locking and exactly-one behavior
- A validated lifecycle with stage skipping
- Internal inspection-note privacy
- Customer/provider lists and detail pages
- Scheduled shared-scheduling infrastructure
- Existing provider permissions and organization context

Before this implementation, demonstrated gaps remained in:

- Saved-location reuse in the shared customer maintenance request form
- Customer parts decisions and strict pending-only behavior
- Provider work-plan, part, amendment and failure/cancellation controls in Flutter
- Completion rejection presentation in the customer detail UI
- Pending-only amendment and part race protection

## 3. Gap matrix

| Area | Starting state | Result |
|---|---|---|
| Job engine | Implemented | Verified, preserved |
| Lifecycle | Implemented | Verified, preserved |
| Inspections | Implemented backend/UI | Verified |
| Work plans | Backend implemented, limited provider UI | Implemented and linked in provider UI |
| Parts | Backend implemented, provider/customer UI incomplete | Implemented customer decisions and provider proposal UI |
| Amendments | Backend implemented | Pending-only decisions hardened |
| Saved locations | Backend marketplace support, maintenance form absent | Added saved-location reuse and ownership validation |
| Failure/cancellation | Backend implemented | Added provider UI controls |
| Customer completion | Confirm-only UI | Added reject/problem reporting |
| Scheduling | Shared scheduling infrastructure exists | Verified, no duplicate engine |
| Evidence | Existing private-document patterns exist | Existing contract preserved |

## 4. Existing functionality reused

The implementation reused:

- `home_maintenance_jobs`
- Marketplace quotation and accepted-quotation flow
- Home Maintenance lifecycle matrix
- Provider owner/staff authorization
- Shared scheduling
- Existing messaging/outbox infrastructure
- Private evidence/document contracts
- Existing customer/provider pages and Riverpod state

No duplicate job engine or separate maintenance ERP was added.

## 5. Backend changes

### Saved locations

Accepted Home Maintenance jobs now project canonical service address data from the accepted service request.

When a saved-location ID exists on the request:

- It must belong to the requesting customer.
- The canonical saved address is used instead of a client-supplied address.

### Pending decisions

Added database pending guards:

- Home Maintenance amendments may only transition while `status = pending`.
- Parts may only transition while `approvalStatus = pending`.
- Repeated/concurrent decisions return `409 Conflict`.

### Parts authorization

Customer parts decisions now require the authenticated user to own the maintenance job.

Providers may not approve/reject their own part proposals through the customer route.

### Existing routes preserved

- Work plans: `POST /api/v1/home-maintenance/provider/jobs/:jobId/work-plans`
- Parts: `POST /api/v1/home-maintenance/provider/jobs/:jobId/parts`
- Customer part decision: `POST /api/v1/home-maintenance/jobs/:jobId/parts/:partId/decide`
- Amendments: `POST /api/v1/home-maintenance/provider/jobs/:jobId/amendments`
- Customer amendment decisions: `POST /api/v1/home-maintenance/jobs/:jobId/amendments/:amendmentId/decide`
- Completion: `POST /api/v1/home-maintenance/provider/jobs/:jobId/completion`
- Confirmation: `POST /api/v1/home-maintenance/jobs/:jobId/confirm-completion`
- Failure/cancellation: provider-specific routes

## 6. Flutter changes

### Marketplace request form

Added Home Maintenance detection for:

- `plumbing_emergency`
- `plumbing_general`
- `electrical_general`
- `electrical_wiring`
- `hvac_service`
- `appliance_repair`
- `carpentry`
- `handyman`

The form now:

- Loads saved personal/business locations
- Requires a saved location for maintenance requests
- Reuses canonical saved-location fields
- Collects property use, preferred visit date and urgency/availability notes

### Provider detail

Added controls and presentation for:

- Create work plan
- Propose part/material
- Propose scope/cost amendment
- Fail maintenance
- Cancel maintenance
- Work plan, parts and amendment history

Existing inspection and progress controls remain in place.

### Customer detail

Added:

- Pending part approval/rejection
- Existing amendment approval/rejection
- Completion reject/problem-report button
- Existing inspection and completion-confirm behavior

## 7. Security and authorization evidence

- Customer job ownership remains enforced on customer routes.
- Provider owner profiles manage their own jobs.
- Active assigned staff need explicit Home Maintenance permissions.
- Revoked staff lose access.
- Organization membership alone does not grant access.
- Customer saved locations must belong to the customer.
- Part decisions may be made only by the customer job owner.
- Amendment and part decisions are pending-only.
- Internal inspection notes remain excluded from customer projections.
- Lifecycle transitions remain backend-enforced.
- Exactly-once job creation remains request-row locked and idempotent.

## 8. Test and validation results

### Disposable infrastructure

- PostgreSQL: `127.0.0.1:55432`
- Database: `phase6c4`
- Redis: `127.0.0.1:6389`
- Redis database: `/0`
- Compose project: `phase7b7-home-test`

Migration result:

- 181 migrations applied
- Existing Home Maintenance migrations used
- No new migration was created

### Backend

Command:

```bash
cd server
TEST_DATABASE_URL='postgres://getkeja_test:phase6c4_isolated@127.0.0.1:55432/phase6c4'
TEST_DATABASE_ISOLATED=true
TEST_REDIS_URL='redis://127.0.0.1:6389/0'
TEST_REDIS_ISOLATED=true
npm test -- src/modules/home-maintenance/home-maintenance.test.ts
```

Result:

- 1 test file passed
- 8 tests passed
- 0 failed

Coverage includes:

- Exactly-one accepted-quotation job creation
- Lifecycle and stage skipping
- Customer confirmation
- Internal inspection-note privacy
- Amendments
- Staff assignment/revocation
- Cross-customer/cross-provider access
- Invalid transitions
- Foreign saved-location rejection
- Work plans
- Pending part decisions and repeated decision rejection

### Flutter

Command:

```bash
cd Mobile
flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 \
  test/features/home_maintenance/home_maintenance_test.dart \
  test/features/maintenance/maintenance_mobile_completion_test.dart
```

Result:

- 5 tests passed
- 0 failed

Coverage includes:

- Customer maintenance job list/detail
- Provider maintenance detail
- Parts and work-plan presentation
- Customer completion/rejection controls
- Existing maintenance document empty/list states

### Changed-file Flutter analysis

Analyzed 5 changed Home Maintenance source/test files:

- 50 info findings
- 0 errors
- 0 warnings
- Analyzer exited non-zero due to info-level findings.

### Backend typecheck

Command:

```bash
cd server
NODE_OPTIONS=--max-old-space-size=4096 npm run typecheck
```

Result:

- No touched Home Maintenance source error appeared.
- Full backend typecheck remains blocked by existing Redis, auth, landlord, RMS and tenant errors.
- Full-project typecheck is not claimed clean.

### Diff check

```bash
git diff --check
```

Passed.

## 9. Cleanup

- Disposable PostgreSQL and Redis containers and volume/network were removed.
- No shared/developer database-backed test was used.

## 10. Remaining dependencies

- Real private-evidence upload/device-runtime validation remains external.
- No third-party contractor certification or regulatory integration was added.
- No payment, inventory, ERP or accounting contract was added.
- Shared scheduling is used for available scheduling infrastructure.

## 11. Final completion assessment

**Phase 7B.7 — Home Maintenance Provider and Customer Workflow: COMPLETE AND CLOSED.**

The category now has:

- Working job lifecycle
- Saved-location maintenance requests
- Provider work plans, parts and amendment UI
- Customer pending-decision UI
- Completion confirm/reject behavior
- Pending-only security
- Focused backend and Flutter coverage
- Existing provider and customer navigation

No Finishing or other category was started.
