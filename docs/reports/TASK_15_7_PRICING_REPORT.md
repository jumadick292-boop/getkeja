# Task 15.7 — Unified Property Rental Models, Pricing, Deposits, Charges & Sale Price Architecture

**Status:** Complete
**Date:** 2026-11-29
**Scope:** Additive, category-aware advertised-pricing architecture across residential, commercial, student, short-stay, whole-property, inventory-unit and sale listings, with structured deposits/charges and utility arrangements, inventory-scoped pricing, correct house-seeker presentation, and full preservation of contractual rent, tenancy, invoice, payment and accounting workflows. No duplicate financial system introduced. No commits made.

---

## 1. Final Verdict

**COMPLETE.** Providers can configure accurate, inventory-scoped advertised prices and charges across all supported categories; house seekers see correct pricing units and disclosed charges; and existing contractual rent, tenancy, invoice, payment and accounting workflows remain intact. Advertised pricing is now a first-class structured layer (`property_pricing`) distinct from contractual rent (`tenancies.rent_amount`), invoices, deposits held and payments.

---

## 2. Initial Pricing & Financial Architecture Audit

Audited `properties`, `property_listings`, `units`, `tenancies`, `property_inventory_units`, `student_rooms`/`student_beds`, `short_stay_availability`, residential/commercial/short-stay detail JSONB, invoices/payments/receipts/ledger/deposits, rental applications/proposals, and Flutter pricing. Findings (file:line):

- **Advertised price (rental):** `property_listings.rent_amount` + `pricing_frequency` (084 CHECK limited to `monthly|weekly|annual|sale`); property-level JSONB `advertisedPrice` in residential/commercial/short-stay details.
- **Contractual rent:** `tenancies.rent_amount` (044, `chk_rent_positive`); operational baseline `units.rent_amount`.
- **Deposit requirement vs held:** advertised `property_listings.deposit_amount`; contractual `tenancies.deposit_amount`; held/paid `tenancies.deposit_paid` + `tenant_deposits` (expected/received/outstanding/status).
- **Charges:** no generic charges table; `invoice_items.charge_type` enum (financial) + short-stay JSONB keys (cleaningFee, etc.).
- **Pricing subject linkage:** `property_listings.unit_id`→units; `student_rooms`/`student_beds`; `property_inventory_units.rms_unit_id`/`inventory_unit_id` (164). No price on inventory unit.
- **Currency:** `CHAR(3) DEFAULT 'KES'`; amounts `DECIMAL(12,2)` (numeric, not minor units).

**Decision:** The legacy `pricing_frequency` CHECK cannot express the full category-aware set (daily/nightly/quarterly/half-yearly/semester/academic_term/one_time) and has no basis/charges/utilities structure. Rather than widen that constraint (risky, used by discovery), an **additive `property_pricing` catalog** was introduced for advertised pricing, leaving all financial tables untouched.

---

## 3. Pricing Model & Data Relationships

```
properties (1)──< property_pricing (advertised, inventory-scoped)
                      subject_type ∈ {property, inventory_unit, student_room,
                                       student_bed, short_stay, commercial_space, land}
                      subject_id → the subject row (polymorphic; app-validated)
                      listing_intent ∈ {rent, sale}
                      amount, currency, price_basis, price_frequency, negotiable
                      charges JSONB, utilities JSONB, notes, status
```
- Distinct from: `tenancies.rent_amount` (contractual), `units.rent_amount` (operational), `property_listings.rent_amount` (legacy advertised), `invoices`/`payment_transactions`/`tenant_deposits` (financial).
- One active price per (property, subject, intent) via partial unique index.

---

## 4. Migration Names & Application Status

- `165_property_pricing.sql` — **applied** (`npm run migrate up` → "Applied 1 migration(s): property_pricing"). Additive/repeatable. Adds `property_pricing` with CHECK constraints (amount ≥ 0, valid subject_type/intent/basis/frequency/status), partial unique index `uq_property_pricing_active_subject`, lookup indexes, `updated_at` trigger. No existing columns/records dropped; legacy `property_listings.pricing_frequency` CHECK unchanged.

---

## 5. Category-Specific Pricing Rules (`pricing.ts`)

