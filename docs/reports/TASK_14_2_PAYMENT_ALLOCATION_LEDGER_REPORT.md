# Task 14.2 — Payment Allocation & Financial Ledger — Report

Status: COMPLETE (backend + Flutter + tests + docs). No commits made.

## Objective
Deliver a correct, auditable, idempotent double-entry financial ledger with
payment allocation across invoices, overpayment/credit handling, reversals, and
reconciliation — correctness before UI breadth. No real money.

## What changed

### Database (migration `133_create_financial_ledger.sql`, applied)
- `ledger_accounts` seeded: CASH, RENTAL_RECEIVABLE, CUSTOMER_FUNDS,
  RENTAL_INCOME, REFUNDS, ADJUSTMENTS.
- `journal_entries` (unique `uq_journal_entries_source_event`),
  `journal_entry_lines` (balanced / one-sided CHECKs).
- Evolved `payment_allocations`: currency, status, `reversed_at`,
  `reversal_of_id`, partial-unique `idempotency_key`, `source_event`, notes;
  invoice + payment FKs `ON DELETE CASCADE`.
- `allocation_reversals`.

### Backend (`src/modules/rms/finance/*`)
- `ledger.repository.ts`: `postJournal`, `createAllocation`,
  `postVerifiedPayment` (two balanced entries, capped application, excess =
  unapplied, legacy `rent_ledger_entries` synced only when applied),
  `listAllocationsByInvoice`, `findAllocationById`,
  `allocatedCentsForInvoice/Payment`, `findPaymentForAllocation`,
  `unappliedFunds`, `listJournalEntries/Lines`, `reverseAllocation`.
- `finance.service.ts`: summary / allocations / unapplied / allocate /
  autoAllocate / reverse / transactionDetail / ledgerEntries / ledgerEntryLines /
  propertyActivity / reconcile, all behind resource-scoped authz.
- `finance.schema.ts`, `finance.controller.ts`, `finance.routes.ts`
  (mounted `/api/v1/rms/finance` in `app.ts`).
- `payment.service.ts`: `finalizePayment` now delegates to
  `postVerifiedPayment` (receipt/outbox unchanged).

### Flutter (`Mobile/lib/features/billing/*`)
- `finance_models.dart`, `finance_remote_datasource.dart`, `finance_provider.dart`.
- `landlord_finance_page.dart` (unapplied funds + invoice list),
  `invoice_ledger_detail_page.dart` (summary, allocations, allocate/reverse).
- Router: `/landlord/billing/finance`,
  `/landlord/billing/invoices/:invoiceId`.

### Docs
- `docs/architecture/getkeja-rms-financial-ledger.md` (new).
- `docs/architecture/getkeja-rms-implementation-roadmap.md` (14.2 → COMPLETE).
- `server/openapi.yaml` (+11 finance paths).

## Verification
- `npx tsc --noEmit` — clean.
- `vitest run src/modules/rms/finance` — 6/6 pass.
- `vitest run src/modules/payments src/modules/rms/billing` — 77/77 pass.
- `flutter test` — 253/253 pass (`finance_models_test.dart` 5/5).
- `flutter analyze` — no errors/warnings in new files (repo-wide infos only).
- `npm run migrate status` — `create_financial_ledger` applied.
- `openapi.yaml` parses; 11 finance paths.

## Notes / follow-ups
- Task 14.1 leftovers remain open (engine 0-invoice bug in `billing.test.ts`,
  tenant `tenancy_participants` seed for the tenant invoice test, Flutter landlord
  billing screens) — tracked separately, not part of 14.2.
- No commits created; uncommitted work preserved.