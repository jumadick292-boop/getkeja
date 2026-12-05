# Customer Wallet Final Acceptance Report

Status: READY WITH DOCUMENTED LIMITATIONS

## Acceptance criteria

| Criterion | Result | Evidence |
|---|---|---|
| Recurring billing 401 failures resolved | PASS | Standalone billing suite: 7/7 passed with MFA-issued access tokens |
| Wallet Flutter navigation | PASS | `/wallet` route added and tenant home has a Wallet entry |
| Funding method and amount UI | PASS | M-Pesa STK/Pesapal selection and KES amount input |
| Kenyan M-Pesa phone validation | PASS | Server and widget validation; invalid phones rejected |
| Pending/success/failure polling | PASS | 5-second funding-status polling and terminal-state handling |
| KES and minor-unit formatting | PASS | Wallet widget test verifies 100000 minor units as KES 1000.00 |
| Transaction history/details | PASS | History list and transaction detail bottom sheet |
| Invoice selection/payment confirmation | PARTIAL PASS | Server and source implementation verified; provider-harness widget coverage unresolved |
| Insufficient-balance handling | PASS | Server rejects insufficient balance; UI displays API errors |
| Loading/retry/error states | PASS | Bounded progress indicators, API error notices and retry actions |
| Marketplace receivable classification | PASS | `MARKETPLACE_AR` selected for moving/marketplace invoices |
| Pesapal verification | PASS | Status query, KES, amount and duplicate callback tests |
| Wallet invoice reversal | PASS | Full/partial wallet reversal restores immutable wallet credit |
| External-payment reversal separation | PASS | M-Pesa/Pesapal reversal logic does not credit a wallet |
| Terminal funding states | PASS | Failed/mismatched/unverifiable and confirmed states remain terminal |
| Funding idempotency | PASS | Same-key stored values accepted; conflicting reuse rejected |
| Negative wallet balance protection | PASS | Direct insert and concurrent debit tests pass |
| Migration and worktree evidence | PASS | 206 applied, no drift, worktree preserved |

## Exact test totals

- Wallet suites: **21/21 passed**.
- Recurring billing: **7/7 passed**.
- Payment/callback suites: **41/41 passed**.
- Accounting suites: **35/35 passed**.
- Moving billing: **5/5 passed**.
- Wallet Flutter widget test: **1/1 passed**.

## Recurring billing resolution

The three failures were fixture/authentication failures. The suite used password
login responses that required MFA enrollment and then treated the login response
header as a usable access token. It now uses `createMfaAuthenticatedAccount`,
which verifies email, enrolls TOTP, completes MFA login and returns a real
production-issued access token.

## Flutter runtime

No emulator, physical device or browser runtime was used. Widget coverage verifies
KES formatting and Kenyan phone validation. Invoice-list provider fake coverage
did not deliver data under the current test harness, so invoice-dialog widget
runtime remains NOT VERIFIED.

## Remaining limitations

- Live M-Pesa STK and Pesapal confirmation credentials were not exercised.
- The invoice widget provider harness needs a repository-level fake before that
  dialog can be asserted in Flutter.
- Full server typecheck retains existing unrelated Redis, auth, house-seeker,
  landlord and tenant errors.
- Flutter targeted analysis retains framework/deprecation info.
