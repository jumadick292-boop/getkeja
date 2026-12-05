# GetKeja RMS — Utilities Management Architecture Audit

**Task:** 14.7.0 (Audit only)
**Status:** Complete — evidence-based
**Date:** 2026-11-27
**Scope:** Audit the existing GetKeja backend (`server/`), database (`server/src/db/migrations`), Flutter app (`Mobile/`) and RMS architecture to define how Utilities Management should be implemented. No code, schema, or migration changes were made.

> **Implementation status:** Phase 1 (Task 14.7.1, migration 143 — utility types + property/unit config), Phase 2 (Task 14.7.2, migration 144 — providers, encrypted accounts, tariffs, meters, groups) and Phase 3 (Task 14.7.3, migration 145 — meter readings, decimal-safe consumption with rollover/replacement continuity, corrections, estimates, anomalies) are implemented. Later phases (bills/allocation, invoicing, financial) remain planned. See the roadmap and `docs/reports/TASK_14_7_1_*` / `TASK_14_7_2_*` / `TASK_14_7_3_*`.

---

## 1. Method & evidence base
Findings come from direct inspection of source, not documentation alone. Key files inspected:
- Migrations `001`–`142` in `server/src/db/migrations/` (runner `server/src/db/migrate.ts`, CLI `migrate.cli.ts`, tracking table `_migrations`, checksum drift detection).
- RMS modules `server/src/modules/rms/{arrears,billing,expenses,finance,reconciliation,statements}`.
- Authorization `server/src/modules/auth/authorization.service.ts` (`canAccessProperty` L450, `canAccessUnit` L546, `canAccessTenancy` L606, `canAccessPropertyDocument` L819) and `authorization.middleware.ts`.
- Ledger `server/src/modules/rms/finance/ledger.repository.ts` (`postJournal`), chart of accounts seeded in `133`/`139`.
- Notifications/outbox `notification_outbox` (`053`), templates (`049`), preferences (`051`), pg-boss workers (`jobs/boss.ts`, `jobs/register-workers.ts`).
- Documents `property_documents` (`046`, `document_category` enum includes `'utility_bill'`), signed URL `auth/document-signed-url.service.ts`.
- Flutter `Mobile/lib/features/*` (43 modules), router `lib/app/router/app_router.dart`, datasource/provider/model conventions, l10n `lib/l10n/app_{en,sw}.arb` (746 keys each).

---

## 2. Existing implementation inventory (what exists today)

### 2.1 Financial core (mature, reusable)
- **Invoices + line items** (`078`): `invoices` (header, `DECIMAL(12,2)` money, `currency CHAR(3)`, `billing_period_start/end`, `due_date`, `amount_paid/outstanding`, `status invoice_status`) with a real child table `invoice_items` (`charge_type charge_type`, `description`, `amount`, `quantity`, `unit_price`, `billing_period_start/end`). `charge_type` enum **already includes `'utility_charge'`** (also `rent, deposit, service_charge, garbage_charge, maintenance_charge, late_fee, other`).
- **Payments & allocations** (`078`, `133`): `payment_transactions`, `payment_allocations` (with `status`, `reversed_at`, `reversal_of_id`, `idempotency_key`), `allocation_reversals`. Allocation engine in `finance.service.ts` (`allocate` L85, `autoAllocate` L190, `reverse` L252).
- **Double-entry ledger** (`133`, `134`): `journal_entries` (append-only, unique `(source_type, source_event_id)`), `journal_entry_lines` (`account_code` FK→`ledger_accounts.code`, `debit/credit`, `currency`). `postJournal(client, {sourceType, sourceEventId, currency, description, postedBy, lines:[{account, debit?, credit?, memo?}]})` — idempotent, balanced, integer-cent computation.
- **Chart of accounts in use (8):** `CASH, RENTAL_RECEIVABLE, CUSTOMER_FUNDS, RENTAL_INCOME, REFUNDS, ADJUSTMENTS, EXPENSES, ACCOUNTS_PAYABLE`.
- **Recurring billing** (`131`): `rental_billing_schedules`, `rent_term_versions`, `billing_runs`; pg-boss cron `recurring-rent-billing` (every 15 min, Africa/Nairobi), `generateDueInvoices()` with `SELECT … FOR UPDATE`, `ON CONFLICT DO NOTHING`, partial unique `uq_invoices_schedule_period`.
- **Expenses** (`078`, `139`): `property_expenses` (status/supplier/approval/cancel/recurrence), `expense_payments` (reversal), `expense_activity`, `expense_recurring_schedules`. Expense categories seeded include **Water, Electricity, Internet and Connectivity, Waste Collection, Security, Service Charges**.
- **Arrears** (`137`): `rent_promises`, `invoice_disputes` (+`invoice_dispute_actions`), `arrears_reminders` (idempotent), `arrears_activity`. Balances are **derived from invoices**.
- **Reconciliation & receipts** (`136`, `102`): batches/matches/exceptions, receipts, callback audit.
- **Statements** (`141`, `142`): `financial_statements` (immutable versioned `snapshot JSONB`), exports, access log; effective-dated `computeSnapshot` with reconciliation checks incl. `ledger-income`, `ledger-cash-movement`.

