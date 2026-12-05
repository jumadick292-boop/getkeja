# Task 14.5.1 — Property Expenses & Accounting Closure — Report

## 1. Scope

Closure and hardening of Task 14.5 (Property Expenses & Accounting). No new
numbered task was started. Work is limited to concurrency-safety, accounting
integrity, idempotent reversal, recurring-schedule date correctness, and
reconciliation guarantees, with automated evidence.

## 2. Initial audit findings

| Finding | Risk | Resolution |
|---|---|---|
| Payment overpay check ran pre-transaction against a pooled `activePaidCents`, and the expense row was not locked | Two concurrent payments could both pass the guard and overpay the AP balance | Lock expense + recompute paid inside the transaction (`lockExpense`, `activePaidCentsClient`) |
| Approval posted the accrual without re-checking status under concurrency | Concurrent approvals could double-post in theory (only idempotency protected) | Lock + re-check status inside the transaction |
| Reversal computed `remaining` from a pre-transaction pooled read and did not re-check payment state under concurrency | Double reversal / stale payable status | Lock + `SELECT ... FOR UPDATE` on the payment + recompute inside the transaction |
| `addMonths` used unchecked destructured indices | `tsc` strict (`noUncheckedIndexedAccess`) error; latent NaN risk | Explicit index guards |

## 3. Changes

- `expenses.repository.ts`: added `activePaidCentsClient(client, expenseId)` and
  `lockExpense(client, id)` (`SELECT id FROM property_expenses WHERE id=$1 FOR UPDATE`).
- `expenses.service.ts`:
  - `recordPayment`: locks the expense, recomputes paid via the client, enforces
    the overpay guard inside the transaction, then creates the payment, posts
    Dr `ACCOUNTS_PAYABLE` / Cr `CASH`, and advances status.
  - `approveExpense`: locks, re-checks `submitted`, posts the accrual
    (Dr `EXPENSES` / Cr `ACCOUNTS_PAYABLE`), sets `approved`.
  - `reversePayment`: locks the expense, `FOR UPDATE` the payment, re-checks
    `completed`, recomputes `remaining`, posts the compensating entry
    (Dr `CASH` / Cr `ACCOUNTS_PAYABLE`), marks reversed, recomputes status.
  - `addMonths`: guarded month-end/leap-year clamping (Nairobi calendar).
- `expenses.test.ts`: added describe block `14.5.1 accounting integrity,
  concurrency & reconciliation` (5 tests).

## 4. Accounting treatment (unchanged, re-verified)

| Event | Debit | Credit | Idempotency key |
|---|---|---|---|
| Approve (recognition) | EXPENSES | ACCOUNTS_PAYABLE | `expense:<id>` |
| Payment | ACCOUNTS_PAYABLE | CASH | `expense_payment:<paymentId>` |
| Reversal | CASH | ACCOUNTS_PAYABLE | `expense_reversal:<paymentId>` |
| Cancel | ACCOUNTS_PAYABLE | EXPENSES | `expense_cancel:<id>` |

All postings are balanced integer cents via `postJournal`, idempotent on
`(source_type, source_event_id)`, append-only. Draft/submitted/rejected create
no accrual (no premature recognition).

## 5. Concurrency & integrity evidence

| Scenario | Expected | Test |
|---|---|---|
| Draft/submitted no accrual; rejected none; cancel compensates once (second cancel 400) | journal counts 0/0/1 | `draft/submitted create no accrual...` |
| Concurrent approval | one 200, one 409; exactly 1 accrual | `concurrent approval yields exactly one accrual` |
| Concurrent payments (6000+6000 on 10000) | one 201, one 400; totalPaid 6000 | `concurrent payments cannot exceed the payable...` |
| Duplicate reversal | second 409; original + compensating each 1 | same |
| Unrelated payment reversal | 404 | same |
| Month-end / leap-year | 2026-01-31→2026-02-28; 2024-01-31→2024-02-29 | `month-end and leap-year...` |
| Report reconciliation | category total = recognition only; paid/outstanding = payable, not cash | `reports reconcile...` |

## 6. Authorization & security

Unchanged from 14.5 and re-run green: `denies cross-property and caretaker
access` (403). Payment/reversal/approval all require `canManageProperty`;
self-approval forbidden (`ForbiddenError`). All amounts integer cents; currency
must match the expense.

## 7. Tests (exact)

- `src/modules/rms/expenses`: **11 passed** (6 from 14.5 + 5 from 14.5.1).
- `src/modules/rms/arrears`: **14 passed**.
- RMS regression `src/modules/rms`: **7 files, 82 passed**.

## 8. TypeScript / analyzer

- `NODE_OPTIONS=--max-old-space-size=4096 npx tsc --noEmit`: **exit 0**.
- Flutter arrears/expenses analyze: info-level lints only (project-wide
  `material.dart` deprecation + null-aware suggestions); no errors.

## 9. Migrations & OpenAPI

- Migration `139_create_property_expenses_accounting.sql` applied (unchanged).
- No new endpoints added in 14.5.1; OpenAPI unchanged at 384 paths.

## 10. Recurring schedules

Generation remains draft-only (never auto-approve/pay) and idempotent.
`nextGenerationDate` clamps to month-end and leap years via the fixed
`addMonths`. Covered by `generates drafts idempotently...` and
`month-end and leap-year...`.

## 11. Known limitations

- Full backend `vitest run` exceeds the 15-minute tool timeout; verification is
  per-module (expenses, arrears, full RMS) which covers all touched code.
- `approveExpense` re-checks status via a pooled read after acquiring the row
  lock; correct because the competing transaction cannot commit until the lock
  is released.

## 12. Final verdict: **PASS**

Concurrency, idempotency, reversal integrity, accrual timing, date clamping, and
report reconciliation are implemented and proven by automated tests. TypeScript
is clean and the RMS suite is green.