# Phase 7B.2A — Cleaning Operational Completion and Lifecycle Integration

**Mode:** Targeted implementation with source verification  
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`  
**Branch / HEAD:** `main` / `ae828a56698f8d5bd168220d3e9de0a650d036b8`

## 1. Preflight

- Repository root: `/home/jamal/Desktop/collab/get-keja-repo`
- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Staged paths before implementation: 6
- Unstaged paths before implementation: 327
- Untracked paths before implementation: 958
- Existing preflight snapshots were preserved under `/tmp/phase-7b2a-before-*`.
- No reset, clean, stash, revert, stage, unstage, commit or push was performed.

Final worktree:

- Staged paths: 6
- Unstaged paths: 332
- Untracked paths: 959
- The final worktree snapshot is stored in `/tmp/phase-7b2a-after-*`.

## 2. Existing shared infrastructure discovered

Phase 7B.2 established the Cleaning foundation, including:

- Cleaning provider identity and catalogue
- Shared marketplace quotations and accepted-quotation job creation
- Cleaning job status lifecycle
- Assessments, checklists, areas, materials and amendments
- Provider/customer job detail views
- Scheduling activities
- Organization provider permissions
- Shared complaints infrastructure

The reusable private evidence infrastructure is:

- `server/src/modules/profile/private-document-storage.service.ts`
- `server/src/modules/profile/verification-document-upload.validation.ts`
- `server/src/modules/profile/verification-document-upload.middleware.ts`

The reusable dispute infrastructure is the shared complaints module:

- `server/src/modules/complaints/complaints.routes.ts`
- `server/src/modules/complaints/complaints.service.ts`
- `server/src/shared/operationalResources.ts`

Cleaning resources are registered as an operational complaint domain. Complaints do not mutate the Cleaning job or trigger financial flows.

No established staff-member directory API was found beyond organization membership and job assignment records. The implementation therefore did not invent a staff directory.

No Cleaning-specific payment resource or settlement contract exists. The existing payment module operates for tenancy/deposit/rental financial workflows and does not expose a Cleaning job payment state machine.

## 3. Implemented operational workflows

### 3.1 Private evidence upload

Added the provider multipart route:

- `POST /api/v1/cleaning-operations/provider/jobs/:jobId/evidence`
- Authentication required.
- `kind` is validated as `before`, `after`, `evidence`, or `other`.
- File validation reuses PDF/JPEG/PNG/WebP and 10 MB limits.
- The file is checked with content-type detection rather than extension alone.
- Provider profile and Cleaning evidence permission are checked first.
- Evidence is prohibited after terminal job states.
- A SHA-256 duplicate is not uploaded twice for the same job and kind.
- Files are stored under `cleaning/jobs/<jobId>/evidence/<documentId>` in the configured private S3 bucket with AES256 server-side encryption.
- Database metadata is recorded transactionally.
- Storage is deleted if database persistence fails.

Secure retrieval routes:

- `GET /api/v1/cleaning-operations/jobs/:jobId/attachments/:attachmentId/download-url`
- Customer access is limited to the customer owner.
- Provider access is limited to authorized provider staff/profile context.
- Retrieval creates a five-minute signed URL.
- Storage keys and private URLs are not exposed in job detail projections.

Principal backend files:

- `server/src/modules/cleaning-operations/cleaning-operations.routes.ts`
- `server/src/modules/cleaning-operations/cleaning-operations.controller.ts`
- `server/src/modules/cleaning-operations/cleaning-operations.service.ts`
- `server/src/modules/cleaning-operations/cleaning-operations.repository.ts`
- `server/src/modules/cleaning-operations/cleaning-operations.schemas.ts`
- `server/src/db/migrations/181_cleaning_evidence_metadata.sql`

The migration adds private evidence metadata and a duplicate SHA-256/kind/job uniqueness index.

### 3.2 Staff assignment

Existing assignment and revocation contracts are retained and hardened:

- `POST /api/v1/cleaning-operations/provider/jobs/:jobId/staff`
- `DELETE /api/v1/cleaning-operations/provider/jobs/:jobId/staff/:staffUserId`

Authorization:

- Requires `provider.cleaning.assign_staff`.
- Organization staff must be active organization members.
- Staff accounts must be active and not suspended/deactivated.
- Revoked assignments remove active staff access.
- Organization access remains separate from ordinary active membership.

The provider detail UI now:

- Displays active staff assignments.
- Supports revocation of an existing assigned staff member.
- Does not add a fabricated staff directory or raw-ID assignment flow.

There is no established platform directory contract for discovering eligible staff, so staff discovery/assignment by arbitrary new staff remains dependent on a later approved staff-directory feature.

### 3.3 Material proposals and approvals

Customer material decisions use the existing route:

- `POST /api/v1/cleaning-operations/jobs/:jobId/materials/:materialId/decide`

The provider decision route is explicitly denied for all provider callers; only the customer may approve or reject materials.

Lifecycle integrity:

- Proposals require a pending status.
- Repeated identical pending material proposals are rejected.
- Approval/rejection is a single pending-only transaction.
- Approved proposed cost is added once to `cleaning_jobs.agreed_price`.
- Repeated approval or rejection returns `409 Conflict`.
- Material decision and job history are written in one transaction.

The customer UI now displays pending material proposals with approve/reject controls.
The provider UI continues to display material proposal status and approved cost.

### 3.4 Scope amendments

The existing customer amendment route is retained and hardened:

- `POST /api/v1/cleaning-operations/jobs/:jobId/amendments/:amendmentId/decide`

Behavior:

- Only pending amendments can be decided.
- Repeated proposals with the same reason and additional cost are rejected.
- Approved amendments add additional cost once to the job total.
- Approved amendments merge `revisedScope` into the job scope.
- Approval/rejection and history are transactionally committed.
- Repeated decisions return `409 Conflict`.

The customer and provider UI display the existing amendment state and customer decision controls.

### 3.5 Completion and disputes

Existing completion behavior is retained:

- Provider `POST /provider/jobs/:jobId/completion`
- Provider must have update-progress permission.
- Completion can only follow the lifecycle transition to `completed_pending_confirmation`.
- The job must not be marked completed by provider submission.
- Customer `POST /jobs/:jobId/confirm-completion` accepts or rejects.
- Customer acceptance sets `completed`.
- Customer rejection sets the job to `exception` and records disputed confirmation details.
- Shared complaints remain available for `domain: cleaning` and are scoped to the same job/customer/provider ownership.

The customer UI now exposes both confirm and reject completion actions.

No provider completion action changes a payment status or financially settles the job.

## 4. Mobile integration

Added or updated:

- `Mobile/lib/features/cleaning_operations/data/datasources/cleaning_operations_remote_datasource.dart`
- `Mobile/lib/features/cleaning_operations/presentation/pages/provider_cleaning_jobs_page.dart`
- `Mobile/lib/features/cleaning_operations/presentation/pages/customer_cleaning_job_detail_page.dart`

Mobile behavior:

- Provider evidence upload uses the file picker and private evidence upload route.
- Provider attachment links request a short-lived signed URL.
- Customer attachment links request a short-lived signed URL.
- Customer material proposals support approve/reject.
- Customer completion supports confirm/reject.
- Active staff assignments support revocation.
- Loading, error, retry and busy states continue to use existing Riverpod and design components.

No hardcoded provider data or placeholder actions were added.

## 5. Security and authorization evidence

Evidence:

- Provider profile, organization context and evidence permission are enforced before upload.
- Job ownership prevents cross-provider upload.
- Customer/provider download checks are performed before signed URL generation.
- Private storage keys are never returned as public URLs.
- Duplicate evidence is rejected/deduplicated at upload and database uniqueness boundaries.
- Terminal jobs reject evidence upload.

Staff:

- Organization assignment requires an active organization member.
- Provider assignment permission is enforced.
- Active staff access is additionally membership-checked for organization jobs.
- Revocation disables active staff access.
- Suspended/deactivated users cannot receive assignments.

Materials and amendments:

- Customer ownership is required for decisions.
- Providers cannot decide material proposals.
- Pending-only database updates prevent repeated decisions.
- Approved costs are applied once under a transaction.

Completion:

- Customer ownership is required for confirmation.
- Lifecycle validation rejects invalid provider/customer transitions.
- Provider completion does not settle payment.

## 6. Database changes

Migration:

- `server/src/db/migrations/181_cleaning_evidence_metadata.sql`

The migration adds:

- `storage_key`
- `original_file_name`
- `mime_type`
- `byte_size`
- `sha256`
- Duplicate evidence uniqueness on `(job_id, sha256, kind)`
- Default document ID generation

The migration was applied only to the disposable database.

## 7. Test and validation results

### Disposable infrastructure

PostgreSQL and Redis were started under compose project `phase7b2a-cleaning-test`:

- PostgreSQL: `127.0.0.1:55432`
- Database: `phase6c4`
- Redis: `127.0.0.1:6389`
- Redis database: `/0`

Both resources were removed after testing with `docker compose down -v`.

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

- 179 migrations applied
- Included `181_cleaning_evidence_metadata`

### Backend integration

Command:

```bash
cd server
TEST_DATABASE_URL='postgres://getkeja_test:phase6c4_isolated@127.0.0.1:55432/phase6c4'
TEST_DATABASE_ISOLATED=true
TEST_REDIS_URL='redis://127.0.0.1:6389/0'
TEST_REDIS_ISOLATED=true
npm test -- src/modules/cleaning-operations/cleaning-operations.test.ts
```

Result:

- 1 test file passed
- 11 tests passed
- 0 failed

Coverage includes:

- Cross-provider and cross-customer access
- Organization owner/member boundaries
- Staff assignment and revocation
- Amendment approval and repeated decision rejection
- Material approval, approved total update and repeated decision rejection
- Saved-location ownership
- Scheduling and lifecycle validation

Direct private S3 evidence upload was not executed against a real disposable object-store service. The private storage implementation has existing unit coverage.

### Flutter focused tests

Command:

```bash
cd Mobile
flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 \
  test/features/cleaning_operations/cleaning_operations_test.dart \
  test/features/cleaning_operations/cleaning_marketplace_flow_test.dart \
  test/features/provider/provider_dashboard_cleaning_test.dart \
  test/features/provider/provider_onboarding_test.dart