### 2.2 Property / tenancy / authz
- `properties` (`039`), `units` (`042`, +`building` `082`), `property_ownerships` (`040`), `organisation_members` (`012`), `property_assignments` (`041`), `tenancies` (`044`), `tenants` (`070`), `rental_agreements`/`lease_documents` (`080`).
- **Unit meter hooks already present:** `units.has_separate_meter BOOLEAN DEFAULT FALSE`, `units.meter_number VARCHAR(100)` (`042:20-22`). Surfaced in `auth`/`landlord` repositories and Flutter `property_remote_datasource.dart` (`hasSeparateMeter`/`meterNumber`).
- Resource-scoped authz via `canAccessProperty/canAccessUnit/canAccessTenancy/canAccessPropertyDocument`; revoked org membership / property assignment removes access (evaluated live).

### 2.3 Notifications / jobs / documents
- Transactional outbox `notification_outbox` (idempotency_key UNIQUE, retry fields), templates + history, preferences, delivery attempts; pg-boss workers registered in `jobs/register-workers.ts`; existing workers: billing, expenses, arrears-reminder, notification.
- Documents: `property_documents` + `property_document_access_log`, `document_category` enum includes `'utility_bill'`; signed download via `document-signed-url.service.ts`; `lease_documents` + `document_access_events`.

### 2.4 Flutter
- 43 feature modules; thin RMS pattern (statements/expenses): `data/datasources/*_remote_datasource.dart` (base `${ApiConfig.baseUrl}/api/v1/rms/...`), hand-written `data/models/*_models.dart` (`fromJson`), `presentation/state/*_provider.dart` (`Provider` datasource + `FutureProvider.family`), `ConsumerWidget` pages with `async.when` + `RefreshIndicator` + `context.push`.
- Router: flat `GoRoute` list in `app_router.dart`, role-prefixed paths (`/landlord/...`, `/tenant/...`), per-route `redirect` auth guard (auth + MFA/verification state machine; **no fine-grained role guard**).
- Reusable: `lib/core/widgets/design_widgets.dart` (buttons, fields, cards, lists, skeletons, notices), `StatCard`, `AppColors/Typography/Spacing`. **No chart library** (no `fl_chart`); dashboards use `Card`/`Row`/`LinearProgressIndicator`.
- l10n: 746 keys each in `app_en.arb`/`app_sw.arb`; add keys + `flutter gen-l10n`.

---

## 3. Database & migration findings
- 142 migrations, `NNN_snake_case.sql`, runner with checksum drift detection, each migration in a transaction.
- Money is `DECIMAL(12,2)` in DB (app computes in integer cents via `toCents`/`centsToNumber`); `currency CHAR(3) DEFAULT 'KES'` on every financial table; audit/event times `TIMESTAMPTZ`, business dates `DATE`.
- **No utility/meter/consumption/tariff/provider-utility tables exist.** Only hooks: `units.has_separate_meter`/`meter_number`; enums `charge_type='utility_charge'`, `expense_category_type='utilities'`; `document_category='utility_bill'`; free-form `meter_readings JSONB` on move-in/out inspection tables (`080`) — not structured metering.
- `invoice_items` is relational (not JSON) and already supports `utility_charge` lines → utility charges can be invoice line items with **no new enum**.
- `journal_entry_lines.account_code` is a hard FK to `ledger_accounts(code)` → any new utility posting must reuse the 8 codes or seed new `ledger_accounts` rows (as `139` did for `EXPENSES`/`ACCOUNTS_PAYABLE`).

---