- **Residential rent:** bases per_property/per_unit/per_room; freqs weekly/monthly/quarterly/half_yearly/annually/one_time.
- **Commercial rent:** bases per_property/per_unit/per_sqm; freqs monthly/quarterly/half_yearly/annually/one_time; service/common-area/security/parking charges.
- **Student:** bases per_property/per_room/per_bed/per_person; freqs weekly/monthly/semester/academic_term/one_time. Bed price never derived by dividing room price.
- **Short-stay:** bases per_property/per_unit/per_room/per_person; freqs nightly/weekly/monthly/one_time; cleaning/extra-guest/deposit charges.
- **Sale:** freqs sale/one_time only; bases per category (land adds per_acre/per_hectare/per_sqm). Sale price never shown as rent.
- `validatePropertyPricing` enforces non-negative amount, 3-letter currency, known basis/frequency, intent↔frequency consistency (no sale freq for rent, no rent freq for sale), category applicability, and charge/utility validity.

---

## 6. Inventory-Level Pricing Behavior

`subject_type='inventory_unit'` + `subject_id`→`property_inventory_units.id` prices a single rentable unit; `subject_type='property'` (subject_id NULL) prices the whole property. A property-level price never replaces unit-level prices (separate rows). Student room/bed and short-stay subjects price those specialized inventories. The listing detail resolves the unit price via `property_inventory_units.rms_unit_id = listing.unit_id`, else the property price.

---

## 7. Deposit & Additional-Charge Behavior

`charges` JSONB entries: `{ type, name?, amount, currency?, frequency?, mandatory, includedInPrice, description? }`. Charge types: security_deposit, rent_deposit, booking_deposit, service_charge, utility_charge, cleaning_fee, maintenance_contribution, parking, extra_guest_charge, other. Configuring a charge creates **no** financial transaction — an advertised deposit is not money held; a service charge is not an invoice (verified: no `tenant_deposits`/`invoices`/`tenancies` rows created).

---

## 8. Utility Arrangement Behavior

`utilities` JSONB maps utility→`{ arrangement, fixedCharge?, currency?, notes? }`; arrangement ∈ included/billed_separately/metered/shared_allocation/fixed_charge/not_applicable/provider_defined. Utilities: electricity/water/internet/gas/waste/security/cleaning/common_area_maintenance. Meter readings, utility billing, tenant invoices and payment allocations are untouched.

---

## 9. Backend Endpoints & Validation

Routes (landlord.routes.ts), all behind `assertPropertyAccess` (owner/assignment/org, IDOR-safe):
- `GET /properties/:propertyId/pricing` — active prices for a property.
- `POST/GET/PATCH/DELETE /pricing[/:pricingId]`.

