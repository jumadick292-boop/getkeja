# Get Keja Phase 5A — Service Inventory and Content Readiness Audit

**Audit date:** 2026-12-02  
**Mode:** Read-only source and documentation review  
**Outcome:** This report is the only file created for this phase. No application
code, migrations, tests, configuration, or product data were modified.

## 1. Executive summary

The repository defines **55 distinct seeded customer service-category IDs**
across **18 service domains**. The categories come from provider-catalogue and
marketplace migrations; the mobile marketplace obtains its category list from
the authenticated backend API rather than maintaining an exhaustive local list.
The source establishes what could be offered after the relevant migrations and
records are present. It does **not** establish which categories are active in a
production database, whether a provider currently offers one, or whether any
category is available in a customer's location.

Every seeded category maps to a domain-specific operational module in the
repository: moving, garbage, laundry, home maintenance, cleaning/property care,
installation/technical services, or finishing/building services. These modules
have request-to-job operations beyond the shared request-and-quotation
marketplace. The operational job is generally created by the provider after a
customer accepts a quotation; a submitted category request is not itself a
booking or an operational job. The modules and integration tests are repository
evidence, not proof that migrations or services are deployed or available live.

Important qualifications:

- The shared marketplace permits a customer to browse active categories, submit
  a request, receive provider quotations, and accept a quotation. A provider can
  submit/revise or withdraw a quotation. There is no separate customer
  “reject quotation” action; accepting one quotation declines the other live
  quotations.
- Only four catalogue categories have dedicated conditional fields in the
  generic mobile marketplace form: Wi-Fi installation, internet installation,
  solar installation, and painting & decoration. Other categories are selectable
  from the API catalogue, but the generic request form uses a basic fallback.
  Moving also has a separate, more detailed request wizard.
- Provider identity categories in the inspected profile schema are only moving,
  garbage, and laundry. The catalogue allows an approved provider profile to
  create an offering in another service domain when the category/domain match.
  The source does not establish a separate professional approval or
  qualification check for each service category.
- Coverage areas, operating hours, temporary closures, active offerings, and
  provider discovery are implemented as configurable features. They do not
  prove a current provider network, live presence, customer-facing coverage, or
  acceptance capacity.
- The shared marketplace has a thin “start/complete” progression. Detailed
  scheduling, assignments, evidence, completion, and customer confirmation are
  available only in the separate operational module, after job creation.
- Moving has a newer invoice and payment path in source. It is not evidence that
  payment transactions are operational in production and must not be generalized
  to other services. No provider commission or payout capability was verified.

The current public qualification should remain prominent:

> Available categories and providers depend on current service coverage.
> Submitting a request does not guarantee provider availability or acceptance.

No production endpoint, database, app-store release, or live provider records
were queried. Existing test files were reviewed but **not run** in this
read-only audit.

## 2. Scope, method, and evidence standard

Reviewed `server/`, `Mobile/`, `Client/`, migration and test sources, and the
service architecture/audit reports under `docs/architecture/`. The review
avoided unrelated admin/moderator workflows.

Evidence labels used here:

- **Implemented:** corresponding schema/API/UI behavior is present in the
  repository.
- **Tested in repository:** an existing automated test describes or exercises
  the behavior. This audit did not execute those tests.
- **Deployment verified:** a release/deployment artifact or production check
  establishes that the implementation is deployed. No such evidence was found
  for the audited service categories.
- **Live availability verified:** current provider/service availability has
  been confirmed in an operational environment. This was not checked and cannot
  be inferred from code, seeded categories, or test fixtures.

The category inventory below is the distinct-ID union of the seed rows in
migrations 107, 109, 112, 116, and 118. It is **not** a live database query.
Three later seed rows conflict with IDs already present in migration 107:
`garbage_commercial`, `garbage_recycling`, and `laundry_bedding`. Their
`ON CONFLICT ... DO NOTHING` clauses do not replace the original row's name or
description.

## 3. Catalogue inventory and workflow matrix

All rows below refer to the unified `service_categories` catalogue. In the
“customer request” column, **Yes\*** means the authenticated
`POST /api/v1/marketplace/requests` flow accepts the category ID if it exists
and is active in the database. Mobile's marketplace browse renders returned
category rows. This does not prove that the migration is deployed or that the
category is currently enabled.

**Provider quotation: Yes\*\*** means a provider with an approved/active
provider context and an active eligible offering can submit/revise a quote;
the customer can accept a quote. There is no dedicated reject-quote action for
the customer. These are implementation claims, not live provider availability.

Every listed category maps to a dedicated domain operational workflow
(maturity **A**) after a quotation has been accepted and a provider creates the
operational job/order. A single domain module handles multiple related
categories; “dedicated” does not mean there is a separate job engine or
independently approved provider class for each category.