## 4. Backend findings (gaps for utilities)
- No `utilities` module; no meter/reading/tariff/provider-bill/allocation services or routes.
- **Allocation engine posts to `RENTAL_RECEIVABLE` unconditionally** (`finance.service.ts` allocation; `ledger.repository.ts` allocation lines credit `RENTAL_RECEIVABLE`). Utility invoices need their receivable credited to a utility receivable account → allocation must derive the receivable account from the invoice's charge composition. **This is the single most important integration gap.**
- Statements `computeSnapshot` ties `RENTAL_INCOME` to invoiced and `RENTAL_RECEIVABLE` implicitly; utility income/receivables would be invisible unless statements are extended (or utility income is mapped to new accounts and statements add checks).
- Recurring billing worker is rent-only; no utility schedule.
- Arrears/receipts/reconciliation/expenses are invoice/expense-driven and will pick up utility invoices/expenses automatically **if** utilities reuse those tables.
- Notifications/outbox/pg-boss are reusable; new idempotent workers + templates required.

---

## 5. Flutter findings (gaps for utilities)
- No `utilities` feature module, routes, datasources, models, providers, or l10n keys.
- Existing hook: per-unit `hasSeparateMeter`/`meterNumber` in property management.
- No charts → consumption graphs need a chart dependency or simple bar widgets.
- Role guard is auth-only; tenant utility access must be enforced server-side (resource-scoped), not by route.

---

## 6. Reusable components (do not rebuild)
| Need | Reuse |
|---|---|
| Tenant charge record | `invoices` + `invoice_items` (`charge_type='utility_charge'`) |
| Provider bill as cost | `property_expenses` (+`expense_payments`) with category Water/Electricity/etc. |
| Cash & allocation | `payment_transactions`, `payment_allocations`, allocation engine, `CUSTOMER_FUNDS` |
| Double-entry | `journal_entries/lines` + `postJournal` |
| Arrears on unpaid utility | arrears engine (derived from invoices) + `invoice_disputes` for disputes |
| Statements | `financial_statements` snapshot + reconciliation framework |
| Notifications | `notification_outbox` + templates + preferences + pg-boss |
| Documents | `property_documents` (`utility_bill`) + signed URL + access log |
| Authz | `canAccessProperty/Unit/Tenancy/PropertyDocument` |
| Flutter | statements/expenses thin pattern, design widgets, router conventions, l10n workflow |

---

## 7. Missing capabilities (greenfield)
1. Utility provider registry + provider account references (sensitive).
2. Tariff plans/rates with effective dates (fixed, per-unit rate, tiered) — landlord-configured, **not** statutory.
3. Meter registry (number, type, unit/property, shared designation, install/activation, replacement/rollover).
4. Meter readings (previous/current, date, source manual/estimated/smart/import, photo evidence, correction audit).
5. Consumption calculation + validation (rollover, replacement, impossible decrease, missing/estimated).
6. Provider bill import/manual entry + line detail.
7. Shared-meter allocation engine (equal / occupancy-weighted / unit-sub-meter / configurable; vacant-unit responsibility; partial-tenancy proration).
8. Utility charge generation → invoice_items + ledger posting (new receivable/income accounts).
9. Allocation-engine awareness of utility receivable account.
10. Statements/dashboard utility sections (consumption, cost, charges, unallocated, vacant, estimated-vs-actual).
11. Notifications (reading reminders, missing reading, new bill, high/unusual consumption, move-in/out readings).
12. Flutter landlord/caretaker/tenant utility workflows + l10n + tests.

---

## 8. Financial integration design (accounting treatment)
**Principle:** one ledger, one set of invoices. Utilities reuse existing financial tables; only chart-of-accounts and allocation routing are extended.

### 8.1 Provider bill (landlord cost)
- Record as `property_expenses` (category = Water/Electricity/Internet/Waste/Security/Service Charges) + `expense_payments` when paid.
- Ledger (existing): `EXPENSES` debit / `ACCOUNTS_PAYABLE` credit on approval; `ACCOUNTS_PAYABLE` debit / `CASH` credit on payment. Reversal mirrors existing expense reversal.
- A provider bill is a **cost/expense**, never tenant income.

### 8.2 Tenant utility charge (receivable)
- Generate `invoices` + `invoice_items(charge_type='utility_charge')` per unit/tenant for the period.
- Ledger (new accounts seeded like `139`): `UTILITY_RECEIVABLE` debit / `UTILITY_INCOME` credit on issue.
- Distinction enforced: **tenant utility charge ≠ rent income** (separate accounts); **cash received ≠ allocated** (CASH/CUSTOMER_FUNDS on receipt, then allocation).

