# GetKeja RMS — Property Expenses & Accounting (Task 14.5)

## 1. Purpose
Landlords and authorized property managers record, categorize, approve, track, pay,
and report property-related expenses, integrated with the existing financial
ledger, payment/documents infrastructure, notifications, and Flutter app. Arrears
and tenant rent obligations are never mixed with landlord operating expenses.

## 2. Reuse (no duplicate systems)
- **Tables**: existing `property_expenses` + `expense_categories` (migration 078),
  extended by `139` (status/approval/supplier/due/recurrence/org/attachment cols).
- **Ledger**: `finance/ledger.repository.postJournal` (balanced, append-only,
  idempotent on `(source_type, source_event_id)`); accounts `EXPENSES` and
  `ACCOUNTS_PAYABLE` added in 139. No second ledger.
- **Authz**: `canAccessProperty` + ownership/assignment checks (`canManageProperty`
  pattern from finance.service). No role-by-profile shortcuts.
- **Documents**: `property_documents` + `document-signed-url.service` (reuse for
  receipts; `attachment_document_id`).
- **Notifications**: transactional outbox + `notification_templates`.
- **Jobs**: pg-boss worker pattern (`expenses.worker.ts`).

## 3. Accounting treatment (accrual, double-entry)
| Event | Journal (per currency) | source_type / id |
|---|---|---|
| Approve (recognition) | Dr EXPENSES / Cr ACCOUNTS_PAYABLE | `expense` / `expense:<id>` |
| Payment | Dr ACCOUNTS_PAYABLE / Cr CASH | `expense_payment` / `expense_payment:<paymentId>` |
| Payment reversal | Dr CASH / Cr ACCOUNTS_PAYABLE | `expense_payment_reversal` / `expense_reversal:<paymentId>` |
| Cancel (if approved) | Dr ACCOUNTS_PAYABLE / Cr EXPENSES | `expense_cancel` / `expense_cancel:<id>` |

- Recording an expense alone posts **no** cash outflow; approval creates the
  payable; only a recorded payment moves cash.
- Every posting is atomic (single transaction) and idempotent; retries/duplicate
  references never double-post. Reversals are compensating entries (never edits).
- Money is integer cents (`toCents`/`centsToNumber`); NUMERIC columns; currency is
  never mixed (payments must match the expense currency; reports are per-currency).

## 4. Status lifecycle
`draft → submitted → approved → partially_paid → paid`; `submitted → rejected`;
`draft|submitted|approved|partially_paid → cancelled`. Invalid transitions are
rejected in the service. Every transition records actor/timestamp/reason in
`expense_activity`. Self-approval is prohibited.

## 5. Payments
Recorded outflows only (mpesa/bank_transfer/cash/card/other) — no real provider
calls. Partial/multiple payments supported; overpayment and cross-currency payments
rejected; duplicate `provider_transaction_id` is idempotent. Payment history shows
original amount, total paid, outstanding, references, reversals.

## 6. Recurring
`expense_recurring_schedules` (monthly/quarterly/yearly) generate **draft**
expenses via `expenses.worker.ts` (6-hourly). Idempotent (row lock +
`last_generated_key`), month-end clamped, Africa/Nairobi dates. Never auto-approve
or auto-pay. Pause/resume/cancel supported.

## 7. Reports
By category, by property, paid vs outstanding per currency, date-range filters.
Outstanding = approved/partially_paid/paid amount − active payments. No double
counting (cancelled excluded; reversals excluded from active). Income-vs-expense is
not labelled net profit (taxes/depreciation/financing not modelled).

## 8. API
`/api/v1/rms/expenses` (list/create), `/reports`, `/suppliers`, `/schedules`,
`/schedules/:id/status`, `/:id` (get/patch), `/:id/submit|approve|reject|cancel`,
`/:id/payments`, `/:id/payments/:paymentId/reverse`. Zod-validated, paginated,
resource-scoped authz.

## 9. Flutter
`lib/features/expenses` — datasource, models, providers, dashboard (totals +
list), detail (status, payments, submit/approve/pay), create form. Routes
`/landlord/billing/expenses`, `/new`, `/:id`. l10n en/sw; loading/empty/error
states. Widget tests in `test/features/expenses/expenses_navigation_test.dart`.

## 10. Recoverable expenses / tenant chargebacks
Out of scope for 14.5 (no automatic tenant charging). Recoverability would require
a contractual basis + authorized reviewer + a separate charge via the billing
system; recorded as a future limitation.

## 11. Concurrency & integrity (Task 14.5.1)
Payments, approvals, and reversals serialize on the expense row
(`SELECT id FROM property_expenses WHERE id=$1 FOR UPDATE`). Paid/outstanding is
recomputed inside the transaction (`activePaidCentsClient`) so the overpay guard
cannot be bypassed by a race; reversals additionally `FOR UPDATE` the payment and
re-check `completed`. Accrual is posted only on approval (draft/submitted/rejected
create none); cancel posts exactly one compensating entry. Recurring
`nextGenerationDate` clamps to month-end and leap years. Reports show recognition
(category totals) separately from cash (paid/outstanding). Evidence:
`expenses.test.ts` → `14.5.1 accounting integrity, concurrency & reconciliation`.

## 12. Limitations
- No tax/VAT/statutory accounting (fields kept minimal; documented for later).
- No real outgoing payment integration.
- Full-repo test/tsc are memory-heavy in this environment; affected modules run
  explicitly.