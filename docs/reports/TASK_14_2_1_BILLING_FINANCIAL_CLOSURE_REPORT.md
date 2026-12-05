# Task 14.2.1 — RMS Billing & Financial Integrity Closure — Report

Status: **PASS**. No commits made. No real-money transactions initiated.

## 1. Did each reported Task 14.1 defect actually exist?
- **Zero-invoice bug — did NOT reproduce.** `billing.test.ts` seeds
  `tenancy_participants` and passes 5/5; the engine creates the expected
  invoices, ledger rows, billing_runs and outbox events. No silent-empty run was
  observed for a normal eligible schedule.
- **Tenant participant "403" — did NOT reproduce as a query bug.** Tenant invoice
  access is scoped by `findTenantByUserId → tenancy_id` (not participants), so
  isolation is correct. However a *real* related gap existed: onboarding did not
  seed a participant (see §3).
- **Flutter billing screens incomplete — partially true.** Screens existed and
  were routed, but the dashboard had a layout crash and the Task 14.2 finance
  page was not linked from billing (see §4).

## 2. Billing worker zero-invoice / silent-success — root cause & fix
Root cause (latent): `generateDueInvoices` ran all schedules in one loop with no
per-schedule isolation. A single failing schedule threw and aborted the whole
batch; failures were never recorded in `billing_runs` (only `succeeded` was
written), so a run could not distinguish "processed empty" from "failed", and one
poison schedule blocked all billing.
Fix (`billing.repository.ts`):
- Per-schedule `try/catch`; on failure record a `failed` `billing_runs` row in a
  separate transaction, increment `GenerationResult.failed`, collect
  `{scheduleId, error}` (name only, no secrets), and continue.
- `recordBillingRun` now increments `attempt_count` on conflict.
- Worker logs the `failed` count and failing schedule ids.
- Idempotency and DB constraints unchanged (unique `uq_invoices_schedule_period`,
  `FOR UPDATE` schedule lock, `ON CONFLICT DO NOTHING`).
Regression: `billing.test.ts` "isolates a failing schedule … retries without
duplicating" — forces A to fail, asserts B still bills, A recorded `failed`, then
a clean retry bills A exactly once and a third run adds nothing.

## 3. Tenant participant lifecycle & authorization
Root cause: `initiateOnboarding` created the tenancy + tenant but **not** a
`tenancy_participants` row. `billing.repository.tenantBelongsToTenancy` and
tenancy access checks require an active participant, so schedule creation /
authorization failed until a manual seed (what the tests had been doing).
Fix (`rental-onboarding.service.ts`): within the onboarding transaction, insert
exactly one `primary_tenant` participant (`is_primary TRUE`, `status active`,
`added_by actor`) plus a `tenancy_participant_history` row, guarded by NOT EXISTS
and serialised by the unit `FOR UPDATE` lock — transactional and retry-safe.
Evidence: `rental-application.test.ts` idempotency test now asserts exactly one
active primary participant with the seeker's user id after onboarding and after
retry. Tenant invoice isolation remains via `tenancy_id` (own-invoice only),
covered by `billing.test.ts` and `finance.test.ts` IDOR tests.

## 4. Flutter billing screens & routes verified
Landlord: dashboard `/landlord/billing`, schedules `/landlord/billing/schedules`,
create `/landlord/billing/schedules/new`, detail
`/landlord/billing/schedules/:scheduleId` (rent terms, invoice preview, invoices,
activate/suspend/cancel), invoices `/landlord/billing/invoices`, finance
`/landlord/billing/finance`, invoice ledger
`/landlord/billing/invoices/:invoiceId`.
Tenant: invoices `/tenant/payments/invoices`, detail
`/tenant/payments/invoices/:invoiceId`, payments/statement/receipts/deposits.
Fixes: dashboard `SecondaryButton` was full-width inside the `AppPageFrame`
actions `Row` (infinite-width crash) → `isFullWidth:false`; finance pages used a
nested-scrollable `AppListSkeleton` → bounded `LinearProgressIndicator`; added a
**Finance** tile so the 14.2 finance overview is reachable from billing.
Tests: `billing_navigation_test.dart` drives the real dashboard → finance →
invoice ledger detail with fake providers (2 widget tests).

## 5. Billing worker idempotency & zero-invoice regression
Covered by the new isolation/retry test plus the existing idempotent monthly
generation test (second run creates nothing). DB unique index + `FOR UPDATE`
prevent duplicates; `billing_runs` records succeeded/failed per (schedule,period).

## 6. Financial ledger & double-entry verification
`finance.test.ts` (11 tests): balanced journals per currency
(`SUM(debit)=SUM(credit)` grouped by entry), no posting for pending/failed/
unverified, partial + full allocation, overpayment→unapplied, currency mismatch
rejection, void-invoice rejection, reversal restoring balances, reallocation after
reversal, reconcile (stored vs derived), append-only (reversal adds entries).

## 7. Duplicate event & concurrent allocation
- Duplicate verified-payment / provider reference: `payment-c2b-security.test.ts`
  (duplicate C2B reference → no double credit; concurrent duplicate callbacks;
  already-reversed payment not re-completed) + `finance.test.ts` direct double
  `postVerifiedPayment` (single allocation, amount_paid once).
- Concurrent same-payment allocation: `finance.test.ts` `Promise.allSettled` →
  exactly one `created`, one allocation row, amount_paid correct.

## 8. Allocation reversal & reallocation
`finance.test.ts`: reversal requires reason (schema `min(1)`), records
`allocation_reversals.reversed_by = actor`, restores invoice balance/status, and
reallocation succeeds with a new idempotency key; journal remains balanced and
append-only.

## 9. Backend & Flutter test counts
- Backend (billing, finance, payments, rental-applications): **133 passed**.
- Finance: 11; Billing: 6; Flutter: **255 passed** (incl. 2 new nav tests).

## 10. Analyzer & TypeScript
- `tsc --noEmit`: clean (exit 0).
- `flutter analyze`: no errors/warnings in changed files (repo-wide pre-existing
  infos only).

## 11. Migration & OpenAPI
- `migrate status`: all applied through `create_financial_ledger`; no pending.
- `openapi.yaml`: parses; 341 paths, 11 finance; no duplicate routes introduced.

## 12. Remaining limitations
- The worker fault-injection seam (`failScheduleIds`) is test-only (mirrors the
  existing `now` seam) and never set in production.
- Proration uses a per-diem month basis (documented pre-existing convention).
- Full end-to-end mobile payment provider callbacks are exercised via the
  payments security suite, not a live sandbox.
- Task 14.3 (arrears) not started.

## 13. Compliance
No real-money transactions were initiated (all tests use DB-seeded sandbox
records). No commits were made. Existing uncommitted work and unrelated changes
were preserved; changes are additive (no migrations added; no tests removed).