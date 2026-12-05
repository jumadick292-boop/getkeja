# Task 14.5.2 — Final Expense Security, Worker & Reversal Verification — Report

## 1. Remaining coverage matrix

| Area | Status | Evidence |
|---|---|---|
| Cross-organization expense access denied | Covered + tested | `expenses.security.test.ts` → `cross-organization expense access is denied` |
| Revoked org membership loses access immediately | Covered + tested | `revoked organization membership immediately loses access` |
| Cross-property expense access denied | Covered + tested | `cross-property expense access is denied` |
| Caretaker limited to authorized resources | Covered + tested | `caretaker access is limited to authorized resources and cannot manage expenses` |
| Unauthorized approve/pay/reverse/modify denied | Covered + tested | `unauthorized users cannot approve, pay, reverse or modify an expense` |
| Receipt/attachment uses existing document authz | Covered + tested | `expense attachment uses existing document authorization; signed URLs are protected` |
| Signed URL issuance protected | Covered + tested | same (outsider `signed-url` → 403) |
| Post-revocation signed-URL re-authz | Covered + tested | `previously authorized user loses attachment access after revocation` + existing `document-authorization.test.ts` C-2 |
| Concurrent generation (no dup occurrence) | Fixed + tested | migration 140 + `two concurrent generations produce exactly one expense` |
| Duplicate job delivery | Covered + tested | `duplicate job delivery does not create a second expense` |
| Retry after partial failure | Covered + tested | `retry after a partial failure ... creates no duplicate` + `a rolled-back partial generation ... retry succeeds` |
| Pause / resume / cancel | Covered + tested | `pause prevents generation; resume allows the next eligible occurrence`, `cancellation prevents future generation` |
| Month-end / leap-year | Covered + tested | `month-end and leap-year next generation dates are clamped ...` |
| Generated records remain drafts + attribution | Covered + tested | same (status `draft`, property + organisation match) |
| Concurrent reversal (one success, one conflict) | Covered + tested | `expenses.reversal.test.ts` → `two concurrent reversals ...` |
| Accounting rollback on posting failure | Covered + tested | `a posting failure mid-reversal rolls the whole transaction back` |
| Lock ordering / deadlock review | Reviewed — safe | see §4 |
| Flutter expense workflow | Covered + tested | `expenses_workflow_test.dart` (7 tests) |

## 2. Security & attachment authorization results

All real-DB/HTTP, reusing existing infrastructure (`canAccessProperty`,
`canManageProperty`, `canAccessPropertyDocument`, signed-URL service). No
parallel authz system was introduced.

- Cross-org: a `financial_admin` in orgB is denied an orgA property expense
  (detail + list → 403).
- Revoked membership: the same admin loses access immediately after
  `organisation_members.status='revoked'` (403), because `canAccessProperty`
  resolves memberships directly (no long-TTL cache on this path).
- Cross-property: a landlord who owns another property is denied (403).
- Caretaker: unit-scoped assignment grants property read but never expense
  management (create/approve → 403).
- Mutations: outsider landlord and tenant cannot approve/pay/patch (403);
  self-approval is denied (403).
- Attachment: detail returns only `attachmentDocumentId` (no file path / signed
  URL). Owner obtains a signed URL (200); an outsider is denied issuance (403).
  Revoking the manager assignment makes signed-URL redemption fail (404) via
  redemption-time re-authorization.

Note: signed-URL redemption is a bearer capability (possession of an unexpired
token); the protected path is issuance (`signed-url`, 403 for unauthorized) and
redemption-time re-authorization. This matches the existing C-2 design.

## 3. Recurring worker concurrency & retry evidence

The job handler `generateDueExpenses` (invoked by the pg-boss worker
`processRecurringExpensesCron`) was hardened:

- Added migration `140_expense_schedule_occurrence_unique.sql`: a unique partial
  index on `(recurrence_schedule_id, reference_number)` — a DB-level guarantee
  that an occurrence cannot be generated twice, independent of app checks.
