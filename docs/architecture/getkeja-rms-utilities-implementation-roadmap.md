# GetKeja RMS — Utilities Management Implementation Roadmap

**Task:** 14.7.0 (roadmap deliverable)
**Status:** Proposed — awaiting approval before Task 14.7.1
**Date:** 2026-11-27
**Companion:** `getkeja-rms-utilities-audit.md` (evidence), `docs/reports/TASK_14_7_0_UTILITIES_ARCHITECTURE_AUDIT_REPORT.md`.

This roadmap divides Utilities Management into independently verifiable phases. Each phase lists deliverables, the files/tables it touches, and **testable acceptance criteria**. Nothing here is implemented yet.

## Design invariants (apply to every phase)
- Reuse existing finance: `invoices`/`invoice_items('utility_charge')`, `property_expenses`/`expense_payments`, `payment_transactions`/`payment_allocations`, `journal_entries/lines` via `postJournal`, arrears, reconciliation, `financial_statements`.
- One ledger, one invoice system. No duplicate financial/notification infrastructure.
- Additive migrations only (`NNN_snake_case.sql`, checksum-tracked); never mutate historical records.
- Money `DECIMAL(12,2)`; meter readings/consumption `DECIMAL(12,3)`; `currency CHAR(3)`; `TIMESTAMPTZ` events / `DATE` business dates.
- Resource-scoped authz (`canAccessProperty/Unit/Tenancy/PropertyDocument`); role never grants cross-landlord access.
- All new pg-boss jobs idempotent (`idempotency_key`), safe under retry/concurrency, Africa/Nairobi dates.
- Flutter follows statements/expenses thin pattern; l10n keys added to both ARBs + `flutter gen-l10n`.

---

## Phase 1 — Domain foundation & property utility configuration — ✅ IMPLEMENTED (Task 14.7.1)
> Implemented: migration `143_create_utility_service_config.sql` (`utility_types`,
> `utility_service_config`), `/api/v1/rms/utilities` module, Flutter
> `lib/features/utilities`, tests (backend 12, Flutter 7). See
> `docs/reports/TASK_14_7_1_UTILITY_DOMAIN_FOUNDATION_REPORT.md`.
**Deliverables**
- Migration: `utility_service_config` (per property/unit: arrangement enum `included_in_rent|separately_charged|tenant_direct|fixed_monthly|metered`, vacant-unit responsibility, enabled utilities set), `utility_meter_groups` (shared-meter grouping).
- Enums/types; Zod schemas; repository + service + controller + routes `/api/v1/rms/utilities/config`.
- Authorization wiring (landlord/finance_admin/manager/caretaker read; landlord/finance_admin write).
- Flutter: property utility configuration screen (extends property detail).

**Acceptance criteria**
- Config CRUD works per property and per unit; invalid arrangement rejected.
- Cross-property access denied (403) for non-authorized users; revoked assignment removes access.
- Shared-meter group can be created and linked to ≥2 units.
- Additive migration applies cleanly; `migrate status` clean.

---

## Phase 2 — Providers, tariffs & meter management — ✅ IMPLEMENTED (Task 14.7.2)
> Implemented: migration `144_create_utility_providers_tariffs_meters.sql`
> (`utility_providers`, `utility_provider_accounts`, `utility_tariffs`,
> `utility_tariff_rates`, `utility_meter_groups`, `utility_meter_group_units`,
> `utility_meters`), `/api/v1/rms/utilities` registry endpoints, Flutter
> providers/accounts/tariffs/meters/groups + unit override, tests (backend 9, Flutter 5).
> See `docs/reports/TASK_14_7_2_PROVIDERS_TARIFFS_METERS_REPORT.md`.
**Deliverables**
- Migrations: `utility_providers`, `utility_provider_accounts` (sensitive; restricted), `utility_tariffs` (+`utility_tariff_rates` with effective dates, rate kind fixed/per-unit/tiered), `utility_meters` (number, type water/electricity/gas/etc., unit/property, group, install/activation, replacement-of, status).
- Services/routes: providers CRUD, accounts (masked), tariffs CRUD, meters register/replace.
- Flutter: provider/tariff admin screens; meter registration (landlord) with unit `has_separate_meter`/`meter_number` reconciliation.

