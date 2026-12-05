# Task 14.19-R2 — Customer Moving Request Wizard, Quotation Comparison & Revision History

**Status:** Complete
**Date:** 2026-11-28
**Scope:** Customer-facing Flutter experience for the moving marketplace, plus the minimal additive backend endpoints required to support it.

---

## 1. Objective

Complete the outstanding customer-facing Flutter functionality in Get Keja's moving marketplace: a dedicated moving request wizard, a quotation inbox, quotation details, quotation comparison, and quotation revision history — all backed by real, persisted data through the existing marketplace, quotation, acceptance, invoice and payment engines.

The existing moving and payments regression baseline (102 tests) was preserved and extended.

---

## 2. Initial Repository Audit

### Backend (already existing, reused)
- Moving company discovery and search (`GET /api/v1/moving/marketplace/search`).
- Company profiles, services, coverage, pricing, add-ons, surcharges.
- Customer moving request creation via the generic marketplace endpoint (`POST /api/v1/marketplace/requests`).
- Estimates (`POST/GET .../requests/:id/estimate(s)`).
- Quotation submission and revision with versioning and `supersedes_id` (`POST /api/v1/marketplace/provider/requests/:id/quotations`).
- Quotation acceptance and moving job creation (`POST .../requests/:id/accept-and-book`), idempotent and single-winner.
- Invoice generation, tax confirmation and deposit configuration (Task 14.19).
- M-Pesa/Pesapal payment integration.
- Moving job tracking.

### Flutter (already existing, reused)
- Moving marketplace discovery (`MovingMarketplaceSearchPage`).
- Generic marketplace request form and request detail.
- Provider quotation management and provider accepted-quotations screen.
- Moving job list/detail/tracking, invoices and invoice detail.
- Riverpod providers, Dio datasources, GoRouter, design system, en/sw localization.

### Gap Matrix

| Component | Decision |
|---|---|
| Company discovery/search | Reused |
| Request creation | Reused (`POST /marketplace/requests`) |
| Request detail + quotations | Reused (`GET /marketplace/requests/:id`) |
| Quotation submit/revise + versioning | Reused |
| `accept-and-book` | Reused |
| Invoices / payments / tax / deposit | Reused |
| Moving job tracking | Reused |
| `movingDetailsSchema` | Extended additively with wizard fields |
| Customer quotation inbox | **Added** `GET /moving/marketplace/quotations` |
| Quotation revision history | **Added** `GET .../quotations/:id/history` |
| Structured comparison | **Added** `GET .../requests/:id/quotations/compare` |
| Customer moving request wrapper | **Added** `GET .../requests/:id` |
| 6-step request wizard | **Built** |
| Quotation inbox / detail / comparison / history screens | **Built** |
| Stepper/wizard component | **Built** (none existed) |

---

## 3. Backend Changes

All additions are additive and follow existing service/repository boundaries. No SQL was placed in controllers. No ORM or new database client was introduced.

### 3.1 Schema extension (no migration)
`movingDetailsSchema` in `server/src/modules/marketplace/marketplace.schemas.ts` was extended with optional fields so the wizard can persist everything it collects:
- Pickup logistics: `pickupAddress`, `pickupTown`, `pickupEstate`, `pickupFloor`, `pickupHasLift`, `pickupVehicleAccess`, `pickupParkingRestrictions`.
- Destination logistics: `destinationTown`, `destinationEstate`, `destinationFloor`, `destinationHasLift`, `destinationVehicleAccess`, `destinationParkingRestrictions`.
- Household load: `moveType`, `householdSize`, `furniture`, `appliances`, `fragileItems`, `heavyItems`, `estimatedLoad`.
- Schedule: `timeWindow`, `flexibleDate`, `schedulingInstructions`.
- Additional services: `selectedAddOnIds`, `selectedServiceIds`.

All new fields are optional, so existing callers are unaffected.

