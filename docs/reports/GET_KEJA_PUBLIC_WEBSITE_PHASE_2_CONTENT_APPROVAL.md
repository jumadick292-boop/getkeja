# Get Keja Public Website — Phase 2 Content Approval

**Purpose:** Evidence-led approval of public product claims, service-category
copy, and image requirements before website implementation.
**Scope:** Read-only product/source review; this report is the only file created
for this phase.
**Repository:** `jumadick292-boop/getkeja`, branch `main`.
**Assessment date:** 2026-12-02.
**Decision:** Approve only carefully qualified product descriptions. Do not
advertise a service as locally available, staffed, guaranteed, or commercially
operational based solely on a seeded category or source implementation.

## 1. Executive decision

Get Keja can be described as a **mobile platform for property discovery,
property workflows, and home-service discovery/requesting**. The public website
must remain an introduction and app-download destination. The actual customer
and provider experience is in the mobile application; this audit found no
evidence that a public website account, rental portal, or provider dashboard
should be promoted.

Source code establishes real property-seeker and landlord workflows. It also
establishes a generic authenticated home-services marketplace: customers can
browse seeded categories and submit requests; eligible providers can view
requests and submit quotations. Dedicated operational lifecycles are evidenced
for moving, garbage, laundry, cleaning/property care, home maintenance, technical
installation, and finishing/building modules. Other service families have the
shared request/quotation flow but lack a dedicated domain operations module in
the evidence reviewed.

This is not evidence that any provider is currently enrolled, approved, taking
requests, or serving any particular location. Before launch, the company must
confirm current provider supply, geographic coverage, service names, app-store
destinations, contact details, and any claims about verification or safety.

## 2. Scope, evidence rules, and limitations

Inspected source and reports included:

- Public Next.js pages, layout, shared marketing shell, and public assets under
  `Client/src/app/(marketing)/`, `Client/src/components/marketing-site.tsx`, and
  `Client/public/`.
- Mobile seeker, landlord/provider, and service-marketplace data sources,
  browse/request screens, onboarding, and app routes under `Mobile/lib/`.
- Backend router mounts in `server/src/app.ts`; marketplace, provider, property,
  and operation routes, services, repositories, schemas, and migrations under
  `server/src/`.
- Existing provider audits:
  `docs/reports/TASK_13_11_PROVIDER_CATEGORY_VALIDATION_REPORT.md`,
  `docs/reports/TASK_14_8_PROVIDER_MARKETPLACE_DASHBOARDS_AUDIT_REPORT.md`,
  and `docs/reports/TASK_16_2_INVENTORY_DISCOVERY_REPORT.md`.
- The prior public website audit at
  `docs/architecture/getkeja-public-website-content-audit.md`.

**VERIFIED** means a capability or route is evidenced in source. It does not
mean it was executed in this phase or is live in production. Existing tests
were inspected but not run in this read-only phase. No database, production
service, app-store listing, support URL, live provider, or geographic coverage
was independently checked. Where reports conflict with code, this report uses
the narrower source-supported claim. In particular, the Task 13.11 report's
summary calls every domain operational while later sections explicitly describe
non-dedicated domains as lacking lifecycle, scheduling, staff, and customer
confirmation; blanket readiness claims are not adopted here.

## 3. What the public website is — and is not

**Recommended public description:** “Get Keja is a mobile platform for
discovering property, managing property workflows, and exploring home-service
options.”

The website may explain the app, its supported audiences, and how to continue
in the app. It should not be presented as:

- A web-based property-search, tenant, landlord, agent, or provider application.
- A property owner/provider dashboard or service booking portal.
- A guarantee that a listed property, provider, service, price, or response time
  is available.
- An endorsement, certification, or guarantee of a third-party provider.

The public pages must not link to internal login, admin, or moderator workspaces.
Those are separate operational experiences and are not public product
destinations.

## 4. Property-seeker capability inventory

Evidence: `Mobile/lib/features/house_seeker/data/datasources/house_seeker_remote_datasource.dart`,
`Mobile/lib/features/house_seeker/presentation/pages/house_seeker_search_page.dart`,
`server/src/modules/house-seeker/house-seeker.routes.ts`, and the corresponding
house-seeker services/repositories and `Client/` public copy.