### 8.3 Tenant payment & allocation
- Receipt: `CASH` debit / `CUSTOMER_FUNDS` credit (existing).
- Allocation: `CUSTOMER_FUNDS` debit / **`UTILITY_RECEIVABLE`** credit for utility invoices (gap: engine currently hardcodes `RENTAL_RECEIVABLE`; must derive from invoice charge types).

### 8.4 Landlord-paid-in-rent vs separately-charged vs direct-provider
- **Included in rent:** no tenant invoice; provider bill is landlord expense only.
- **Separately charged:** provider bill (expense) + tenant utility invoice (income) — two distinct postings.
- **Tenant pays provider directly:** no GetKeja financial posting (optional record only).
- **Shared meter:** one provider bill (expense) + N tenant utility invoices whose sum of allocations is traceable to the bill + allocation rule.

### 8.5 Adjustments / reversals / refunds / credits
- Reuse `allocation_reversals`, expense reversal, `REFUNDS`/`ADJUSTMENTS` accounts, and invoice void/credit patterns. Corrections create new versions/records; never mutate history.

### 8.6 Unallocated / vacant
- Unallocated utility cost = provider expense not recharged (landlord absorbs) — visible in reports, not forced balanced.
- Vacant-unit responsibility is a configurable allocation rule (landlord absorbs or apportioned), recorded on the allocation record.

**Traceability requirement:** every tenant utility charge links to its source (reading `id` or bill `id`), the allocation rule, and the tenancy period — stored on the charge/allocation record and the invoice_item memo.

---

## 9. Security & authorization
- Reuse `canAccessProperty/Unit/Tenancy/PropertyDocument`. A role/profile never grants cross-landlord access; access is resource-scoped and re-evaluated (revoked org membership/assignment removes access).
- Capability matrix (recommended):
  - Register meters / record readings: landlord, property manager, assigned caretaker (`property_assignments`).
  - Correct readings / approve charges / allocate shared bills / generate charges: landlord, finance_admin.
  - Upload provider bills / view account references: landlord, finance_admin only (never tenants).
  - View own charges/consumption/pay/receipts/dispute: tenant (own tenancy only).
  - Reverse/correct transactions: finance_admin/landlord, audited.
- Provider account references/credentials are sensitive: restrict to landlord/finance_admin; never expose to tenants or unauthorized staff.
- Documents: reuse signed-URL + access log; meter-reading photos and bills via `property_documents('utility_bill')`.
- Audit: reading corrections, charge generation, allocation, reversal all logged (new activity table or reuse `expense_activity`-style audit).

---

## 10. Database & API gap analysis

| Area | Existing implementation | Reusable components | Missing capabilities | Recommended action |
|---|---|---|---|---|
| Property/unit config | `properties`, `units` (`has_separate_meter`,`meter_number`) | unit CRUD, authz | per-utility enable/arrangement, shared-meter grouping | Add `utility_service_config` (per property/unit) + `utility_meter_groups` |
| Providers | none (marketplace providers are unrelated) | `organisation_members` | utility provider registry + account refs | New `utility_providers`, `utility_provider_accounts` (sensitive) |
| Tariffs | none | — | tariff plans/rates/effective dates | New `utility_tariffs`, `utility_tariff_rates` |
| Meters | unit flags only | `units` | meter registry, type, install/replacement | New `utility_meters` |
| Readings | free-form JSONB on inspections | `property_documents` | structured readings, source, validation, audit | New `meter_readings` (+`meter_reading_corrections`) |
| Consumption | none | integer-cent helpers | calc, rollover, validation | Derived (view/service), no stored duplicate |
| Provider bills | `property_expenses` | expenses module | structured bill + lines | New `utility_bills`(+lines) **or** reuse expenses w/ metadata |
| Shared allocation | none | `invoice_items` | allocation rules + records | New `utility_allocations` |
| Tenant charge | `invoices`/`invoice_items('utility_charge')` | billing, arrears | generation from reading/bill | Reuse invoices; new generation service |
| Ledger | 8 accounts | `postJournal` | utility income/receivable + allocation routing | Seed `UTILITY_INCOME`,`UTILITY_RECEIVABLE`; fix allocation routing |
| Payments/arrears/recon | full | finance/arrears/reconciliation | none (auto) | Reuse |
| Statements | `financial_statements` | snapshot/recon | utility sections/checks | Extend computeSnapshot |
| Notifications | outbox/templates/prefs/pg-boss | all | utility templates + workers | Reuse infra; add templates/jobs |
| Documents | `property_documents('utility_bill')` | signed URL/access log | meter photo category (optional) | Reuse |
| Flutter | statements/expenses pattern | design widgets, router | utilities module | New `lib/features/utilities` |