**Acceptance criteria**
- Provider account references readable only by landlord/finance_admin; masked in API responses; never returned to tenants.
- Tariff with effective dates preserves history (no in-place price mutation; new rate row).
- Meter register/replace preserves chain (`replaced_by`/`replaces`), no orphan readings.
- Meter type/precision validated (kWh vs m³).

---

## Phase 3 — Meter readings & consumption calculation — ✅ IMPLEMENTED (Task 14.7.3)
> Implemented: migration `145_create_meter_readings_consumption.sql`
> (`meter_readings`, `meter_reading_corrections`, `meter_consumption_periods`,
> `meter_reading_anomalies` + `utility_meters.rollover_enabled/max_register_value`),
> readings/consumption/anomaly endpoints under `/api/v1/rms/utilities`, decimal-safe
> consumption engine (rollover + replacement continuity), Flutter readings page,
> tests (backend 7, Flutter 3). See
> `docs/reports/TASK_14_7_3_METER_READINGS_CONSUMPTION_REPORT.md`.
**Deliverables**
- Migrations: `meter_readings` (meter_id, reading_date, previous/current, source `manual|estimated|smart|import`, photo_document_id, recorded_by, notes), `meter_reading_corrections` (audit).
- Consumption service: current−previous with rollover & replacement handling; validation (impossible decrease, missing/estimated flags); correction creates audit row (no history mutation).
- Routes: record reading, correct reading, list readings/consumption.
- Flutter: caretaker/landlord reading entry (with photo via `property_documents`), reading history, estimated badge.

**Acceptance criteria**
- Consumption computed correctly incl. rollover (e.g. 99999→00001) and meter replacement (first reading of new meter seeds baseline).
- Impossible negative consumption rejected or flagged `estimated`.
- Corrections are audited and reproducible; original reading preserved.
- Missing reading produces `estimated`/missing status, never fabricated actual.

---

## Phase 4 — Provider bills & shared-meter allocation
**Deliverables**
- Migrations: `utility_bills` (+`utility_bill_lines`), `utility_allocations` (bill_id, meter_group_id, unit/tenant, rule `equal|occupancy|sub_meter|custom`, share, amount, period, invoice_item_id link).
- Bill import/manual entry (header + lines; taxes only as on actual bill); link bill→`property_expenses` (1:1) for cost recognition.
- Allocation engine: equal across occupied units, occupancy-weighted, unit sub-meter consumption, configurable; vacant-unit responsibility; partial-tenancy proration via tenancy start/end.
- Routes: bills CRUD, `POST /bills/:id/allocate` (dry-run + commit).

**Acceptance criteria**
- Allocation is explainable/traceable: sum of allocations + unallocated = bill total (per currency); each allocation links bill, rule, unit, period.
- Equal/occupancy/sub-meter produce correct splits; vacant handling per config; partial tenancy prorated.
- Dry-run (`preview`) matches commit; idempotent re-run does not double-allocate.

---

## Phase 5 — Tenant utility billing & invoice integration
**Deliverables**
- Seed `ledger_accounts`: `UTILITY_INCOME`, `UTILITY_RECEIVABLE` (additive migration).
- Charge generation service: reading/bill/fixed → `invoices` + `invoice_items('utility_charge')` per unit/tenant; `preview` dry-run; idempotent (unique per source+period).
- **Allocation-engine fix**: derive receivable account from invoice charge composition (utility→`UTILITY_RECEIVABLE`, else `RENTAL_RECEIVABLE`), backward-compatible.
- Ledger posting on issue: `UTILITY_RECEIVABLE` debit / `UTILITY_INCOME` credit.
- Routes: `POST /charges/generate` (+preview), `GET /charges`.
- Flutter: landlord charge review/approve/generate; tenant charge list/detail.

**Acceptance criteria**
- Generated utility invoice carries `utility_charge` line(s) with memo linking source reading/bill + rule + period.
- Re-running generation for same source+period is idempotent (no duplicate invoice).
- Rent invoices still post to `RENTAL_RECEIVABLE` (regression green).
- Utility invoice posts to `UTILITY_RECEIVABLE`/`UTILITY_INCOME`; tenant payment allocation credits `UTILITY_RECEIVABLE`.