| Capability | Status | Safe public wording and caveat |
|---|---|---|
| Search published properties | **VERIFIED** in source | “Explore available property listings in the app.” Do not imply inventory volume or guaranteed availability. |
| Search/filter by location, rent, beds, property attributes, and sort/paginate results | **VERIFIED** in mobile request model and backend search path | “Use search and filters to narrow your options.” Avoid promising every filter for every listing. |
| Map-based property discovery | **VERIFIED** in mobile data source/routes | “Explore properties on a map” only after confirming the feature remains exposed in the current released app. |
| Property detail and viewing information | **VERIFIED** in source | “Review listing details and follow up with the relevant contact.” Do not promise accuracy or verification beyond the actual listing fields. |
| Save listings and saved searches | **VERIFIED** in mobile/backend sources | Safe to describe as app functionality, subject to release validation. |
| Compare properties | **VERIFIED** in mobile/backend sources | Safe to mention as a tool for reviewing options, not as a recommendation or quality ranking. |
| Enquiries and site visits | **VERIFIED** in routes and mobile workflows | “Send an enquiry or request a viewing.” Do not imply a visit is accepted until the relevant party confirms. |
| Rental applications/proposals and tenancy workflow | **VERIFIED** in backend/mobile source | “Continue an application through the app” is safer than promising approval or a completed tenancy. |
| Messaging | **VERIFIED** as an authenticated app/backend capability | “Continue the conversation in the app,” subject to recipient participation and service availability. |
| Room/bed inventory creation and publication by providers | **PARTIALLY IMPLEMENTED** | Discovery support exists, but the Task 16.2 audit identifies missing provider-side room/bed create/edit UI. Do not market room/bed publishing as a complete provider capability. |

Public copy must distinguish **discovering and requesting** from an external
party's response or approval. No property count, success rate, average rent,
approval promise, or listing-verification guarantee was found.

## 5. Property-provider capability inventory

Evidence: `Mobile/lib/features/property_management/data/datasources/property_remote_datasource.dart`,
`Mobile/lib/features/provider/presentation/pages/provider_onboarding_page.dart`,
`server/src/modules/landlord/`, `server/src/modules/agent/`,
`server/src/modules/caretaker/`, and
`docs/reports/TASK_14_8_PROVIDER_MARKETPLACE_DASHBOARDS_AUDIT_REPORT.md`.

| Audience/workflow | Status | Safe description |
|---|---|---|
| Landlord/property owner: property and listing management | **VERIFIED** in backend/mobile source | Owners can manage property/listing workflows through the app; do not imply every owner can publish without authorization and required information. |
| Landlord: enquiries and viewing requests | **VERIFIED** in source | “Manage enquiries and viewing requests in the app.” |
| Landlord: rental applications/proposals and tenant onboarding | **VERIFIED** in source | Describe as workflow support; never imply tenant approval is automatic or guaranteed. |
| Property manager | **PARTIALLY IMPLEMENTED** | Category/profile options exist, but capabilities depend on assigned access and landlord/property workflows. Avoid claims of a complete standalone property-manager product. |
| Real-estate agent/agency | **PARTIALLY IMPLEMENTED** | Agent endpoints are assignment-oriented; the provider audit reports no dedicated agent dashboard and no independent full listing/quotation CRM. Use “agents can participate in supported property workflows” only after company approval. |
| Caretaker | **PARTIALLY IMPLEMENTED** | Assigned-property and operational workflows exist; no dedicated standalone caretaker dashboard was evidenced by the provider audit. |
| Service-provider profiles/onboarding | **PARTIALLY IMPLEMENTED** | Mobile onboarding creates draft profiles; the page explicitly says verification and permission/assignment rules activate operations. A selectable category is not approval, market supply, or an active service. |
| Moving, garbage, and laundry provider workflows | **PARTIALLY IMPLEMENTED** | Dedicated service workflows exist; enrollment, profile approval, offering status, staff readiness, and real supply remain operational prerequisites. |
| Other home-service provider workflows | **PARTIALLY IMPLEMENTED** | Generic provider offerings and quotations exist, but dedicated end-to-end operational depth differs by service (see matrix). |
| Marketplace payouts/commissions | **NOT IMPLEMENTED** in evidence | Do not advertise provider earnings, guaranteed payout, commissions, or in-app settlement. Existing provider audit says marketplace settlement is absent. |