### Proposed new entities (with justification)
- `utility_service_config` — per property/unit arrangement (included / separately-charged / direct / fixed / metered; vacant responsibility). Existing `units` flags are insufficient (no arrangement, no shared grouping).
- `utility_meter_groups` + `utility_meters` — shared-meter designation and meter registry; `units.meter_number` is a single free-text field, no type/install/replacement/lifecycle.
- `meter_readings` (+ corrections) — structured, validated, audited readings; JSONB inspections are not queryable/auditable.
- `utility_providers` + `utility_provider_accounts` — provider + sensitive account references (no existing table).
- `utility_tariffs` + `utility_tariff_rates` — landlord-configured rates with effective dates (no statutory logic).
- `utility_bills` (+ `utility_bill_lines`) — provider bill header/lines; `property_expenses` lacks structured consumption/line detail (may be linked 1:1 to an expense).
- `utility_allocations` — shared-meter split records linking bill→units→invoices with rule + period (traceability).
- New `ledger_accounts`: `UTILITY_INCOME`, `UTILITY_RECEIVABLE` (seeded via additive migration, mirroring `139`).

All additive; no modification of historical financial records; no second ledger/invoice/payment system.

---

## 11. Recommended API surface (proposal only — not implemented)
Under existing `/api/v1/rms/utilities` convention (resource-scoped, Zod-validated, Pino-logged):
- `GET/POST/PATCH/DELETE /providers`, `/providers/:id/accounts`
- `GET/POST/PATCH /tariffs`, `/tariffs/:id/rates`
- `GET/POST/PATCH /meters`, `/meters/:id` (register/replace)
- `GET/POST /meters/:id/readings`, `POST /readings/:id/correct`
- `GET/POST /bills` (provider bill import/manual), `POST /bills/:id/allocate` (shared)
- `POST /charges/generate` (reading/bill → invoice_items), `GET /charges`
- `GET /dashboard`, `GET /reports/consumption`, `/reports/costs`, `/reports/allocations`
- Tenant: `GET /tenant/utilities/charges`, `/:id`, `POST /:id/dispute`
Follow with `preview`-style dry-run for charge generation (mirrors statements `preview`).

---

## 12. Proposed implementation phases (summary; detail in roadmap doc)
1. Domain foundation & property utility configuration.
2. Providers, tariffs & meter management.
3. Meter readings & consumption calculation.
4. Provider bills & shared-meter allocation.
5. Tenant utility billing & invoice integration (incl. ledger accounts + allocation routing fix).
6. Financial accounting, payments, arrears, reconciliation & statements.
7. Landlord/caretaker/tenant Flutter workflows.
8. Notifications, reports, security hardening & final regression.

Each phase has concrete deliverables and testable acceptance criteria in `getkeja-rms-utilities-implementation-roadmap.md`.

---

## 13. Dependencies & risks
- **Allocation routing change** (utility receivable) touches the shared finance engine → must be backward-compatible for rent invoices (derive account by charge type; default `RENTAL_RECEIVABLE`).
- **Statements extension** must not break existing 14.6.1 integrity checks (add utility accounts/checks additively).
- **Chart-of-accounts FK** requires seeding new accounts before posting.
- **Money precision**: readings need `DECIMAL(12,3)` (kWh/m³) while money stays `DECIMAL(12,2)`; keep separate.
- **No charts** in Flutter → add dependency or simple bars.
- **pg-boss idempotency** mandatory for all new workers (retries/concurrency).
- **Sensitive account references** must never reach tenants.
- **Estimated vs actual** must be visually distinct in UI/reports.
- Full-repo `tsc` OOMs in this environment (~2.5 GB free) — use scoped typechecks (as in 14.6.1).

---

## 14. Out of scope (explicit)
- No implementation, migrations, or code changes in this task.
- No duplicate billing/payment/ledger/expense/notification systems.
- No external payment integrations; no real money.
- No invented provider tariffs or statutory tax/VAT rules (taxes only as recorded on actual bills).
- No modification of existing financial records.
- Task 14.7.1 not started.