| Service | Category ID | Customer request | Provider quotation | Dedicated operations | Maturity | Advertising restrictions | Evidence |
|---|---|---:|---:|---|---|---|---|
| Household moving | `moving_household` | Yes* | Yes** | Moving job lifecycle | A | Do not guarantee mover, availability, arrival, completion, or price | m107; `/api/v1/moving`; `moving.test.ts` |
| Apartment moving | `moving_apartment` | Yes* | Yes** | Moving job lifecycle | A | Same moving qualifications; do not imply every move type is served | m107; `/api/v1/moving` |
| Office moving | `moving_office` | Yes* | Yes** | Moving job lifecycle | A | Do not claim commercial capacity, permits, or insurance | m107; `/api/v1/moving` |
| Commercial moving | `moving_commercial` | Yes* | Yes** | Moving job lifecycle | A | Do not imply verified commercial specialists | m107; `/api/v1/moving` |
| Local moving | `moving_local` | Yes* | Yes** | Moving job lifecycle | A | No guaranteed route, date, or price | m107; `/api/v1/moving` |
| Long-distance moving | `moving_long_distance` | Yes* | Yes** | Moving job lifecycle | A | No guaranteed inter-county/international coverage | m107; `/api/v1/moving` |
| Furniture transport | `moving_furniture` | Yes* | Yes** | Moving job lifecycle | A | Do not imply specialist handling or insurance | m107; `/api/v1/moving` |
| Appliance transport | `moving_appliance` | Yes* | Yes** | Moving job lifecycle | A | Do not imply installation, safe handling, or warranty | m107; `/api/v1/moving` |
| Packing and unpacking | `moving_packing` | Yes* | Yes** | Moving job lifecycle | A | Do not guarantee materials, packing standard, or provider | m107; `/api/v1/moving` |
| Loading and unloading | `moving_loading` | Yes* | Yes** | Moving job lifecycle | A | Do not imply labor availability or guaranteed completion | m107; `/api/v1/moving` |
| Residential waste collection | `garbage_residential` | Yes* | Yes** | Garbage job lifecycle | A | No collection guarantee or geographic coverage claim | m107; `/api/v1/garbage` |
| Commercial waste collection | `garbage_commercial` | Yes* | Yes** | Garbage job lifecycle | A | Do not claim commercial or regulated-waste authorization | m107; duplicate in m116 ignored |
| Apartment/estate collection | `garbage_estate` | Yes* | Yes** | Garbage job lifecycle | A | Do not imply estate contracts or property-wide coverage | m107; `/api/v1/garbage` |
| Scheduled collection | `garbage_scheduled` | Yes* | Yes** | Garbage jobs; recurring agreement workflow exists | A | No guaranteed recurring service, missed pickup remedy, or provider | m107; `/api/v1/garbage` |
| One-time collection | `garbage_one_time` | Yes* | Yes** | Garbage job lifecycle | A | No guaranteed pickup or timing | m107; `/api/v1/garbage` |
| Bulk waste collection | `garbage_bulk` | Yes* | Yes** | Garbage job lifecycle | A | Do not imply hazardous/regulated waste acceptance | m107; `/api/v1/garbage` |
| Recycling collection | `garbage_recycling` | Yes* | Yes** | Garbage job lifecycle | A | Do not claim sorting, downstream recycling, or environmental outcomes | m107; duplicate in m116 ignored |
| Household garbage collection | `garbage_household` | Yes* | Yes** | Garbage job lifecycle | A | No guaranteed regular collection or location availability | m116; `/api/v1/garbage` |
| Bulky waste pickup | `garbage_bulky` | Yes* | Yes** | Garbage job lifecycle | A | Do not claim every item is accepted or removal is guaranteed | m116; `/api/v1/garbage` |
| Organic / green waste | `garbage_organic` | Yes* | Yes** | Garbage job lifecycle | A | Do not claim composting, disposal destination, or environmental outcome | m116; `/api/v1/garbage` |
| Washing | `laundry_washing` | Yes* | Yes** | Laundry order lifecycle | A | No quality, turnaround, or pickup guarantee | m107; `/api/v1/laundry` |
| Drying | `laundry_drying` | Yes* | Yes** | Laundry order lifecycle | A | No turnaround or garment-care guarantee | m107; `/api/v1/laundry` |
| Ironing | `laundry_ironing` | Yes* | Yes** | Laundry order lifecycle | A | No finish, turnaround, or damage-free guarantee | m107; `/api/v1/laundry` |
| Dry cleaning | `laundry_dry_cleaning` | Yes* | Yes** | Laundry order lifecycle | A | Do not claim specialist cleaning credentials or garment outcome | m107; `/api/v1/laundry` |
| Folding | `laundry_folding` | Yes* | Yes** | Laundry order lifecycle | A | No turnaround or presentation guarantee | m107; `/api/v1/laundry` |
| Bedding and linen cleaning | `laundry_bedding` | Yes* | Yes** | Laundry order lifecycle | A | The m107 label/description wins over the duplicate m118 seed; no outcome guarantee | m107; duplicate in m118 ignored |
| Household laundry | `laundry_household` | Yes* | Yes** | Laundry order lifecycle | A | No quality, collection, or return guarantee | m107; `/api/v1/laundry` |
| Commercial laundry | `laundry_commercial` | Yes* | Yes** | Laundry order lifecycle | A | Do not claim commercial capacity, contracts, or SLAs | m107; `/api/v1/laundry` |
| Pickup and delivery | `laundry_pickup_delivery` | Yes* | Yes** | Laundry orders include handover scheduling/confirmation | A | Pickup/delivery depends on the accepted arrangement; no guaranteed time | m107; `/api/v1/laundry` |
| Wash & Fold | `laundry_wash_fold` | Yes* | Yes** | Laundry order lifecycle | A | No quality, turnaround, or provider guarantee | m118; `/api/v1/laundry` |
| Dry Cleaning | `laundry_dry_clean` | Yes* | Yes** | Laundry order lifecycle | A | Same dry-cleaning qualifications; do not imply certification | m118; `/api/v1/laundry` |
| Ironing & Pressing | `laundry_iron_only` | Yes* | Yes** | Laundry order lifecycle | A | No finish, turnaround, or damage-free guarantee | m118; `/api/v1/laundry` |
| Household Textiles | `laundry_textile` | Yes* | Yes** | Laundry order lifecycle | A | Do not imply specialist treatment of all textiles | m118; `/api/v1/laundry` |
| Home cleaning | `clean_home` | Yes* | Yes** | Cleaning/property-care job lifecycle | A | No cleaner availability, product standard, or outcome guarantee | m109; `/api/v1/cleaning-operations` |
| Deep cleaning | `clean_deep` | Yes* | Yes** | Cleaning/property-care job lifecycle | A | No scope, duration, or result guarantee | m109; `/api/v1/cleaning-operations` |
| Office cleaning | `clean_office` | Yes* | Yes** | Cleaning/property-care job lifecycle | A | Do not claim commercial capacity or recurring contracts | m109; `/api/v1/cleaning-operations` |
| Plumbing | `plumbing_general` | Yes* | Yes** | Home-maintenance job lifecycle | A | No guaranteed plumber, response, repair, or emergency support | m109; `/api/v1/home-maintenance` |
| Emergency plumbing | `plumbing_emergency` | Yes* | Yes** | Home-maintenance job lifecycle | A | Category name is not proof of emergency response; do not market as urgent/24-7 service | m109; `/api/v1/home-maintenance` |
| Electrical | `electrical_general` | Yes* | Yes** | Home-maintenance job lifecycle | A | No verified electrician licensing/certification claim | m109; `/api/v1/home-maintenance` |
| Wiring and rewiring | `electrical_wiring` | Yes* | Yes** | Home-maintenance job lifecycle | A | No licensing, safety, inspection, or compliance assurance | m109; `/api/v1/home-maintenance` |
| HVAC service | `hvac_service` | Yes* | Yes** | Home-maintenance job lifecycle | A | Do not claim qualified technicians, warranty, or response time | m109; `/api/v1/home-maintenance` |
| Pest control | `pest_control_general` | Yes* | Yes** | Cleaning/property-care job lifecycle | A | Do not claim licensed/certified applicators, safety guarantees, or treatment outcomes | m109; `/api/v1/cleaning-operations` |
| Landscaping | `landscaping_general` | Yes* | Yes** | Cleaning/property-care job lifecycle | A | No coverage, recurring maintenance, or outcome guarantee | m109; `/api/v1/cleaning-operations` |
| Gardening | `gardening` | Yes* | Yes** | Cleaning/property-care job lifecycle | A | No gardener availability or ongoing-maintenance guarantee | m109; `/api/v1/cleaning-operations` |
| Carpentry | `carpentry` | Yes* | Yes** | Home-maintenance job lifecycle | A | No trade qualification, materials, or workmanship guarantee | m109; `/api/v1/home-maintenance` |
| Painting | `painting` | Yes* | Yes** | Finishing/building-services job lifecycle | A | No painter availability, finish quality, or project completion guarantee | m109; `/api/v1/finishing-operations` |
| Roofing | `roofing` | Yes* | Yes** | Finishing/building-services job lifecycle | A | No emergency response, structural assessment, licensing, or warranty claim | m109; `/api/v1/finishing-operations` |
| Flooring | `flooring` | Yes* | Yes** | Finishing/building-services job lifecycle | A | No material supply, workmanship, or completion guarantee | m109; `/api/v1/finishing-operations` |
| Tiling | `tiling` | Yes* | Yes** | Finishing/building-services job lifecycle | A | No material supply, workmanship, or waterproofing guarantee | m109; `/api/v1/finishing-operations` |
| Appliance repair | `appliance_repair` | Yes* | Yes** | Home-maintenance job lifecycle | A | No repair, parts, manufacturer authorization, or warranty guarantee | m109; `/api/v1/home-maintenance` |
| Handyman | `handyman` | Yes* | Yes** | Home-maintenance job lifecycle | A | No multi-trade qualification, job acceptance, or completion guarantee | m109; `/api/v1/home-maintenance` |
| Wi-Fi Installation & Configuration | `wifi_installation` | Yes* | Yes** | Installation/technical-services job lifecycle | A | Do not promise internet availability, speed, coverage, or troubleshooting outcome | m112; `/api/v1/installation-operations` |
| Internet Installation & Connectivity | `internet_installation` | Yes* | Yes** | Installation/technical-services job lifecycle | A | Do not imply ISP service, network availability, or installation date | m112; `/api/v1/installation-operations` |
| Solar Installation & Maintenance | `solar_installation` | Yes* | Yes** | Installation/technical-services job lifecycle | A | No certification, savings, grid connection, warranty, or performance claims | m112; `/api/v1/installation-operations` |
| Painting & Decoration | `painting_decoration` | Yes* | Yes** | Finishing/building-services job lifecycle | A | No finish/material or project outcome guarantee | m112; `/api/v1/finishing-operations` |