## 6. Service-category readiness matrix (21 service lines)

The rows below group actual category identifiers into 21 understandable service
lines; they are not claims of 21 verified operating businesses. Generic
marketplace evidence is the authenticated category catalogue, request and
quotation routes (`server/src/modules/marketplace/marketplace.routes.ts` and
`marketplace.service.ts`), mobile category browse/request pages, and migration
seeds 109, 112, 116, and 118. The operations column identifies source modules
and integration-test files; those tests were not run for this audit.

**Safe to advertise** means safe to explain as an in-app category/request
capability with an explicit availability caveat. It never means currently
available in a specific location.

| # | Service line and category IDs | Request/quotation evidence | Dedicated operations evidence | Status / public decision |
|---:|---|---|---|---|
| 1 | Local/household and office moving: `moving_apartment`, `moving_commercial`, `moving_furniture`, `moving_household`, `moving_local`, `moving_office`, `moving_appliance`, `moving_loading` | Generic marketplace plus moving-specific marketplace search, request, and quotation flows | `/api/v1/moving`; `moving.test.ts`, `task-14-18-marketplace.test.ts`; scheduling, staff/fleet, progress, completion submission and customer confirmation are represented in source/tests | **PARTIALLY IMPLEMENTED** as a public service. Safe to describe the app workflow; confirm active providers and coverage. |
| 2 | Long-distance, packing, and related moving: `moving_long_distance`, `moving_packing` (and related moving IDs) | Same moving marketplace flow | Same moving operations module; route categories and tests demonstrate moving lifecycle, but no current local supply verified | **PARTIALLY IMPLEMENTED**. Use qualified category copy only. |
| 3 | Household/residential and scheduled waste collection: `garbage_household`, `garbage_estate`, `garbage_residential`, `garbage_one_time`, `garbage_scheduled` | Generic marketplace and dedicated garbage customer/provider flows | `/api/v1/garbage`; `garbage.test.ts`; jobs, agreements/occurrences, staff, checklist, schedule, completion and customer confirmation routes | **PARTIALLY IMPLEMENTED**. Safe as an app-supported request category, not a local availability claim. |
| 4 | Recycling, bulky, organic, and commercial collection: `garbage_recycling`, `garbage_bulky`, `garbage_bulk`, `garbage_organic`, `garbage_commercial` | Generic marketplace and garbage flows | Same garbage operations module/test; category-specific real-world handling and lawful disposal were not independently verified | **PARTIALLY IMPLEMENTED**. Avoid claims about hazardous-waste handling, recycling outcomes, or licensed disposal. |
| 5 | Washing, wash-and-fold, drying, and pickup/delivery: `laundry_washing`, `laundry_wash_fold`, `laundry_drying`, `laundry_folding`, `laundry_pickup_delivery`, `laundry_household` | Generic marketplace and laundry workflows | `/api/v1/laundry`; `laundry.test.ts`; item intake, inspection, staff, handovers, progress and customer confirmation represented | **PARTIALLY IMPLEMENTED**. Confirm that pickup/delivery and turnaround are actually offered before copy says so. |
| 6 | Dry cleaning, ironing, bedding, and household textiles: `laundry_dry_clean`, `laundry_dry_cleaning`, `laundry_ironing`, `laundry_iron_only`, `laundry_bedding`, `laundry_textile`, `laundry_commercial` | Generic marketplace and laundry workflows | Same laundry operations module/test; item-level inspection and handover paths are present | **PARTIALLY IMPLEMENTED**. Do not promise specialty fabric handling, turnaround, or commercial capacity without company confirmation. |
| 7 | Home, deep, and office cleaning: `clean_home`, `clean_deep`, `clean_office` | Generic category/request/quotation flow; category-specific detail validation | `/api/v1/cleaning-operations`; `cleaning-operations.test.ts`; assessments, checklists, materials, staff, progress, attachments, completion and customer confirmation | **PARTIALLY IMPLEMENTED**. Can describe request/workflow support; verify local provider supply and scope. |
| 8 | Plumbing and emergency plumbing: `plumbing_general`, `plumbing_emergency` | Generic marketplace; strict category details | Shared request/quotation flow only; no dedicated plumbing operations module found. Generic provider-driven `advanceJob` is not equivalent to a full service lifecycle | **PARTIALLY IMPLEMENTED**. Do not advertise emergency response or 24/7 service. |
| 9 | Electrical work and wiring: `electrical_general`, `electrical_wiring` | Generic marketplace; strict category details | Shared request/quotation flow; no dedicated electrical operations module found | **PARTIALLY IMPLEMENTED**. Do not claim certification, licensing, or safety guarantees. |
| 10 | HVAC: `hvac_service` | Generic marketplace; category-specific detail schema | Shared request/quotation flow; no dedicated HVAC lifecycle found | **PARTIALLY IMPLEMENTED**. Avoid service-contract, emergency, or maintenance-guarantee claims. |
| 11 | Pest control: `pest_control_general` | Generic marketplace; category-specific detail schema | No dedicated pest-control lifecycle found. The cleaning test uses the category for strict validation, which does not establish a pest-specific operational workflow | **PARTIALLY IMPLEMENTED**. Do not claim fumigation methods, certified applicators, or health/safety outcomes. |
| 12 | Landscaping and gardening: `landscaping_general`, `gardening` | Generic marketplace; category-specific detail schemas | Shared request/quotation flow; no dedicated landscaping lifecycle found | **PARTIALLY IMPLEMENTED**. Do not imply recurring maintenance, equipment, or service-area supply. |
| 13 | Carpentry: `carpentry` | Generic marketplace; category-specific detail schema | Shared request/quotation flow; no dedicated carpentry lifecycle found | **PARTIALLY IMPLEMENTED**. Phrase as an in-app request category, not a guaranteed contractor service. |
| 14 | Painting and decoration: `painting`, `painting_decoration` | Separate seeded categories; category-specific request fields are present for decoration and painting | Shared request/quotation flow; no separate painting operations module found | **PARTIALLY IMPLEMENTED**. Confirm active providers, project scope, and materials before stronger claims. |
| 15 | Roofing: `roofing` | Generic marketplace; strict roofing details | `/api/v1/finishing-operations`; `finishing-operations.test.ts` exercises roofing, project progress and customer confirmation | **PARTIALLY IMPLEMENTED**. Source lifecycle exists; do not claim roofers are available, licensed, insured, or weather-ready. |
| 16 | Flooring: `flooring` | Generic marketplace; strict flooring details | Finishing operations module/test includes per-category validation and job workflow | **PARTIALLY IMPLEMENTED**. Confirm provider supply and actual service scope. |
| 17 | Tiling: `tiling` | Generic marketplace; strict tiling details | Finishing operations module/test includes category validation and job workflow | **PARTIALLY IMPLEMENTED**. Confirm provider supply and actual service scope. |
| 18 | Appliance repair: `appliance_repair` | Generic marketplace; category-specific request details | Shared request/quotation flow; no dedicated appliance-repair lifecycle found | **PARTIALLY IMPLEMENTED**. Do not promise diagnostics, parts, warranty, or repair success. |
| 19 | Handyman/general repairs: `handyman` | Generic marketplace; category-specific request details | Shared request/quotation flow; no dedicated handyman lifecycle found | **PARTIALLY IMPLEMENTED**. Explain that scope and provider acceptance are request-specific. |
| 20 | Wi-Fi and internet installation/connectivity: `wifi_installation`, `internet_installation` | Distinct seeded categories and separate mobile forms/schema; catalogue/request/quotation flow | `/api/v1/installation-operations`; `installation-operations.test.ts` exercises installation workflow and Wi-Fi category validation. The generic provider offering route accepts a domain/category but does not establish live network installers | **PARTIALLY IMPLEMENTED**. Safe to list as request categories with availability caveat; do not promise ISP service or connectivity outcome. |
| 21 | Solar installation and maintenance: `solar_installation` | Distinct seeded category with a specific mobile form and backend schema | `/api/v1/installation-operations`; `installation-operations.test.ts` uses solar and exercises the shared installation lifecycle | **PARTIALLY IMPLEMENTED**. Source workflow exists; do not claim active solar providers, licensing, warranties, or equipment supply. |

