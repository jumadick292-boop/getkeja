# Task 14.4 — Arrears & Debt Management — Report

## 1. Final verdict: **COMPLETE**
Arrears are derived from authoritative invoices (no duplicate balance store),
ageing is currency-separated and computed in integer cents with Africa/Nairobi
dates, and promises/disputes/reminders are auditable workflow records that never
change balances. Backend and Flutter are implemented and tested.

## 2. Scope delivered
- Overdue derivation from invoices, ageing buckets (not_yet_due/1_30/31_60/61_90/90_plus).
- Property/tenancy/tenant summaries and an ageing report (currency-separated).
- Promise-to-pay (create/accept/cancel) with fulfilment derived from allocations.
- Invoice disputes (submit/list/get/review) with reviewer gating and action log.
- Idempotent reminder generation (7/14/30/60/90-day milestones) + outbox event.
- Arrears activity audit log.
- Flutter: manager dashboard, tenant my-arrears, invoice detail with promise/dispute actions.

## 3. Migrations and schema
- `137_create_arrears_debt_management.sql` (applied): `rent_promises`,
  `invoice_disputes`, `invoice_dispute_actions`, `arrears_reminders` (unique
  `idempotency_key`), `arrears_activity`. Additive; no balance table, no late fees.

## 4. Key design decisions
- Arrears derived from `invoices` + `payment_allocations`; no second ledger.
- Integer cents (`toCents`/`centsToNumber`); ageing in `Africa/Nairobi`.
- Promises/disputes never mutate invoice totals; corrections use existing audited
  mechanisms.
- Reminder dedupe via unique `idempotency_key`; `arrears.reminder` enqueued
  `best_effort` through the transactional outbox.
- Authz: manager (admin/landlord/manager with property access; caretakers excluded)
  vs tenant own scope; IDOR blocked (403).

## 5. Backend files
- `src/db/migrations/137_create_arrears_debt_management.sql`
- `src/modules/rms/arrears/arrears.calculations.ts`
- `src/modules/rms/arrears/arrears.repository.ts`
- `src/modules/rms/arrears/arrears.service.ts`
- `src/modules/rms/arrears/arrears.schema.ts`
- `src/modules/rms/arrears/arrears.controller.ts`
- `src/modules/rms/arrears/arrears.routes.ts` (mounted `/api/v1/rms/arrears`)
- `src/modules/rms/arrears/arrears.test.ts` (7 tests, all pass)

## 6. Flutter files
- `lib/features/arrears/data/datasources/arrears_remote_datasource.dart`
- `lib/features/arrears/data/models/arrears_models.dart`
- `lib/features/arrears/presentation/state/arrears_provider.dart`
- `lib/features/arrears/presentation/pages/arrears_dashboard_page.dart`
- `lib/features/arrears/presentation/pages/my_arrears_page.dart`
- `lib/features/arrears/presentation/pages/arrears_invoice_detail_page.dart`
- Router routes `/arrears`, `/landlord/arrears/:propertyId`, `/my-arrears`,
  `/arrears/invoices/:invoiceId`.
- `test/features/arrears/arrears_navigation_test.dart` (2 tests, all pass)

## 7. Verification
- `npx tsc --noEmit` — clean.
- `npx vitest run src/modules/rms` — 6 files / 64 tests pass (incl. arrears 7).
- `npx vitest run src/modules/payments src/modules/auth src/modules/rms/billing` —
  17 files / 232 tests pass (shared-change regression).
- `flutter analyze` — no errors (info-level lints only, consistent with baseline).
- `flutter test` — 259 tests pass (257 baseline + 2 arrears).
- `npm run migrate status` — migration 137 applied.
- OpenAPI parses; 371 paths (15 arrears added).

## 8. Limitations / out of scope
- Automatic late fees, waivers, and legal notices are intentionally excluded.
- No provider settlement reconciliation (see Task 14.3 limitations).
- Full `vitest run` (entire repo) exceeds the 15-minute command window; affected
  modules were run explicitly and pass.