**Evidence shorthand:** `m107` = `server/src/db/migrations/107_provider_service_catalogue.sql`;
`m109` = `server/src/db/migrations/109_service_marketplace.sql`; `m112` =
`server/src/db/migrations/112_mandatory_marketplace_categories.sql`; `m116` =
`server/src/db/migrations/116_garbage_marketplace_categories.sql`; `m118` =
`server/src/db/migrations/118_laundry_marketplace_categories.sql`.

### Category inventory reconciliation

- Migration 107 seeds 26 IDs: 10 moving, 7 garbage, and 9 laundry categories.
- Migration 109 seeds 18 additional categories across cleaning, plumbing,
  electrical, HVAC, pest control, landscaping, carpentry, painting, roofing,
  flooring, tiling, appliances, and general services.
- Migration 112 adds four separately selectable categories: Wi-Fi installation,
  internet installation, solar installation, and painting & decoration.
- Migration 116 inserts five garbage rows; three IDs are new, while
  `garbage_commercial` and `garbage_recycling` already exist.
- Migration 118 inserts five laundry rows; four IDs are new, while
  `laundry_bedding` already exists.
- Result: **55 distinct seeded IDs**, not 58 attempted insert rows.

The generic mobile marketplace request form has specialized fields only for
`wifi_installation`, `internet_installation`, `solar_installation`, and
`painting_decoration`; other category IDs fall back to generic fields. The
moving feature has a distinct request wizard submitting `moving_household`.
Thus, “selectable/requestable in the API” should not be described as a
comprehensive category-specific mobile form for every service.

