# Task 14.11-R8 — Landlord End-to-End Final Acceptance

## 1. Executive verdict

**COMPLETE WITH DOCUMENTED LIMITATIONS**

The real approval/onboarding path now writes the application approval, tenancy,
tenant, participant, unit/listing changes, and initial billing schedule in one
database transaction. A test-only PostgreSQL trigger proves that a failure on
the actual billing-schedule `INSERT` returns HTTP 500 and rolls back those
earlier writes. Concurrent approval and idempotent retry behavior, the
landlord/agent/caretaker API integration suite, and the focused regressions
listed below passed.

The two unrelated regressions exposed by the prior R7 run were confirmed and
fixed: property updates now persist their fields, and proposal creation requires
the explicit `property.update` permission. A full TypeScript check could not be
completed within the available memory/time budget. Live Cloudinary uploads and
several UI-to-production-service paths were not available to verify, so this is
not a claim that every external integration or operational workflow has been
exercised end to end.

## 2. Repository architecture reviewed

- Backend: landlord routes/controllers/repository; property media service,
  validation and middleware; listings; rental-application lifecycle,
  repository and onboarding service; site visits; agent/caretaker workflows;
  tenancy participants; RMS billing, invoices, billing runs, finance and
  statement-related schemas.
- Flutter: property-management domain/repository/data-source/provider layers;
  landlord, agent, caretaker and media pages; billing providers, pages and
  data sources.
- Billing schema source: migrations `078_create_financial_tables.sql` and
  `131_create_recurring_billing.sql`.

The existing service/repository boundaries were retained. No ORM, duplicate
client/repository system, migration, or other provider-role implementation was
added.

## 3. Landlord workflow acceptance matrix

| Workflow | Result | Evidence / limitation |
|---|---|---|
| Property create/edit and multi-unit management | **PASS, with edit defect fixed** | Landlord suite: property create/update and unit CRUD. Update repository now maps property fields to their actual database columns. |
| Location coordinates | **PARTIAL** | Latitude/longitude are carried by the existing property model/data source and create/update API. No dedicated real location-selection-to-listing integration test was run. |
| Ownership and delegated property access | **PASS for covered paths** | Landlord API tests and R7 resource-scoped assignment tests cover owner, manager/agent, caretaker and unrelated access decisions. |
| Property media management | **PARTIAL** | Existing upload/validation/management and public listing media paths reviewed; R2 public media tests passed. No live Cloudinary credentials/upload test, full reorder/delete limit matrix, or orphan-record failure test was performed in this run. |
| Listings and status transitions | **PASS for covered paths** | Landlord suite covers listing creation, retrieval, update, publish/pause/resume/withdraw/archive. Integration verifies onboarding withdraws the published listing. Dedicated occupied-unit publication matrix was not separately rerun. |
| Enquiries and assignment history/follow-ups | **PASS for covered paths** | R2/R7 real HTTP tests cover assignment, follow-up, landlord oversight, authorization, effective dates, revoked access, and rollback of a failed assignment-history insert. |
| Site visits and viewing staff workflows | **PASS for covered paths** | R2 integration tests cover assigned/unassigned agent visibility, agent completion, landlord oversight, caretaker coordination restrictions and revoked assignment access. Full notification delivery was not asserted. |
| Applications and proposals | **PASS for covered paths** | Rental-application suite: 44/44 after enforcing `property.update` for proposal creation. Integration covers application transitions, proposal acceptance precondition, competing approvals and conversion. |
| Tenant conversion and RMS handover | **PASS for tested path** | Original house-seeker user is preserved; tenant and primary participant are created; unit is occupied; listing withdrawn; exactly one active billing schedule links to the tenant/tenancy. |
| Billing schedule failure/atomic rollback | **PASS** | Real HTTP approve endpoint plus unit-scoped trigger on `rental_billing_schedules`; assertions detailed in §4. |
| Concurrent onboarding and retry integrity | **PASS** | Two concurrent real approval requests produce one success and one exact conflict; one tenancy/schedule; retry returns the same tenancy without duplicates. |
| Ongoing tenancy, rent, arrears, payments, expenses, documents and maintenance | **PARTIAL** | Existing RMS/landlord modules and selected billing/finance tests were reviewed/run. This task did not exercise every integration through the newly created tenant's landlord UI. |
| Flutter integration and authorization | **PARTIAL** | Feature pages use established repository/provider layers; no page-level direct API-client call found in inspected landlord/agent/caretaker surfaces. Focused landlord/billing UI tests passed; analyzer has repository-wide issues (see §10). |

## 4. Actual billing-schedule failure-injection evidence

**Test:** `R7 — Onboarding rollback via actual workflow > billing schedule INSERT trigger failure rolls back the entire real approval transaction`

**Command:**