**Lifecycle distinction:** migrations 109/112/116/118 establish catalogue
categories; migration 109 and marketplace routes establish a generic request
and quotation engine. The generic `advanceJob` action is provider-driven. It
does not establish the domain-specific scheduling, staffing, inspection,
evidence, service completion submission, and customer confirmation present in
dedicated operations modules. Avoid describing every seeded category as a
fully managed or end-to-end service.

## 7. Findings on individual service claims

### Safe with qualification

- “Browse home-service categories and send a service request in the app.”
- “Providers may review eligible requests and submit a quotation.”
- “Some services have additional job-management steps in the app.”
- For a named service, use “request [service] in the app” rather than “Get Keja
  provides [service]” until supply and coverage are confirmed.

### Do not publish without confirmation/evidence

- “Available near you,” any county/city coverage map, provider count, service
  volume, ratings, response-time/arrival guarantees, prices, or customer quotes.
- “Verified/certified/licensed/insured” provider claims or specific background
  checks, warranty, refund, complaint-resolution, or quality guarantees.
- “24/7,” emergency response, same-day service, recurring service, pickup and
  delivery, eco-friendly practices, recycling outcomes, or hazardous-waste
  handling.
- Claims that a category has an active provider merely because an ID is seeded,
  appears in mobile catalogue code, or is selectable during profile onboarding.
