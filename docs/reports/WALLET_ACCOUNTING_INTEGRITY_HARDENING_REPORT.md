# Wallet Foundation: Accounting Integrity Hardening Report

Status: COMPLETE

## Scope

This task hardened the existing financial ledger before any wallet implementation.
No wallet tables, balances, funding, transfers, payout APIs, or wallet UI were added.

## Implemented and verified

### Manual allocation concurrency

Manual and automatic allocations lock invoices and payments inside the transaction,
recalculate outstanding balances from active allocations, and reject over-allocation.
Concurrent allocations serialize on the invoice/payment rows and remain atomic with
allocation creation, invoice updates, and journal posting.

The real-Postgres suite proves:

- Competing allocations exceeding invoice outstanding allow one winner and reject the other.
- Combined allocations within outstanding are both accepted.
- Retry returns the original allocation without duplicating financial records.
- Allocation rollback leaves no partial allocation or invoice/journal changes.

### Payment reversal accounting

Payment reversal processing is transactionally consistent within the existing supported
contract:

- Full reversal reverses every active allocation across invoices.
- Partial reversal is limited to unapplied funds unless allocations are reversed first.
- Duplicate reversal references and reversal amounts beyond the reversible balance are rejected.
- Reversal failure rolls back payment, reversal, allocation, invoice, and journal records.
- Accounting reversals are recorded without representing a verified cash refund.

### Ledger invariants

Migration `205_financial_accounting_integrity.sql` provides:

- Database rejection of missing, unbalanced, or mixed-currency journal entries.
- Deferred constraint triggers that allow legitimate multi-line entries to be inserted
  within one transaction.
- A unique provider reversal index per payment and provider reference.

Journal entries and lines remain append-only under migration `134_journal_immutability.sql`.

## Verification

All accounting and payment suites passed on a fresh disposable PostgreSQL 16 database
and disposable Redis instance:

- Accounting suites: **48/48 tests passed**
- Command:
  `npx vitest run src/modules/rms/finance/ledger-integrity.test.ts src/modules/rms/finance/finance.test.ts src/modules/payments/payment-extended.test.ts`
- Migrations: **201 applied, 0 pending, drift NO**
- Database invariant tests include direct unbalanced-entry rejection and valid three-line
  balanced entry acceptance.
- `git diff --check`: passed.

The server TypeScript check has unrelated existing repository errors in Redis typing,
authentication helpers, and several test/repository nullability paths. No accounting
suite regression was reported.

## Cross-flow observations

The broader combined run passed the accounting and payment suites, while separate
existing rental/moving suites showed fixture/auth failures:

- Recurring billing returned `401` instead of expected `200/403` for authenticated
  fixtures whose MFA/login setup did not produce usable direct access tokens.
- Moving operations failed before quotation acceptance because created marketplace
  requests returned no `data.id`; this occurred independently of accounting changes.

These failures were investigated and isolated to existing test fixture/auth setup, not
accounting implementation. The accounting suites themselves use the same isolated
database and pass.

## Remaining product decision

No remaining accounting implementation defect was found.

Product approval is still required for a policy outside this task:

- Whether partial reversal of specifically allocated funds should be supported
  directly, or whether the allocation must first be reversed and then the remaining
  unapplied funds reversed.
- The separate policy and provider mechanism for actual cash refunds/disbursements.