```

Result:

- 17 tests passed
- 0 failed

### Changed-file Flutter analysis

Result:

- 39 info-level findings
- 0 errors
- 0 warnings
- Analyzer exited non-zero because of configured info findings.

Findings are existing lint/deprecation/style patterns plus small changed-file style findings. No compile error remains.

### Backend typecheck

Command:

```bash
cd server
NODE_OPTIONS=--max-old-space-size=4096 npm run typecheck
```

Result:

- Failed with existing/out-of-scope Redis, auth, landlord, RMS and tenant errors.
- No focused Cleaning operational file error was reported.
- This cannot be claimed as a clean baseline or a proven clean typecheck.

### Diff check

```bash
git diff --check
```

Passed.

## 8. Remaining integration limitations

- Real private-S3 upload/download was not exercised; a configured private bucket and AWS credentials are required.
- No staff member discovery directory exists. Assignment UI therefore displays/revokes existing assignments but does not expose an invented staff picker.
- No Cleaning-specific payment initiation or settlement contract exists.
- Payment and settlement status are intentionally not inferred from Cleaning completion.
- Shared complaints can represent disputes, but the complaint-to-resolution UI is not fully embedded in the Cleaning detail pages.
- Provider evidence upload and signed retrieval need real-device file/browser verification.
- Cross-provider evidence access and direct download behavior need isolated integration coverage with mocked or disposable S3.

## 9. Production-readiness assessment

**Partially production-ready, not fully production-ready.**

Implemented and verified:

- Private evidence persistence contract
- Evidence and provider authorization boundaries
- Staff assignment/revoke boundaries
- Material/amendment pending-only decisions and totals
- Completion confirmation/rejection lifecycle
- Shared complaint/dispute resource mapping
- Focused backend and Flutter regression coverage

Critical remaining dependencies:

- Disposable/real private-S3 integration verification
- Device-level evidence picker/upload verification
- Staff-directory product contract
- Cleaning-specific payment contract if product requires payment
- Complaint workflow UI and real complaint integration

No Garbage, Laundry, Moving or other category workflow was modified.
