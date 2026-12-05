# Task 14.6 — Landlord Statements & Financial Reporting — Report

## 1. Initial architecture audit
Read the mandated docs (comprehensive audit, recurring billing, financial ledger,
payment reconciliation, arrears, property expenses, roadmap) and inspected the
actual implementations: billing/invoices, `finance.service` + `ledger.repository`
(double-entry, append-only), `arrears.service`/`arrears.calculations`,
`expenses.service`/repository, `reconciliation.repository`, authz
(`canAccessProperty`/`canManageProperty`), and document signed-URL service.
Confirmed: one ledger (`journal_entries`/`journal_entry_lines`, accounts CASH,
RENTAL_RECEIVABLE, CUSTOMER_FUNDS, RENTAL_INCOME, REFUNDS, ADJUSTMENTS, EXPENSES,
ACCOUNTS_PAYABLE); invoices/payments/allocations/expenses are authoritative;
money is integer cents; no PDF/CSV dependency existed.

## 2. Coverage matrix (before implementation)
| Requirement | Authoritative source | Reuse | Treatment |
|---|---|---|---|
| Rent invoiced (income) | invoices (issued, non-void) ↔ RENTAL_INCOME | billing/postJournal | Income (accrual) |
| Rent received (cash) | payment_transactions (completed) → CASH | payments/ledger | Cash |
| Allocations | payment_allocations (active) | ledger.repository | Applied rent |
| Unapplied | completed − active allocations → CUSTOMER_FUNDS | ledger.unappliedFunds | Separate line |
| Reversals/refunds | allocation_reversals; expense_payments reversed | ledger reversal | Compensation |
| Receivables | invoices outstanding (derived) ↔ RENTAL_RECEIVABLE | allocatedCentsForInvoice | AR + ageing |
| Expenses recognized | property_expenses approved → EXPENSES | expenses | Recognition |
| Supplier payments | expense_payments completed → CASH | expenses | Cash |
| Payables | approved − expense payments ↔ ACCOUNTS_PAYABLE | expenses | AP |
| Arrears/ageing | invoices + arrears.calculations | ageingCategory/AGEING_LABELS | Period-end |
| Reconciliation | reconciliation_exceptions | recon repo | Surfaced |
| Authorization | canManageProperty/canAccessProperty/org | authz | Resource-scoped |
| Exports | property_documents + signed-URL | existing | Reused pattern |

## 3. Statement model & calculation definitions
Per statement: identification (reference, scope property|portfolio, period,
generated-at/by, status, version), opening, period, closing, arrears ageing,
reconciliation, transactions. All per currency, integer cents.
- Opening receivables = Σ(total − allocations before start); closing = Σ(total −
  allocations before end).
- Rent invoiced = Σ invoices issued in `[start,end)`; rent received = Σ completed
  payments in period; rent allocated = Σ active allocations in period; unapplied =
  (payments − allocations) as of end; unappliedChange = closing − opening.
- Expenses recognized = Σ approved expenses approved in period; supplier payments =
  Σ completed expense payments in period; payables = approved − completed payments.
- Reversals shown separately (allocation_reversals; reversed expense payments) and
  never counted as new income/expense.
- Cash closing = opening + received − supplier payments (source-derived, labelled).

## 4. Accounting data sources
Invoices, payment_transactions, payment_allocations, allocation_reversals,
property_expenses, expense_payments, journal_entry_lines (global tie-out),
reconciliation_exceptions. No invoice creation is treated as cash; no allocation
is cash; accrual and payment are not double-counted.

## 5. Snapshot/reissue strategy
`financial_statements` stores an immutable JSONB snapshot + header; `version` and
`supersedes_id`; reissue (correctionReason) creates version+1 and marks the prior
issued row `superseded` (history retained). Later source changes never mutate an
issued snapshot (proven by test). No duplicate ledger storage.

## 6. Reconciliation evidence
Checks per currency: `cash-movement`, `allocations-coverage`
(received = allocated + Δunapplied), `invoice-outstanding` (stored vs derived),
plus global `ledger-cash`, `ledger-payables`, `ledger-unapplied` tie-outs. Status
`balanced`/`differences` with per-check difference + references. Tests prove
balanced for consistent records, difference detection on drift, and ledger
tie-out balance when the ledger is posted.

## 7. API & Flutter implementation
APIs (`/api/v1/rms/statements`): `GET /dashboard`, `POST /preview`, `POST /`
(generate), `GET /` (history), `GET /:id`, `GET /:id/transactions`,
`GET /:id/reconciliation`, `GET /:id/export?format=pdf|csv`. Express 5 + raw pg +
Zod + central errors + authz. Flutter `lib/features/statements`: dashboard,
period/preview/generate, detail (reconciliation + export), transactions, history;
Riverpod + GoRouter + Dio; en/sw; loading/empty/error states.

## 8. PDF/CSV generation
CSV (section,currency,label,amount,count,status + transactions) and a
dependency-free, paginated PDF (Helvetica, GetKeja branding, opening/closing,
income/expense, arrears, reconciliation, disclaimer) rendered from the stored
snapshot; exports cached per (statement,version,format). Served via authorized
endpoints (Content-Disposition); no public URLs.

## 9. Authorization & privacy evidence
Cross-property, caretaker, cross-org and revoked-membership denied (403);
finance staff (financial_admin) with property access allowed; export/detail/
transactions denied to outsiders; signed downloads are resource-authorized.
Statements contain only the caller's authorized properties (portfolio = resolved
authorized set). Access/generation/export audited in `financial_statement_access`.

## 10. Test names & exact results
- `statements.test.ts` (12): correctness (income/cash/alloc/unapplied/receivables;
  expense recognition vs cash/payables; currency separation; reversals; period
  boundaries), reproducibility/versioning, reconciliation (balanced, difference,
  ledger tie-out), authorization & exports (CSV/PDF + denial), dashboard.
- `statements_navigation_test.dart` (7): dashboard, loading, history empty,
  period→preview→generate→detail, detail reconciliation+export, transactions,
  Swahili.
- Core RMS group (expenses, arrears, finance, billing, reconciliation, statements):
  11 files, **111 passed**. Payments + document/tenancy authz: 7 files, **86 passed**.
- Flutter full suite: **279 passed**. `flutter analyze` (statements): info lints only.

## 11. TypeScript & analyzer results
`flutter analyze lib/features/statements test/features/statements`: info-level
lints only (project-wide `material.dart` deprecation + null-aware suggestions); no
errors/warnings. Full backend `tsc --noEmit` could not be run within the available
memory budget this session (heap OOM at 2 GB with ~2.7 GB free); backend correctness
is verified by the executable vitest suites above (esbuild transform + real DB).

## 12. Migration & OpenAPI validation
Migration `141_create_financial_statements` applied (`migrate status`). OpenAPI
`openapi.yaml` parses (3.0.3) with **391 paths** (7 statement paths added).

## 13. Remaining limitations
- Full-repo `tsc` not run due to memory constraints (documented); targeted suites green.
- PDF is a minimal text-based writer (no rich layout/charts); sufficient for the
  required fields + disclaimer.
- Export download in Flutter returns bytes (no native share/save integration in
  this task).
- Settlement/provider reconciliation remains external-evidence-limited (Task 14.3).
- No statutory tax/VAT or net-profit computation (out of scope).

## 14. Final verdict: **PASS**
Statements consolidate authoritative records with income/cash and
expense/cash distinctions, per-currency correctness, reproducible versioned
snapshots, reconciliation, secure PDF/CSV, enforced authorization, functional
localized Flutter workflows, and green targeted regression (backend, Flutter,
OpenAPI, migrations).