```sh
cd server
NODE_OPTIONS='--max-old-space-size=3072' npx vitest run \
  src/modules/landlord/landlord-r2-integration.test.ts \
  -t 'billing schedule INSERT trigger failure|R7 — Concurrent onboarding caller outcomes' \
  --no-coverage --pool=forks --maxWorkers=1
```

**Method:** The test creates a valid vacant unit, published listing, submitted
application, accepted proposal and seeker identity. It moves the application
through review/shortlist and invokes the real authenticated approval HTTP
endpoint with valid positive rent and deposit amounts. A temporary
`BEFORE INSERT` trigger on `rental_billing_schedules` raises only when
`NEW.unit_id` matches the test unit. The trigger and function are removed in a
`finally` block. Because onboarding now runs on the approval transaction's
`PoolClient`, tenancy, tenant, participant/history, unit/listing changes,
application approval/linking and schedule creation all share that transaction.

**Observed:** HTTP 500 with `INTERNAL_ERROR`; the schedule insert failure is not
silenced by the partial-index `ON CONFLICT` clause. The targeted test passed.

## 5. Database rollback assertions

After the failed HTTP request, assertions passed:

- No tenancy for the test unit.
- No tenant or tenancy participant/history for the test seeker.
- Unit remains `vacant`; its published listing remains `published`.
- Application remains `shortlisted` and has no `tenancy_id`.
- No billing schedule, invoice, billing run, or rent-term version is committed
  for the failed conversion.
- A separate control unit and its published listing remain unchanged.

## 6. Concurrent onboarding HTTP outcomes

**Test:** `R7 — Concurrent onboarding caller outcomes > two concurrent approvals produce exactly one schedule with consistent results`

Two genuinely concurrent `POST /api/v1/rental-applications/applications/:id/approve`
requests were sent with identical terms.

| Outcome | HTTP | Response assertions |
|---|---:|---|
| Winning request | 200 | `application.status = approved`; onboarding contains tenancy and tenant IDs; no billing-schedule ID is exposed in the response. |
| Serialized retry | 409 | Exact message: `Cannot 'approve' an application in status 'approved'`; no tenancy or billing-schedule ID in the error body. |

The endpoint contract is one successful approval followed by a lifecycle
conflict, not two successful approval responses. A subsequent
`POST .../:id/onboard` retry returns `alreadyOnboarded: true` and the same
tenancy ID.

Database assertions passed: exactly one active tenancy and one active schedule
for the unit/tenancy; rent is KES 45,000; tenant `user_id` is the original
seeker; one active primary-tenant participant refers to that seeker; application
is approved and linked; unit is occupied; listing is withdrawn. The schedule
references the correct property, unit, tenancy and tenant. No invoices or
billing runs exist at onboarding time.

## 7. Invoice and billing-period integrity

The inspected schema establishes:

- One active schedule per tenancy via partial unique index
  `uq_billing_schedules_active_tenancy`.
- One billing-run period per schedule/start date via
  `uq_billing_runs_schedule_period`.
- One recurring invoice per schedule/billing-period start via partial unique
  index `uq_invoices_schedule_period`.

The onboarding service creates the schedule; invoice/billing-run generation is
performed later. Therefore the correct onboarding expectation is **zero**
invoices and billing runs, not an assumed initial invoice. The concurrency test
asserts zero at onboarding and one schedule, then verifies retry does not
change those counts.

## 8. Property media and listings

Existing media upload, metadata validation, public-listing image/video response
handling and listing lifecycle paths were inspected; the integration suite's
published and non-public listing-media tests passed. Listing creation and
status-transition tests passed in the landlord suite.

**Limitations:** no real Cloudinary credentials or provider upload test were
available. Full authorized upload/retrieve/reorder/delete behavior, image/video
limit boundaries, cleanup after external upload failure and the occupied-unit
publish rejection matrix were not all independently exercised in this task.

## 9. Agent/caretaker delegation and Flutter

Backend agent/caretaker suite passed 5/5. Landlord integration coverage passed
for assigned/unassigned viewing access, agent completion, caretaker
coordination boundaries, revoked assignment enforcement, enquiry follow-ups,
and manager oversight. R7 effective-date tests cover expired, future and valid
property-manager/letting-agent assignments.

Inspected Flutter landlord, agent, caretaker, media and billing pages obtain
data through established repositories/providers. The inspected feature pages
do not make direct API-client calls. Loading, error and empty handling is
present in the audited dashboards/media pages; the full navigation/back and
all mutation-refresh flows were not exhaustively tested.

Flutter tests passed:

- `flutter test test/features/property_management/landlord_proposals_page_test.dart` — 2 passed.
- `flutter test test/features/billing/billing_models_test.dart` — 4 passed.
- `flutter test test/features/billing/billing_navigation_test.dart` — 2 passed.