## 4. Separate legacy service request types

These are older request schemas and should not be confused with the unified
55-ID catalogue. They are tenancy/property-scoped legacy workflows and do not,
by themselves, demonstrate that a unified marketplace quote has been accepted
or that a dedicated marketplace job/order exists.

| Legacy workflow | Enum/type values | What source establishes | Content treatment |
|---|---|---|---|
| Moving request (`moving_service_type`, migration 100) | `local_move`, `long_distance_move`, `international_move`, `office_move`, `furniture_move`, `packing_only`, `loading_unloading_only`, `other` | Legacy request table and create/cancel/status-history workflow; distinct from the newer quote-linked `moving_jobs` engine | Do not claim international service or bridge these requests to the newer moving job/billing flow without confirming actual routing |
| Garbage collection request (`collection_request_type`, migration 072) | `regular_collection`, `special_pickup`, `bulky_waste`, `recycling` | Property/unit-linked request with pending/assigned/in-progress/completed/cancelled statuses; legacy landlord/tenant surface | Do not treat assigned status as provider availability or claim unified quotation support |
| Laundry request (`laundry_service_category`, migration 101) | `wash_fold`, `dry_clean`, `iron_only`, `bedding_cleaning`, `household_textile_cleaning`, `other` | Legacy property/unit/tenancy request, provider ID, status history, and legacy tenant API | Do not imply that this legacy record is an item-accountable marketplace laundry order |

There are also moving, garbage, and laundry request/provider surfaces in the
legacy tenant/provider modules. The newer dedicated job/order engines are based
on marketplace quotations. No automatic migration/bridging of old requests into
those newer jobs was established in this audit.

## 5. Service maturity and workflow boundaries

### A — Dedicated workflow implemented

All 55 catalogue IDs fall into one of these domain-specific operational
engines:

| Operational group | Categories/domains | Evidence of dedicated operations | Existing server integration-test file |
|---|---|---|---|
| Moving & relocation | 10 `moving_*` category IDs | `/api/v1/moving`; accepted-quotation job creation; progress, assessment, schedule changes, amendments, checklist, completion evidence, customer confirmation; newer company marketplace and invoice/payment routes exist in source | `server/src/modules/moving/moving.test.ts`; related task suites under `server/src/modules/moving/task-14-*.test.ts` |
| Garbage collection | 10 `garbage_*` IDs | `/api/v1/garbage`; jobs, progress, missed/fail/exception, rescheduling, staff, completion and customer confirmation; recurring agreements and occurrence generation | `server/src/modules/garbage/garbage.test.ts` |
| Laundry | 13 `laundry_*` IDs | `/api/v1/laundry`; order/item intake, inspection and discrepancy resolution, processing stages, handovers, amendments, completion and customer confirmation | `server/src/modules/laundry/laundry.test.ts` |
| Home maintenance & repairs | Plumbing, electrical, HVAC, appliance, handyman, carpentry (8 IDs) | `/api/v1/home-maintenance`; inspection/diagnosis, plans, parts, amendments, scheduling, staff, exceptions, completion evidence and customer confirmation | `server/src/modules/home-maintenance/home-maintenance.test.ts` |
| Cleaning & property care | Cleaning (3), pest control (1), landscaping/gardening (2) | `/api/v1/cleaning-operations`; assessments, checklists, area/material records, amendments, scheduling, staff, evidence and customer confirmation | `server/src/modules/cleaning-operations/cleaning-operations.test.ts` |
| Installation & technical services | Wi-Fi, internet, solar (3 IDs) | `/api/v1/installation-operations`; assessment, installation plan, equipment/component records, testing/commissioning, scheduling, staff, evidence and customer confirmation | `server/src/modules/installation-operations/installation-operations.test.ts` |
| Finishing & building services | Painting, painting & decoration, roofing, flooring, tiling (5 IDs) | `/api/v1/finishing-operations`; inspection/measurement, plan/checklist, materials, quality checks/corrective work, scheduling, staff, evidence and customer confirmation | `server/src/modules/finishing-operations/finishing-operations.test.ts` |

The shared marketplace also exposes a thinner lifecycle for every accepted
request: provider start and complete actions. It should not be described as
equivalent to a detailed operational workflow. The richer domain workflow is a
separate step and depends on a provider creating the job/order from an accepted
quotation.

### B — Generic request and quotation only

No seeded category was classified B because each current seeded domain has a
domain-specific job/order module in source. However, the generic marketplace
flow itself is only request, quotation, acceptance, and thin progress. Until a
provider creates the relevant operational job/order, a category request has
only the generic marketplace workflow.

### C — Catalogue-only or incomplete

No unified catalogue category was placed in C based on this source review. The
older legacy enum workflows in §4 remain separate/limited and should be treated
as incomplete for claims that require quote-linked operational lifecycle,
customer confirmation, or modern marketplace integration.

### D — Unverified

Production deployment, live service coverage, live provider capacity, provider
acceptance rates, current quote response, successful field completion, and
service quality remain unverified for **all** categories. D is an evidence
status, not a claim that the source implementation is absent.

## 6. Provider readiness

### Implemented provider-side foundations

- Provider profiles can be created as drafts and submitted for verification.
  The mobile onboarding UI displays pending/approved/rejected/suspended states;
  operational access is determined by backend authorization, not the UI.
- The `specialized_profiles.profile_category` enum currently identifies
  `moving_service_provider`, `garbage_collection_provider`, and
  `laundry_service_provider`. Mobile onboarding exposes these three service
  profile classes (alongside property roles), not individual cleaning,
  electrical, plumbing, installation, or finishing provider classes.