- Marketplace payment, commissions, or provider payouts; the provider audit
  reports marketplace settlement is absent.

## 8. Draft homepage copy for review

The following is intentionally restrained draft text; it describes source-
supported app capabilities and contains no unverified company or market claims.

### Hero

**Eyebrow:** PROPERTY AND HOME SERVICES
**Heading:** Find your next keja.
**Body:** Explore property, manage property-related steps, and browse home-
service options with Get Keja’s mobile app.
**Primary CTA:** Explore the app
**Secondary CTA:** See how it works
**Availability note:** Get Keja’s customer and provider experiences are in the
mobile app. Service and property availability depends on what is currently
listed and who is accepting requests.

### Audience strip

**Property seekers · Property owners and managers · Agents · Home-service
providers**

Use “supported workflows vary by role” in adjacent explanatory copy. Do not
imply every audience has a complete independent dashboard.

### Property seekers

**Heading:** Explore homes that fit your search.
**Body:** Search and filter property listings, review available details, save
options, compare properties, and continue with an enquiry or viewing request
from the app. Confirm important details with the relevant contact before you
make a commitment.
**CTA:** See how property discovery works → `/features` or a future
`/property-seekers` page.

### Property owners and managers

**Heading:** Keep property activity moving.
**Body:** Eligible property owners and managers can use Get Keja’s mobile
workflows to manage property and listing information, respond to enquiries, and
follow viewing and rental-application steps.
**CTA:** Learn about property workflows → `/benefits`.
Use only after product owner confirms account eligibility and published
workflows in the current app release.

### Home services

**Heading:** Start a home-service request in the app.
**Body:** Browse service categories, describe what you need, and submit a
request. Eligible providers may review requests and send a quotation. A
category in the app does not guarantee a provider is available in your area.
**CTA:** Explore app features → `/features`.
Do not use “book instantly” or imply guaranteed matches or appointments.

### How it works

1. **Open Get Keja on mobile.** The public website explains the platform; the
   app contains the customer and provider workflows.
2. **Explore a property or service category.** The available details and
   categories depend on current app data.
3. **Take the next step.** Enquire, request a viewing, submit a service request,
   or respond to a workflow as supported. Confirm agreements and details with
   the other party.

### Trust and safety

**Heading:** Make informed choices.
**Body:** Review the information shown, ask questions, and independently
confirm property, provider, payment, and service arrangements before committing.
Get Keja does not guarantee a listing, provider, quotation, or outcome.
**CTA:** Read FAQs → `/faq`.