## 10. Security, regression and verification results

### Backend suites

Each command was run sequentially with one Vitest worker:

| Command target | Result |
|---|---:|
| `src/modules/landlord/landlord-r2-integration.test.ts` | 52 passed |
| `src/modules/landlord/landlord.test.ts` | 90 passed |
| `src/modules/rental-applications/rental-application.test.ts` | 44 passed |
| `src/modules/agent/agent-caretaker.test.ts` | 5 passed |
| `src/modules/rms/billing/billing.test.ts` | 6 passed |
| `src/modules/listings/listings.repository.test.ts` | 2 passed |
| `src/modules/listings/listings.schema.test.ts` | 6 passed |
| `src/modules/auth/tenancy.test.ts` | 10 passed |
| `src/modules/rms/billing/billing.calculations.test.ts` | 17 passed |
| `src/modules/rms/finance/finance.test.ts` | 11 passed |

**Totals across these distinct files:** 243 passed, 0 failed. Targeted
re-runs of rollback, concurrency, and the two formerly failing regressions
also passed and are not added again to this total.

### TypeScript

`npx tsc --noEmit` did not complete successfully in this environment. A default
heap run exhausted memory; a larger-heap run was killed while other processes
were active; the final sequential larger-heap attempt exceeded three minutes
without producing diagnostics and was stopped to avoid further memory pressure.
Consequently, a clean full-project TypeScript check is **unverified**. The R7
report records five pre-existing TS2339 errors in RMS statement tests; this
run did not complete far enough to re-confirm their current status.

### Flutter analyzer

`cd Mobile && flutter analyze` completed with exit code 1 and reported 927
repository-wide analyzer issues. The captured report contained info/warning
diagnostics and no `error` diagnostics. This is not a clean analyzer result;
no full Flutter test suite was run.

### Authorization regressions corrected

- Landlord property PATCH previously returned a stale title because the
  repository's field map contained enquiry columns instead of property
  columns. It now maps property fields correctly; the previously failing
  property-update test and full landlord suite pass.
- Proposal creation previously checked property visibility but not the
  explicit `property.update` permission. It now uses the same restricted
  permission gate as proposal read/update/action paths; the caretaker denial
  regression and full rental-application suite pass.

## 11. Exact test command form

Backend suite commands above were run from `server/` using:

```sh
NODE_OPTIONS='--max-old-space-size=4096' npx vitest run <test-file> \
  --no-coverage --pool=forks --maxWorkers=1
```

The rollback/concurrency combined focused run used a 3072 MB heap and the
`-t` filter shown in §4. The Flutter tests were run one at a time from `Mobile/`.

## 12. Existing baseline failures

- The property-update failure and caretaker-proposal authorization failure
  reported in R7 were reproduced, fixed, and their full suites now pass.
- R7 documented five unrelated RMS statement-test TS2339 diagnostics; the
  current typecheck could not complete, so they remain a documented prior
  baseline rather than verified current failures.
- Flutter analyzer reports 927 existing repository-wide issues; no analyzer
  error diagnostics were present in its captured output, but exit status was 1.

## 13. Files changed for R8

- `server/src/modules/rental-applications/rental-application.service.ts` —
  keep approval and onboarding inside one transaction.
- `server/src/modules/rental-applications/rental-onboarding.service.ts` —
  expose the client-bound onboarding operation and retain the transaction
  wrapper for standalone retries.
- `server/src/modules/landlord/landlord-r2-integration.test.ts` — real
  billing-insert trigger rollback, database assertions, and strict
  concurrency/idempotency checks.
- `server/src/modules/landlord/landlord.repository.ts` — correct property
  update column mapping.
- `server/src/modules/landlord/landlord.controller.ts` — require explicit
  property-update permission to create rental proposals.
- `docs/reports/TASK_14_11_R8_LANDLORD_END_TO_END_FINAL_ACCEPTANCE.md` —
  this report.

The worktree contained other uncommitted changes before and during this task.
Those changes were preserved. No commit was created.

## 14. Remaining limitations and recommendation

- No live Cloudinary upload/cleanup verification; external media delivery
  remains an environment-dependent check.
- Full location-selection-to-listing reuse, occupied-unit publication rejection,
  every media boundary/failure case, notification delivery, and complete
  landlord UI operation across arrears/payments/expenses/documents/maintenance
  need dedicated integration evidence.
- Full backend TypeScript and Flutter analyzer cleanliness are not established.
- No Flutter files were changed for this task.

**Recommendation:** suitable to proceed to a controlled, monitored landlord
beta for the verified property, leasing, assignment, viewing, application,
tenant-conversion and billing-schedule paths, subject to operational review of
the listed gaps. Do not treat this report as evidence of live Cloudinary
readiness or complete RMS/Flutter end-to-end acceptance.