- The backend resolves approved, active provider profiles and active
  organization membership for access. Marketplace quoting requires an eligible
  active provider offering. Provider offering lifecycle supports draft, active,
  paused, unavailable, and archived states.
- Providers can configure service areas, offering-scoped areas, operating hours,
  and temporary availability exceptions. A provider can be discovered only
  through the configured discovery query; this is not evidence of live online
  presence or a staffed response channel.
- A provider can receive/review requests through the marketplace inbox and
  submit/revise/withdraw quotations. Customer quotation acceptance is atomic;
  the accepted quote links the provider and can be used to create a domain job.
- Domain-specific operational permissions and assigned-staff checks are
  implemented for operations modules. The authorization is not purely a
  profile-role label.

### Readiness limitations / owner confirmations needed

1. **Category-to-provider approval is not category-specific in source.**
   Provider profile categories are only moving, garbage, and laundry, while
   service offerings can be created for any catalogue domain if the category
   matches that domain. No category-specific professional credential or
   independent approval check was established. Confirm whether this is intended
   and what “approved provider” means for new service domains.
2. **Category selection is not provider selection or approval.** The customer
   catalogue returns categories, not a guarantee of any active provider. The
   categories do not establish an approved provider, active offering, coverage,
   or capacity for the current customer.
3. **Coverage and schedules are declarations/configuration.** Source includes
   locations/areas/hours/exceptions and discovery logic, but not a live check of
   actual capacity, staff presence, arrival time, or customer-facing coverage
   accuracy.
4. **Capabilities are provider-declared catalogue fields.** Capability labels
   such as certified, verified, emergency, or 24/7 are not evidence that a
   credential has been checked. Do not copy these strings into marketing claims.
5. **Customer provider comparison is limited.** The shared marketplace category
   view does not itself display a guarantee of availability or an approved
   provider list. Provider discovery exists, but its category filter uses the
   three legacy profile categories; confirm the intended customer discovery
   experience for newer domains.
6. **Quotations are not fixed prices or payments.** A quote can have revisions
   and is accepted by the customer. This is not a public price list, payment
   guarantee, or proof of service completion.
7. **Moving billing exception.** Moving-specific invoice and payment routes
   (`/api/v1/moving/marketplace/invoices` and `/pay`) and payment-provider
   selections exist in source. The invoice code also supports an unconfirmed
   tax state. No production transaction evidence was inspected. Do not claim
   payments are available or generalize moving billing to the other services
   without production/business confirmation. No provider commissions or
   payouts were established.
8. **Qualifications, licences, insurance, and warranties:** no verified
   evidence that these are checked across providers or categories. Category
   labels, provider-entered profile fields, and capability labels are
   insufficient.

## 7. Implemented workflows and missing/incomplete capabilities

### Shared request and quotation workflow

1. Mobile loads active categories from `GET /api/v1/marketplace/categories`.
2. Customer selects a category and submits a description plus optional details.
   The backend verifies the category and derives its domain; category-specific
   Zod schemas reject unsupported detail keys for mapped categories.
3. Eligible providers see applicable open requests through the provider inbox
   and submit or revise quotations.
4. Customer accepts a quotation. Acceptance checks the current quote/version
   and prevents multiple competing acceptances; other live quotations become
   declined.
5. The provider may advance the shared request to started/completed. A domain
   job/order is separately created from the accepted quotation for richer
   operational work.

The marketplace has no dedicated customer quote-rejection route, no universal
instant booking, no universal job creation on quote acceptance, and no
customer-completion confirmation in its thin generic progression. Attachments
are represented in storage/schema, but no generic marketplace evidence-upload
route was identified.

### Domain operations evidenced in source

- **Moving:** move logistics, assessments, rescheduling, amendments, checklists,
  completion/evidence and customer confirmation. The current source also
  includes company search/estimates and a moving-specific invoice/payment
  surface. Do not infer this is deployed.
- **Garbage:** operational collection jobs, status/progress, missed/failure
  handling, rescheduling, completion/confirmation, exceptions, and recurring
  agreements/occurrences.
- **Laundry:** item-level intake and condition, inspection/discrepancy
  resolution, processing stages, handover scheduling/confirmation, amendments,
  completion/confirmation, and overdue exception worker.
- **Home maintenance:** inspections/diagnosis, work plans, parts, customer
  approval/amendments, scheduling and completion confirmation.
- **Cleaning/property care:** assessments, checklists, areas, materials,
  amendments, scheduling and completion confirmation.
- **Installation/technical:** assessments, plans, equipment/components,
  testing/commissioning, scheduling and completion confirmation.
- **Finishing/building:** inspection/measurement, plans/checklists, materials,
  quality inspections/corrective work, scheduling and completion confirmation.

### Not established across the platform

- Live or verified category coverage, active provider counts, response times,
  arrival times, or provider capacity.
- Service-specific provider credential/licence/insurance/warranty verification.
- Universal fixed pricing, instant booking, universal quote rejection, or
  guaranteed provider acceptance/completion.
- A common payment, commission, payout, or settlement system for services.
- Service quality outcomes or production operational metrics.
- International moving operational support based only on the legacy enum.
- That every legacy request record is migrated to or linked with a newer
  marketplace job/order.

## 8. Website content readiness and recommended architecture

Recommend a restrained service hub and **seven substantive service pages**, not
55 thin SEO pages or location pages. Keep every journey informational and
mobile-app-led; customer/provider operations stay in the app. Each page should
explain the relevant categories, the request/quotation sequence, the deeper
workflow only after a quote is accepted and a provider creates a job, and the
coverage qualification.

