# GetKeja RMS — Recurring Rent Billing & Invoice Generation (Task 14.1)

Architecture and behaviour of the recurring billing subsystem. Audit-only
Task 14.0 established the gaps; this task implements the billing foundation
(recurring invoices) on top of the existing tenancy, property/unit, invoice and
payment models. It does **not** implement allocation, arrears, expenses,
utilities or statements (later tasks).

## Data model (additive migrations 131–132)
- **`rental_billing_schedules`** — one schedule per active tenancy (partial
  unique index `uq_billing_schedules_active_tenancy`). Holds property/unit/
  tenancy/tenant, `rent_amount DECIMAL(12,2)`, `currency CHAR(3)`,
  `billing_frequency` (`monthly|quarterly|annual`), `billing_day` (1–28),
  `first_billing_date`, `next_billing_date`, `due_day_of_month`,
  `grace_period_days`, `status` (`pending|active|suspended|cancelled`),
  `effective_date`, suspension/cancellation metadata, `created_by`,
  `approved_by/at`.
- **`rent_term_versions`** — immutable rent history. A rent change inserts a new
  version (never overwrites); `superseded_at` marks the previous one. A billing
  run selects the latest version with `effective_date <= period_start`.
- **`billing_runs`** — one row per `(schedule, period)` outcome
  (`succeeded|failed`) for observability and safe retries.
- **`invoices` (reused, 078)** — added `billing_schedule_id`, `source`
  (`manual|recurring`), `issued_at`, `description`. Existing
  `invoice_items`/`rent_ledger_entries` reused. **DB-level idempotency** via
  partial unique index `uq_invoices_schedule_period (billing_schedule_id,
  billing_period_start) WHERE billing_schedule_id IS NOT NULL`.
- **notification_templates (132)** — en/sw templates for `invoice.issued`,
  `invoice.overdue`, `invoice.voided`.

All money is `DECIMAL(12,2)` + explicit currency. No float/double money columns.

## Billing schedule lifecycle
`pending → active → suspended → active … → cancelled`. Create validates an
**active** tenancy, unit∈property, tenant∈tenancy (tenants/participants), and
caller owner/manager access. Activate/suspend/resume/cancel are idempotent-ish
(guards on current status). Cancellation/suspension stop future generation
because the engine only processes `status='active'` schedules. A tenancy that is
no longer active causes the schedule to be auto-suspended by the worker.

## Invoice lifecycle
`draft → issued → partially_paid → paid`, plus `overdue` (derived) and `void`.
Recurring invoices are created directly as `issued`. **Paid/partially_paid are
never set by billing** — they are derived from verified payment allocation
(Task 14.2). `overdue` is set by the worker when `due_date < today` and
`amount_outstanding > 0`. `void` requires an authorized actor + reason and is
excluded from active arrears/payable.

## Calculation rules (decimal-safe, no float totals)
Implemented in `billing.calculations.ts` using **integer cents (bigint)** parsed
from decimal strings; JS floating point is never used for totals/proration.
- **Proration**: actual-days / actual-days-in-month (per-diem within the
  calendar month of the period start), clamped to the tenancy `[start,end]`.
  First/last partial periods are prorated by occupied days and never overlap;
  no charge is raised outside the tenancy. Rounding is half-up.
- **Due date**: `due_day_of_month` within the period-start month if set, else
  the `billing_day`; `grace_period_days` extends it. Overdue is based on this
  due date and the outstanding balance.
- **Periods**: monthly (primary), quarterly, annual via month-add with day
  clamping (e.g. Jan 31 → Feb 28/29).
- **Invoice number**: `INV-YYYYMM-<schedule8>` (deterministic, unique per
  schedule+period).

## Idempotency & concurrency
The partial unique index is the source of truth: the engine inserts with `ON
CONFLICT DO NOTHING RETURNING id`; a conflict means the invoice already exists
(retry/concurrent) and is skipped. The schedule row is locked `FOR UPDATE` so
concurrent workers cannot double-advance `next_billing_date`. Notifications use
stable idempotency keys (`invoice.issued:<invoiceId>`) so retries never duplicate.