### Download close

**Heading:** Continue with Get Keja on mobile.
**Body:** Official app-store links will be shown here once the company confirms
the correct public destinations.
**CTA:** App download information → `/download`.

## 9. Existing public routes and recommended content treatment

Existing routes were confirmed in
`Client/src/app/(marketing)/`: `/`, `/about`, `/benefits`, `/contact`,
`/download`, `/faq`, `/features`, `/how-it-works`, `/privacy`, and `/terms`.
The website audit at `docs/architecture/getkeja-public-website-content-audit.md`
contains the current page/section inventory and UX findings.

| Route | Recommendation |
|---|---|
| `/` | Use the draft sequence above: clear mobile-first hero → seeker value → provider/property workflows → home-service request caveat → how it works → trust/safety → FAQs → confirmed download CTA. |
| `/about` | Explain the product purpose and mobile-first boundary. Do not invent a founding story, company mission history, team, or impact numbers. |
| `/benefits` | Retain audience-based content; separate verified landlord capabilities from partial agent/caretaker workflows. Avoid calling every role a fully supported provider dashboard. |
| `/features` | Replace broad claims with grouped property-seeker features, landlord workflows, and the request/quotation service marketplace. Add availability and role caveats. |
| `/how-it-works` | Explain app installation, searching/requesting, and follow-up. Make clear that responses, viewings, quotations, approvals, and service outcomes depend on other participants. |
| `/download` | Keep unavailable store destinations disabled until verified official links are supplied. Do not use unofficial APK URLs or generic store-search links. |
| `/faq` | Add questions on website-vs-app, provider/service availability, listings and independent verification, requests vs bookings, quotations/prices, and app downloads. |
| `/contact` | Confirm support email/help centre ownership, monitoring, privacy, and escalation before asserting response expectations. Never request passwords, OTPs, or payment secrets. |
| `/privacy`, `/terms` | Verify each destination and legal content, update the canonical public URL once approved, and ensure the links do not lead to missing or stale policies. |

Do not create a separate thin page for every category. A single services/features
page with well-organized sections is preferable until verified provider supply
and unique search-intent content justify more pages.

## 10. Recommended public navigation and sitemap

**Initial navigation:** About · How it works · Features · FAQs · Get the app.
Keep Contact, Privacy, and Terms in the footer. Make the primary CTA point to
`/download` until official installation URLs are approved.

**Recommended launch sitemap:**

- `/` — overview and conversion.
- `/about` — product purpose and mobile-first explanation.
- `/features` — verified property and home-service workflow descriptions.
- `/how-it-works` — steps and expectations.
- `/benefits` — audience-based explanation; optionally rename to “For you” only
  if a content/design review supports it.
- `/faq` — availability, verification, workflow, and support answers.
- `/download` — confirmed install destinations when available.
- `/contact`, `/privacy`, `/terms`.

Do not create customer web portals, “search homes” web listings, individual
service SEO landing pages, location pages, or provider dashboard links as part
of public content without a separately approved product scope and evidence.

## 11. Image requirements and placement

Existing files in `Client/public/` include `HOMELIST.jpeg`, `HOMELISTING.jpeg`,
`HOME.jpeg`, `LAUNDARY.jpeg`, `GARBAGE.jpeg`, `ROUTE.jpeg`, `rms.jpeg`,
`MOBILELOGO.jpeg`, and `LOGO1.jpeg`, plus default Next.js SVGs. Phase 1 noted
that some assets are small, text-heavy, or do not clearly match their current
alt text. Retain them only after a visual review and verify the rights and
accuracy of each image. Do not stretch low-resolution artwork or use a
misleading alt description.