| Recommended public page | Catalogue IDs covered | Customer problem / truthful app description | Provider capability that can be described | Page decision and CTA | Useful FAQ topics | Visual asset requirements |
|---|---|---|---|---|---|---|
| Moving & relocation | All `moving_*` IDs | A person or business needs help describing a move, origin/destination, load, and timing. In the app, submit a moving request and review quotations; a moving job can then track agreed operational steps. | Eligible moving providers can review eligible requests, quote, and manage created jobs and agreed logistics. Do not imply a provider will accept. | **Own page: high priority.** CTA: “Explore moving in the Get Keja app” → `/download`. | What details help describe a move? Is a viewing/assessment always required? When is a moving job created? Are invoices/payments supported for me? | Genuine app screens only after product approval; otherwise a neutral move-planning illustration. No fake vehicles, provider photos, prices, or coverage map. |
| Waste collection | All `garbage_*` IDs | A household, estate, or business needs to describe waste type, quantity, or pickup preference. The app supports a request and, after an accepted quote, a collection job and certain recurring-agreement operations. | Eligible providers can quote and manage agreed jobs/recurring agreements in supported workflows. | **Own page: high priority**, with explicit category and coverage caveats. CTA → `/download`. | Does a category mean a collector is available? Can every waste type be collected? Is a recurring agreement guaranteed? | Neutral sorting/collection illustration; no claims about recycling destination, regulatory compliance, trucks, or actual service locations. |
| Laundry & textile care | All `laundry_*` IDs | A customer needs washing, dry cleaning, ironing, bedding, textile care, or collection/return. The app can collect request details; an accepted quote can lead to item-level intake/inspection and handover tracking. | Eligible providers can quote and manage the order, intake items, inspection/discrepancy decisions, stages, handovers, and amendments in the supported workflow. | **Own page: high priority.** CTA → `/download`. | Which laundry categories can I request? Is pickup/delivery always offered? How are item discrepancies handled? Is a requested turnaround guaranteed? | Neutral garment-care illustration; use real workflow screenshots only if supplied and approved. Do not show invented pricing or laundry facilities. |
| Cleaning & property care | `clean_home`, `clean_deep`, `clean_office`, `pest_control_general`, `landscaping_general`, `gardening` | A home/business needs cleaning, pest-control, garden, or grounds work. The app lets a customer choose a category, describe the scope, request a quote, and use supported job assessment/checklist/completion steps after job creation. | Eligible providers can quote and manage applicable jobs; the operational module supports assessments, checklists, work areas/materials, and customer confirmation. | **Own grouped page: high priority**, but keep pest control visibly distinct and caveated. CTA → `/download`. | What information should a request include? Does Get Keja verify applicator licences? Does a request guarantee a cleaner or pest-control appointment? | Neutral cleaning/property-care illustration. No images implying certified pesticide use, before/after results, or provider credentials. |
| Home repairs & maintenance | Plumbing, electrical, HVAC, appliance, handyman, carpentry IDs | A resident/owner needs to describe a repair, fault, installation, or diagnostic issue. The app supports category-specific request data and, following an accepted quote/job, inspection, plan, materials/parts, schedule, and approval steps. | Eligible providers can quote and manage supported home-maintenance jobs. Do not characterize a provider as licensed or certified. | **Own page: high priority.** CTA → `/download`. | Is emergency plumbing available? Are electricians/licences verified? Are parts included? Is the proposed date a confirmed appointment? | Neutral repair illustration; no trade badges, certifications, safety seals, warranties, or emergency iconography suggesting a guarantee. |
| Installation & technical services | Wi-Fi, internet, solar IDs | A home/business needs network setup/connectivity or solar installation/maintenance. The app has separate categories and request details; supported jobs can include assessment, plan, equipment, testing, and handover records. | Eligible providers can quote and manage applicable installation jobs. | **Own page: medium/high priority.** CTA → `/download`. | Are Wi-Fi and internet separate requests? Does Get Keja provide internet service? Are solar installers certified? Does a request guarantee installation? | Neutral network/solar illustration. Do not use ISP/provider logos, performance charts, savings claims, or certification badges without evidence. |
| Finishing & building services | `painting`, `painting_decoration`, `roofing`, `flooring`, `tiling` | A property owner needs to describe a finishing or repair scope, dimensions/material preferences, and site context. The app supports a quote request and domain job records for assessment, plan, materials, quality checks, and customer confirmation. | Eligible providers can quote and manage supported jobs; provider availability and exact scope remain participant-dependent. | **Own grouped page: medium/high priority.** CTA → `/download`. | Should painting and painting & decoration be separate? Are materials included? Does Get Keja inspect or guarantee workmanship? | Neutral renovation illustration. No invented completed-project photos, workmanship guarantees, before/after claims, or material pricing. |

### Content patterns for every service page

- Explain the customer action as: explore a category → describe the need →
  submit a request → review any quotation and decide. Clarify that provider
  responses and availability depend on current coverage.
- Explain operational tracking only as a **supported workflow after** an
  accepted quotation and provider-created job/order. Avoid “book now” or
  “scheduled” unless the UI confirms an actual accepted schedule.
- Use a CTA with a real destination, `/download`; the current public page says
  official store links are not verified/published. Do not fabricate store links.
- Include the exact coverage and non-guarantee qualification quoted in §1.
- Separate category names that sound urgent, licensed, verified, or technical
  from claims that imply those capabilities have been checked.

## 9. Advertising restrictions

Do not advertise, absent separate operational verification:

- Guaranteed provider availability, quotation, acceptance, response/arrival
  time, instant booking, viewing, or completion.
- Active provider counts, ratings, testimonials, customer volumes, or location
  coverage.
- 24/7 or emergency service. `plumbing_emergency` and capability names are
  catalogue labels, not evidence of emergency dispatch.
- Licensed/certified/insured providers, warranties, safety compliance, or
  independently verified qualifications.
