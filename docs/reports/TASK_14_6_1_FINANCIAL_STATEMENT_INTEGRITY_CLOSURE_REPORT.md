# Task 14.6.1 — Financial Statement Accounting Integrity & Versioning Closure

**Status:** ✅ COMPLETE
**Verdict:** PASS
**Date:** 2026-11-27
**Scope:** Audit and close accounting-correctness gaps in the existing Task 14.6
landlord statements module. No rebuild of the statements feature; the existing
backend (`server/src/modules/rms/statements/*`) and Flutter
(`Mobile/lib/features/statements/*`) implementation is preserved and hardened.

## Objective
Prove that statement cash, receivables, and income reconcile to the authoritative
financial ledger across differing effective dates, and close versioning/
concurrency gaps — without introducing a second ledger, duplicate records, or
modifying historical journal entries.

## What changed

### 1. Effective-dated (historical) reconstruction
`statements.service.ts::computeSnapshot` now reconstructs balances **as at** a
cutoff rather than from today's state:

- **Receivables** — opening = invoices with `issued_at < period.start`; closing =
  invoices with `issued_at < period.end` (void invoices excluded; future-issued
  invoices excluded from closing). Each invoice's outstanding is reduced only by
  allocations **active at the cutoff**: `allocated_at < cutoff` and not reversed
  before the cutoff (`reversed_at IS NULL OR reversed_at >= cutoff`).
- **Cash** — opening/closing effective-dated; a completed-then-reversed supplier
  payment is cash-out at `payment_date` and cash-in at `reversed_at`.
- **Unapplied (customer funds)** — effective-dated active allocations.
- **Payables** — opening/closing effective-dated; a reversed supplier payment
  reinstates the payable.

Supporting repository changes:
- `allocationsForStatement` returns **all** allocations (active + reversed) with
  an effective `reversedAt` (via `MIN(allocation_reversals.reversed_at)`), so any
  historical cutoff can be reconstructed.
- `globalSourceSums` now also returns per-currency `invoiced` (non-void).
- New `ledgerCashByDate(asOf)` and `globalCashMovement(start, end)` for the
  ledger cash-movement tie-out.

### 2. Reconciliation hardening
- `cash-movement` is now a **real identity** (Δcash = receipts − supplier
  payments + reversals), no longer hardcoded `balanced`.
- `invoice-outstanding` compares stored outstanding only for invoices issued
  before period end (matching the derived closing basis).
- New global ledger checks:
  - `ledger-income` — `RENTAL_INCOME` (credit-normal) vs global non-void invoiced.
  - `ledger-cash-movement` — ledger Δ`CASH` over `[start,end)` vs source
    operational cash movement.
- Checks report `balanced` / `difference`; reconciliation status is `differences`
  when any check differs. Nothing is forced to balance.

### 3. Versioning & concurrency
- `generate` runs inside a transaction holding
  `pg_advisory_xact_lock(hashtext(scopeKey))` (scopeKey = sorted property ids +
  start + end). Version assignment and supersede are atomic; concurrent generation
  yields distinct sequential versions with exactly one `issued` statement.
- Reissue (version > 1) **requires** a non-empty `correctionReason`
  (Zod-validated, max 500 chars).
- Audit (`financial_statement_access`) is logged **after** commit.
- Migration `142_financial_statements_active_scope_unique.sql` (applied) adds a
  partial unique index `uq_financial_statements_active_scope` on
  `(property_ids, period_start, period_end) WHERE status='issued'`.

## Verification
- `npx vitest run src/modules/rms/statements` → **19 passed**
  (`statements.test.ts` 12 + `statements.integrity.test.ts` 7).
- Related RMS regression (`arrears billing expenses finance reconciliation`) →
  **99 passed**.
- Flutter `flutter test test/features/statements` → **7 passed**;
  `flutter analyze` on statements → 0 errors/warnings (info-level lints only).
- `npm run migrate status` / `up` → migration 142 applied; no pending.
- Scoped `tsc` typecheck of the statements module (+ express augmentation) →
  **clean (exit 0)**.

### New integrity tests (`statements.integrity.test.ts`)
1. Opening vs closing receivables reconstructed from historical allocations.
2. Mid-period allocation reversal active at opening, not at closing.
3. Later-period supplier-payment reversal reinstates payable and reverses cash.
4. Ledger income + cash-movement tie-out balanced.
5. Correction reason required to reissue; new version recorded.
6. Concurrent generation → distinct versions, one active statement.
7. Authorization regression (outsider denied preview/generate).

## Limitations
- Full-repo `tsc --noEmit` OOMs in this environment (~2.5 GB free; exit 134). The
  statements module was validated with a scoped typecheck instead; the OOM is an
  environment memory constraint, not a code defect.
- Tenant payment reversals are out of scope (no such source records); supplier
  payment reversals are handled effective-dated.

## Constraints honored
No commits; no destructive git; uncommitted work preserved; no second ledger or
duplicate records; no modification of historical journal entries; no
tax/VAT/statutory/provider rules; no real-money integrations; existing tests not
weakened (only extended with `correctionReason` where the new requirement applies).