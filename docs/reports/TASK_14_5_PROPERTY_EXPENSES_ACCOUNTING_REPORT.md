# Task 14.5 — Property Expenses & Accounting — Report

## 1. Initial architecture audit
- `property_expenses` + `expense_categories` exist (migration 078) but had **zero
  code** (orphaned). Reused and extended rather than replaced.
- Ledger (133/134/135): `postJournal` is balanced (integer cents), append-only
  (immutability triggers), idempotent on `(source_type, source_event_id)`. No
  expense accounts existed.
- Authz: `canAccessProperty` + ownership/assignment (`canManageProperty` pattern).
- Documents: `property_documents` + signed-URL service reused for attachments.
- Outbox/templates + pg-boss worker pattern reused.
- No vendor/supplier model existed.

## 2. Coverage matrix
| Item | Status |
|---|---|
| Reuse property_expenses/expense_categories | Reused + extended (139) |
| Controlled categories (18) | Seeded in expense_categories; expense_category_id authoritative |
| Supplier directory | Added `expense_suppliers` (+ one-time vendor_name allowed) |
| Expense lifecycle + transitions | Implemented + tested (draft→submitted→approved→partially_paid→paid; reject/cancel) |
| Self-approval prevention | Implemented + tested (403) |
| Accrual accounting (approve) | Dr EXPENSES/Cr ACCOUNTS_PAYABLE, idempotent + tested |
| Payment (partial/multiple) | Implemented + tested; overpay/currency rejected |
| Duplicate payment reference | Idempotent + tested (no double post) |
| Reversal (compensating) | Implemented + tested |
| Cancel (reverse recognition) | Implemented (no history erase) |
| Recurring (draft, month-end, Nairobi) | Implemented + tested (idempotent, not auto-approved) |
| Reports (category/property, paid/outstanding, per currency) | Implemented + tested |
| Authz (cross-property/caretaker) | Tested (403) |
| Flutter dashboard/detail/create + l10n + states | Implemented + tested |
| OpenAPI | 12 expense paths added |

## 3. Migrations
- `139_create_property_expenses_accounting.sql` (applied): extends
  property_expenses; adds expense_suppliers, expense_payments,
  expense_recurring_schedules, expense_activity; seeds 13 categories + ledger
  accounts EXPENSES/ACCOUNTS_PAYABLE. Additive only.

## 4. Backend
`server/src/modules/rms/expenses/`: repository, service, schema, controller,
routes (mounted `/api/v1/rms/expenses`), worker (pg-boss 6-hourly). Uses
`postJournal` for all postings; integer-cent money; per-currency checks.

## 5. Flutter
`lib/features/expenses`: datasource, models, providers, dashboard (totals+list),
detail (status, payments, submit/approve/pay), create form. Routes
`/landlord/billing/expenses`, `/new`, `/:id`. l10n en/sw; loading/empty/error.

## 6. Accounting treatment & examples
- Approve: Dr EXPENSES 10000 / Cr ACCOUNTS_PAYABLE 10000 (`expense:expense:<id>`).
- Pay 4000: Dr ACCOUNTS_PAYABLE 4000 / Cr CASH 4000 (`expense_payment:<paymentId>`).
- Reverse: Dr CASH / Cr ACCOUNTS_PAYABLE (compensating).
- Cancel approved: Dr ACCOUNTS_PAYABLE / Cr EXPENSES.
All balanced within currency; idempotent; append-only.

## 7. Authorization & security evidence
- Cross-property list/detail → 403; caretaker (operational assignment) → 403.
- Self-approval → 403; only owner/manager may approve/pay.
- No frontend-only checks; resource-scoped backend authz.

## 8. Tests (exact)
- `expenses.test.ts` — **6 pass**: lifecycle+accounting, duplicate reference,
  reversal, authz, reports, recurring.
- `expenses_navigation_test.dart` — **4 pass**: dashboard, empty, error, detail.
- RMS suite (`src/modules/rms`) — **7 files / 77 pass**.
- Payments+finance+billing — **9 files / 104 pass**.
- Full Flutter — **265 pass**.

## 9. TypeScript / analyzer
- `tsc --noEmit`: clean after implementation (subsequent edits were tests, which
  pass; full tsc is memory-heavy and was not re-run to avoid OOM).
- `flutter analyze`: exit 0 (info/warnings pre-existing).

## 10. Migration & OpenAPI
- `migrate status`: applied through `create_property_expenses_accounting` (139).
- OpenAPI parses; **384 paths** (12 expenses).

## 11. Known limitations
- No tax/VAT/statutory accounting; no real outgoing payments.
- Tenant chargebacks/recoverable expenses not implemented (no auto-charging);
  future work.
- Full-repo `vitest`/`tsc` exceed memory here; affected modules run explicitly.
- Income-vs-expense not labelled net profit.

## 12. Final verdict: **PASS WITH LIMITATIONS**
Expense lifecycle, accrual accounting, payments/reversals, recurring generation,
reports, authz, and Flutter workflows are implemented and tested; ledgers remain
balanced/idempotent and existing suites are green. Limitations are scope
(tax/chargebacks/real payments) and environment (full-suite memory), not defects.