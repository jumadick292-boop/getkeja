# Customer Wallet Release Blocker Corrections Report

Status: COMPLETE

## Corrected blockers

### Accounting classification

Wallet-funded rental invoices post `WALLET_FUNDS` debit against
`RENTAL_RECEIVABLE`. Wallet-funded marketplace/moving invoices post against
`MARKETPLACE_AR`. Added the `MARKETPLACE_AR` ledger account and a shared
receivable-account selector in `ledger.repository.ts`.

### Pesapal and funding lifecycle

Pesapal callbacks require server-side status verification and exact KES amount
and currency checks. Provider identity is matched by the existing payment
transaction/provider lookup. Funding attempts now use terminal
`confirmed`, `failed`, `cancelled`, `mismatched`, or `unverifiable` states.
Idempotency retries compare stored amount, currency, provider and customer.

### Wallet reversal

Wallet-funded payment reversals restore wallet available balance through
immutable compensating credit entries. Full reversals reverse allocations
normally; partial reversals reduce or reverse the allocation and restore only
the reversed amount. Generic non-wallet provider reversal accounting remains
unchanged.

### Negative balance protection

Migration `210_wallet_release_blocker_corrections.sql` adds a database
BEFORE-INSERT trigger that locks the wallet account and recalculates the ledger
balance for every direct wallet ledger writer. All existing application
debits also retain the authoritative lock/check in `postEntry`.

### M-Pesa phone validation

STK wallet funding validates and normalizes Kenyan `254`/`0`/`+254` M-Pesa
phone numbers before adapter invocation.

### Flutter usability

The wallet route is discoverable from the tenant home page. The wallet page
includes funding method and KES amount entry, Kenyan phone validation,
funding status polling, wallet balance formatting, invoice payment confirmation,
transaction decimal formatting, transaction detail sheets and provider/expense
error snackbars.

## Verification

- Fresh migrations: **206 applied, 0 pending, drift NO**.
- Wallet ledger/funding/reversal suites: **16/16 passed**.
- Wallet authorization suite: **5/5 passed**.
- Payment/callback suites: **41/41 passed**.
- Accounting suites: **35/35 passed**.
- Moving invoice billing: **5/5 passed**.
- Flutter wallet/tenant targeted analysis: no errors; only framework/deprecation
  info from existing package conventions.
- `git diff --check`: passed.
- No task-specific server TypeScript errors remain.

## Remaining limitation

The recurring billing suite retains three HTTP `401` failures for simple
non-MFA login fixtures. The failure is isolated to the billing fixture's
authentication setup; owner/tenant requests receive no usable access token.
It is not a wallet implementation failure and remains a fixture/auth regression
to correct through the dedicated MFA-authenticated fixture before that suite
can be counted green.