| Image requested from company/user | Placement / role | Recommended source format and ratio | Must confirm |
|---|---|---|---|
| Real Get Keja app screenshots (property search/results and detail) | Seeker feature section; authentic product illustration | Original device screenshots, supplied at native resolution; present in device frame, no fake UI | Current released app version; redact all personal data |
| Real app screenshots (saved/comparison/enquiry/viewing) | Seeker workflow section | Screenshots at native resolution; crop consistently | Feature availability in released app and user-data privacy |
| Landlord property/listing workflow screenshot | Property owner section | Native app screenshot or approved photo | Whether pictured workflow is live/current |
| Service marketplace category/request and provider quotation screenshots | Service section | Native screenshots; show request vs quotation accurately | Do not imply a booking, provider availability, or payment if not present |
| Moving, laundry, garbage, cleaning, repair, installation, and finishing photography | Optional grouped services section; supporting editorial photographs | Landscape 4:3 (minimum 1200×900) or square 1:1 (minimum 1000×1000); consistent real-world photography | Service/provider permission, relevance, location rights, and actual service scope |
| Team/office/operations photo | About/trust section only if provided | Landscape 3:2, minimum 1200×800 | Names/roles and consent; do not imply scale or certification |
| Brand logo/wordmark | Header, footer, app/download section | SVG preferred, otherwise transparent PNG at ≥2× intended display size | Official current brand source and usage rules |

Prefer a smaller set of truthful product screenshots plus a few consistent
service photographs over stock imagery implying Get Keja itself performs the
services. Do not generate placeholder images. Keep descriptive alt text
specific to visible image content; decorative images should have empty alt text.

## 12. Company confirmation checklist (required before publishing stronger claims)

The content owner should provide written answers and evidence for:

1. What is the legal company name, official public brand spelling, public
   contact address, and currently approved short company description?
2. What are the official Google Play and Apple App Store URLs? Which app IDs,
   regions, and release versions do they represent?
3. Which of the seeded service categories are actively open to customer
   requests today? Which are hidden, paused, experimental, or not yet supplied?
4. For each category, which counties/cities are actually served today, and who
   owns keeping that data current? Do not use broad “Kenya-wide” language without
   evidence.
5. Are service providers currently approved and accepting requests? What does
   “approved” mean, what checks are done, and what can be stated publicly?
6. Are emergency, same-day, recurring, pickup/delivery, licensed/certified,
   insured, warranty, or eco-friendly claims approved and documented?
7. Are quotations, prices, taxes, cancellation, refunds, platform fees, and
   provider settlement handled in the released product? Which terms may the
   website describe? The source audit did not establish marketplace payouts.
8. Which property/listing verification steps are performed, by whom, and what
   disclaimer should visitors see? Is “verified listing” permitted?
9. Which customer/provider screenshots and service photos are approved for
   public use? Obtain rights/consent and remove private information.
10. Is `support@getkeja.com` monitored? Is `https://help.getkeja.com` live and
    authoritative? What are support hours and expected response language, if any?
11. Do public Privacy and Terms pages resolve to current approved legal text?
12. Which languages, accessibility commitments, and support channels are
    currently available?

Until confirmed, omit statistics, testimonials, partner names, property counts,
ratings, pricing, market coverage, customer outcomes, certifications, response
times, and safety guarantees.

## 13. SEO and discoverability recommendations

- Give every public route a unique, accurate title and description. Existing
  route metadata is sparse; `/features` and `/how-it-works` provide titles but
  no route-specific descriptions in the inspected source.
- Set a verified canonical production origin before adding canonical tags,
  Open Graph URLs, social images, sitemap, or robots directives. Do not guess
  domains or index internal routes.
- Add Open Graph/Twitter metadata only with approved logo/imagery and stable
  public URLs. Ensure titles and social copy describe a mobile platform rather
  than a public rental portal.
- Add sitemap and robots configuration after confirming the intended domain and
  pages. Exclude authentication, admin, moderator, and other private portal
  surfaces.
- Use a single strong page for service discovery; organize real categories
  without multiplying thin pages. Do not make location pages or claim service
  coverage that has not been confirmed.
- Add appropriate Organization/WebSite structured data only after legal company
  identity, public URL, logo, and contact data are approved. Avoid fabricated
  LocalBusiness, Offer, AggregateRating, Review, or service-area schema.
- Review every image's alt text and metadata; optimize image delivery without
  changing the meaning of the visual.
- Link relevant pages internally: home → features/how-it-works/download; feature
  sections → FAQs; contact/legal in footer. Avoid public internal-tool links.