- `generateDueExpenses` now locks the schedule and re-reads it FRESH inside the
  transaction (`lockSchedule` ... `FOR UPDATE`), deciding from the post-lock row
  (status, `next_generation_date`, `last_generated_key`) rather than the stale
  pre-transaction snapshot. A `23505` unique violation is caught and treated as
  "already generated".

Evidence (`expenses.worker.test.ts`, 8 tests): two concurrent generations →
exactly one expense; duplicate delivery → 0 on the second run; the pg-boss
handler runs the path safely; a simulated crash after insert (schedule not
advanced) → retry creates no duplicate; a rolled-back partial generation leaves
nothing and a retry succeeds; pause blocks, resume generates; cancel blocks;
month-end (2026-01-31→2026-02-28) and leap-year (2024-01-31→2024-02-29) clamp;
generated rows are `draft` with correct property + organisation.

## 4. Concurrent reversal & rollback evidence

`expenses.reversal.test.ts` (2 tests, real DB):

- Two concurrent reversals of the same completed payment → statuses `[200, 409]`;
  exactly one `expense_reversal:<paymentId>` journal entry; the original
  `expense_payment:<paymentId>` entry remains (count 1); the payment is
  `reversed` once; payable restored (totalPaid 0, outstanding 10000) and status
  recalculated to `approved`; exactly one `expense_payment_reversed` audit row.
- Rollback: a row-level trigger forces the reversal's ledger insert to fail
  after the row locks are held → request 500; no reversal journal, payment stays
  `completed`, no audit row, totals unchanged (`partially_paid`, paid 3000); a
  subsequent normal reversal then succeeds.

Lock ordering review: every money-moving path acquires the **expense row lock
first** (`lockExpense`); only `reversePayment` additionally locks the payment row
afterwards (`SELECT ... FOR UPDATE`). No path locks a payment before the expense,
so the order is globally consistent (expense → payment) and no deadlock is
possible. No code change was required; isolation is unchanged.

## 5. Flutter expense test results

`Mobile/test/features/expenses/expenses_workflow_test.dart` (7 tests, real
feature widgets with a fake data source):

- dashboard renders totals and list
- create form validates empty description and amount (no create call)
- create form submits a valid expense (create called once)
- approval control shown for `submitted`, hidden once `approved` (Record payment shown)
- payment recording captures the entered amount
- detail shows a loading state while pending
- Swahili localization applied (`Matumizi mapya`, `Hifadhi`)

Existing `expenses_navigation_test.dart` (4) still passes. Expenses total: 11.

## 6. TypeScript, analyzer & regression results

- `npx tsc --noEmit`: exit 0.
- `flutter analyze lib/features/expenses test/features/expenses`: info-level
  lints only (project-wide `material.dart` deprecation + null-aware suggestions);
  no errors/warnings.
- Backend targeted (real DB):
  - `src/modules/rms/expenses` (4 files): 28 passed
    (expenses 11, security 7, worker 8, reversal 2).
  - Core RMS group (expenses, arrears, finance, billing, reconciliation): 10
    files, 99 passed.
  - Payments + document/tenancy authz: 7 files, 86 passed.
- Flutter: expenses 11 passed; **full suite 272 passed**.
- Migrations: `migrate status` shows `expense_schedule_occurrence_unique`
  applied (140). Additive only.
- OpenAPI: `openapi.yaml` parses (OpenAPI 3.0.3), 384 paths (unchanged — no new
  endpoints in 14.5.2).

## 7. Remaining limitations

- The full backend `vitest run` exceeds the 15-minute tool timeout; verification
  is by targeted module groups (all touched/related modules), which is the
  documented environment limitation.
- Signed-URL redemption is a bearer capability by design; "unauthorized cannot
  redeem a leaked token" is not a guarantee (possession is the credential). The
  protected controls are issuance authorization and redemption-time
  re-authorization, both verified.
- No real payment provider / money movement is exercised (by scope).

## 8. Final verdict: **PASS**

All acceptance criteria are met with executable evidence: cross-org and
revoked-membership security, expense attachment authorization, concurrency- and
retry-safe recurring generation (DB-enforced), concurrent reversal safety with
correct rollback/reconciliation, functional expense Flutter workflow tests, and
green targeted regression (backend, Flutter, tsc, migrations, OpenAPI).