- Fixed prices. Provider-configured price models and quotations are not
  universally fixed or guaranteed prices.
- Recycling destinations/results, hazardous waste handling, pest-treatment
  outcomes, solar savings/output, or guaranteed installation performance.
- Commissions, provider earnings, provider payouts, or a universal payment/
  settlement service. Moving-specific invoice/payment routes in source require
  deployment and transaction verification before any narrow claim.
- Geographic coverage, provider counts, or service availability derived only
  from migrations, test fixtures, configurable areas, or illustrations.
- International moving based only on the old `international_move` enum.

## 10. Tests, deployment, and live-operation findings

### Existing tests inspected (not executed)

Server integration tests exist for marketplace/category/quotation behavior and
each operational group:

- `server/src/modules/marketplace/marketplace.test.ts` — category browsing,
  strict details, quote/revision/acceptance, provider offering eligibility,
  concurrency, and mandatory installation/painting categories.
- `server/src/modules/moving/moving.test.ts` and related `task-14-*.test.ts` —
  moving jobs; additional suites cover moving marketplace, drivers, fleet,
  compliance, and billing.
- `server/src/modules/garbage/garbage.test.ts`
- `server/src/modules/laundry/laundry.test.ts`
- `server/src/modules/home-maintenance/home-maintenance.test.ts`
- `server/src/modules/cleaning-operations/cleaning-operations.test.ts`
- `server/src/modules/installation-operations/installation-operations.test.ts`
- `server/src/modules/finishing-operations/finishing-operations.test.ts`
- Provider/catalogue and authorization suites:
  `server/src/modules/provider/provider-catalogue.test.ts`,
  `server/src/modules/provider/provider.test.ts`,
  `server/src/modules/provider/provider-identity.test.ts`.

Mobile test files inspected include:

- `Mobile/test/features/marketplace/marketplace_test.dart` (category UI uses
  only fake catalogue items; it does not prove the live catalogue).
- `Mobile/test/features/provider/provider_onboarding_test.dart`
- `Mobile/test/features/provider/provider_catalogue_test.dart`
- `Mobile/test/features/moving/moving_r2_wizard_test.dart`,
  `moving_marketplace_test.dart`, `moving_job_tracking_test.dart`, and
  `provider_fleet_test.dart`.
- Mobile UI suites under `test/features/{garbage,laundries,cleaning_operations,home_maintenance,installation_operations,finishing_operations}/`.

Test-file presence is not a passing test result. Integration suites were not
run because this is a read-only audit and the test harness may use a database.
Even a passing integration/UI test would establish tested code behavior, not
production deployment or current service availability.

### Production and live data

- **Migrations applied in production:** not verified.
- **API routes deployed:** not verified.
- **Mobile release containing these workflows:** not verified. README release
  examples are configuration guidance, not a published-release check.
- **Active categories in production:** not verified; `is_active` can vary.
- **Active providers, accepted offerings, real geographic coverage, provider
  capacity, quotations, transactions, or successful completions:** not
  verified.
- **Live store destinations:** outside this audit; no conclusion is made here.

## 11. Unverified assumptions and product-owner questions

Before Phase 5B content is published, confirm:

1. Which of the 55 seeded categories are intended to be enabled and promoted in
   the production catalogue.
2. Whether the old moving/garbage/laundry request flows remain supported for
   customers, and what the intended relationship is to the newer quote-linked
   job/order flows.
3. What kinds of provider profiles may offer categories outside moving,
   garbage, and laundry, and whether an additional category-specific vetting or
   qualification process exists outside this repository.
4. Whether customers can reliably discover an approved provider for each
   category and location, and what “approved” means in customer-visible UI.
5. Whether provider area, hours, and temporary-unavailability records are
   routinely maintained and checked before a category is shown to customers.
6. Whether moving invoice/payment features have been deployed and exercised
   successfully; whether any financial statements apply to provider payments.
   No provider commission or payout flow was found in the service marketplace
   sources reviewed.
7. Whether the marketplace category-specific request form is intentionally
   generic for most categories, and which category-specific inputs should be
   exposed in Mobile before the website describes richer intake.
8. Whether the external provider credentials, licences, insurance, emergency
   response, warranties, and service-quality claims exist in operational policy
   and evidence systems beyond this repository.
9. Which customer support channel handles service disputes/failed jobs; no
   response-time commitment should be added without an approved policy.

## 12. Exact repository paths inspected

### Service catalogue, marketplace, and provider