## 14. Accessibility, responsiveness, and trust

The existing marketing shell has a responsive menu button with
`aria-expanded`/`aria-controls`, labels navigation, uses semantic headings in
many sections, and uses `next/image`. These are useful foundations, not a
completed accessibility audit. Phase 1 did not run browser, keyboard,
screen-reader, or automated accessibility checks.

Before release, verify keyboard operation and visible focus, menu dismissal and
focus behavior, heading order, contrast, link purpose, form/error announcements,
reduced motion, image alt accuracy, zoom/reflow, and touch-target size. Test
phone, tablet, and desktop breakpoints with actual content and translations.

Trust copy should be candid: the app connects participants and presents
information; visitors should confirm material property/service details before
committing. Do not imply escrow, payment protection, provider vetting, listing
verification, insurance, or guaranteed outcomes without approved evidence.

## 15. Current content and UX gaps to address

- Generic copy does not distinguish which role workflows are mature versus
  assignment-scoped or incomplete.
- The main app-store CTA currently leads to placeholders because official store
  URLs have not been verified. This is correct and should remain so until the
  company confirms links.
- Service copy risks presenting seeded categories as available services. Add a
  clear availability caveat wherever categories are named.
- The site needs genuine product screenshots and approved service photography;
  existing assets should be checked for subject/alt-text mismatch, resolution,
  and reuse rights.
- The website should tell visitors what happens after an enquiry, request,
  quotation, application, or viewing request—and what depends on another
  participant.
- Confirm public contact and legal destinations. Do not promise support
  response times until operationally approved.
- Ensure hierarchy supports the primary journey: understand Get Keja → see
  relevant capability → understand app-only experience → install or contact.

## 16. Suggested implementation roadmap (approval required before execution)

1. **Content and claims approval:** Answer the confirmation checklist; approve
   language for property roles, each service category, safety, and support.
2. **Asset collection and route plan:** Supply official logo/screenshots/photos,
   approve rights/alt descriptions, confirm app-store URLs and legal destinations.
3. **Public content implementation:** Update homepage and existing About,
   Benefits, Features, How-it-works, FAQ, Download, and Contact pages. Keep
   mobile-only workflows explicit; no dashboards or fabricated service supply.
4. **Design/accessibility pass:** Improve responsive hierarchy, CTA prominence,
   readable copy, image treatments, keyboard/focus behavior, contrast, and
   semantic structure.
5. **SEO and release validation:** Metadata, canonical, Open Graph, sitemap,
   robots, structured data as appropriate; test links, mobile/desktop layouts,
   accessibility, image loading, and app-store destinations.

Do not start Phase 3 or alter the website until the user approves this
content/claim direction and provides or approves the needed assets.

## 17. Dependencies, risks, and unresolved questions

**Dependencies:** company claim approvals; current app-store URLs; approved
screenshots and image rights; active category/service supply list and service
areas; canonical production domain; authoritative contact and legal URLs.

**Risks:** public expectation exceeds actual service supply; a category seed is
mistaken for a live provider; incomplete provider/agent/caretaker interfaces are
marketed as finished; a service photograph implies a direct company operation;
old app UI is published; visitors infer verification or safety guarantees;
broken store/legal/support links undermine trust.

**Unresolved:** current live app release and app-store status; production
category visibility; active provider/category/county matrix; actual verification
policy; service pricing/payment/settlement; claim owner and refresh cadence;
official imagery and brand source; public legal/support URL ownership.

## 18. Approval gate

Approve this content direction only if the company accepts these guardrails:

- The website is informational and directs visitors to the mobile app.
- It may describe source-supported workflows, but does not equate implementation
  with live availability.
- Home-service categories are framed as request/discovery options, with
  location/provider caveats until supply is confirmed.
- No invented metrics, testimonials, provider credentials, local coverage,
  response promises, prices, partnerships, or safety assurances are published.
- Official app-store, privacy, terms, and support destinations are confirmed
  before they are represented as live.

**Current recommendation:** content strategy approved in principle; publication
of stronger company/service availability claims and implementation remain
blocked on the company confirmations above. No Phase 3 implementation was
started.
