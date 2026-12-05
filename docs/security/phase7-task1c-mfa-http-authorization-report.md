# Phase 7 Task 1C — MFA-backed HTTP authorization report

## Outcome

**PARTIAL.** Critical selected finance, administrative, moderation, organization,
and alias routes passed real HTTP authorization tests using MFA-verified
sessions. The full route inventory and all financial route groups have not been
exhaustively tested, so the endpoint audit cannot be marked complete.

## Fixture and isolation

The HTTP suites use
[`mfa-authenticated-account.ts`](../../server/src/test-fixtures/mfa-authenticated-account.ts).
It registers distinct accounts through the application, verifies contact,
enrolls TOTP, performs password login, completes the server MFA challenge, and
checks persisted `mfa_verified_at` before exposing its token. No test bypass or
mock token was used for route authorization evidence.

Tests and migration verification used disposable PostgreSQL `phase7_task1c`
(port 55436) and Redis DB 0 (port 56383) in containers named
`get-keja-task1c-postgres` and `get-keja-task1c-redis`. The test harness requires
explicit `TEST_DATABASE_URL` and `TEST_REDIS_URL`; it clears only the selected
Redis database with `FLUSHDB`, never `FLUSHALL`. Developer Redis and databases
were not selected.

## Routes and evidence

- Finance: `GET /api/v1/rms/finance/unapplied`, `POST /api/v1/rms/finance/allocate-auto`, `POST /api/v1/rms/finance/allocate`, global ledger and ledger lines.
- Billing and finance reads: `GET /api/v1/rms/billing/invoices/:invoiceId`, `GET /api/v1/rms/finance/invoices/:invoiceId/summary`, and `GET /api/v1/rms/finance/transactions/:paymentId`.
- Account status and administration: `PATCH /api/v1/auth/admin/users/:userId/status`; role and permission reads/creation/assignment/removal; `GET /api/v1/auth/admin/audit`.
- Moderation: landlord listing moderation queue/actions and complaint admin queue/actions.
- Organization scope: organization invitation and membership role lifecycle, including cross-organization denial and global-admin denial for scoped grants.
- Aliases: `/api/v1/auth/mfa/status` and `/api/auth/mfa/status`; `/api/v1/profile/profile/personal` and `/api/profile/profile/personal`; alternating profile places aliases and auth login aliases for shared rate limits.

Positive and negative controls were exercised per actor class. Finance actors
included property owner, active manager, expired manager, tenant, unrelated
user, different-property owner, financial admin, organization owner, and
suspended account. The suite verifies cross-property and cross-tenant denials,
no-scope denial, legitimate reads/allocations, and no mutation after denied
allocations. Global ledger rejects ordinary and organization-scoped principals.
The auth/profile aliases return equivalent results for a valid session and both
reject missing authentication. The shared places limiter allows validation
responses for requests 1–30 and returns 429 on request 31 across the two paths;
a controlled login IP limit likewise spans auth aliases.

Account suspension/reinstatement persists security events and makes the
previously valid target session unusable. Role/permission actions persist their
state and durable authorization audit events; the admin audit API reads those
records while ordinary users are denied. Listing moderation history and
complaint status history are checked in PostgreSQL; denied attempts do not
produce successful-action history.

## Verification

- Focused suites passed individually before final combined run: Task 1C HTTP 6/6, organization authorization 3/3, listing moderation 12/12, provider review/complaint 6/6, finance service 11/11, complaint authorization 2/2, migration-target safety 4/4.
- Combined run passed: 7 files, 44 tests, 0 failures (`--maxWorkers=1`) against the disposable PostgreSQL and Redis instances.
- Backend typecheck reports 16 diagnostics in pre-existing files: landlord integration tests (8 possible-undefined diagnostics), RMS statements tests (6 missing `status` property diagnostics), and tenant repository (2 possible-undefined diagnostics). No diagnostic points to the Task 1C implementation or test files.
- Migration runner reported 175 applied, 0 pending, no checksum drift; repeat application reported no pending migrations. Migration 174 is present in the ledger and schema. No migration source was changed in Task 1C. Migration-target safety tests are included in the combined run.

## Confirmed fixes exercised

Task 1C verification exposed and fixed the account status update's ambiguous
PostgreSQL parameter type, audit event persistence/query schema mismatches, and
organization-scoped admin permission leakage into global permission checks. The
permission cache namespace was versioned to prevent stale cached aggregate
permissions. Earlier Task 1B finance fixes are exercised by allocation,
property/tenant scope, and ledger HTTP coverage.

## Limits and unsupported capabilities

The `/api/auth` aliases for administrative routes were not independently
exercised. Reconciliation, receipts, arrears, expenses, statements, utilities,
and the full finance/billing route matrix remain unreviewed at HTTP level.
Provider approval/rejection, provider payouts, organization moderation, and
ownership transfer are not registered route capabilities in the inspected
routers and were not added. Other route families in the 1,136-row expanded
inventory remain outside this task's selected coverage.

The six previously staged account-file renames were preserved. No files were
staged or unstaged, and nothing was committed, pushed, or deployed.
