# GetKeja RMS — Arrears & Debt Management (Task 14.4)

## 1. Purpose
Provide a trustworthy, auditable arrears/debt-management capability that is
**derived** from authoritative invoices. Arrears never introduce a second balance
store: outstanding amounts, ageing and totals are computed from
`invoices.status` / `invoices.amount_outstanding` / `invoices.due_date` and the
existing `payment_allocations`. Promises and disputes are workflow records only —
they never change balances, and there are no automatic late fees.

## 2. Design principles
- **Single source of truth**: invoices + allocations are authoritative; arrears is
  a read-model/projection plus workflow tables.
- **Integer money**: all arithmetic uses integer cents via
  `billing.calculations.toCents` / `centsToNumber`; no floats.
- **Africa/Nairobi time**: `arrears.calculations.nairobiToday()` and
  `daysBetween`/`daysOverdue` use `Africa/Nairobi`; grace is already baked into
  `invoices.due_date` by `computeDueDate`.
- **Additive only**: migration `137` adds tables; no destructive changes.
- **Audited & idempotent**: every mutation writes `arrears_activity`; reminder
  generation is idempotent via a unique `idempotency_key` and enqueues a
  `best_effort` outbox event (`arrears.reminder`).

## 3. Schema (migration `137_create_arrears_debt_management.sql`)
- `rent_promises` — promise-to-pay (invoice optional), `status`
  pending/accepted/cancelled, `expected_date`, `currency`.
- `invoice_disputes` — reason category, explanation, evidence JSONB (references to
  existing documents), status submitted/under_review/awaiting_information/
  resolved/rejected/withdrawn, reviewer fields.
- `invoice_dispute_actions` — append-only action log.
- `arrears_reminders` — per-invoice milestone reminders, **unique
  `idempotency_key`** (`arrears:<invoiceId>:<milestone>`).
- `arrears_activity` — audit log of promises/disputes/reminders/reviews.
- No balance table, no late-fee tables (late fees intentionally out of scope).

## 4. Ageing
`ageingCategory(daysOverdue)` → `not_yet_due`, `1_30`, `31_60`, `61_90`,
`90_plus` (labels in `AGEING_LABELS`). Summaries are **currency-separated**: totals
and ageing buckets are keyed by `category|currency` and summed in integer cents.

## 5. Service responsibilities (`arrears.service.ts`)
- `dashboard` / `propertySummary` / `tenancySummary` / `ageingReport`: manager
  scope (admin, or landlord/manager with property access; caretakers excluded).
- `mine` / `listInvoices` / `detail`: tenant own scope via `findTenantByUserId`.
- Promises: `createPromise`, `respondPromise` (accept/cancel), `listPromises`;
  fulfilment (`unfulfilled`/`partially_fulfilled`/`fulfilled`/`missed`) is derived
  from active allocations vs promised amount — never stored as a balance change.
- Disputes: `submitDispute`, `listDisputes`, `getDispute`, `reviewDispute`
  (reviewer-gated); disputes never mutate invoice totals.
- Reminders: `generateReminders` (milestones 7/14/30/60/90 days) idempotent;
  `listReminders`; `activity`.

## 6. API surface (`/api/v1/rms/arrears`)
`GET /summary`, `/invoices`, `/invoices/:invoiceId`, `/properties/:propertyId/summary`,
`/tenancies/:tenancyId/summary`, `/mine`, `/ageing`;
`POST/GET /promises`, `POST /promises/:promiseId/respond`;
`POST/GET /disputes`, `GET /disputes/:disputeId`, `POST /disputes/:disputeId/review`;
`POST /reminders/generate`, `GET /reminders`; `GET /activity`.
All routes require auth; manager/tenant scoping and IDOR checks are enforced in the
service (403 on cross-tenant/property access).

## 7. Flutter
`lib/features/arrears` — datasource, models, Riverpod providers, and pages:
`ArrearsDashboardPage` (manager/landlord, optional propertyId),
`MyArrearsPage` (tenant own), `ArrearsInvoiceDetailPage` (promises/disputes with
create actions). Routes: `/arrears`, `/landlord/arrears/:propertyId`,
`/my-arrears`, `/arrears/invoices/:invoiceId`. Widget tests in
`test/features/arrears/arrears_navigation_test.dart`.

## 8. Testing
`server/src/modules/rms/arrears/arrears.test.ts` covers: outstanding derivation with
partial payment, currency-separated ageing, void exclusion, pending/unapplied not
deducted, reversal increasing outstanding, promise not changing balance +
fulfilment derivation, dispute lifecycle + IDOR + total-unchanged, reminder
idempotency, and caretaker/IDOR authz.

## 9. Out of scope
Automatic late fees, waivers, legal notices, and settlement reconciliation (see
Task 14.3 limitations). Corrections to posted financial data use the existing
audited ledger/reversal mechanisms, never edits.

## 10. Closure additions (Task 14.4.1)
- **Reminder worker**: `arrears-reminder.worker.ts` (pg-boss cron every 6h) runs
  `syncPromiseStatuses()` + `runReminderSweep()`; registered in `main.ts`
  (start/stop). Idempotent via unique `arrears_reminders.idempotency_key` and the
  outbox `idempotency_key`; safe under retries/concurrency.
- **Reminder coverage**: `upcoming` (≤3 days before due), `due` (0), overdue
  milestones (7/14/30/60/90), `promise` (≤3 days to expected date), `missed`
  (past expected date, unfulfilled), `resolved` (invoice settled after reminders).
- **Promise lifecycle**: `syncPromiseStatuses` persists
  accepted→partially_fulfilled/fulfilled/missed from **actual allocations**;
  balances/ledger untouched. `respondPromise` accept/cancel; `withFulfilment`
  derives display status.
- **Dispute withdrawal**: `POST /disputes/:disputeId/withdraw` (tenant owner or
  manager) sets `withdrawn` + append-only action; closed disputes reject (400).
- **Templates**: migration `138` seeds EN + SW `arrears.reminder` (in_app/email),
  `arrears.promise`, `arrears.missed`, `arrears.resolved` (in_app). Delivery honours
  `notification_preferences` (`financialInApp`, etc.) via the notification service.
- **Flutter**: l10n keys (en/sw); detail page adds promise accept/cancel, dispute
  withdraw, payment (allocation) history, and reminder history; dashboard/my-arrears
  use localized strings; loading/empty/error states covered by widget tests.