## Background worker
`billing.worker.ts` — pg-boss cron every 15 min (Africa/Nairobi date logic),
wired in `main.ts` (`startRecurringBillingWorker`/`stop…`). Each tick:
1. `generateDueInvoices()` — for each active schedule, enumerate due periods
   within the tenancy/lookback window, prorate using the applicable rent term,
   insert invoice + rent line item + ledger charge + billing_run + outbox event,
   advance `next_billing_date`.
2. `markOverdueInvoices()` — flip past-due issued invoices to `overdue`.
Bounded batches, missed-run safe, structured logs, no sensitive data logged.

## API (`/api/v1/rms/billing`, requireAuth + resource-scoped authz)
- Schedules: `POST /schedules`, `GET /schedules`, `GET /schedules/:id`,
  `PATCH /schedules/:id` (change rent), `POST /schedules/:id/{activate|suspend|
  resume|cancel}`, `GET /schedules/:id/preview`, `GET /schedules/:id/rent-terms`.
- Invoices: `GET /invoices`, `GET /invoices/:id` (with line items),
  `POST /invoices/:id/void`.
All list/detail responses are filtered to properties the caller can access.
Zod-validated; pagination + filters (property/unit/tenant/status/source/date).
Tenant invoice viewing uses the existing `/api/v1/tenant/invoices` (fixed in
this task to the real schema).

## Payment integration boundary
Payments are **not** rebuilt. Tenant payment initiation
(`/api/v1/payments/initiate`) already references `invoiceId`, validates tenant
ownership of the invoice's tenancy, locks the invoice `FOR UPDATE`, rejects
concurrent open payments, and only marks paid after verified callback. This task
adds no new payment ledger and activates no real money. `payment_allocations`
remains intentionally unused (allocation engine = Task 14.2).

## Authorization
Owner or assigned property_manager/letting_agent may manage billing
(`assertCanManageProperty`); caretakers/unit-access cannot. Tenants see only
their own tenancy invoices (participant/property access). Cross-property and
cross-tenant IDOR covered by tests. Issued invoices are immutable except void
(authorized + reason); rent changes retain history.

## Notifications
Outbox events (`invoice.issued` critical, `invoice.overdue`, `invoice.voided`,
`billing.schedule_changed`, `rent.terms_changed`) with en/sw templates, deep
links (`/tenant/invoices/:id`), dedupe via idempotency keys, preference-aware
delivery by the existing notification worker.

## Flutter
Landlord: billing dashboard, schedules list, create schedule (form), schedule
detail (rent terms, next-invoice preview, invoices, activate/suspend/resume/
cancel), invoices list — real API-backed, Riverpod + GoRouter + shared Dio,
en/sw, loading/empty/error states, confirmations. Tenant: existing invoices/
invoice-detail screens now backed by the fixed endpoints (no duplicate UI).
Entry added to the landlord dashboard.

## Remaining limitations
Allocation/ledger completion, arrears, expenses, utilities, periodic
inspections, statements, and PM/caretaker billing dashboards are out of scope
(later tasks). `payment_allocations` not yet used. Proration uses a per-diem
month basis (documented); alternative conventions are a future option.
## Operational hardening (Task 14.2.1)
- Worker failure isolation: `generateDueInvoices` processes each active schedule
  in its own transaction. A failing schedule is recorded as a `failed`
  `billing_runs` row (with `attempt_count` incremented), counted in
  `GenerationResult.failed`, and the batch continues; the worker logs the
  failing schedule ids. A single poison schedule can no longer abort the whole
  run or be silently counted as success; it is retried (idempotently) next tick.
- Tenant participant seeding: `initiateOnboarding` now creates exactly one active
  `primary_tenant` `tenancy_participants` row (plus a history row) inside the
  onboarding transaction, guarded by NOT EXISTS. This makes the approved tenant
  authorized on the tenancy immediately (billing schedule creation, tenancy
  access, notices) and retry-safe. Previously the participant was not seeded,
  which blocked schedule creation until a manual seed.
