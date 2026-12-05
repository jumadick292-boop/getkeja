# Task 14.19 — Customer Moving Marketplace, Estimates, Quotations, Billing & Payments

## A. Final verdict

**PARTIAL.**

The real, database-backed customer billing & payment workflow is implemented and
proven end-to-end (API + DB + Flutter): a customer discovers companies (14.18),
submits a request, receives an itemised estimate, the company quotes, the
customer accepts via `accept-and-book` → exactly one moving job is created with
an immutable agreed price → a configured, itemised, tax-aware invoice is
generated idempotently → the customer pays through the existing payment
pipeline (M-Pesa/Pesapal) → a verified callback updates the correct invoice
balance and issues a receipt; the company sees the booking + payment status.
Tasks 14.14–14.18 remain intact.

PARTIAL (not COMPLETE) because: the Flutter **moving request wizard**
(step-by-step pickup/destination/property/load/add-ons) and **quotation
compare/revision-history** screens are not built (the existing generic
marketplace request form + request-detail quotation list are reused); the
**deposit** workflow is not separately modelled (existing partial-payment
support is used); card payments rely on the existing Pesapal hosted checkout
(no native card adapter).

## B. Initial audit & gap matrix (evidence)
Reusable: `invoices`/`invoice_items` (078), `payment_transactions`/
`payment_allocations` (078/133), `receipts`+`payment_callback_audit` (102),
recurring billing (131), double-entry ledger (133/134), `payment.service`
initiate/callback/finalize (101/267/516), M-Pesa Daraja/Paybill/Till + Pesapal
adapters, `outbox`+`buildDeepLink` (notification.service:94), marketplace
quotation revision model (`version_number`/`supersedes_id`), `acceptAndBook`
(14.18). Missing: invoice-on-acceptance, configurable tax, customer-owned
invoice payment, provider accepted-quotations view, Flutter moving billing.
Conflicts: `invoices`/`receipts`/`payment_transactions` had tenancy/property
NOT NULL; `payment.service` non-success branch had a `$3` param bug.

## C. Migrations added
- `156_moving_billing_tax.sql`: `tax_rates`; `invoices.customer_user_id/
  quotation_id/quotation_version/tax_rate_id/tax_breakdown/source_event`;
  unique `uq_invoices_moving_job_event`; `invoice_items.tax_amount/tax_rate`;
  relaxed `payment_transactions.property_id`, `receipts.tenant_id/property_id`.
- `157_relax_invoice_property.sql`: `invoices.property_id` DROP NOT NULL.

## D. Backend files changed
- New: `server/src/modules/moving/billing/{moving-billing.repository,
  .service}.ts`; `task-14-19-billing.test.ts`.
- `moving/marketplace/{service,controller,routes}.ts` (invoice list/detail/pay,
  provider accepted-quotations; invoice generation wired into `acceptAndBook`).
- `payments/payment.service.ts` (moving finalize branch +
  `initiateMovingInvoicePayment`; fixed non-success `$3`→`$1` bug).

## E. API endpoints added
`GET /moving/marketplace/invoices`, `GET .../invoices/:id`,
`POST .../invoices/:id/pay`, `GET .../provider/accepted-quotations`.

## F. Invoice lifecycle
On `accept-and-book` (same transaction as job creation) → `createMovingJobInvoice`:
idempotent (unique moving_job_id+source_event), itemised from the accepted
quotation snapshot, tax from `tax_rates` (unconfigured → 0 + confirmation
flag), emits `invoice.issued`. Price-list changes never alter it.

## G. Tax
`tax_rates` (jurisdiction/category/percentage/inclusive/effective dates).
Exclusive 16% on 20000 → tax 3200, total 23200 (test). None configured → 0 +
confirmation-required. Never hardcoded.

## H. Payments
`initiateMovingInvoicePayment` (customer-owned, overpayment/concurrent/ownership
guards) → existing callback `processProviderCallback` (idempotent audit,
amount match, query verification) → `finalizeMovingPayment` (invoice balance +
receipt + `payment.completed`, no property ledger). Proven: partial → paid,
duplicate callback idempotent, forged (successful=false) not paid, overpayment
rejected, cross-customer denied, receipts issued.

## I. Flutter
Datasource (invoices/pay/accepted-quotations), `customer_billing_state`,
`MovingInvoicesPage`, `MovingInvoiceDetailPage` (pay M-Pesa), provider
accepted-quotations page, routes, deep-link cases (invoice/payment/receipt/
tenant/marketplace), moving-jobs → invoices entry.

## J. Security & idempotency evidence
Cross-customer invoice access 404; cross-customer pay 403; overpayment rejected;
duplicate callback `already_processed`; forged callback no finalize; invoice
generation idempotent (one per job); accepted price immutable.

## K. Test results
- `task-14-19-billing.test.ts`: 4/4.
- Moving + marketplace + messaging: 85/85; payments: 55/55.
- Flutter moving: 15/15; `flutter analyze` no errors; `tsc` clean.
- Provider-catalogue test 19 (pre-existing, migration 107 grants
  `service_provider` `provider.catalogue.manage`) investigated, not suppressed;
  provider 61/62.

## L. External configuration
`MPESA_*`/`PESAPAL_*` for live payments (fake provider used in tests);
`GOOGLE_MAPS_*` for distance; tax rates via `tax_rates` (reviewed before
authoritative).

## M. Known limitations
No moving request wizard / quotation compare UI (reused generic); no separate
deposit model; no native card adapter; C2B providers rely on callback+shortcode.

## N. Tasks 14.14–14.18 intact
Moving suite 46/46 (fleet, drivers, compliance, marketplace).

## O. No commits made.