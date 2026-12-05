# GetKeja RMS — Implementation Roadmap (Task 14.0)

Prioritized, dependency-aware plan to complete the RMS. Mandatory capabilities
first; advanced/optional later. Each task lists scope, dependencies, DB/backend/
Flutter impact, integrations, security, acceptance, tests. No ORM/microservices;
additive migrations only; money `DECIMAL(12,2)` + currency; central payment model
preserved.

## Mandatory RMS capabilities

### Task 14.1 — Recurring rent billing & invoice generation — ✅ COMPLETE
- Delivered: `rental_billing_schedules`, versioned `rent_term_versions`,
  `billing_runs`, additive invoice columns + DB-level idempotency (migrations
  131–132); decimal-safe (integer-cents) engine with monthly/quarterly/annual
  periods, actual-days proration clamped to tenancy, due-date/grace rules,
  deterministic invoice numbers; idempotent pg-boss worker (15-min, Africa/
  Nairobi) + overdue marking; `/api/v1/rms/billing` APIs (schedules lifecycle,
  rent terms, preview, invoices, void) with resource-scoped authz; en/sw outbox
  notifications; landlord Flutter billing screens + tenant invoice fix.
- Verified: 22 backend tests, 4 Flutter tests, tsc clean, 77 tenant/payments
  regression pass, OpenAPI 330 paths, migrations 0 pending.
- See `docs/architecture/getkeja-rms-recurring-billing.md` and
  `docs/reports/TASK_14_1_RECURRING_RENT_BILLING_REPORT.md`.
- Remaining (later tasks): allocation/ledger, arrears, expenses, utilities,
  periodic inspections, statements, PM/caretaker dashboards.

### Task 14.2 — Payment allocation & ledger completion — ✅ COMPLETE
- Scope: allocate payments across invoices via `payment_allocations`; tenant
  account balance; overpayment/credit; refunds; double-entry `rent_ledger_entries`.
- Dependencies: 14.1, payments.
- DB: migration `133_create_financial_ledger` — `ledger_accounts` (seeded),
  `journal_entries`, `journal_entry_lines`, evolved `payment_allocations`
  (currency/status/reversal/idempotency), `allocation_reversals`.
- Backend: `/api/v1/rms/finance` — summary/allocations/unapplied/allocate/
  allocate-auto/reverse/transactions/ledger/ledger-lines/property-activity/
  reconcile. `finalizePayment` posts balanced double-entry journals
  (CASH→CUSTOMER_FUNDS→RENTAL_RECEIVABLE) idempotently; balances derived from
  active allocations; reversal + reallocation supported.
- Flutter: landlord finance overview + invoice ledger detail (allocate/reverse);
  finance models/datasource/provider; routes `/landlord/billing/finance` and
  `/landlord/billing/invoices/:invoiceId`.
- Security: resource-scoped authz (`canManageProperty`/`assertCanViewInvoice`/
  `assertCanManageInvoice`); IDOR tests; tenant own-invoice only.
- Acceptance: balances reconcile to allocations; no double counting — ✅.
- Tests: `finance.test.ts` (6) + payments/billing regression (77) + Flutter
  `finance_models_test.dart` (5); full Flutter suite 253 pass; tsc clean;
  OpenAPI updated (11 finance paths).

### Task 14.2.1 — Billing & financial integrity closure — ✅ COMPLETE
- Scope: close residual 14.1 defects and independently verify 14.2 guarantees.
- Findings: the reported 14.1 "zero-invoice" and "tenant 403" defects did NOT
  reproduce (billing test seeds participants and passes 5/5). Genuine gaps fixed:
  - Billing worker now isolates per-schedule failures (records a `failed`
    `billing_runs` row, increments `attempt_count`, continues the batch, surfaces
    a `failed` counter + failing schedule ids); a poison schedule no longer
    aborts the whole run or counts as success. Regression test added.
  - Onboarding (`initiateOnboarding`) now seeds exactly one active
    `primary_tenant` `tenancy_participants` row transactionally + idempotently
    (previously missing → schedule creation/authorization failed until a manual
    seed). Regression assertions added.
  - Flutter: fixed dashboard `SecondaryButton` full-width-in-Row layout crash;
    removed nested-scrollable `AppListSkeleton`; added a Finance tile linking the
    14.2 finance overview into the billing dashboard; widget/navigation tests.
