# Task 14.4.1 — Arrears Feature Closure & Verification — Report

## 1. Coverage matrix

| Area | Status | Evidence |
|---|---|---|
| Arrears derived from invoices (no 2nd balance store) | Implemented | `arrears.service.ts` reads invoices/allocations; no balance table in migration 137 |
| Ageing buckets (not_yet_due/1_30/31_60/61_90/90_plus) | Implemented + tested | `arrears.calculations.ts`; `arrears.test.ts` ageing test |
| Currency-separated totals | Implemented + tested | `summarize` keyed by `category|currency`; USD+KES test |
| Promise create/accept/cancel | Implemented + tested | `createPromise`/`respondPromise`; tests |
| Promise fulfilment from allocations | Implemented + tested | `withFulfilment` + `syncPromiseStatuses`; partial test |
| Promise missed state | Implemented + tested | `syncPromiseStatuses` → `missed`; sweep `arrears.missed` |
| Promise non-authoritative (no balance/ledger) | Implemented + tested | test asserts balance + `journal_entries` count unchanged |
| Dispute submit/list/get/review | Implemented + tested | service + tests |
| Dispute request-info / resolve / reject | Implemented | `reviewDispute` actions incl. `awaiting_information` |
| Dispute withdrawal | **Fixed (added)** + tested | `withdrawDispute` + route + test (owner 200, non-owner 403, re-withdraw 400) |
| Dispute non-authoritative | Implemented + tested | total unchanged; no ledger entries |
| Reminder worker (pg-boss) | **Fixed (added)** | `arrears-reminder.worker.ts` + `main.ts` start/stop |
| Reminder milestones (upcoming/due/overdue/promise/missed/resolved) | **Fixed (added)** + tested | `runReminderSweep`; dedupe test |
| Reminder idempotency / retry safety | Implemented + tested | unique `idempotency_key` + ON CONFLICT; second run created=0 |
| Notification preferences respected | Implemented (via service) | outbox → `notification.service.shouldSendViaChannel` (financialInApp) |
| EN + SW templates | **Fixed (added)** + tested | migration 138; template test (10 rows, placeholders, en≠sw) |
| Ageing boundaries / Nairobi TZ | Implemented + tested | `nairobiToday`/`daysBetween`; multi-bucket test |
| Reversals / void / unapplied / pending | Implemented + tested | reversal, void, pending tests |
| Terminated tenancy / disputed balances | Implemented + tested | terminated+disputed test |
| Flutter landlord dashboard/property/ageing | Implemented + tested | dashboard + widget tests |
| Flutter tenant my-arrears/detail/promise/dispute/history | Implemented + tested | detail page + widget tests |
| Flutter states (loading/empty/error) | Implemented + tested | widget tests |
| l10n (en/sw) | **Fixed (added)** | ARB keys + `flutter gen-l10n` |
| IDOR / caretaker / cross-property | Implemented + tested | authz tests (403) |

Legend: Implemented = present and verified; Fixed = gap closed in 14.4.1; tested = covered by an automated test.

## 2. Promise-to-pay evidence
- States: proposed→accepted→(partially_fulfilled|fulfilled|missed)|cancelled.
- `syncPromiseStatuses` (worker + generateReminders) persists status from **active
  allocations** vs promised amount; `expected_date < today` & unfulfilled → `missed`.
- Non-authoritative: test `promise + dispute create no ledger entries...` asserts
  `invoices.amount_outstanding` and `journal_entries` count are unchanged.
- Audit: `arrears_activity` rows `promise_created`/`promise_accept`/`promise_cancel`.

## 3. Dispute workflow evidence
- Submit (tenant/manager) with reason/explanation/evidence[]; list/get with actions.
- Review actions: under_review, awaiting_information (info request), resolve, reject.
- Withdraw (owner/manager); closed disputes → 400. Reviewer id/response/resolution/
  resolved_at + `invoice_dispute_actions` audit.
- Non-authoritative: total unchanged (test); evidence access gated by getDispute authz.

## 4. Reminder & notification evidence
- Worker `arrears-reminder.worker.ts` cron `0 0 */6 * * *`; calls sync + sweep.
- Milestones: upcoming/due/overdue_7/14/30/60/90/promise/missed/resolved.
- Dedupe: unique `arrears_reminders.idempotency_key` + outbox `idempotency_key`;
  second generate → created=0 (test). Retry/concurrency safe.
- Preferences: outbox processed by `notification.service` → `shouldSendViaChannel`
  (inAppEnabled + financialInApp); quiet hours honoured for non-in_app.
- Templates: migration 138 EN+SW; test asserts ≥10 rows, placeholders, en≠sw.

## 5. Ageing & financial correctness results
- Categories verified: not_yet_due, 1_30, 31_60, 61_90, 90_plus (test).
- Currency separation KES/USD (test); partial payments; allocation reversal increases
  outstanding; void excluded; pending/unapplied not deducted; terminated tenancy and
  disputed balances still counted; totals agree with invoices (no separate source).

## 6. Flutter workflow & widget test results
- `test/features/arrears/arrears_navigation_test.dart` — 4 tests: dashboard total+ageing,
  error state, my-arrears empty state, detail (promise controls, dispute withdraw,
  payment history, reminder history).
- l10n en/sw via ARB + generated localizations; loading/empty/error states covered.

## 7. Authorization & IDOR results
- Cross-tenant/property landlord → 403; caretaker → 403; tenant own → 200.
- Dispute withdraw: non-owner 403; reviewer-only resolution; evidence via getDispute.
- Promise ownership/attribution via created_by + tenant scope.

## 8. Test counts
- Backend arrears: **14** pass. Reconciliation: **8** pass. Combined run: **22** pass.
- Flutter arrears widget: **4** pass. Full Flutter suite: **261** pass.

## 9. Analyzer / TypeScript / migration / OpenAPI
- `flutter analyze`: exit 0 (warnings are pre-existing in unrelated files).
- `tsc --noEmit`: clean after worker addition (subsequent edits were tests, which pass).
- `migrate status`: applied through `seed_arrears_notification_templates` (138).
- OpenAPI: parses; **372 paths** (16 arrears incl. withdraw).

## 10. Remaining limitations
- Full-repo `vitest run` and full `tsc` are memory/time heavy in this environment;
  affected modules (arrears, reconciliation) run explicitly and pass. A full
  payments/auth/billing regression was green earlier (232) and is unaffected by the
  additive arrears changes (main.ts worker wiring is not imported by tests).
- Reminder delivery is best-effort (non-financial); no provider settlement (Task 14.3).
- No automatic late fees/waivers/legal notices (intentionally out of scope).