Validation: Zod schemas (`createPropertyPricingSchema`, etc.) + `validatePropertyPricing` (category-aware, via the property's `market_category`). Duplicate active subject+intent → 409 (unique-violation → `ConflictError`). No SQL in controllers; no ORM; no duplicate financial tables. Partial updates re-validate the merged row.

---

## 10. Flutter Workflows & Screens

- `pricing_form_logic.dart` — category-aware `allowedFrequencies`/`allowedBases`/`defaultFrequency`/`defaultBasis`, `validatePricingForm`, `formatPriceLabel` (e.g. "KSh 15,000 per month", "KSh 8,000 per bed per month", "KSh 12,000,000").
- `inventory_remote_datasource.dart` — `getPricing`/`createPricing`/`updatePricing`/`deletePricing` with error mapping (403→Forbidden, 409/404→ServerException).
- `inventory_state.dart` — `propertyPricingProvider`.
- `property_pricing_page.dart` — rent/sale toggle, category-aware basis/frequency dropdowns, amount, security deposit, negotiable, live price preview, validation; advertised pricing only.
- Route `/landlord/properties/:propertyId/pricing` (auth-guarded). Uses existing Riverpod/Dio/GoRouter/design system; not a second property wizard.

---

## 11. House-Seeker Discovery Presentation

`getPublicListingById` now returns a structured `pricing` object `{ amount, currency, priceBasis, priceFrequency, negotiable, charges, utilities }` for the listing's subject (unit via `rms_unit_id`, else property), falling back to legacy `rent_amount`/`pricing_frequency`. Legacy fields remain and do not contradict (verified: structured amount 15000 == legacy rentAmount 15000, both monthly). Unpublished listings remain 404. `formatPriceLabel` semantics prevent bed-as-room, per-person-as-property, sale-as-rent, and hidden mandatory charges.

---

## 12. RMS & Financial Integrity Evidence

- Configuring pricing creates **no** invoice, tenancy, deposit transaction or payment (verified by before/after counts).
- `tenancies.rent_amount`, `units.rent_amount`, `invoices`, `payment_transactions`, `rent_ledger_entries`, `tenant_deposits` untouched.
- Legacy `property_listings.pricing_frequency` CHECK unchanged (still rejects `nightly` → 400).
- An advertised price is not an approved tenancy; an advertised deposit is not a payment; a configured charge is not an invoice.

---

## 13. Security Checks

- Ownership + delegated assignment checks on every pricing endpoint; cross-property IDOR → 403 (verified).
- Server-side category-aware validation independent of client; strict Zod schemas.
- Client-supplied property/subject IDs verified against the property.
- No secrets logged; audit columns recorded.

---

## 14. Exact Test Commands & Results

Backend (new):
```
cd server && NODE_OPTIONS=--max-old-space-size=8192 npx vitest run src/modules/property/task-15-7-pricing.test.ts
```
Result: **17 tests passed** (taxonomy, category rules, validation, schema/migration, create/read, negative/inapplicable rejection, sale-as-rent rejection, duplicate 409, commercial per-sqm, student per-bed/semester, short-stay nightly, land per-acre sale, IDOR 403, public response + legacy consistency, unpublished 404, RMS/financial preservation, legacy constraint unchanged).

Backend (full regression):
```
cd server && NODE_OPTIONS=--max-old-space-size=8192 npx vitest run \
  src/modules/landlord src/modules/listings src/modules/house-seeker src/modules/property
```
Result: **13 files, 315 tests passed** (was 298; +17).

Flutter (new):
```
cd Mobile && flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 \
  test/features/property_management/pricing_test.dart
```
Result: **18 tests passed** (category frequencies/bases, validation, label formatting incl. per-bed/nightly/sale/per-sqm, datasource create/update/409/403).

Flutter (full regression):
```
cd Mobile && flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 \
  test/features/property_management/ test/features/house_seeker/
```
Result: **181 tests passed** (was 163; +18).

---

## 15. TypeScript & Flutter Analyzer Results

- `flutter analyze` on new pricing files: **no errors** (remaining items are pre-existing style infos).
- `tsc --noEmit`: **0 errors in Task 15.7 files** (landlord schema/repository/controller/routes, pricing.ts, house-seeker.repository, task-15-7 test). 20 pre-existing errors remain in unrelated files (`landlord-r2-integration.test.ts`, `rms/statements/*`, `tenant/tenant.repository.ts`) — same set noted in 15.4–15.6, not introduced here.

---

## 16. Known Limitations & Carry-Forward

- **Localization:** pricing labels hardcoded English (mirrors 15.2–15.6); en/sw deferred.
- **Deferred:** rent collection, recurring invoice generation, deposit holding/refund lifecycle, dynamic short-stay pricing, booking payments, sale settlement/conveyancing, commercial lease accounting, tax settlement, new payment gateways.
- **Legacy migration:** existing listings keep legacy `rent_amount`/`pricing_frequency`; structured `property_pricing` is additive and takes precedence in the detail response when present. A future backfill of legacy listings into `property_pricing` is deferred.
- Discovery cards still surface legacy `rentAmount`; structured `pricing` is on the detail response (card enrichment deferred).
- Carry-forward register from 15.1–15.6 retained (audience applicability, legacy classification mapping, listing-edit classification verification, wizard e2e, student/short-stay localization, RMS/semester/billing follow-ups, mixed-use inventory discovery labels, commercial lease, bulk import/export, unrelated TS errors).

---

## 17. Changed Files

Backend:
- `server/src/db/migrations/165_property_pricing.sql` (new, applied)
- `server/src/modules/property/pricing.ts` (new)
- `server/src/modules/property/task-15-7-pricing.test.ts` (new)
- `server/src/modules/landlord/landlord.schema.ts` (pricing schemas + renamed to avoid collision)
- `server/src/modules/landlord/landlord.repository.ts` (pricing CRUD)
- `server/src/modules/landlord/landlord.controller.ts` (pricing controllers)
- `server/src/modules/landlord/landlord.routes.ts` (pricing routes)
- `server/src/modules/house-seeker/house-seeker.repository.ts` (structured `pricing` on detail)

Flutter:
- `Mobile/lib/features/property_management/presentation/state/pricing_form_logic.dart` (new)
- `Mobile/lib/features/property_management/presentation/pages/property_pricing_page.dart` (new)
- `Mobile/lib/features/property_management/data/datasources/inventory_remote_datasource.dart` (pricing methods)
- `Mobile/lib/features/property_management/presentation/state/inventory_state.dart` (propertyPricingProvider)
- `Mobile/lib/app/router/app_router.dart` (pricing route + import)
- `Mobile/test/features/property_management/pricing_test.dart` (new)

---

## 18. Confirmation

No commits were made. All changes are additive; existing RMS `units`, `tenancies`, invoices, payments, deposits and accounting remain valid and unaltered. No functionality is represented only by a UI field or placeholder — every pricing/charge/utility capability is persisted, validated server-side, and exposed through the API and discovery response.