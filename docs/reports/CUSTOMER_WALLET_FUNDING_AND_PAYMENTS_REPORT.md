# Customer Wallet Funding and Wallet-to-Invoice Payments Report

Status: COMPLETE

## Implemented

Migration `208_customer_wallet_funding_payments.sql` adds:

- Customer wallet funding attempts linked to existing payment transactions.
- KES-only STK and Pesapal funding initiation.
- Provider transaction, callback, and funding-status audit fields.
- A `WALLET_FUNDS` double-entry ledger account.
- `wallet` as a supported payment provider for wallet-funded invoice payments.
- Nullable property scope for wallet funding payment transactions.

Migration `209_wallet_projected_balance_guard.sql` removes an unsafe projected
wallet trigger and leaves debit enforcement to the transaction repository, which
locks the wallet account and recalculates available balance before insertion.

## API

The authenticated `/api/v1/wallets/customer` API now supports:

- `GET /summary`
- `GET /transactions`
- `POST /funding`
- `GET /funding/:fundingAttemptId`
- `GET /invoices/eligible`
- `POST /invoices/pay`

Paybill and Till are deliberately not enabled for wallet funding because they
cannot be securely associated with an authenticated customer funding intent.

## Accounting

- Verified STK/Pesapal funding posts `Dr CASH / Cr WALLET_FUNDS`.
- The immutable wallet ledger receives an available credit exactly once.
- Wallet invoice payment posts a debit wallet entry and
  `Dr WALLET_FUNDS / Cr RENTAL_RECEIVABLE`.
- Invoice allocation, balance update, journal, payment transaction and receipt
  are committed atomically.
- Duplicate funding callbacks and duplicate wallet payment requests are idempotent.

## Flutter

A customer `/wallet` screen provides:

- Available and pending balances.
- M-Pesa STK/Pesapal funding entry.
- Funding status initiation feedback.
- Eligible invoice selection and payment confirmation.
- Transaction history.

## Verification

- Wallet suites: **17/17 passed**.
- Accounting/payment regressions: **48/48 passed**.
- Migrations: **205 applied, 0 pending, drift NO**.
- `git diff --check`: passed.
- Server wallet-specific TypeScript check: no wallet-specific errors.
- Wallet suites: **17/17 passed**.
- Accounting/payment regressions: **48/48 passed**.
- Targeted Flutter wallet analysis: no errors; one framework deprecation info for
  `package:flutter/material.dart` in the new page.
- Repository-wide TypeScript check retains unrelated pre-existing errors outside
  this task.

## Reconciliation evidence

The funding test proves pending remains 0, verified callback credits exactly once,
and duplicate callback delivery does not duplicate the credit.

The wallet spending test proves:

- Customer ownership authorization.
- Insufficient and overpayment rejection.
- Duplicate wallet debit idempotency.
- Invoice paid/outstanding projection reconciliation.
- Concurrent wallet debits preserve a non-negative available balance.

## Remaining limitations

- Pesapal and M-Pesa callback/provider verification require live adapter
  credentials for production confirmation.
- Paybill/Till remain excluded until a secure authenticated funding-intent
  association exists.
- Actual wallet funding, settlement and disbursement remain provider-controlled
  by verified callback evidence, not client initiation.
- Actual cash refunds and disbursements remain out of scope.
