# GetKeja RMS — Financial Ledger & Payment Allocation (Task 14.2)

Status: COMPLETE. Additive, idempotent, double-entry. No real money.

## Accounting model
Money is integer cents (`DECIMAL(12,2)` in DB, converted via
`toCents`/`centsToNumber`/`centsToString`). Five ledger accounts are seeded by
migration `133_create_financial_ledger`:

| Account            | Type     | Role                                   |
|--------------------|----------|----------------------------------------|
| CASH               | asset    | Money received (Dr on receipt)         |
| RENTAL_RECEIVABLE  | asset    | What the tenant owes (Cr on charge)    |
| CUSTOMER_FUNDS     | liability| Tenant credit / unapplied funds        |
| RENTAL_INCOME      | income   | Earned rent                            |
| REFUNDS            | expense  | Money returned to tenant               |
| ADJUSTMENTS        | equity   | Manual corrections                     |

### Posting a verified payment (`postVerifiedPayment`)
Two balanced journal entries per payment:
1. Dr CASH / Cr CUSTOMER_FUNDS — cash received into tenant credit.
2. Dr CUSTOMER_FUNDS / Cr RENTAL_RECEIVABLE — credit applied to invoices.

The applied amount is capped at the invoice outstanding; any excess becomes
unapplied funds (CUSTOMER_FUNDS balance) rather than over-allocating. Legacy
`rent_ledger_entries` are kept in sync only when an amount is actually applied
(gated behind an `applied` boolean so a fully-unapplied payment never resets a
stored `amount_paid` to 0).

## Idempotency
- `journal_entries` has a unique `uq_journal_entries_source_event`.
- `payment_allocations` has a partial unique index on `idempotency_key`
  (`ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING`).
- Default manual key: `manual:${paymentId}:${invoiceId}:${amountCents}`.
- Auto-allocate key: `auto:${paymentId}`.
- Re-allocating the same payment/invoice/amount returns the existing allocation
  (`created:false`) instead of double-posting.

## Balances & status
Invoice `amountOutstanding`/`status` are **derived** from active allocations
(`allocatedCentsForInvoice`) rather than trusted from the stored column.
`reconcile` compares stored vs derived and reports drift. PAYABLE statuses =
`issued, partially_paid, overdue`.

## Reversals
`reverseAllocation` writes an `allocation_reversals` row, marks the allocation
`reversed` (with `reversed_at`), and re-derives balances; funds return to
unapplied/credit. A reversed allocation can be re-allocated.

## API — `/api/v1/rms/finance`
- `GET  /invoices/:invoiceId/summary` — ledger-derived balance.
- `GET  /invoices/:invoiceId/allocations` — allocations for an invoice.
- `GET  /invoices/:invoiceId/reconcile` — stored vs derived.
- `GET  /unapplied?propertyId&tenantId` — overpaid funds.
- `POST /allocate` — manual, idempotent allocation.
- `POST /allocate-auto` — oldest-first auto allocation.
- `POST /allocations/:allocationId/reverse` — reverse with reason.
- `GET  /transactions/:paymentId` — transaction + journal entries.
- `GET  /ledger` / `GET /ledger/:entryId/lines` — journal browser.
- `GET  /properties/:propertyId/activity` — property financial activity.

## Authorization
`canManageProperty`, `assertCanViewInvoice`, `assertCanManageInvoice`. Tenants
may view only their own invoices/allocations; staff must manage the property.
IDOR is covered by tests.

## Flutter
- `features/billing/data/models/finance_models.dart`
- `features/billing/data/datasources/finance_remote_datasource.dart`
- `features/billing/presentation/state/finance_provider.dart`
- `features/billing/presentation/pages/landlord_finance_page.dart`
- `features/billing/presentation/pages/invoice_ledger_detail_page.dart`
- Routes: `/landlord/billing/finance`, `/landlord/billing/invoices/:invoiceId`.

