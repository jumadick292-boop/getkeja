# Wallet Foundation Report

Status: COMPLETE

Acceptance follow-up: completed. Real HTTP authorization integration tests were added
and isolated database verification was rerun.

## Implemented

Migration `206_wallet_foundation.sql` adds:

- `wallet_accounts` with KES-only customer, provider and property-owner purposes.
- Authoritative user or organisation ownership references.
- Property attribution for property-owner accounts.
- `wallet_ledger_entries` with positive integer-minor-unit amounts.
- Pending and available balance classes.
- Idempotent source-event constraints.
- Append-only wallet ledger enforcement.
- Deferred balance constraints preventing negative pending or available balances.
- Granular wallet permissions.

The wallet API foundation is mounted at `/api/v1/wallets`:

- Customer summary and transaction history.
- Provider summary and transaction history.
- Property-owner summary and transaction history.
- Admin account and transaction oversight behind wallet permissions.

No funding, spending, transfer, withdrawal, payout, refund, commission or wallet UI
capabilities were added.

## Ownership behavior

- Customer wallets are derived exclusively from the authenticated user.
- Organisation-owned provider profiles derive the organisation as owner.
- Individual provider profiles derive the provider user as owner.
- Property-owner wallets derive owner references from active property ownership records.
- Property managers do not become owners.
- Joint ownership and ambiguous or unsupported ownership fail closed.

## Pending versus available

Pending earnings are stored in the `pending` balance class and are excluded from
the `available` balance. The implementation does not add a provider release trigger;
an existing fulfilment/customer-confirmation contract was not inventoried as
authoritative enough to automate earnings release.

## Acceptance authorization evidence

The HTTP integration suite proves successful and denied cases for:

- Authenticated customer wallets; client-supplied owner identifiers do not change the owner.
- Organisation-owned and individual provider ownership derivation.
- Organisation owner/admin roles versus ordinary organisation membership.
- Individual property-owner access.
- Property-manager and outsider landlord denial.
- Joint ownership fail-closed behavior.
- Moderator denial and financial-admin oversight access.

Exact acceptance commands:

- `npx vitest run src/modules/wallets/wallet.authorization.integration.test.ts`
- `npx vitest run src/modules/wallets/wallet.test.ts`
- `npx vitest run src/modules/rms/finance/ledger-integrity.test.ts src/modules/rms/finance/finance.test.ts src/modules/payments/payment-extended.test.ts`
- `NODE_OPTIONS=--max-old-space-size=4096 npm run typecheck`

Organisation members in `owner` or `admin` roles require the
`wallet.organisation.view` permission. Ordinary members are denied even when they
hold active organisation membership.

## Corrections and reconciliation

Migration `207_wallet_correction_constraint.sql` rejects any wallet entry using an
ambiguous `correction` direction. Corrections must use explicit compensating
`debit` or `credit` entries. No mutable wallet balance projection is used; balances
are calculated from append-only wallet ledger records.

## Unresolved business contracts

- Provider earnings release: no authoritative lifecycle event is presently
  implemented in the wallet service. Pending earnings remain disabled for release.
- Joint property ownership: existing ownership shares are preserved in ownership
  records, but no distribution rule is implemented. Joint-owner property access fails
  closed.
- Organisation finance roles: only organisation `owner` and `admin` membership roles
  are permitted to view organisation-owned wallet financial information.
- Unsupported owner/purpose combinations: joint owners and ambiguous provider or
  property ownership remain unsupported.

## Verification

- Fresh disposable PostgreSQL 16 database and Redis instance.
- Migration status: **203 registered/applied, 0 pending, drift NO**.
- Wallet HTTP integration tests: **5/5 passed**.
- Wallet behavior tests: **8/8 passed**.
- Existing accounting suites: **48/48 passed**.
- Database constraints and foreign keys verified for wallet tables.
- New wallet indexes verified.
- `git diff --check`: passed.
- No wallet-specific TypeScript errors were reported.
- Repository-wide TypeScript check still reports unrelated existing errors outside
  wallet and accounting files.

## Remaining product decisions

- Define the authoritative provider-earnings release event.
- Define permitted joint-owner financial distribution.
- Define a future funding/spending/withdrawal journal contract.
