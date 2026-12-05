# GetKeja RMS — Payment Reconciliation & Receipts (Task 14.3)

Status: implemented. Reuses existing payment/ledger/allocation/receipts infra.
No second payment system, no second ledger, no fabricated settlement records.

## Lifecycle terminology
1. **Payment initiation** — `payment_transactions` row created (status pending).
2. **Provider confirmation** — provider (Daraja/Pesapal) confirms via callback/API.
3. **Internal verification** — authoritative `payment_transactions.status='completed'`
   (only the existing verification path sets this).
4. **Ledger posting** — `postVerifiedPayment` writes balanced journal entries
   (Task 14.2), idempotent per payment.
5. **Invoice allocation** — `payment_allocations` (active) + invoice balance derived.
6. **Provider settlement** — provider balance settlement. **Not implemented by any
   provider API** (Daraja/Pesapal expose status queries, not statement/settlement
   exports). Settlement reconciliation is therefore **pending external evidence**.
7. **Reconciliation** — matching imported provider EVIDENCE to internal
   transactions/ledger; produces matches + exceptions. Never changes verification.
8. **Reconciliation exception** — an auditable discrepancy needing review.
9. **Resolution** — authorized assign/resolve/reject with an audit trail.

A verified payment is **not** a settled provider balance; invoice paid status is
derived from the ledger/allocations, never from a provider callback alone.

## Reconciliation states
- `pending` — batch imported, not yet run.
- `processing` — run in progress (row-locked; concurrent runs serialize).
- `completed` — run finished (counts recorded).
- `failed` — run errored (last_error recorded).
Exception states: `open`, `under_review`, `resolved`, `rejected`.
Match confidence: `exact` (provider ref), `high` (order ref), `review` (amount context, unique only).

## Matching rules (deterministic, no amount-only merges)
1. Exact `provider_transaction_id` (provider reference) → `exact`.
2. Exact `provider_order_ref` == internal `transaction_reference` → `high`.
3. Amount + currency + provider context, **only if exactly one candidate** → `review`.
   Ambiguous (0 or >1) → unmatched (never auto-merged).
Amount/currency mismatch → exception (`amount_mismatch`/`currency_mismatch`), no match.
Every match records method, confidence, amounts, actor, batch. Unique on
`provider_transaction_id` prevents duplicate matches.

## Data model (migration 136)
- `reconciliation_batches`, `provider_transactions` (evidence; unique
  `(provider, provider_transaction_id)`), `reconciliation_matches` (unique per
  provider record), `reconciliation_exceptions`, `reconciliation_exception_actions`.
- Receipts (102) extended: `status` (issued|superseded|void), `superseded_by`,
  `correction_of`; DB trigger freezes financial content (corrections create a new
  superseding receipt; reversals void).
Imported evidence never posts to the ledger. Corrections use existing audited
mechanisms; posted journals are never mutated (migration 134 append-only).

## Provider evidence sources
- **Daraja (M-Pesa)**: STK Push + C2B callbacks; `queryTransactionStatus` exists.
  No statement/settlement export → CSV/manual evidence import only.
- **Pesapal**: API 3.0 verification flow; order/tracking refs. No settlement export.
- Import format: JSON rows `{providerTransactionId, providerOrderRef?, amount,
  currency, providerStatus?, providerTime?, payerReference?, raw?}`. Payer data is
  masked; `raw` is redacted. Imported rows are idempotent on provider+txn ref.

## Exception types
`provider_success_no_internal`, `internal_no_provider` (via unmatched),
`amount_mismatch`, `currency_mismatch`, `duplicate_reference` (import dedupe),
`missing_ledger_posting`, `duplicate_ledger_posting`, `unallocated_payment`,
`settlement_discrepancy` (reserved; settlement unsupported).

## APIs (under /api/v1/rms/finance)
- `reconciliation/batches/import` (POST, finance admin)
- `reconciliation/batches` (GET), `/batches/:id` (GET), `/batches/:id/run` (POST)
- `/batches/:id/matches`, `/batches/:id/unmatched` (GET)
- `reconciliation/exceptions` (GET), `/exceptions/:id` (GET),
  `/exceptions/:id/assign|resolve|reject` (POST)
- `receipts` (GET; tenant own or `?propertyId` landlord), `/receipts/:id` (GET),
  `/receipts/:id/correct`, `/receipts/:id/void` (POST)

## Authorization
- Import/run/resolve/reject: `financial_admin` platform role or system role.
- Receipts: tenant own, or landlord/manager with property access (`canAccessProperty`).
- Caretakers get no financial permission from operational access. IDOR covered by tests.

## Receipts
Issued only for verified payments (existing `createReceipt` in finalize). Retrieval
returns received vs allocated vs unapplied + per-invoice allocation breakdown.
Receipt numbers unique; repeat retrieval identical; content immutable (DB trigger);
corrections create a superseding receipt; reversals void. `receipt.corrected`
outbox event notifies the tenant.

## Operational monitoring / retry
Reconciliation is batch-based and idempotent; re-running a completed batch is a
no-op unless `force`. Failures record `last_error`; safe manual retry via
`/batches/:id/run`. The existing `mpesa-reconciliation.worker` continues to
reconcile pending Daraja payments via status API (separate concern).

## Limitations
- No provider statement/settlement API → settlement reconciliation pending external
  evidence; no settlement records are fabricated.
- Import is JSON/CSV-row based (no binary provider file parser); PDF receipt
  rendering reuses the existing signed-URL download (no new PDF dependency).
- `internal_no_provider` and `duplicate_ledger_posting` are represented by
  unmatched/append-only guarantees; dedicated detection can be added when needed.