### 3.2 New endpoints (mounted at `/api/v1/moving/marketplace`)
- `GET /requests/:requestId` — customer moving request detail (request + estimates + linked job + invoice). Ownership enforced against `service_requests.customer_user_id`.
- `GET /quotations` — customer quotation inbox (current live versions across the customer's moving requests, enriched with company name/logo/verification/rating). Backend status is the source of truth.
- `GET /quotations/:quotationId/history` — full version chain for a quotation with items.
- `GET /requests/:requestId/quotations/compare` — current live quotations for one request with line items, for side-by-side comparison.

Repository functions added in `moving-marketplace.repository.ts`; service functions in `moving-marketplace.service.ts`; controllers in `moving-marketplace.controller.ts`; routes in `moving-marketplace.routes.ts`.

---

## 4. Flutter Changes

### 4.1 Datasource
`MovingRemoteDataSource` gained `getCustomerMovingRequest`, `listCustomerMovingQuotations`, `getQuotationRevisionHistory`, `compareRequestQuotations`.

### 4.2 State (Riverpod)
`moving_wizard_state.dart` (new):
- `MovingWizardData` — immutable form model with `copyWith` and `toRequestBody`.
- `movingWizardProvider` — preserves input across back navigation.
- `movingWizardSubmitProvider` — idempotent submission; on timeout marks the attempt **uncertain** and offers `reconcile()` which re-fetches the customer's requests before any retry, so a slow success is never duplicated.
- Inbox/detail/history/comparison `FutureProvider`s.

### 4.3 Screens
- `MovingRequestWizardPage` — 6 steps (Pickup, Destination, Property & load, Schedule, Additional services, Review & submit). Each step is a stateful widget owning its controllers so text input is stable across rebuilds. Per-step validation, back navigation, preserved state, duplicate-tap guard, uncertain-submit reconciliation, and a confirmation before submission. On success navigates to the persisted request detail.
- `MovingQuotationInboxPage` — quotations grouped by status (New, Awaiting review, Revised, Accepted, Declined, Expired, Superseded).
- `MovingQuotationDetailPage` — company info, financial breakdown, terms, revision-history link, comparison link, and acceptance (enabled only for current valid quotations; blocked with a clear reason otherwise).
- `MovingQuotationComparisonPage` — horizontally scrollable `DataTable` comparing current live quotations across companies. Never ranks by cheapest; shows all configured fields.
- `MovingQuotationHistoryPage` — every version with status, validity, current badge, and a note that no revision reason was supplied when the backend stores none.

### 4.4 Routing & entry points
Routes added: `/moving/request/new`, `/moving/quotations`, `/moving/quotations/:quotationId`, `/moving/quotations/:quotationId/history`, `/moving/requests/:requestId/compare`. Entry points (new request, quotations) added to the `MovingJobsPage` app bar.

### 4.5 Localization & design
Screens use the existing design system (`AppPageFrame`, `AppCard`, `AppNotice`, `PrimaryButton`, `SecondaryButton`, `AppTextField`, `AppSectionHeader`, `AppSpacer`). Existing en/sw moving keys reused; no hardcoded prices or fake companies.

---

## 5. Integration with Existing Billing

The quotation detail and request detail link to the existing moving job, invoice and payment experience. No billing or payment logic was modified. `tax_unconfirmed` invoices are shown as not tax-final; payment blocking is explained by the existing flow. `allowProvisional` is not exposed to customers.

---

## 6. Provider Compatibility

The existing provider quotation workflow is unchanged. A company can still receive requests, view details, submit and revise quotations, view previous versions, see acceptance/decline/expiry, and view the resulting job. Drivers cannot modify company quotations. Cross-company access remains organization-scoped.

---

## 7. Testing

### Backend (real API + DB)
New file `server/src/modules/moving/task-14-19-r2-customer.test.ts` (10 tests) proves:
1. Wizard request persists all fields.
2. Request is retrievable by the owner.
3. Another customer cannot access it (403).
4. Inbox returns only the customer's quotations; cross-customer blocked.
5. Company submits + revises; previous version accessible; current identified.
6. Superseded quotation cannot be accepted (409).
7. Expired quotation cannot be accepted (409).
8. Declined quotation cannot be accepted (409).
9. Duplicate acceptance creates no second job; linked invoice has correct tax/deposit state.
10. Provider quotation access remains organization-scoped.
11. Comparison returns only current live versions with items.

### Flutter (widget tests, mocked network at the Dio boundary)
New file `Mobile/test/features/moving/moving_r2_wizard_test.dart` (6 tests): initial screen, pickup validation, step advancement with preserved state, submission + navigation, inbox grouping, empty state, revision history with current badge.

---

## 8. Results

| Suite | Result |
|---|---|
| Backend moving + payments | **112 passed** (102 baseline + 10 new) |
| Flutter R2 widget tests | **6 passed** |
| Flutter existing moving + marketplace | **25 passed** (no regressions) |
| Flutter analyze | **0 errors / 0 warnings** (info-level lints only) |
| TypeScript (`tsc --noEmit`) | **Clean** |

---

## 9. Limitations

- Map coordinate selection in the wizard uses manual latitude/longitude entry; an interactive Google Maps widget was not embedded to avoid scope creep. The route is displayed textually (pickup → destination).
- The provider-catalogue permission discrepancy noted in the brief was not investigated; no permission changes were made.

---

## 10. Confirmations

- Existing billing, tax, deposit and payment logic was preserved (payment service untouched; only additive repository/service functions added).
- No commits were made.