# Task 14.1 — Recurring Rent Billing & Invoice Generation Report

## 1. Repository baseline
HEAD `b550497`; working tree preserved (no commits, no destructive git). Prior
Tasks 13.x/14.0 uncommitted work intact. Migrations applied to the dev/test DB
(130 applied, 0 pending, no drift).

## 2. Existing functionality reused
- Invoices/invoice_items/rent_ledger_entries (078) — reused, not duplicated.
- Tenancies (044), tenancy_participants (045), rental_applications (048),
  properties (039), units (042), tenants (070).
- Payments module (central Paybill/Till + Pesapal + M-Pesa Daraja), transactional
  outbox + notification templates/worker, pg-boss worker conventions
  (garbage-recurring analog), authz (`canAccessProperty/Tenancy`,
  owner/manager checks), `/api/v1/tenant` invoice/payment endpoints, Flutter
  payments feature + design system + l10n.

## 3. New files & migrations
Migrations:
- `131_create_recurring_billing.sql` — enums, `rental_billing_schedules`,
  `rent_term_versions`, `billing_runs`, additive invoice columns + partial unique
  index (DB idempotency).
- `132_seed_billing_notification_templates.sql` — en/sw invoice templates.
Backend (`server/src/modules/rms/billing/`):
- `billing.calculations.ts` (decimal-safe cents/proration/dates),
  `billing.schema.ts` (Zod), `billing.repository.ts` (data + engine),
  `billing.service.ts` (lifecycle + authz + outbox), `billing.controller.ts`,
  `billing.routes.ts`, `billing.worker.ts`,
  `billing.calculations.test.ts`, `billing.test.ts`.
Wiring: `app.ts` (`/api/v1/rms/billing`), `main.ts` (worker start/stop).
Fixed: `tenant.controller.ts` invoice/payment queries (real schema).
Flutter (`Mobile/lib/features/billing/`): models, remote datasource, providers,
pages (dashboard, schedules, create, detail, invoices); router + landlord
dashboard entry; l10n keys (en/sw); `test/features/billing/billing_models_test.dart`.

## 4. Database changes
Additive only. New tables/columns/indexes as above; no existing financial rows
modified or deleted. Money `DECIMAL(12,2)` + `currency`. Idempotent migrations.

## 5. Backend modules & routes
`/api/v1/rms/billing`: schedules CRUD + activate/suspend/resume/cancel + preview
+ rent-terms; invoices list/detail/void. requireAuth + resource-scoped authz;
Zod validation; pagination/filters. Tenant invoices via `/api/v1/tenant/invoices`.

## 6. Flutter pages & routes
`/landlord/billing`, `/landlord/billing/schedules`, `/schedules/new`,
`/schedules/:id`, `/landlord/billing/invoices`. Dashboard entry added. Tenant
invoice screens reused (now functional).

## 7. Billing & calculation rules
Monthly (primary)/quarterly/annual; integer-cents math (no float totals);
actual-days proration clamped to tenancy; due date from due/billing day + grace;
deterministic invoice numbers; rent-term versioning effective-dated.

## 8. Payment integration
Invoice-referenced intent via existing `/payments/initiate`; no new ledger; no
real money; `payment_allocations` intentionally untouched (Task 14.2).

## 9. Notifications
Outbox events (issued/overdue/voided/schedule/rent) with en/sw templates, deep
links, idempotency-key dedupe.

## 10. Authorization
Owner/manager-only billing management; caretakers excluded; tenant own-invoice
isolation; issued invoices immutable except authorized void; rent history kept.

## 11. Test counts & results
- Backend billing: **22 passed** (17 calc unit + 5 integration: idempotent
  generation, proration, rent versioning, void + cross-property 403, tenant
  isolation).
- Regression: tenant + payments **77 passed**; billing **22 passed**.
- Flutter: billing models **4 passed**; `flutter analyze` — no errors (only
  pre-existing info/warnings in unrelated files).
- `tsc --noEmit` clean.

## 12. OpenAPI & migration status
OpenAPI valid: 330 paths (11 billing), YAML parses. Migrations: 130 applied, 0
pending, no drift.

## 13. Remaining limitations
Allocation/ledger completion, arrears, expenses, utilities, periodic
inspections, statements, PM/caretaker billing dashboards = later tasks.
`payment_allocations` unused. Proration uses per-diem month basis.

## 14. Uncommitted work & commits
No unrelated uncommitted work destroyed; no commits made (none requested).

Do not treat the full RMS as complete — this task delivers recurring billing
only.