- `server/src/db/migrations/055_create_specialized_profiles_table.sql`
- `server/src/db/migrations/072_create_garbage_collection_requests_table.sql`
- `server/src/db/migrations/100_create_moving_requests_table.sql`
- `server/src/db/migrations/101_create_laundry_requests_table.sql`
- `server/src/db/migrations/107_provider_service_catalogue.sql`
- `server/src/db/migrations/108_marketplace_service_domains.sql`
- `server/src/db/migrations/109_service_marketplace.sql`
- `server/src/db/migrations/111_marketplace_network_solar_domains.sql`
- `server/src/db/migrations/112_mandatory_marketplace_categories.sql`
- `server/src/db/migrations/114_moving_operations.sql`
- `server/src/db/migrations/115_garbage_operations.sql`
- `server/src/db/migrations/116_garbage_marketplace_categories.sql`
- `server/src/db/migrations/117_laundry_operations.sql`
- `server/src/db/migrations/118_laundry_marketplace_categories.sql`
- `server/src/db/migrations/119_unified_scheduling.sql`
- `server/src/db/migrations/121_home_maintenance_operations.sql`
- `server/src/db/migrations/123_cleaning_operations.sql`
- `server/src/db/migrations/125_installation_operations.sql`
- `server/src/db/migrations/127_finishing_operations.sql`
- `server/src/db/migrations/155_moving_marketplace.sql`
- `server/src/db/migrations/156_moving_billing_tax.sql`
- `server/src/app.ts`
- `server/src/modules/marketplace/marketplace.routes.ts`
- `server/src/modules/marketplace/marketplace.schemas.ts`
- `server/src/modules/marketplace/marketplace.service.ts`
- `server/src/modules/marketplace/marketplace.test.ts`
- `server/src/modules/provider/provider.routes.ts`
- `server/src/modules/provider/provider.authorization.ts`
- `server/src/modules/provider/provider-catalogue.service.ts`
- `server/src/modules/provider/provider-catalogue.types.ts`
- `server/src/modules/provider/provider-catalogue.test.ts`
- `server/src/modules/provider/provider.test.ts`
- `server/src/modules/provider/provider-identity.test.ts`
- `server/src/modules/moving/moving.routes.ts`
- `server/src/modules/moving/moving.test.ts`
- `server/src/modules/moving/marketplace/moving-marketplace.routes.ts`
- `server/src/modules/moving/billing/moving-billing.service.ts`
- `server/src/modules/garbage/garbage.routes.ts`
- `server/src/modules/garbage/garbage.test.ts`
- `server/src/modules/laundry/laundry.routes.ts`
- `server/src/modules/laundry/laundry.test.ts`
- `server/src/modules/home-maintenance/home-maintenance.test.ts`
- `server/src/modules/cleaning-operations/cleaning-operations.test.ts`
- `server/src/modules/installation-operations/installation-operations.test.ts`
- `server/src/modules/finishing-operations/finishing-operations.test.ts`

### Mobile catalogue, onboarding, and operational UI

- `Mobile/lib/features/marketplace/data/datasources/marketplace_remote_datasource.dart`
- `Mobile/lib/features/marketplace/presentation/pages/marketplace_browse_page.dart`
- `Mobile/lib/features/marketplace/presentation/pages/marketplace_request_form_page.dart`
- `Mobile/lib/features/marketplace/presentation/pages/marketplace_request_detail_page.dart`
- `Mobile/lib/features/marketplace/presentation/pages/provider_marketplace_detail_page.dart`
- `Mobile/lib/features/moving/presentation/state/moving_wizard_state.dart`
- `Mobile/lib/features/moving/presentation/pages/moving_request_wizard_page.dart`
- `Mobile/lib/features/moving/presentation/pages/moving_quotation_detail_page.dart`
- `Mobile/lib/features/provider/presentation/pages/provider_onboarding_page.dart`
- `Mobile/lib/features/provider/presentation/pages/provider_services_page.dart`
- `Mobile/lib/features/provider/presentation/pages/provider_availability_page.dart`
- `Mobile/lib/app/router/app_router.dart`
- `Mobile/test/features/marketplace/marketplace_test.dart`
- `Mobile/test/features/provider/provider_onboarding_test.dart`
- `Mobile/test/features/provider/provider_catalogue_test.dart`
- `Mobile/test/features/moving/moving_r2_wizard_test.dart`
- `Mobile/test/features/moving/moving_marketplace_test.dart`
- `Mobile/test/features/moving/moving_job_tracking_test.dart`
- `Mobile/test/features/moving/provider_fleet_test.dart`
- `Mobile/test/features/cleaning_operations/cleaning_operations_test.dart`
- `Mobile/test/features/home_maintenance/home_maintenance_test.dart`
- `Mobile/test/features/installation_operations/installation_operations_test.dart`
- `Mobile/test/features/finishing_operations/finishing_operations_test.dart`

### Public content and prior architecture reports

- `Client/src/app/(marketing)/features/page.tsx`
- `Client/src/app/(marketing)/faq/page.tsx`
- `docs/architecture/service-marketplace-audit.md`
- `docs/architecture/provider-service-catalogues-locations-and-availability.md`
- `docs/architecture/service-provider-platform-audit.md`
- `docs/architecture/service-provider-domain-foundation.md`
- `docs/architecture/moving-operations-audit.md`
- `docs/architecture/garbage-operations-audit.md`
- `docs/architecture/laundry-operations-audit.md`
- `docs/architecture/laundry-operations.md`
- `docs/architecture/home-maintenance-operations-audit.md`
- `docs/architecture/home-maintenance-operations.md`
- `docs/architecture/cleaning-property-care-operations.md`
- `docs/architecture/installation-technical-services-operations.md`
- `docs/architecture/finishing-building-services-operations.md`
- `docs/architecture/getkeja-public-website-content-audit.md`

### Read-only commands used

```text
git branch --show-current
git status --short --branch
git diff --cached --stat
git diff --stat
git ls-files --others --exclude-standard
git diff --cached --name-status
rg 'INSERT INTO service_categories|service_domain|category_id' server/src/db/migrations server/src/modules
rg 'moving|laundry|garbage|cleaning|maintenance|installation|finishing|service_categories' Mobile/lib/features Client/src
rg 'createMovingRouter|createGarbageRouter|createLaundryRouter|createHomeMaintenanceRouter|createCleaningOperationsRouter|createInstallationOperationsRouter|createFinishingOperationsRouter' server/src/app.ts
rg 'describe\\(|it\\(|test\\(' server/src/modules/*/*test.ts
```

No migrations, source tests, builds, production requests, database queries, or
deployment commands were run.

## 13. Worktree preservation

The pre-existing branch was `main`. Before this report was created, the
worktree already had extensive staged, unstaged, and untracked changes in
frontend, mobile, server-adjacent, and workflow files. Six staged Mobile
renames were present. This audit did not stage, unstage, stash, reset, clean,
commit, or push; it did not alter existing source changes. The only new path is
this Phase 5A report.

**Stop condition:** Phase 5A is complete. No Phase 5B implementation or service
page changes have been started.