---

## Phase 6 — Financial accounting, payments, arrears, reconciliation & statements
**Deliverables**
- Verify end-to-end postings (bill→expense/AP; charge→utility receivable/income; receipt→CASH/CUSTOMER_FUNDS; allocation→CUSTOMER_FUNDS/UTILITY_RECEIVABLE; reversals/refunds).
- Arrears: unpaid utility invoices flow into arrears engine + reminders (reuse).
- Reconciliation/receipts: utility receipts reuse existing.
- Statements: extend `computeSnapshot` with utility income/receivable sections + `ledger-utility-income` check (additive; keep 14.6.1 checks intact).
- Reports: consumption by property/unit, cost by category, cost per occupied unit, provider bill history, unallocated/vacant cost, estimated-vs-actual, unusual consumption, shared-allocation summary — distinguishing actual cost vs calculated charge vs received.

**Acceptance criteria**
- Ledger balances tie: `UTILITY_INCOME` = Σ utility invoiced; `UTILITY_RECEIVABLE` = invoiced − allocated; `CASH` movement = receipts − provider payments.
- Unpaid utility appears in arrears; receipts/reconciliation work unchanged.
- Statements include utility sections and remain `balanced` for consistent data; existing statement tests still pass.
- Reports never present estimated as actual (explicit flags).

---

## Phase 7 — Landlord / caretaker / tenant Flutter workflows
**Deliverables**
- New `lib/features/utilities` (datasources `/api/v1/rms/utilities`, hand-written models, `FutureProvider.family` providers, `ConsumerWidget` pages).
- Routes `/landlord/utilities*` (dashboard, config, meters, readings, bills, allocation, charges, reports) and `/tenant/utilities*` (charges, consumption, pay, receipts, dispute) with standard auth `redirect`.
- Reuse design widgets; add simple bar charts (or `fl_chart`) for consumption; estimated badges.
- l10n keys (en+sw) + `flutter gen-l10n`; widget tests mirroring `expenses_workflow_test.dart`/`statements_navigation_test.dart`.

**Acceptance criteria**
- Landlord can configure→register meter→record reading→upload bill→allocate→generate charge→view reports.
- Caretaker can record authorized readings + photo, report unusual consumption, see pending readings.
- Tenant sees own charges/consumption, charge breakdown (shared calc), payment status/receipts, can raise dispute.
- `flutter analyze` clean (no errors); new tests pass; en/sw keys present.

---

## Phase 8 — Notifications, reports, security hardening & final regression
**Deliverables**
- Templates + outbox + pg-boss workers: reading reminders, missing-reading alert, new bill, charge generated, upcoming/overdue utility payment, abnormal/high consumption, move-in/out reading. Idempotent.
- Security review: account-reference masking, document signed-URL authz, audit trails for reading/billing changes, revoked-membership behavior.
- Full regression: RMS group + Flutter + scoped typecheck; docs finalized.

**Acceptance criteria**
- Each notification fires once under retry/concurrency (idempotency verified); preferences honored.
- Unauthorized access to bills/account refs/meters denied; audit rows written for corrections.
- Full RMS test suite + Flutter tests green; scoped statements/finance `tsc` clean; no duplicate financial records.

---

## Dependency graph
P1 → P2 → P3 → P4 → P5 → P6; P7 depends on P5/P6 APIs; P8 depends on all. P5 is the critical integration point (ledger accounts + allocation routing) and must land with regression proof for rent billing.

## Risks & mitigations
- Allocation routing change → default branch preserves rent behavior; cover with regression tests.
- Statements change → additive only; keep 14.6.1 checks.
- Precision (readings vs money) → separate column types.
- Sensitive data → masking + authz tests.
- Idempotency → unique keys + `ON CONFLICT`/advisory locks as in billing/statements.

## Out of scope
Implementation (this is roadmap only), duplicate systems, external payments/real money, invented tariffs/statutory tax, modifying historical records, Task 14.7.1.