## Tests
- `server/src/modules/rms/finance/finance.test.ts` — 6 tests (balanced/idempotent
  allocate; over-allocation/currency/void rejection; auto-allocate oldest-first;
  reversal + reallocation; reconcile + IDOR; pending/failed no-journal + verified
  dedupe).
- Payments + billing regression: 77 pass (finalizePayment integration safe).
- `Mobile/test/features/billing/finance_models_test.dart` — 5 tests.
- Full Flutter suite: 253 pass. `tsc --noEmit` clean. OpenAPI: 11 finance paths.
## Operational hardening & verification (Task 14.2.1)
- Billing worker isolates per-schedule failures (failed `billing_runs` row,
  `attempt_count`++, batch continues, `failed` counter surfaced) — a failing
  schedule cannot silently report success or block others.
- Onboarding seeds the primary-tenant participant transactionally/idempotently.
- Explicit ledger guarantees now covered by tests: one payment across multiple
  invoices; multiple payments on one invoice; allocation > invoice outstanding
  rejected with no partial effect; concurrent same-payment allocation yields a
  single winner; reversal records reason + actor (`allocation_reversals`) and the
  journal is append-only (reversal adds entries, never deletes). Duplicate
  verified-payment / provider-reference delivery is covered by the payments
  C2B security suite (no double credit; concurrent duplicate callbacks).

## Append-only enforcement & final verification (Task 14.2.2)
- Migration `134` adds BEFORE UPDATE/DELETE triggers on `journal_entries` and
  `journal_entry_lines` (append-only; corrections are new reversal/adjustment
  entries). TRUNCATE still works for test/runtime reset.
- Migration `135` drops the `journal_entries.posted_by` FK (ON DELETE SET NULL)
  so deleting a user never mutates the immutable journal; posted_by is an
  informational audit field.
- `ledger-integrity.test.ts` (15 tests) proves: duplicate/concurrent
  finalization posts once; pending/failed cannot post; later-verified posts once;
  every entry balances per currency; unbalanced entries are rejected and write
  nothing; duplicate source-event dedupes; journal rows cannot be edited/deleted;
  reversals are traceable and append-only; cross-currency allocation is rejected
  with no conversion; available-funds and invoice-outstanding boundaries hold at
  0.01 precision; ledger and invoice balances agree; a downstream failure rolls
  back the whole posting (no partial state) and retry succeeds; an FK failure
  leaves no orphan entry; a second reversal is rejected.

## Expense accounting (Task 14.5)
Migration 139 adds ledger accounts `EXPENSES` (expense) and `ACCOUNTS_PAYABLE`
(liability). Expense recognition (approve) posts Dr EXPENSES / Cr ACCOUNTS_PAYABLE;
payment posts Dr ACCOUNTS_PAYABLE / Cr CASH; reversal and cancel post compensating
entries. All via the existing idempotent, append-only `postJournal`.

## Landlord statements & reporting (Task 14.6)
Migration 141 adds `financial_statements` (immutable, versioned snapshots),
`financial_statement_exports`, and `financial_statement_access` (audit). Statements
are **derived** from authoritative records (invoices, verified payments,
allocations, the ledger, property expenses, arrears) — never a second ledger or
duplicate tables. Per currency (integer cents) a statement reports opening/period/
closing with **income recognized distinct from cash received**, **expense
recognition distinct from cash paid**, receivables separate from payables, and
unapplied funds separate. Periods are Africa/Nairobi `[start, end)`. Reissue
creates a new version and supersedes the prior issued snapshot (history retained).
Reconciliation runs internal per-currency identities plus a global ledger tie-out
(CASH/ACCOUNTS_PAYABLE/CUSTOMER_FUNDS vs source sums) and surfaces differences.
Exports (PDF/CSV) are resource-authorized (no public URLs). APIs under
`/api/v1/rms/statements`; Flutter `lib/features/statements` (routes
`/landlord/financials*`).
