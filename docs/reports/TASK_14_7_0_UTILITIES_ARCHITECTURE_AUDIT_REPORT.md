# Task 14.7.0 — Utilities Architecture Audit Report

**Status:** ✅ COMPLETE
**Type:** Audit only (no implementation)
**Date:** 2026-11-27
**Deliverables:**
- `docs/architecture/getkeja-rms-utilities-audit.md` (detailed evidence-based audit)
- `docs/architecture/getkeja-rms-utilities-implementation-roadmap.md` (phased plan)
- This report.

---

## 1. Final verdict
**COMPLETE.** The existing architecture was inspected in source (backend, migrations, Flutter). Utilities Management is greenfield at the operational layer but has strong, reusable financial foundations. A concrete, phased, independently verifiable roadmap is defined. No code, schema, or migrations were changed; no commits made; uncommitted work preserved.

## 2. Existing utilities functionality discovered
- `units.has_separate_meter` (boolean) and `units.meter_number` (varchar) — per-unit meter metadata only (`042_create_units_table.sql:20-22`), surfaced in `auth`/`landlord` repos and Flutter `property_remote_datasource.dart`.
- Enum hooks: `charge_type` includes `'utility_charge'`; `expense_category_type` includes `'utilities'`; seeded expense categories Water/Electricity/Internet/Waste/Security/Service Charges (`078`, `139`); `document_category` includes `'utility_bill'` (`046`).
- Free-form `meter_readings JSONB` on move-in/out inspections (`080`) — not structured metering.
- No meters/readings/consumption/tariff/provider-utility tables, services, routes, or Flutter module exist. (Marketplace "internet/solar/garbage" categories and the garbage-operations module are unrelated service-provider domains.)

## 3. Missing functionality
Meter registry; structured readings + validation/audit; consumption calc (rollover/replacement/estimated); provider registry + sensitive account refs; tariff plans with effective dates; provider bill import; shared-meter allocation (equal/occupancy/sub-meter, vacant, proration); tenant utility charge generation into `invoice_items('utility_charge')`; ledger utility income/receivable accounts + allocation routing; statements/reporting sections; notifications; Flutter landlord/caretaker/tenant workflows; tests.

## 4. Reusable components
`invoices`+`invoice_items('utility_charge')`; `property_expenses`/`expense_payments`; `payment_transactions`/`payment_allocations`+allocation engine; `journal_entries/lines`+`postJournal`; arrears engine + `invoice_disputes`; reconciliation/receipts; `financial_statements`; `notification_outbox`+templates+preferences+pg-boss; `property_documents('utility_bill')`+signed URL+access log; `canAccessProperty/Unit/Tenancy/PropertyDocument`; Flutter statements/expenses thin pattern + design widgets + router + l10n workflow.

## 5. Recommended database & backend architecture
Additive tables: `utility_service_config`, `utility_meter_groups`, `utility_meters`, `meter_readings`(+corrections), `utility_providers`(+`utility_provider_accounts`, masked), `utility_tariffs`(+rates, effective-dated), `utility_bills`(+lines), `utility_allocations`; seed `ledger_accounts` `UTILITY_INCOME`,`UTILITY_RECEIVABLE`. Backend module `server/src/modules/rms/utilities/*` (schema/service/repository/controller/routes) under `/api/v1/rms/utilities`, resource-scoped, Zod-validated, idempotent workers. Money `DECIMAL(12,2)`, readings `DECIMAL(12,3)`.

## 6. Financial integration design
Provider bill → `property_expenses`/`expense_payments` (`EXPENSES`/`ACCOUNTS_PAYABLE`/`CASH`). Tenant charge → `invoices`+`invoice_items('utility_charge')` (`UTILITY_RECEIVABLE`/`UTILITY_INCOME`). Receipt → `CASH`/`CUSTOMER_FUNDS`; allocation → `CUSTOMER_FUNDS`/`UTILITY_RECEIVABLE` (**requires allocation-engine fix to derive receivable account by charge type; default `RENTAL_RECEIVABLE` for rent**). Reversals/refunds reuse existing patterns. Included-in-rent = expense only; separately-charged = expense + income; tenant-direct = no posting; shared = one expense + N traceable charges. One ledger, one invoice system; no duplicates.

## 7. Flutter workflow plan
New `lib/features/utilities` (datasources `/api/v1/rms/utilities`, hand-written models, `FutureProvider.family`, `ConsumerWidget` pages). Routes `/landlord/utilities*` and `/tenant/utilities*` with standard auth redirect. Landlord: configure→meters→readings→bills→allocate→generate→reports. Caretaker: authorized readings+photo, unusual-consumption report, pending readings. Tenant: own charges/consumption, shared-calc breakdown, payment/receipts, dispute. Add l10n (en+sw) + simple charts; tests mirror `expenses_workflow_test.dart`.

## 8. Proposed implementation phases
1. Domain foundation & property utility config.
2. Providers, tariffs & meters.
3. Readings & consumption.
4. Provider bills & shared allocation.
5. Tenant billing & invoice integration (ledger accounts + allocation routing fix — critical).
6. Financial accounting, arrears, reconciliation & statements.
7. Flutter landlord/caretaker/tenant workflows.
8. Notifications, reports, security & final regression.
(Each with deliverables + acceptance criteria in the roadmap doc.)

## 9. Security & operational risks
- Allocation routing change touches shared finance → must stay backward-compatible (regression tests for rent).
- Statements change must be additive (keep 14.6.1 checks).
- Chart-of-accounts FK requires seeding before posting.
- Reading precision vs money precision must be separate types.
- Sensitive provider account refs must be masked and never shown to tenants.
- Estimated vs actual must be visually distinct.
- All new pg-boss jobs idempotent under retry/concurrency.
- Full-repo `tsc` OOMs here (~2.5 GB free) → use scoped typechecks.

## 10. Exact files created & verification
**Created (audit-only):**
- `docs/architecture/getkeja-rms-utilities-audit.md`
- `docs/architecture/getkeja-rms-utilities-implementation-roadmap.md`
- `docs/reports/TASK_14_7_0_UTILITIES_ARCHITECTURE_AUDIT_REPORT.md`

**Verification performed:** read-only inspection of 142 migrations, RMS modules (`arrears,billing,expenses,finance,reconciliation,statements`), auth/authz, ledger, notifications/outbox, documents, and Flutter (43 features, router, datasources, l10n, tests). No source/schema/migration changes; no migrations added; no commits; uncommitted work untouched. Task 14.7.1 not started.

**Out of scope:** implementation, duplicate systems, external payments/real money, invented tariffs/statutory tax, modifying historical records.

Awaiting approval before Task 14.7.1.