- Verification: finance tests expanded to 11 (multi-invoice, multi-payment,
  invoice-outstanding cap, concurrent allocation single-winner, reversal
  reason+actor, append-only). Backend 133 pass; Flutter 255 pass; tsc clean;
  migrations applied; OpenAPI 341 paths (11 finance).
- Verdict: PASS.

### Task 14.2.2 — Final ledger integrity verification — ✅ COMPLETE
- Scope: prove idempotency, verified-payment boundary, double-entry integrity,
  currency/amount integrity, and transaction rollback with explicit real-DB tests.
- Added `ledger-integrity.test.ts` (15 tests) covering: repeated/concurrent
  `postVerifiedPayment` (single journal set, balance unchanged); duplicate
  provider reference; pending/failed cannot post; later-verified posts once;
  per-currency balance; unbalanced entry rejected (writes nothing); duplicate
  source-event dedupe; append-only journal (edit/delete blocked); traceable
  reversal; cross-currency rejection; available-funds & invoice-outstanding
  boundaries (0.01 precision); ledger↔invoice agreement; downstream-failure
  rollback + retry; FK-failure atomicity (no orphan entry); double-reversal
  rejected.
- Schema: migration `134` (append-only triggers on journal_entries/lines) and
  `135` (drop posted_by FK so user deletion doesn't mutate the immutable journal).
- Verification: full backend **730 pass** (55 files); Flutter **255 pass**;
  tsc clean; migrations applied through `journal_posted_by_no_cascade`; OpenAPI
  341 paths (11 finance).
- Verdict: PASS.

### Task 14.3 — Payment reconciliation & receipts — ✅ COMPLETE (PASS WITH LIMITATIONS)
- Scope: auditable reconciliation of provider EVIDENCE vs internal transactions/
  ledger, exception workflow, and authoritative receipts. Reuses existing
  payments/ledger/allocations/receipts; no second payment/ledger system.
- DB: migration `136` — reconciliation_batches, provider_transactions (unique
  provider+txn), reconciliation_matches (unique per provider record),
  reconciliation_exceptions + actions; receipts status/superseded_by/correction_of
  + content-immutability trigger.
- Backend: `/api/v1/rms/finance/reconciliation/*` (import, batches, run, matches,
  unmatched, exceptions assign/resolve/reject) and `/receipts/*` (list/get/correct/
  void). Deterministic matching (provider ref → order ref → unique amount context;
  ambiguous never merged). Finance-admin gated; property-scoped receipt access.
- Flutter: `/reconciliation` admin overview, `/receipts` + `/receipts/:id` tenant
  receipts with allocation breakdown, `/landlord/receipts/:propertyId`.
- Limitation: no provider statement/settlement API → settlement reconciliation
  pending external evidence (no fabricated settlement). Import is row/JSON based.
- Verification: full backend **742 pass** (56 files, +12 recon); Flutter **257 pass**
  (+2 widget); tsc clean; migrations through `create_payment_reconciliation`;
  OpenAPI 356 paths (11 recon, 7 receipts).
- Verdict: PASS WITH LIMITATIONS.

### Task 14.4 — Arrears management — ✅ COMPLETE
- Scope: overdue derivation from invoices, aging buckets, reminders,
  arrangements (promises), disputes, arrears report. Late fees/waivers/notices
  intentionally out of scope.
- Dependencies: 14.1/14.2.
- DB: `137_create_arrears_debt_management.sql` (rent_promises, invoice_disputes,
  invoice_dispute_actions, arrears_reminders unique idempotency_key, arrears_activity).
  Additive; no balance table.
- Backend: `src/modules/rms/arrears/*` mounted `/api/v1/rms/arrears`; derived
  summaries/ageing (currency-separated, integer cents, Africa/Nairobi); promises
  (fulfilment derived from allocations), disputes (reviewer-gated), idempotent
  reminders + outbox `arrears.reminder`; activity audit.
- Flutter: `lib/features/arrears` — manager dashboard, tenant my-arrears, invoice
  detail with promise/dispute actions; routes `/arrears`,
  `/landlord/arrears/:propertyId`, `/my-arrears`, `/arrears/invoices/:invoiceId`.
- Security: manager vs tenant scope; caretakers excluded; IDOR 403; audited.
- Acceptance: arrears derived (not manual), aging correct — met.
- Tests: `arrears.test.ts` (7) + `arrears_navigation_test.dart` (2) pass.
- Verdict: COMPLETE.

### Task 14.4.1 — Arrears closure & verification — ✅ COMPLETE
- Added pg-boss `arrears-reminder.worker.ts` (6-hourly) + `main.ts` wiring; reminder
  sweep covers upcoming/due/overdue/promise/missed/resolved, idempotent.
- Promise status sync (partially_fulfilled/fulfilled/missed) from allocations;
  dispute withdrawal endpoint; EN+SW notification templates (migration 138).
- Flutter l10n (en/sw) + detail promise/dispute actions, payment & reminder history;
  loading/empty/error widget tests.
- Tests: arrears 14, reconciliation 8, Flutter arrears 4 (full Flutter 261) pass.
- Verdict: COMPLETE (see `docs/reports/TASK_14_4_1_ARREARS_CLOSURE_REPORT.md`).

### Task 14.4 — Expenses & property accounting (a.k.a. Task 14.5) — ✅ COMPLETE
- Scope: property/unit expenses, controlled categories, suppliers, approvals,
  payments, recurring; paid/outstanding reporting (per currency).
- DB: extended `property_expenses`/`expense_categories` (078) via `139`
  (status/approval/supplier/due/recurrence/org/attachment); added
  `expense_suppliers`, `expense_payments`, `expense_recurring_schedules`,
  `expense_activity`, and ledger accounts `EXPENSES`/`ACCOUNTS_PAYABLE`.
- Backend: `src/modules/rms/expenses/*` mounted `/api/v1/rms/expenses`; accrual
  double-entry via `postJournal` (idempotent, balanced); payments (partial,
  overpay/currency rejected, reversal compensating); reports; pg-boss
  `expenses.worker.ts` (draft generation, month-end/Nairobi safe).
- Flutter: `lib/features/expenses` dashboard/detail/create + routes
  `/landlord/billing/expenses[/new|/:id]`; l10n en/sw; widget tests.
- Security: resource-scoped `canManageProperty`; no self-approval; attachment authz.
- Tests: `expenses.test.ts` (6) + `expenses_navigation_test.dart` (4) pass.
- Verdict: COMPLETE (see `docs/reports/TASK_14_5_PROPERTY_EXPENSES_ACCOUNTING_REPORT.md`).

### Task 14.5.1 — Expense & accounting closure — ✅ COMPLETE
- Scope: concurrency-safety, accrual timing, idempotent reversal, recurring
  date correctness, report reconciliation. No new endpoints/migrations.
- Backend: `lockExpense` + `activePaidCentsClient`; payment/approval/reversal now
  lock the expense (and `FOR UPDATE` the payment) and recompute inside the
  transaction; `addMonths` clamps month-end/leap-year.
- Tests: `expenses.test.ts` (11) — added 5 closure tests (no premature accrual,
  single compensating cancel, concurrent approval one-accrual, concurrent
  payments cannot overpay, duplicate/unrelated reversal, month-end/leap-year,
  report reconciliation). RMS suite 82 pass; tsc clean.
- Verdict: PASS (see `docs/reports/TASK_14_5_1_EXPENSE_ACCOUNTING_CLOSURE_REPORT.md`).

### Task 14.5.2 — Final expense security, worker & reversal verification — ✅ COMPLETE
- Scope: close evidence gaps for authorization/attachment security, recurring
  worker integrity, and concurrent reversal. No redesign; accounting model
  unchanged.
- DB: migration `140_expense_schedule_occurrence_unique.sql` — unique partial
  index on `(recurrence_schedule_id, reference_number)` for DB-level generation
  idempotency. `generateDueExpenses` now re-reads the schedule FRESH under
  `FOR UPDATE` (no stale-snapshot decision) and treats `23505` as already-done.
- Security: real-DB tests for cross-org, revoked membership, cross-property,
  caretaker scoping, mutation denial, and attachment/signed-URL authorization
  (reusing existing property/org/document authz).
- Worker: concurrent + duplicate + retry/rollback + pause/resume/cancel +
  month-end/leap-year + draft/attribution (`expenses.worker.test.ts`, 8).
- Reversal: concurrent one-success/one-conflict, single compensating entry,
  rollback on posting failure; lock order (expense→payment) reviewed, no deadlock
  (`expenses.reversal.test.ts`, 2).
- Flutter: `expenses_workflow_test.dart` (7) — dashboard, create validation,
  approval-control visibility, payment recording, loading, sw locale.
- Tests: expenses backend 28; core RMS group 99; payments+authz 86; Flutter full
  272; tsc clean; OpenAPI 384 paths; migrate 140 applied.
- Verdict: PASS (see `docs/reports/TASK_14_5_2_FINAL_EXPENSE_VERIFICATION_REPORT.md`).

### Task 14.6 — Landlord statements & financial reporting — ✅ COMPLETE
- Scope: property/portfolio financial statements consolidating invoices, verified
  payments, allocations, ledger, expenses, arrears; dashboard; PDF/CSV; versioning.
- DB: migration `141_create_financial_statements.sql` — `financial_statements`
  (immutable versioned snapshots), `financial_statement_exports`,
  `financial_statement_access` (audit). Additive; no second ledger/tables.
- Backend: `modules/rms/statements/*` (calculations, repository, service, schema,
  controller, routes, export). Derived per currency (integer cents): opening/period/
  closing; income vs cash; expense recognition vs cash; receivables vs payables;
  unapplied separate; period-end ageing; reconciliation (internal identities +
  global ledger tie-out). Nairobi `[start,end)` periods. Reissue = new version,
  supersedes prior. PDF (dependency-free) + CSV exports, resource-authorized.
- APIs under `/api/v1/rms/statements`: dashboard, preview, generate, history,
  detail, transactions, reconciliation, export.
- Flutter: `lib/features/statements` (models, datasource, providers, dashboard,
  period/preview/generate, detail, transactions, history), routes
  `/landlord/financials*`, en/sw.
- Tests: `statements.test.ts` (12) correctness/boundaries/reproducibility/
  reconciliation/authz/exports; `statements_navigation_test.dart` (7). Core RMS
  group 111; payments+authz 86; Flutter full 279; OpenAPI 391 paths; migrate 141.
- Verdict: PASS (see `docs/reports/TASK_14_6_LANDLORD_STATEMENTS_FINANCIAL_REPORTING_REPORT.md`).

### Task 14.6.1 — Financial statement accounting integrity & versioning closure — ✅ COMPLETE
- Scope: audit-and-close accounting-correctness of the existing 14.6 module (no
  rebuild). Prove cash/receivables/income reconcile to the authoritative ledger
  across differing effective dates.
- Effective dating: receivables reconstructed from invoices `issued < cutoff`
  (void excluded) less allocations ACTIVE at the cutoff (`allocated_at < cutoff`
  and not yet reversed by it); cash and unapplied likewise effective-dated;
  supplier-payment reversals post cash-in at `reversed_at` and reinstate payable.
  Balances are historical (as-at), not today's state.
- Reconciliation additions: real `cash-movement` identity (Δcash = receipts −
  supplier payments + reversals, no longer hardcoded balanced); `ledger-income`
  (RENTAL_INCOME credit vs global non-void invoiced); `ledger-cash-movement`
  (ledger ΔCASH over `[start,end)` vs source operational cash movement). Checks
  report `balanced`/`difference` and are never forced.
- Versioning/concurrency: generation runs inside a transaction holding
  `pg_advisory_xact_lock(hashtext(scopeKey))` so version assignment + supersede
  are atomic; reissue (version>1) requires a non-empty `correctionReason`
  (schema-validated); audit logged post-commit. Migration
  `142_financial_statements_active_scope_unique.sql` enforces one `issued`
  statement per scope/period via a partial unique index.
- Tests: `statements.integrity.test.ts` (7) cross-period receivables, mid-period
  allocation reversal, later-period supplier reversal, ledger income/cash-movement
  tie-out, correction-reason enforcement, concurrency-safe versioning, authz
  regression. Statements module 19; related RMS regression 99; Flutter statements
  7; scoped statements `tsc` clean.
- Limitation: full-repo `tsc --noEmit` OOMs in this environment (~2.5 GB free;
  exit 134) — validated via scoped typecheck of the statements module instead.
- Verdict: PASS (see `docs/reports/TASK_14_6_1_FINANCIAL_STATEMENT_INTEGRITY_CLOSURE_REPORT.md`).

### Lease lifecycle completion + Flutter (future task)
- Scope: sign/renew/terminate/amend endpoints, templates, signature evidence,
  status history; Flutter lease screens.
- Dependencies: rental_agreements (080).
- Backend: lease service endpoints; DB: use 080 tables.
- Flutter: landlord lease list/detail; tenant lease detail.
- Security: document authz (C-1); signature evidence.
- Acceptance: full lifecycle; signed doc gated.
- Tests: lifecycle transitions, authz.

### Task 14.7 — Utilities & service charges
- Scope: meters, readings, consumption, shared allocation, utility/garbage/
  security charges on invoices.
- Dependencies: 14.1.
- DB: `meters`/`meter_readings`/`service_charge_rules` (additive).
- Backend: utility service; integrate garbage ops.
- Flutter: tenant utility bills; landlord utility config.
- Acceptance: consumption-based charges correct.
- Tests: reading→charge, allocation.

### Task 14.7.1 — Utilities domain foundation & property configuration — ✅ COMPLETE
- Scope: configurable utility types + property/unit utility configuration with
  explicit responsibility arrangements. No meters/readings/providers/tariffs/
  bills/allocations/financial posting (later phases).
- DB: migration `143_create_utility_service_config.sql` — `utility_types`
  (code + en/sw names, extensible without code changes) and `utility_service_config`
  (property default + optional unit override; arrangement + consistent boolean flags;
  effective dates; status active/inactive; partial unique index one active per
  property/unit/type; audit fields). Additive; no money fields.
- Backend: `modules/rms/utilities/*` (schema/service/repository/controller/routes)
  under `/api/v1/rms/utilities` — utility-types, configurations CRUD, property
  overview, deactivate. Resource-scoped authz (owner/property_manager/letting_agent
  manage; caretaker/tenant read-only; cross-property/org denied; revoked access lost).
- Flutter: `lib/features/utilities` (models, datasource, providers, overview + form),
  routes `/landlord/utilities*`, en/sw l10n.
- Tests: `utilities.test.ts` (12) arrangements/duplicates/concurrency/dates/authz;
  `utilities_workflow_test.dart` (7). Regression: statements+billing 54; Flutter 25.
- Verdict: PASS (see `docs/reports/TASK_14_7_1_UTILITY_DOMAIN_FOUNDATION_REPORT.md`).
- Next: Task 14.7.2 (providers, tariffs & meters).

### Task 14.7.2 — Utility providers, tariffs & meter management — ✅ COMPLETE
- Scope: reusable providers, encrypted/masked provider account references,
  effective-dated versioned tariffs (+tiered rates), meter registry with lifecycle
  and replacement, shared-meter groups (structural). No readings/consumption/
  bills/allocation/invoicing/ledger.
- DB: migration `144_create_utility_providers_tariffs_meters.sql` (7 tables; partial
  unique active-account index; CHECK date/amount/status; precision DECIMAL(12,4)).
- Backend: extended `modules/rms/utilities` (registry repo/service/controller/routes)
  under `/api/v1/rms/utilities`; AES-256-GCM via existing `auth/crypto` (encrypt/
  decrypt), masked by default, full reveal only to managers; tariff overlap prevented
  by transaction-scoped advisory lock; resource-scoped authz reused.
- Flutter: `lib/features/utilities` providers/accounts/tariffs/meters/groups pages +
  unit override in config form; en/sw l10n.
- Tests: `utilities.registry.test.ts` (9); `utilities_registry_workflow_test.dart` (5).
  Regression: utilities+statements+billing+expenses 91; Flutter 30.
- Verdict: PASS (see `docs/reports/TASK_14_7_2_PROVIDERS_TARIFFS_METERS_REPORT.md`).
- Next: Task 14.7.3 (readings & consumption).

### Task 14.7.3 — Meter readings & consumption management — ✅ COMPLETE
- Scope: authoritative reading history (sources manual/caretaker/tenant/imported/
  estimated/system_adjustment; statuses submitted/verified/rejected/superseded),
  decimal-safe consumption (rollover + replacement continuity), corrections that
  supersede originals, estimated-vs-actual classification, anomaly flags + review,
  evidence link to existing `property_documents`. No bills/allocation/invoicing/
  payments/ledger.
- DB: migration `145_create_meter_readings_consumption.sql` (`meter_readings`,
  `meter_reading_corrections`, `meter_consumption_periods`, `meter_reading_anomalies`
  + `utility_meters.rollover_enabled/max_register_value`; partial unique live reading;
  DECIMAL(18,6) values).
- Backend: extended `modules/rms/utilities` (`utilities.readings.repository/service`,
  `utilities.consumption` BigInt engine, controller/routes) under
  `/api/v1/rms/utilities`; resource-scoped authz reused (submit=access, verify/
  correct/reject/resolve=manage).
- Flutter: `meter_readings_page` (consumption summary, history, submit/verify/
  correct/reject, anomalies) + route + en/sw l10n.
- Tests: `utilities.readings.test.ts` (7); `meter_readings_workflow_test.dart` (3).
  Regression: utilities+statements+billing+expenses 47; authz 31; Flutter utilities 15.
- Verdict: PASS (see `docs/reports/TASK_14_7_3_METER_READINGS_CONSUMPTION_REPORT.md`).
- Next: Task 14.7.4 (provider bills & shared-meter allocation) — not started.

### Task 14.8 — Periodic inspections & inventory
- Scope: periodic inspections, checklists, condition reports, inventory/
  fittings, key handover, tenant acknowledgment.
- Dependencies: 080 move-in/out.
- DB: `periodic_inspections`/`inventory_items` (additive).
- Backend: inspection service + scheduling integration.
- Flutter: landlord/caretaker inspections; tenant acknowledgment.
- Acceptance: scheduled + acknowledged.
- Tests: lifecycle, scheduling link.

### Task 14.9 — Property-manager & caretaker RMS dashboards
- Scope: assigned-property dashboards, permission-limited financial access.
- Dependencies: authz (exists), 14.4/14.5.
- Flutter: PM/caretaker dashboards.
- Security: assignment-scoped; least privilege.
- Acceptance: only assigned resources; no cross-property.
- Tests: authz matrix.

### Task 14.10 — Ops ↔ tenancy/property linkage
- Scope: link moving/garbage/laundry/maintenance/cleaning/installation/finishing
  jobs to property/unit/tenancy; tenant move-in/out coordination.
- Dependencies: ops modules (exist).
- DB: add property/unit/tenancy refs where missing (additive).
- Backend: link on job creation.
- Flutter: surface linked jobs in tenant/landlord views.
- Acceptance: jobs associated; no duplicate systems.
- Tests: linkage + authz.

## Advanced / optional
- Agent commissions & advanced analytics (after 14.5).
- Multi-currency expansion (schema already has currency).
- Automated dunning/collections, credit scoring.
- Mobile push for rent/lease events.

## Cross-cutting requirements (all tasks)
- Additive, idempotent migrations; fresh + existing DB verified.
- Money `DECIMAL(12,2)` + explicit currency (KES default, not assumed).
- Resource-scoped authz (owner/manager/caretaker/tenant), IDOR tests.
- Audit trail for financial mutations.
- EN/SW localization; loading/empty/error states.
- No real-money tests; sandbox/mocks only.