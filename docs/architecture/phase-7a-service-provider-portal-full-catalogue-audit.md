# Phase 7A - Service Provider Portal Full Catalogue and Workflow Audit

**Audit date:** 2026-12-02
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`
**Branch / HEAD:** `main` / `ae828a56698f8d5bd168220d3e9de0a650d036b8`
**Mode:** Read-only audit

## 1. Executive summary

Get Keja has one shared Service Provider portal with a broad provider catalogue, but implementation is uneven.

The authoritative catalogue contains:

- **18 service domains**
- **58 seeded category IDs**

The exact seed calculation is:

| Source seed | Category IDs |
|---|---:|
| `107_provider_service_catalogue.sql` moving/garbage/laundry | 26 |
| `109_service_marketplace.sql` marketplace categories | 18 |
| `112_mandatory_marketplace_categories.sql` | 4 |
| `116_garbage_marketplace_categories.sql` | 5 |
| `118_laundry_marketplace_categories.sql` | 5 |
| **Total** | **58** |

The migrations contain 58 category seed insert IDs, but three later IDs reuse legacy IDs:
`garbage_recycling`, `garbage_commercial` and `laundry_bedding`. Because the seeds use
`ON CONFLICT`, the resulting unique active category table has **55 category rows**.

The 58 category IDs are not a count of operationally complete product features. The actual implementation split is:

- Moving: strongest implementation, including dedicated marketplace, jobs, assessments, staff, fleet, payments and mobile screens.
- Garbage: dedicated job/agreement/occurrence operations exist, with category seeds and Mobile screens.
- Laundry: dedicated quotation-driven order operations, item intake, inspections and handovers exist.
- Cleaning: dedicated cleaning operation module and Mobile customer/provider detail surfaces exist.
- Home maintenance: dedicated maintenance/inspection/work-plan operations exist.
- Installation: dedicated assessment/equipment/testing/commissioning operations exist.
- Finishing: dedicated assessment/work-plan/material/inspection operations exist.
- Generic marketplace categories: quotation/request/progress lifecycle exists, but most do not have category-specific operational modules.
- TV, CCTV and television categories: **not present**.

There is no general provider package system. Offerings support title, description, capabilities and one fixed/starting/per-unit/hourly/custom price configuration, but no package, inclusion, add-on catalogue or package-order lifecycle. Moving has a separate add-on/surcharge model, not a general package system.

## 2. Repository and preflight

- Repository root: `/home/jamal/Desktop/collab/get-keja-repo`
- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Staged tracked paths: 6
- Unstaged tracked paths: 301
- Untracked paths: 948

No staged, unstaged or untracked file was modified or removed during this audit.

Relevant existing reports:

- `docs/architecture/phase-6c-1-landlord-critical-remediation.md`
- `docs/architecture/phase-6c-2-landlord-security-financial-integrity-verification.md`
- `docs/architecture/phase-6c-3-organization-access-and-test-readiness-audit.md`
- `docs/architecture/phase-6c-4-organization-authorization-and-isolated-regression.md`
- `docs/architecture/flutter-architecture.md`
- `docs/architecture/backend-architecture.md`

## 3. Catalogue source of truth

The authoritative source is the PostgreSQL seed/migration chain:

1. `107_provider_service_catalogue.sql` creates the `service_domain`, `service_categories`, `service_capabilities`, provider offering, capability and pricing tables.
2. `108_marketplace_service_domains.sql` adds the home-service domain enum values.
3. `109_service_marketplace.sql` seeds 18 marketplace categories.
4. `111_marketplace_network_solar_domains.sql` adds networking and solar domains.
5. `112_mandatory_marketplace_categories.sql` seeds Wi-Fi, Internet, solar and painting/decorating categories.
6. `116_garbage_marketplace_categories.sql` seeds five additional garbage categories.
7. `118_laundry_marketplace_categories.sql` seeds five additional laundry categories.

The service domain enum is typed in `provider-catalogue.types.ts`. Its 18 values are:

`moving`, `garbage`, `laundry`, `cleaning`, `plumbing`, `electrical`, `hvac`, `pest_control`, `landscaping`, `carpentry`, `painting`, `roofing`, `flooring`, `tiling`, `appliances`, `networking`, `solar`, `general`.

The provider discovery screen is **not** the source of truth: it exposes only moving, laundry and garbage in its dropdown. The marketplace browse page obtains the real service categories from `/api/v1/marketplace/categories`.

## 4. Exact category inventory

Status labels:

- **IMPLEMENTED AND VERIFIED** - isolated/source and Mobile evidence is strong.
- **IMPLEMENTED BUT SOURCE-ONLY** - backend/mobile source exists, no isolated runtime proof.
- **PARTIALLY IMPLEMENTED** - generic or dedicated workflow exists but material category-specific capability is incomplete.
- **MISSING** - no actual category/workflow in source.
- **BROKEN** - source indicates a confirmed blocker.
- **PRODUCT DECISION REQUIRED** - policy/product choice is unresolved.

### Moving domain

| Category ID | Name | Status | Evidence |
|---|---|---|---|
| `moving_household` | Household moving | IMPLEMENTED AND VERIFIED | Moving operations, marketplace, fleet, Mobile and tests |
| `moving_apartment` | Apartment moving | IMPLEMENTED BUT SOURCE-ONLY | Seeded; moving operations use categoryId but category-specific UI is generic |
| `moving_office` | Office moving | IMPLEMENTED BUT SOURCE-ONLY | Seeded; moving marketplace and job engine |
| `moving_commercial` | Commercial moving | IMPLEMENTED BUT SOURCE-ONLY | Seeded; moving marketplace and job engine |
| `moving_local` | Local moving | IMPLEMENTED AND VERIFIED | Moving marketplace search, coverage routes and tests |
| `moving_long_distance` | Long-distance moving | IMPLEMENTED AND VERIFIED | Coverage/pricing/estimate implementation |
| `moving_furniture` | Furniture transport | IMPLEMENTED BUT SOURCE-ONLY | Seeded; moving scope accepts category-specific details |
| `moving_appliance` | Appliance transport | IMPLEMENTED BUT SOURCE-ONLY | Seeded; moving scope can handle appliance category |
| `moving_packing` | Packing and unpacking | IMPLEMENTED BUT SOURCE-ONLY | Seeded capability and dedicated moving workflow |
| `moving_loading` | Loading and unloading | IMPLEMENTED BUT SOURCE-ONLY | Seeded; moving workflow scope |

### Garbage domain

| Category ID | Name | Status | Evidence |
|---|---|---|---|
| `garbage_residential` | Residential waste collection | PARTIALLY IMPLEMENTED | Legacy seed plus dedicated garbage jobs |
| `garbage_commercial` | Commercial waste collection | PARTIALLY IMPLEMENTED | Legacy seed plus dedicated garbage jobs |
| `garbage_estate` | Apartment/estate collection | PARTIALLY IMPLEMENTED | Legacy seed and recurring agreement model |
| `garbage_scheduled` | Scheduled collection | PARTIALLY IMPLEMENTED | Recurring agreement/occurrence implementation |
| `garbage_one_time` | One-time collection | PARTIALLY IMPLEMENTED | One-time garbage job implementation |
| `garbage_bulk` | Bulk waste collection | PARTIALLY IMPLEMENTED | Dedicated garbage job, but category-specific payload is generic |
| `garbage_recycling` | Recycling collection | PARTIALLY IMPLEMENTED | Dedicated seed; category details generic |
| `garbage_household` | Household garbage collection | PARTIALLY IMPLEMENTED | Added marketplace category; dedicated garbage jobs |
| `garbage_bulky` | Bulky waste pickup | PARTIALLY IMPLEMENTED | Dedicated category and generic job payload |
| `garbage_organic` | Organic / green waste | PARTIALLY IMPLEMENTED | Dedicated category and generic job payload |

The union of legacy and later garbage seed IDs contains **10 unique category IDs**. The later seeds use `garbage_recycling` and `garbage_commercial`, both of which already existed in migration 107, so `ON CONFLICT` produces no duplicate rows.

### Laundry domain

| Category ID | Name | Status | Evidence |
|---|---|---|---|
| `laundry_washing` | Washing | PARTIALLY IMPLEMENTED | Legacy seed and dedicated laundry order |
| `laundry_drying` | Drying | PARTIALLY IMPLEMENTED | Legacy seed and dedicated stage model |
| `laundry_ironing` | Ironing | PARTIALLY IMPLEMENTED | Legacy seed; later ironing category is separate |
| `laundry_dry_cleaning` | Dry cleaning | PARTIALLY IMPLEMENTED | Legacy and later marketplace category |
| `laundry_folding` | Folding | PARTIALLY IMPLEMENTED | Legacy seed and processing stages |
| `laundry_bedding` | Bedding and linen cleaning | PARTIALLY IMPLEMENTED | Legacy and later marketplace category |
| `laundry_household` | Household laundry | PARTIALLY IMPLEMENTED | Legacy category |
| `laundry_commercial` | Commercial laundry | PARTIALLY IMPLEMENTED | Legacy category |
| `laundry_pickup_delivery` | Pickup and delivery | PARTIALLY IMPLEMENTED | Fulfillment/handovers exist |
| `laundry_wash_fold` | Wash & Fold | PARTIALLY IMPLEMENTED | Marketplace category + laundry order |
| `laundry_dry_clean` | Dry Cleaning | PARTIALLY IMPLEMENTED | Later distinct ID, dedicated laundry operations |
| `laundry_iron_only` | Ironing & Pressing | PARTIALLY IMPLEMENTED | Later distinct ID, dedicated laundry operations |
| `laundry_textile` | Household Textiles | PARTIALLY IMPLEMENTED | Marketplace category, no textile-specific form |

The union contains **13 unique laundry category IDs**. Later seed `laundry_bedding` conflicts with the legacy ID and creates no duplicate row.

Unique laundry rows: 13 because `laundry_bedding` conflicts and later seed overwrites no row. Earlier 9 + later 5 - 1 duplicate =13.

### Cleaning/marketplace domains

| Category ID | Name | Status | Evidence |
|---|---|---|---|
| `clean_home` | Home cleaning | PARTIALLY IMPLEMENTED | Marketplace lifecycle and dedicated cleaning operations |
| `clean_deep` | Deep cleaning | PARTIALLY IMPLEMENTED | Marketplace + cleaning operations |
| `clean_office` | Office cleaning | PARTIALLY IMPLEMENTED | Marketplace + cleaning operations |
| `plumbing_general` | Plumbing | PARTIALLY IMPLEMENTED | Category form + home-maintenance operations |
| `plumbing_emergency` | Emergency plumbing | PARTIALLY IMPLEMENTED | Generic emergency details; dedicated maintenance module |
| `electrical_general` | Electrical | PARTIALLY IMPLEMENTED | Category form + home-maintenance operations |
| `electrical_wiring` | Wiring and rewiring | PARTIALLY IMPLEMENTED | Category form; no electrical-specific mobile operation page found |
| `hvac_service` | HVAC service | PARTIALLY IMPLEMENTED | Strict category details in marketplace; no dedicated HVAC screen |
| `pest_control_general` | Pest control | PARTIALLY IMPLEMENTED | Strict category details absent? Generic fallback only |
| `landscaping_general` | Landscaping | PARTIALLY IMPLEMENTED | Generic marketplace request |
| `gardening` | Gardening | PARTIALLY IMPLEMENTED | Generic marketplace request |
| `carpentry` | Carpentry | PARTIALLY IMPLEMENTED | Finishing operations backend may accept category ID, but Mobile does not expose dedicated category workflow |
| `painting` | Painting | PARTIALLY IMPLEMENTED | Generic category plus finishing operations |
| `painting_decoration` | Painting & Decoration | PARTIALLY IMPLEMENTED | Category-specific form and finishing operations backend |
| `roofing` | Roofing | PARTIALLY IMPLEMENTED | Generic marketplace request; no roofing-specific Mobile workflow |
| `flooring` | Flooring | PARTIALLY IMPLEMENTED | Finishing-adjacent backend but no dedicated confirmed category mapping |
| `tiling` | Tiling | PARTIALLY IMPLEMENTED | Finishing-adjacent backend but no dedicated confirmed category mapping |
| `appliance_repair` | Appliance repair | PARTIALLY IMPLEMENTED | Generic marketplace request/details |
| `handyman` | Handyman | PARTIALLY IMPLEMENTED | Generic marketplace request |

### Networking and solar domains

| Category ID | Name | Status | Evidence |
|---|---|---|---|
| `wifi_installation` | Wi-Fi Installation & Configuration | PARTIALLY IMPLEMENTED | Category-specific Mobile form; strict backend details; installation operations backend |
| `internet_installation` | Internet Installation & Connectivity | PARTIALLY IMPLEMENTED | Category-specific Mobile form; strict backend details; installation operations backend |
| `solar_installation` | Solar Installation & Maintenance | PARTIALLY IMPLEMENTED | Category-specific Mobile form; strict backend details; installation operations backend |

### Missing catalogue categories

| Requested area | Status |
|---|---|
| TV installation | MISSING |
| CCTV installation | MISSING |
| General television/AV installation | MISSING |

No migration, category seed, enum, Mobile label or backend category field references these categories.

## 5. Workflow patterns

### 5.1 Unified marketplace request/quotation

Shared by cleaning, plumbing, electrical, HVAC, pest control, landscaping, carpentry, painting, roofing, flooring, tiling, appliances, handyman, Wi-Fi, Internet, solar and mandatory categories:

`open -> quoted -> accepted -> in_progress -> completed`, plus cancellation and expiry.

Provider submits/revises quotations. Customer accepts one latest quotation. The acceptance repository locks the request and prevents competing winners. Mobile has customer and provider marketplace pages.

Gaps:

- No package selection.
- No package payment/predefined inclusions.
- Generic request details lose category fields outside strict mandatory categories.
- Completion is limited to generic provider advance start/complete; category-specific completion modules use separate jobs.

### 5.2 Moving

Dedicated moving workflow:

`confirmed -> awaiting_customer_details -> preparation -> ready_for_move -> in_progress -> arrived_at_destination -> unloading -> awaiting_customer_confirmation -> completed`

Supports origin/destination snapshots, staff assignment, assessments, amendments, rescheduling, completion and customer confirmation. There is a separate moving company marketplace with coverage, pricing rules, add-ons, surcharges, estimates and invoices.

Moving is the strongest verified category family, but live isolated backend runtime is outside this read-only audit.

### 5.3 Garbage

Dedicated workflow:

`confirmed -> scheduled/provider_assigned -> en_route -> arrived -> collecting -> completed -> awaiting_customer_confirmation`

Supports recurring agreements, occurrences, staff assignment, checklist, rescheduling, missed/failed states and exceptions.

### 5.4 Laundry

Dedicated workflow:

`confirmed -> collection_scheduled -> collected -> received_at_facility -> inspection -> awaiting_customer_approval -> processing/washing/drying/ironing/folding -> quality_check -> ready_for_return -> out_for_delivery -> delivered -> awaiting_customer_confirmation -> completed`

Supports item-level intake, discrepancies, customer approval, handovers, staff assignment and amendments.

### 5.5 Cleaning

Dedicated assessment, checklist, areas, materials, amendments, attachments, staff, progress and customer confirmation workflow exists.

### 5.6 Home maintenance

Dedicated inspection, work plan, proposed parts/material decisions, staff, progress, amendments and completion exists.

### 5.7 Installation

Dedicated assessment, plan, equipment, commissioning/test results, staff, amendments and completion exists.

### 5.8 Finishing/building

Dedicated assessment, work plan, materials, inspections, staff, amendments and customer confirmation exists.

## 6. Provider portal architecture

One provider router is mounted under `/api/v1/provider`, with:

- dashboard;
- incoming marketplace requests;
- profiles and organizations;
- organization staff/invitations;
- offering catalogue;
- offering capabilities/pricing;
- locations;
- service areas;
- availability and exceptions.

Flutter routes include `/provider/dashboard`, `/provider/onboarding`, `/provider/services`, `/provider/marketplace`, and category-specific provider routes for moving, garbage and laundry.

### Onboarding and activation

Provider onboarding is API-backed and supports individual/organization mode. The profile selector is limited to:

- landlord
- caretaker
- real estate agent
- agency
- property manager
- moving provider
- garbage provider
- laundry provider

It does **not** expose cleaning, plumbing, electrical, HVAC, pest control, landscaping, carpentry, painting, roofing, flooring, tiling, appliances, handyman, networking or solar profile categories. Those categories exist in the service catalogue but have no matching provider-profile selection in this onboarding page.

Provider onboarding status may be draft/pending/rejected/suspended/approved. Verification activation is backend-profile status, but category eligibility for most domains is not represented in the onboarding UI.

## 7. Packages and marketplace ordering

There is no package entity or service package route in the migrations, provider catalogue, Flutter or backend repository.

Provider offerings support:

- title;
- description;
- service category;
- status;
- capabilities;
- pricing model;
- base/minimum amount;
- unit label;
- quotation-required flag;
- indicative price;
- service area;
- availability.

Missing package capabilities:

- predefined package rows;
- package inclusions;
- optional add-on catalogue beyond moving;
- package images;
- package publication state;
- package purchase/order;
- package snapshot preservation;
- package updates without existing-order corruption.

Moving has real moving add-ons and surcharges, but these are moving-specific estimate and quotation components, not generic provider packages.

## 8. Customer and provider ordering

Customers can:

- browse `/marketplace`;
- create strict category-scoped requests;
- view their requests;
- cancel requests;
- accept quotations;
- review completed jobs;
- use legacy moving, garbage and laundry request flows.

Providers can:

- view their service catalogue/offering;
- create and publish offerings;
- configure pricing/capabilities;
- receive marketplace quote inbox items;
- submit/revise/withdraw quotations;
- start/complete generic marketplace jobs.

Moving, garbage and laundry providers also have dedicated operational pages for jobs/orders.

## 9. Backend/API matrix

| Area | Backend | Flutter | Status |
|---|---|---|---|
| Provider profile onboarding | `/api/v1/provider/profile(s)` | Provider onboarding/services | PARTIAL |
| Service offerings | `/api/v1/provider/services/*` | Provider services | IMPLEMENTED BUT SOURCE-ONLY |
| Catalogue | `/api/v1/provider/services/catalogue` | Provider services/marketplace browse | PARTIAL |
| Locations/areas | `/api/v1/provider/locations`, `/service-areas` | No provider route? Pages exist but routes require verification | PARTIAL |
| Availability | `/api/v1/provider/availability` | Provider availability page | IMPLEMENTED BUT SOURCE-ONLY |
| Unified marketplace | `/api/v1/marketplace/*` | Browse/request/inbox/detail | IMPLEMENTED BUT SOURCE-ONLY |
| Moving | `/api/v1/moving/*`, `/api/v1/moving/marketplace/*` | Moving jobs/marketplace/provider screens | IMPLEMENTED AND VERIFIED |
| Garbage | `/api/v1/garbage/*` | Garbage customer/provider pages | PARTIALLY IMPLEMENTED |
| Laundry | `/api/v1/laundry/*` | Laundry customer/provider pages | PARTIALLY IMPLEMENTED |
| Cleaning | `/api/v1/cleaning-operations/*` | Cleaning customer/provider pages | PARTIALLY IMPLEMENTED |
| Home maintenance | `/api/v1/home-maintenance/*` | Home maintenance pages | PARTIALLY IMPLEMENTED |
| Installation | `/api/v1/installation-operations/*` | Installation Mobile pages | PARTIALLY IMPLEMENTED |
| Finishing | `/api/v1/finishing-operations/*` | Finishing Mobile pages | PARTIALLY IMPLEMENTED |
| Reviews | `/api/v1/reviews` | Limited/no category-specific UI | PARTIALLY IMPLEMENTED |
| Complaints | `/api/v1/complaints` | Limited provider UI | PARTIALLY IMPLEMENTED |
| Payments | `/api/v1/payments`, moving invoice endpoints | Tenant/provider/moving screens | MIXED/PARTIAL |

## 10. Moving provider verification

Moving is the strongest implementation:

- Moving provider onboarding/profile marketplace exists.
- Provider company profile, coverage routes, pricing rules and add-ons exist.
- Customer moving search and estimate/request flows exist.
- Quotation and accept-and-book flow exists.
- Moving job lifecycle, assessments, staff assignment, rescheduling and amendments exist.
- Fleet/driver account/compliance/location/tracking workflows exist.
- Completion and customer confirmation exist.
- Moving invoice/payment integration exists.
- Cancellation/failure workflows exist.

Evidence:

- Backend route and migration source are extensive.
- Moving Marketplace, wizard, job tracking, fleet and billing Mobile tests exist.
- Provider and customer Mobile widget suites pass in this audit.
- Backend integration tests exist but database-backed runtime was not executed.

Moving outcome: **IMPLEMENTED AND VERIFIED at Mobile/widget level; backend source/isolated test execution remains incomplete for this audit.**

## 11. Authorization and integrity

Positive findings:

- Provider offerings are resource-scoped to individual profiles or organization context.
- Duplicate offerings are prevented by profile/category uniqueness.
- Marketplace provider inbox requires eligible active offerings.
- Request acceptance locks the request and supports a single accepted quotation.
- Provider and customer operations use user/profile ownership checks.
- Garbage/laundry/moving/cleaning/maintenance/installation/finishing use provider-profile ownership for provider actions.

Potential defects and gaps:

- Provider onboarding UI only exposes 8 provider categories; the 58-category catalogue does not map cleanly to them.
- Organisation owner/admin enforcement is not consistently applied across every provider portal route.
- The provider dashboard is a foundation screen that does not expose category-specific operations.
- Generic marketplace `advanceJob` exposes only start/complete and may not cover category-specific evidence, scheduling or payments.
- Dedicated operation modules exist but the provider Mobile routes are not linked cohesively in the provider dashboard.
- Package/quotation snapshot behavior is absent for non-moving categories.
- Payment/refund/dispute UI coverage is partial and not category-complete.
- Review/complaint provider workflows are not consistently surfaced.

## 12. UX and portal assessment

The app is technically one provider portal, but it is split into:

- foundation provider dashboard;
- provider onboarding/services;
- unified marketplace inbox;
- legacy moving/garbage/laundry routes;
- dedicated cleaning/home-maintenance/installation/finishing routes.

This creates disconnected portal surfaces.

Confirmed UI defects:

- Provider dashboard is explicitly described in source as a foundation screen.
- Discovery dropdown offers moving/laundry/garbage only, even though marketplace browse exposes all catalogue categories.
- Provider onboarding offers only 8 profile categories, not all 18 domains or 58 category IDs.
- No generic package screen exists.
- Category-specific provider operations are not integrated into provider dashboard cards.
- Mobile provider locations/areas/availability routes exist in source, but route registration and end-to-end behavior require runtime verification.
- English UI labels dominate provider pages despite partial Swahili support.

## 13. Test coverage

### Safe checks executed

| Command | Result |
|---|---:|
| Provider catalogue/onboarding/discovery/marketplace/moving marketplace Mobile suites | 17 passed |
| Moving/garbage/laundry/home maintenance/cleaning/installation/finishing Mobile suites | 18 passed |
| **Total Mobile tests executed** | **35 passed** |

No backend database tests were executed in this audit. Docker/infrastructure was not started for Phase 7A.

### Existing backend tests inspected

- Provider catalogue: 26 test cases
- Marketplace: 10 test cases
- Moving company marketplace: 10 test cases
- Moving customer R2: 11 test cases
- Garbage operations: 6 test cases
- Laundry operations: 6 test cases
- Cleaning operations: 9 test cases
- Home maintenance: 7 test cases
- Installation operations: 9 test cases
- Finishing operations: 9 test cases

These counts are source inventory counts, not executed pass counts.

### Existing Mobile tests inspected

Provider, marketplace, moving, garbage, laundry, home maintenance, cleaning, installation and finishing test files exist. 35 relevant tests were executed and passed.

## 14. Critical defects and priorities

### P0

None confirmed from source in this read-only pass.

### P1

| ID | Severity | Finding |
|---|---|---|
| 7A-P1-01 | P1 | Provider profile onboarding cannot select most catalogue domains |
| 7A-P1-02 | P1 | No general package system or package-order lifecycle |
| 7A-P1-03 | P1 | Generic marketplace completion/payment does not cover category-specific evidence and settlement |
| 7A-P1-04 | P1 | Provider dashboard is not a complete category workflow hub |

### P2

| ID | Severity | Finding |
|---|---|---|
| 7A-P2-01 | P2 | 58-category catalogue and 8-category provider onboarding are disconnected |
| 7A-P2-02 | P2 | Most non-dedicated domains only have generic quote/progress workflow |
| 7A-P2-03 | P2 | Provider discovery exposes only moving, laundry and garbage |
| 7A-P2-04 | P2 | Legacy and marketplace category duplicates/overlap exist for laundry and garbage |
| 7A-P2-05 | P2 | No TV or CCTV category |
| 7A-P2-06 | P2 | Reviews/complaints/payments/refunds are not consistently integrated into provider category screens |

### P3

| ID | Severity | Finding |
|---|---|---|
| 7A-P3-01 | P3 | Provider route localization gaps |
| 7A-P3-02 | P3 | Provider empty/loading/error states vary by screen |
| 7A-P3-03 | P3 | Duplicate provider and legacy domain routes may confuse navigation |

## 15. Recommended implementation sequence

1. Add a unified provider onboarding/profile selection mapping for all 18 domains.
2. Rebuild/complete the provider dashboard as the one entry point to domain workflows.
3. Implement a real package/offering workflow if the product needs fixed catalogues.
4. Complete moving provider verification and isolate remaining backend gaps.
5. Complete garbage category and recurring subscription workflows.
6. Complete laundry item/inspection/handover package and payment flows.
7. Complete cleaning category operations.
8. Complete home-maintenance category operations.
9. Complete Wi-Fi/Internet/solar installation category workflows.
10. Complete painting/finishing and then carpentry/flooring/tiling as distinct projects.
11. Complete plumbing/electrical/HVAC/pest/landscaping/appliance/handyman category-specific modules.
12. Add TV and CCTV only after product approval and catalogue design.

The proposed first implementation category is **moving**? Moving is already complete enough but has remaining payment/runtime verification. If the objective is the first new category implementation, choose **cleaning** because it has the strongest dedicated backend/Mobile base, only one domain, a clear site/job lifecycle and existing tests.

## 16. Unresolved questions and product decisions

1. Should the 58 seeded category IDs remain individual catalogue entries or be grouped into provider service families?
2. Is a provider eligible only through profile category, service offering or both?
3. Does cleaning require a package, booking or inspection-first workflow?
4. Should Wi-Fi and Internet be separately requestable but share a commissioning workflow?
5. Should solar use package pricing, site assessment or custom quote?
6. Does painting & decoration require one-off assessment, material approval and milestone payment?
7. Should TV and CCTV be added as separate categories or merged into networking/installation?
8. Does garbage support recurring subscriptions and one-time pickup in the same category UI?
9. Which payment/refund/dispute rules apply to each dedicated operation module?
10. Does a provider offering require one category or permit multiple categories from one profile?

## 17. Final worktree preservation

Pre-audit snapshot:

- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Staged: 6
- Unstaged: 301
- Untracked: 948

Final snapshot:

- Branch: `main`
- HEAD unchanged
- Staged unchanged
- Unstaged unchanged
- Untracked unchanged; no source or report file was modified beyond existing untracked report paths

No implementation, migration, service start or database operation was performed.
