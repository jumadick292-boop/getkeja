# Get Keja Phase 5B — Service Content Architecture

**Status:** Planning only. All routes below are proposals; none are implemented
by this report. No application code was changed.

## 1. Executive summary

The public website already explains Get Keja as a mobile platform and gives a
carefully qualified overview of home-service requests. It does not yet have a
service hub, dedicated service-family pages, or useful links from the service
cards on the homepage and Features page. Its current service explanations are
repeated across several general product pages, with limited detail on what
happens after a request.

The Phase 5A category inventory is useful as a **seeded catalogue inventory**,
not proof that all 55 categories are customer-visible, enabled, independently
operational, tested, deployed, or currently serviceable. Seven shared
operational modules and related tests exist in source. Their existence does
not demonstrate a distinct workflow for every category routed through a
shared domain module. The report's category-by-category maturity “A” should
therefore be qualified: at category level the demonstrated baseline is a
generic request-and-quotation path (B), with richer operations implemented at
the domain/family level. Production deployment and live provider availability
remain unverified.

Recommended architecture: one proposed `/services` overview and eight
substantive service-family pages, with no individual category pages in the
initial implementation. Keep the existing general product pages, app-only
workflow boundary, and availability qualification. Every conversion CTA
should go to `/download`; this is an information/status page today, not a
verified app-store download destination.

## 2. Phase 5A validation

### Findings and qualifications

| Phase 5A conclusion | Phase 5B validation |
|---|---|
| 55 distinct seeded service-category IDs exist across 18 service domains. | Supported as a migration-seed count by migrations 107, 109, 112, 116 and 118. It is not a live catalogue query. Duplicate inserts and `ON CONFLICT DO NOTHING` affect the effective seeded rows as described in Phase 5A. |
| The mobile app obtains the marketplace catalogue from the backend. | The website and repository describe this API-backed pattern; it does not establish that all seeded rows are active or visible in a deployed app. Confirm active categories against the intended release and live catalogue before naming them as currently available. |
| Every category maps to an operational module and is maturity A. | Too broad when read as a category-level finding. The seven operational modules are grouped by domain and support richer operations after a provider creates a job/order. A category's domain association is not evidence that the category has its own tailored intake, unique operations, full lifecycle, or test coverage. Use B for the common category request/quotation capability; describe the domain module separately as an implemented family-level capability. |
| Some categories have dedicated request details. | Confirmed as a limited distinction, not a complete service workflow: the mobile marketplace form has conditional forms for Wi-Fi installation, internet installation, solar installation, and painting & decoration. Moving has a separate wizard whose submission path is specifically `moving_household`. The other marketplace categories should not be described as having equally tailored customer forms. |
| Tests exist for operational modules. | Test files are present for the shared marketplace and each of the seven operational groups. Phase 5A reports they were reviewed but not run; this Phase 5B review did not execute them. File presence is not a passing test result or production evidence. |
| The platform has provider onboarding, quotations, and configurable coverage. | Source supports these implementation claims. It does not prove a live provider network, category-specific credentials, reliable customer-facing coverage, capacity, or provider availability. Provider profile types are not one-for-one with all service families. |
| Legacy moving, garbage, and laundry requests are separate from the unified marketplace lifecycle. | Preserve this boundary. Do not describe legacy requests as automatically becoming quotation-linked operational jobs; no such bridge was established. |

### Revised evidence and maturity language

- **Catalogue evidence:** migrations seed a category ID and domain. This does
  not show that the row is deployed, active, rendered to customers, or offered
  by a provider.
- **Generic workflow evidence:** the shared marketplace supports category
  requests and provider quotations, subject to eligibility and active records.
  Treat this as maturity **B** for category-level public descriptions.
- **Family operations evidence:** moving, garbage, laundry, home maintenance,
  cleaning/property care, installation/technical services, and finishing/
  building have domain-level operational modules. They act on operational
  jobs/orders after the relevant request/quotation step; do not imply that
  every category has a unique or independently verified lifecycle.
- **Category-specific intake evidence:** only the UI paths stated above are
  sufficiently specific to call out in content. Category IDs in a dropdown or
  catalogue are not proof of a purpose-built customer experience.
- **Test evidence:** test sources exist, but no test execution or result is
  claimed here.
- **Deployment and live operations:** not verified. No production service,
  database, provider roster, coverage, or field-completion evidence was
  inspected for this phase.

For content planning, the inventory is grouped below by customer intent. The
grouping is a proposed editorial taxonomy, not a claim that the mobile
catalogue currently displays all IDs:

| Proposed family | Seeded category IDs from Phase 5A | Current source-level maturity note |
|---|---|---|
| Moving and relocation | `moving_household`, `moving_apartment`, `moving_office`, `moving_commercial`, `moving_local`, `moving_long_distance`, `moving_furniture`, `moving_appliance`, `moving_packing`, `moving_loading` | Generic request/quotation at category level; moving operations exist as a domain workflow. Separate moving UI evidence is limited to the household wizard. |
| Waste collection | `garbage_residential`, `garbage_commercial`, `garbage_estate`, `garbage_scheduled`, `garbage_one_time`, `garbage_bulk`, `garbage_recycling`, `garbage_household`, `garbage_bulky`, `garbage_organic` | Generic request/quotation; garbage operations include collection-job and recurring-agreement functionality in source. Do not promise recurring service, waste acceptance, or recycling outcomes. |
| Laundry and textile care | `laundry_washing`, `laundry_drying`, `laundry_ironing`, `laundry_dry_cleaning`, `laundry_folding`, `laundry_bedding`, `laundry_household`, `laundry_commercial`, `laundry_pickup_delivery`, `laundry_wash_fold`, `laundry_dry_clean`, `laundry_iron_only`, `laundry_textile` | Generic request/quotation; a laundry order lifecycle exists in source. Do not promise turnaround, collection, garment outcome, or commercial capacity. |
| Cleaning, pest and grounds care | `clean_home`, `clean_deep`, `clean_office`, `pest_control_general`, `landscaping_general`, `gardening` | Generic request/quotation; shared cleaning/property-care operations exist. These distinct domains should be explicitly named if included under one content family. |
| Plumbing and electrical | `plumbing_general`, `plumbing_emergency`, `electrical_general`, `electrical_wiring` | Generic request/quotation; these categories use the shared home-maintenance operational module. “Emergency” is a category label, not evidence of 24/7 response. |
| Home maintenance and repairs | `hvac_service`, `carpentry`, `appliance_repair`, `handyman` | Generic request/quotation; the home-maintenance module exists. No universal trade qualification or repair outcome is established. |
| Technical installation | `wifi_installation`, `internet_installation`, `solar_installation` | Generic request/quotation plus tailored request fields for these three categories; shared installation operations exist. No ISP service, certification, grid connection, savings, or performance claim. |
| Finishing and renovation | `painting`, `roofing`, `flooring`, `tiling`, `painting_decoration` | Generic request/quotation; the finishing module exists. Tailored marketplace fields are evidenced for `painting_decoration`, not all finishing categories. |

The source inventory also has separate legacy moving request types (including
an `international_move` enum value), legacy property-scoped waste requests,
and legacy laundry requests. These should not be added as public service
promises without confirming their relationship to the current marketplace.

### Evidence boundaries for every content page

Each proposed page may say that the app lets customers browse the relevant
category when it is available, describe a need, and submit a request. It may
say that an eligible provider **may** review an applicable request or send a
quotation. A family-level operations description may be included only as a
qualified description of source functionality after an accepted quotation and
provider-created job/order. Avoid statements that make this sound like a
guaranteed, universally available, end-to-end live service.

Keep this qualification wherever service availability is discussed:

> Available categories and providers depend on current service coverage.
> Submitting a request does not guarantee provider availability or acceptance.

## 3. Existing public website content audit

| Existing route | Current service-related content and role | Architecture recommendation |
|---|---|---|
| `/` | Eight service-family summary cards, general request/quotation explanation, availability qualification, app boundary and homepage FAQs. The service cards are article cards rather than links to detail pages. | Keep as a concise introduction. Link each service card to its proposed family page and link the section heading to `/services`. |
| `/features` | Repeats eight service families in a short catalogue-like grid; includes a caveat that categories differ and a category does not guarantee a provider. The service cards are not detailed service explanations. | Keep focused on general app capabilities. Replace neither the page nor its property content; add a link to the service hub and family pages from the service section. |
| `/how-it-works` | Explains a general request path: browse a category, describe the need, submit, wait for a possible provider response, and continue supported job steps. | Keep as the cross-service process explanation. Link service-specific context back to the relevant family page. |
| `/faq` | Has a single general “Home-service requests and providers” group covering request, provider availability, quotes, and onboarding. | Keep general questions here; add only cross-service basics. Put family-specific questions on the relevant page or a later approved FAQ expansion. |
| `/about` | Explains platform purpose, roles, product principles, and broad home-service requests. | Keep as a general company/product page; avoid duplicating all category descriptions. |
| `/benefits` | Explains role-based product benefits, including home-service providers. | Keep role-oriented and link to provider participation explanation or service families where appropriate. |
| `/download` | Explains that workflows take place in the app, but verified Play Store and App Store links are not published. | Keep honest app-availability status. All new conversion CTAs may link here, but must not be presented as a verified store download. |
| `/contact` | Gives a listed support email whose monitoring and reachability are unconfirmed, and a help-centre destination that is not presented as active. | Keep support claims separate from service fulfilment. Do not imply support is available for urgent service dispatch. |
| `/privacy`, `/terms` | Legal-information drafts expressly state they require review and are not approved operative policies. | Keep these legal routes separate from service marketing. Resolve policy-owner/legal approvals independently. |

### Navigation, shared components and linking opportunities

- The marketing route group is `Client/src/app/(marketing)/`; the current
  ten-route set is explicitly enumerated in `Client/src/app/sitemap.ts`.
- `MarketingHeader`, `MarketingFooter`, `InfoPage`, and download-link UI are
  shared in `Client/src/components/marketing-site.tsx`. New service pages
  should reuse the shared marketing shell and visual language rather than
  creating a parallel site frame.
- The header currently prioritizes About, How it works, Features, and FAQs;
  the footer has grouped general information, support, and legal links.
  Add a single “Services” entry to both desktop and mobile navigation only
  after approval. Keep the header focused; do not list all eight families
  there.
- Homepage service cards and Features family cards are the strongest internal
  link opportunities. The home-services section on `/` can link to `/services`;
  each card can then link to a family page. Features, How it works, FAQs, and
  Download should link contextually rather than repeat full family-page copy.
- `InfoPage` is appropriate for the proposed service routes, subject to review
  of heading order, anchor behavior, and mobile layout during implementation.
  The legal routes use a separate layout and should remain separate.
- The current `/download` page has disabled/unpublished store destinations.
  CTA copy must say “See app availability” or otherwise make that status clear;
  do not call the CTA “Download now” until official destinations are verified.

## 4. Proposed service content hierarchy

All routes below are proposals, not existing routes. Publish the hub only when
it can accurately explain the request-and-quotation process and limitations.
Publish a family page only after its content evidence checklist is met. Do not
create individual pages for the 55 IDs.

1. **Service overview:** `/services`
2. **Service-family pages:**
   - `/services/moving`
   - `/services/waste-collection`
   - `/services/laundry`
   - `/services/cleaning-property-care`
   - `/services/plumbing-electrical`
   - `/services/home-maintenance`
   - `/services/technical-installation`
   - `/services/finishing-renovation`
3. **Supporting existing pages:** `/how-it-works`, `/features`, `/faq`, and
   `/download`. Keep these as general app/product information.

The eight-family split follows user intent and the existing public grouping,
not eight independent backend engines. Plumbing/electrical and general
maintenance share the home-maintenance operational module. Cleaning, pest
control, and grounds care are grouped editorially but have different category
domains. Family introductions must identify exactly which categories they
cover and avoid implying identical workflows.

### Proposed route and page matrix

| Proposed route | Page purpose | Target audience | Services covered | Verified content available | Unique content needed | Priority |
|---|---|---|---|---|---|---|
| `/services` | Explain what service requests are, how the marketplace path works, the limits of availability, and how to find family details. | Customers evaluating the service side of Get Keja; prospective providers secondarily. | All eight proposed families, clearly labelled as catalogue families rather than guaranteed live offerings. | Shared category request/quotation flow, app-only boundary, source-level family operations and existing qualification. | Confirm current customer-visible categories, current wording, information hierarchy, and an approved app CTA. | P0 |
| `/services/moving` | Explain the moving request path and distinguish the household wizard from generic category requests. | People planning household, apartment, office, furniture, or related moves. | Ten `moving_*` IDs listed above. | Moving module exists; moving marketplace job has logistics and lifecycle capabilities in source; a separate household request wizard exists. | Confirm which flows are current in the app, which category types can create an operational job, and which details the customer sees. | P1 |
| `/services/waste-collection` | Explain how a user can describe a collection request without promising pickup, timing, waste acceptance, or recycling outcome. | Households, property teams, and businesses considering a collection request. | Ten `garbage_*` IDs listed above. | Generic request/quotation; garbage operations and recurring-agreement source. | Confirm live display, accepted waste types, geographic constraints, and whether recurring functionality is user-facing and currently supported. | P1 |
| `/services/laundry` | Explain laundry categories and how customers can specify the request without promising collection, turnaround, or treatment outcome. | Households and prospective commercial customers. | Thirteen `laundry_*` IDs listed above. | Generic request/quotation; laundry item/order operations in source. | Confirm which category labels, handover/collection choices, and order steps are visible in the released mobile flow. | P1 |
| `/services/cleaning-property-care` | Help users distinguish cleaning, pest-control, and grounds-care request categories. | Households, property owners/managers, and other users with relevant needs. | `clean_home`, `clean_deep`, `clean_office`, `pest_control_general`, `landscaping_general`, `gardening`. | Generic request/quotation; shared cleaning/property-care operations. | Confirm whether all six categories are customer-visible, how their workflows differ, and which provider eligibility checks apply. | P2 |
| `/services/plumbing-electrical` | Explain request submission for plumbing and electrical issues, without implying emergency response or credential checks. | People describing plumbing or electrical work. | `plumbing_general`, `plumbing_emergency`, `electrical_general`, `electrical_wiring`. | Generic request/quotation; these domains route to home-maintenance operations in source. | Confirm the meaning of the “emergency” label, safe instructions, released intake fields, and actual professional qualification process. | P1 |
| `/services/home-maintenance` | Explain general repair and maintenance categories, separated from plumbing/electrical where that improves navigation. | People describing HVAC, appliance, carpentry, or general repair needs. | `hvac_service`, `carpentry`, `appliance_repair`, `handyman`. | Generic request/quotation; home-maintenance operational module. | Confirm which category names and request details appear in the mobile release and whether claims about parts or diagnosis are appropriate. | P2 |
| `/services/technical-installation` | Explain installation request categories and what information a customer may provide. | People considering Wi-Fi, internet-related installation, or solar installation. | `wifi_installation`, `internet_installation`, `solar_installation`. | Distinct category IDs, tailored request fields, and installation operations in source. | Confirm whether these forms and operations are present in the release; clarify relationship to internet service providers, permits, certification, and installation limits. | P1 |
| `/services/finishing-renovation` | Explain finishing/building request categories without implying full project management or a completed renovation service. | People planning painting, roofing, flooring, tiling, or decoration work. | `painting`, `roofing`, `flooring`, `tiling`, `painting_decoration`. | Generic request/quotation; finishing operations in source; `painting_decoration` has tailored intake fields. | Confirm released category labels, whether related categories are distinct to users, accepted project scopes, and any safety/licensing requirements. | P2 |

## 5. Content requirements for each proposed page

These are content briefs, not page copy. Statements about the app remain
conditional until checked against an approved, deployed release.

### `/services` — service overview

1. **Title:** Home services through Get Keja.
2. **Search intent:** Understand which home-service categories the platform
   describes and how to start a request.
3. **Customer problem:** A visitor wants to know whether a need belongs in the
   app and what submitting a request does.
4. **What Get Keja provides:** A mobile marketplace request and quotation path
   represented in source; no promise of provider response or fulfilment.
5. **Customer app actions:** Browse categories currently shown to the customer,
   describe a requirement, submit a request, and review a quotation if one is
   received.
6. **Provider actions:** Eligible providers may review applicable requests and
   submit quotations; richer family operations follow only where the relevant
   workflow and job/order exist.
7. **Limitations:** Include the required availability qualification; state
   clearly that requests are not confirmed bookings and not all categories or
   providers may be available.
8. **FAQs:** How does a request work? Does a request guarantee a provider?
   Does a category mean it is available nearby? Is a request a booking?
9. **Related pages:** All family pages, `/how-it-works`, `/faq`, `/download`.
10. **Primary CTA:** “See app availability” → `/download`.
11. **Visuals:** Simple request → possible quotation → possible next-step
    diagram, marked as an explanation rather than guaranteed outcome.
12. **Evidence before publication:** Confirm release-visible categories,
    approved terminology, current request/quote journey, CTA purpose, and
    product-owner approval of the qualification.

### Family-page briefs

#### `/services/moving`

- **Title / search intent:** Moving services through Get Keja; users learning
  how to describe a move and what the app may support.
- **Customer problem:** Organizing a move and understanding how to ask for
  relevant help.
- **Get Keja / customer app:** The app has a household moving wizard and
  marketplace categories; describe the wizard only as household-specific until
  other category paths are verified. Customers may submit a request and review
  a quotation if received.
- **Provider:** Eligible providers may review and quote. Source has a richer
  moving job lifecycle following accepted quotation and job creation.
- **Limitations:** No guaranteed mover, route, date, handling, price,
  insurance, commercial capacity, international service, or completion.
- **FAQs:** What details might I need to describe? Does submitting reserve a
  mover? Are all move types available? Is a quotation a fixed price?
- **Related pages / CTA:** `/how-it-works`, `/faq`, `/download`; CTA →
  `/download`.
- **Visual:** Original move-planning illustration; only approved, privacy-safe
  app screenshot if it reflects a released wizard.
- **Evidence before publication:** Confirm mobile wizard availability,
  supported categories, quote-linked job creation behavior, and current
  release screenshots.

#### `/services/waste-collection`

- **Title / search intent:** Waste collection requests through Get Keja; users
  understanding collection categories and request limitations.
- **Customer problem:** Explaining a collection need and relevant waste type.
- **Get Keja / customer app:** Browse an available category and submit a
  request with details asked for by the app.
- **Provider:** Eligible providers may review and quote; operational collection
  status, exceptions, and recurring agreements exist in source after job
  creation.
- **Limitations:** No promised collection date, item acceptance, regulated or
  hazardous-waste handling, recurring service, recycling destination, or
  environmental outcome.
- **FAQs:** Which waste types are accepted? Does recycling guarantee that
  materials are recycled? Is scheduled service guaranteed? What happens after
  I submit?
- **Related pages / CTA:** `/how-it-works`, `/faq`, `/download`; CTA →
  `/download`.
- **Visual:** Neutral waste-category illustration; do not use recycling
  imagery/copy that implies a verified downstream recycling outcome.
- **Evidence before publication:** Confirm live category labels, prohibited
  materials, user-visible recurring flow, and operational handling statements.

#### `/services/laundry`

- **Title / search intent:** Laundry and textile-care requests through Get
  Keja; users comparing listed request categories.
- **Customer problem:** Describing a laundry need and whether collection or a
  particular treatment is requested.
- **Get Keja / customer app:** Browse an available laundry category and submit
  a request; mention pickup preference only if confirmed in the release.
- **Provider:** Eligible providers may quote. Source includes item-level
  intake, inspection, processing stages, handover, and completion operations
  after order creation.
- **Limitations:** No promised pickup/delivery, turnaround, garment-care
  outcome, commercial capacity, or damage-free result.
- **FAQs:** Which laundry categories appear? Is pickup available? How is
  garment condition recorded? Is a turnaround time guaranteed?
- **Related pages / CTA:** `/how-it-works`, `/faq`, `/download`; CTA →
  `/download`.
- **Visual:** Laundry-care illustration; use screenshots only after checking
  they show released, approved, non-personal examples.
- **Evidence before publication:** Confirm customer-visible labels, release
  form fields, supported handover options, and which order steps are visible.

#### `/services/cleaning-property-care`

- **Title / search intent:** Cleaning and property-care requests through Get
  Keja; users identifying the relevant category.
- **Customer problem:** Distinguishing routine/deep/office cleaning, pest
  control, and grounds-care requests.
- **Get Keja / customer app:** Explain category browsing and request
  submission; list distinctions only when the current UI names them.
- **Provider:** Eligible providers may quote. Cleaning/property-care
  assessments, checklists, and job operations exist in source; do not suggest
  they apply identically to all three domains.
- **Limitations:** No guaranteed provider, treatment safety or outcome,
  licensed applicator, supplies, eco-friendly products, recurring service, or
  grounds-care result.
- **FAQs:** How do I choose a category? Are pest-control providers certified?
  Are cleaning products supplied? Is recurring service available?
- **Related pages / CTA:** `/how-it-works`, `/faq`, `/download`; CTA →
  `/download`.
- **Visual:** Distinct, clearly labelled illustrations for cleaning, pest
  control, and grounds care; avoid a single visual that implies one bundled
  service.
- **Evidence before publication:** Verify active customer-facing categories,
  category-specific intake, provider checks, and exact limits for treatments.

#### `/services/plumbing-electrical`

- **Title / search intent:** Plumbing and electrical requests through Get Keja;
  users seeking the appropriate request category.
- **Customer problem:** Explaining a home issue and understanding that the
  app-mediated request is not emergency dispatch.
- **Get Keja / customer app:** Browse the relevant available category and
  submit details asked for in the app. Do not publish unsafe DIY instructions.
- **Provider:** Eligible providers may review and quote; source maps these
  domains to home-maintenance operations after job creation.
- **Limitations:** The `plumbing_emergency` identifier does not establish
  emergency response. No guaranteed arrival, repair, electrician/plumber
  licence, inspection, or safety compliance.
- **FAQs:** Is this an emergency service? Does Get Keja verify licences? What
  happens after a request? Is a quote a confirmed appointment?
- **Related pages / CTA:** `/how-it-works`, `/faq`, `/contact`, `/download`;
  CTA → `/download`. Contact information is not a dispatch service.
- **Visual:** Clear, non-alarmist repair illustration; no emergency-response
  badge, licensed-trade icon, or “available now” visual.
- **Evidence before publication:** Product-owner confirmation of the
  “emergency” category meaning, provider qualification policy, and released
  customer journey.

#### `/services/home-maintenance`

- **Title / search intent:** Home maintenance and repair requests through Get
  Keja; users considering HVAC, appliance, carpentry, or general repairs.
- **Customer problem:** Describing a repair or maintenance need and selecting
  a useful category.
- **Get Keja / customer app:** Browse categories currently offered and submit
  a request with relevant details.
- **Provider:** Eligible providers may quote. Home-maintenance source includes
  inspection/diagnosis, plans, parts, amendments, scheduling, and completion
  confirmation for applicable jobs; do not imply universal use.
- **Limitations:** No guaranteed technician, diagnosis, part, manufacturer
  authorization, trade credential, warranty, appointment, or completion.
- **FAQs:** Which repair categories are shown? Are parts included? Does an
  appliance repair preserve a warranty? Are maintenance visits recurring?
- **Related pages / CTA:** `/services/plumbing-electrical`,
  `/services/finishing-renovation`, `/how-it-works`, `/download`; CTA →
  `/download`.
- **Visual:** Separate examples for a small repair and an appliance/HVAC
  request; no credentials or repair outcome represented as fact.
- **Evidence before publication:** Confirm active UI labels, supported
  category-specific details, and which provider/job steps apply to each group.

#### `/services/technical-installation`

- **Title / search intent:** Wi-Fi, internet-installation, and solar requests
  through Get Keja; users understanding what kind of request can be described.
- **Customer problem:** Explaining a connectivity or solar installation need
  without confusing an installation request with an ISP or utility service.
- **Get Keja / customer app:** Source has tailored request fields for the
  three categories; state that those fields are in the app only after confirming
  the release.
- **Provider:** Eligible providers may quote. Installation assessments,
  equipment/plans, testing and commissioning operations exist in source after
  job creation.
- **Limitations:** No internet service provision, network/speed guarantee,
  certification, grid approval, energy-savings estimate, warranty, or
  installation date.
- **FAQs:** Does Get Keja provide internet service? Can Wi-Fi installation
  guarantee coverage? Does a solar request include approvals? Is a provider
  certified?
- **Related pages:** `/services/home-maintenance`, `/how-it-works`, `/faq`,
  `/download`; CTA → `/download`.
- **Visual:** Separate Wi-Fi/network and solar illustrations; no performance
  gauges, savings figures, ISP marks, or certification badges without evidence.
- **Evidence before publication:** Verify each request form in a released app;
  confirm scope boundaries and provider qualification/approval wording.

#### `/services/finishing-renovation`

- **Title / search intent:** Finishing and renovation requests through Get
  Keja; users comparing painting, roofing, flooring, tiling, and decoration.
- **Customer problem:** Explaining a finishing or repair project and
  understanding what the request and quote do not guarantee.
- **Get Keja / customer app:** Browse an available category and submit a
  request. Tailored detail fields are evidenced for `painting_decoration`;
  do not generalize those fields to all five categories.
- **Provider:** Eligible providers may quote. Source includes finishing
  inspection/measurement, plans, materials, quality checks, and corrective
  work after the relevant job exists.
- **Limitations:** No guaranteed materials, structural assessment, licence,
  waterproofing, workmanship, schedule, project management, or completion.
- **FAQs:** Which project details should I provide? Are materials included?
  Does a request book a contractor? Does the platform verify qualifications?
- **Related pages:** `/services/home-maintenance`, `/how-it-works`, `/faq`,
  `/download`; CTA → `/download`.
- **Visual:** Project-planning illustration showing scope discussion, not a
  finished project endorsement or before/after promise.
- **Evidence before publication:** Confirm released category list, actual
  fields, supported job stages, and whether “renovation” is a user-facing
  category or only an editorial grouping.

## 6. Recommended navigation and visitor journey

Proposed journey:

1. Homepage home-services section → `/services` for the overall request model.
2. Service overview → one of the eight family pages based on the visitor's
   need.
3. Family page → `/how-it-works` for the general sequence and `/faq` for
   shared limitations.
4. Family page or supporting page → `/download` with an accurate label
   explaining that official app-store links are not yet published.
5. In a future release, replace the download status with official destinations
   only after business approval and independent verification.

Navigation recommendation:

- Add one “Services” link to the shared header and footer, pointing to the
  proposed `/services`.
- Keep family links in the hub and contextual page modules; do not expand the
  top navigation into a long category menu.
- Keep “How it works” and “Features” as distinct general app pages, and keep
  legal/contact links in the footer.
- Add breadcrumb navigation on family pages if it fits the existing design:
  Home → Services → Family. Ensure it is keyboard-accessible and has
  meaningful labels.
- Keep all customer/provider workflows in the mobile application. Do not
  introduce website forms, booking controls, provider dashboards, or
  availability search as part of this information architecture.

## 7. SEO and content-quality plan

- **Metadata:** Give the overview and each family page a distinct, descriptive
  title and meta description matching its actual scope. Avoid boilerplate
  titles, unsupported availability language, and repeated descriptions.
- **Search intent:** Focus on informational intent: understanding how to
  submit a request and what category groups exist. Use the actual service
  vocabulary; do not create city/location landing pages or invent coverage.
- **Headings:** One clear H1 per page, followed by descriptive H2 sections for
  “How requests work,” “Categories,” “What happens next,” and “Availability”
  where relevant. Avoid keyword-led heading repetition.
- **Internal links:** Link from homepage family cards to family pages; link
  from hub to each family; link between related families only where useful;
  link to `/how-it-works`, `/faq`, and `/download` contextually.
- **Canonicals:** `Client/src/lib/site-config.ts` derives canonical metadata
  from a validated configured public origin. Do not invent that origin. Add
  canonical URLs only when the production origin is confirmed and the existing
  helper is configured appropriately.
- **Sitemap:** `Client/src/app/sitemap.ts` currently lists ten public routes
  and returns an empty sitemap without a valid site URL. Add proposed routes
  only after they exist, are approved for indexing, and have useful content.
- **Robots:** `Client/src/app/robots.ts` allows public routes and disallows
  selected internal paths. Do not treat robots rules as access control. Review
  any new internal route groups before publishing; do not block public service
  pages.
- **Structured data:** Do not publish LocalBusiness, provider, review,
  availability, price, offer, aggregate-rating, or service-area schema without
  verified facts and a suitable real-world entity. FAQ structured data should
  only reflect visible, approved FAQ copy and applicable search-engine
  guidance; it is not a ranking promise.
- **Images:** Give meaningful images accurate alt text, decorative images empty
  alt text, and avoid alt text that claims certification, live availability,
  or a guaranteed outcome. Optimize assets and avoid repeating identical
  illustrations as if they were proof of distinct operations.
- **Thin/duplicate content:** Do not create one page per seed ID. Family pages
  must include unique category distinctions, workflow evidence, practical
  limitations, FAQs and visual context. If a family lacks distinct useful
  content, keep it as a section on `/services` rather than publish a thin page.
- **No fabricated metrics:** No search volume, ranking, conversion lift,
  provider count, rating, or coverage claim is asserted in this plan.

## 8. Visual asset plan

| Asset type | Recommendation | Safeguard |
|---|---|---|
| Custom service illustrations | Reuse or extend the existing service-family illustration style for the hub and family pages. Distinguish the eight families and avoid visually merging unrelated domains. | Label illustrations as explanatory where needed; an illustration is not evidence of an operational service or a real provider. |
| Actual mobile screenshots | Consider screenshots only for a released, approved build that materially explains a verified workflow. | Obtain business approval, remove personal/customer/provider information, review account identifiers and location data, and do not fabricate screens or show unreleased features. |
| Workflow diagrams | Use a simple request → possible provider review/quotation → possible accepted-quote/job workflow, with branching and caveats. | Make the conditional nature visible. Do not portray request submission as instant booking, provider assignment, payment, completion or guaranteed response. |
| Category imagery | Use restrained category illustrations or approved photos for moving, waste, laundry, cleaning, repairs, installation and finishing. | Do not imply hazardous-waste handling, recycling outcomes, professional credentials, insurance, warranties or geographic coverage. |
| Trust/explanatory visuals | Use factual diagrams for eligibility, availability qualifications and mobile-only workflow. | Do not create badges for “verified,” “licensed,” “insured,” “24/7,” “top rated,” or similar unverified attributes. |

Existing public illustrations live in `Client/public/illustrations/`. The public
site also uses screenshot placeholders in some components; placeholders must
not be relabelled as real app screenshots.

## 9. Conversion strategy

- Help visitors identify the right family before asking them to continue to the
  app.
- Explain the request/quotation sequence and the distinction between a request
  and a confirmed booking.
- Display the required availability qualification adjacent to service CTAs or
  wherever category availability is discussed.
- Use contextual links: family page → `/how-it-works` to understand process;
  family FAQ → `/faq` for shared questions; primary CTA → `/download`.
- Ensure CTA wording is truthful while official store destinations are
  unpublished (for example, “See app availability” or “Get app information”).
- Do not invent Play Store or Apple App Store URLs, claim installation can be
  completed on the website, or use an unverified external destination.
- Do not add a website request form, “book now” button, provider-matching
  promise, urgency/dispatch CTA, or price quote calculator.

## 10. Advertising restrictions

Preserve the Phase 5A restrictions. Do not claim or imply:

- Guaranteed provider availability, acceptance, response, arrival, or service
  completion.
- 24/7 emergency support or guaranteed emergency dispatch.
- Verified provider counts, ratings, reviews, credentials, or service coverage.
- Licensed/certified professionals, insurance, warranties, or guaranteed
  workmanship.
- Fixed prices, instant booking, universal payments, commissions, earnings,
  or provider payouts.
- Geographic coverage or availability in a particular city/area without
  current approved evidence.
- That every category has a custom request form or the same operational
  lifecycle.
- That a seeded category is currently enabled, visible, offered, or available.

Keep this qualification wherever relevant:

> Available categories and providers depend on current service coverage.
> Submitting a request does not guarantee provider availability or acceptance.

## 11. Dependencies and product-owner confirmations

Before any service-family page is published, obtain confirmation of:

1. The authoritative list of categories currently visible in the intended
   production app and which categories are enabled.
2. The current mobile release/version and whether the described customer
   request fields, workflows, and provider responses are present there.
3. The exact relationship between a marketplace request, quote acceptance,
   and creation of a domain operational job/order for each family.
4. Whether newer domains have an approved provider onboarding/eligibility
   process, and what “approved” means. Do not infer this from provider
   profile states or category selection.
5. Whether provider credentials, licences, insurance, safety, and warranties
   are checked, and which claims may be made.
6. Actual geographic service coverage, availability, capacity and any
   customer-visible availability indicators. Confirm this without generating
   unverified location pages.
7. What the `plumbing_emergency` label means operationally and what safe
   customer guidance should appear.
8. Whether waste categories permit specific materials and whether recycling
   destinations/outcomes are verified.
9. Whether laundry collection/return, commercial capacity, and time estimates
   are available to customers.
10. Which moving categories use the separate wizard and which can create
    quote-linked operational jobs; confirm any claim about long-distance or
    international routes.
11. Approved official app-store destinations and whether `/download` can
    become a direct-download CTA.
12. Company-approved public wording and any legal review required for service,
    consumer-protection, privacy or professional-service claims.

## 12. Recommended implementation order

1. **Resolve evidence gates:** confirm active catalogue, release behavior,
   provider eligibility and store-link status. Do not begin with SEO copy.
2. **Implement `/services`:** shared shell, complete family navigation,
   transparent process and qualification.
3. **Implement P1 family pages:** moving, waste collection, laundry,
   plumbing/electrical, and technical installation, each only after its
   family-specific evidence checklist is approved.
4. **Implement P2 family pages:** cleaning/property care, home maintenance,
   and finishing/renovation after their distinctions and available content are
   confirmed.
5. **Wire internal navigation:** update homepage cards, Features service
   section, header and footer only after routes are ready. Keep the Features
   page's general product purpose.
6. **Complete SEO and visual review:** unique metadata, canonical configuration
   only with an approved origin, sitemap inclusion, alt text, responsive
   behavior and accessible links.
7. **Publish and monitor:** publish only after product/legal approvals and
   verify actual deployed URLs, store CTAs, and page metadata. Monitoring must
   not be represented as proof of provider service quality.

If evidence remains insufficient for a family, retain a short, qualified
summary on `/services` and defer its standalone page rather than filling it
with generic SEO copy.

## 13. Evidence paths

Paths are relative to the repository root.

### Phase 5A inventory and source evidence

- [Phase 5A inventory, category IDs, workflow matrix, caveats, provider
  readiness, and source references](./service-inventory-content-readiness-phase-5a.md)
- `server/src/db/migrations/107_provider_service_catalogue.sql`
- `server/src/db/migrations/108_marketplace_service_domains.sql`
- `server/src/db/migrations/109_service_marketplace.sql`
- `server/src/db/migrations/112_mandatory_marketplace_categories.sql`
- `server/src/db/migrations/116_garbage_marketplace_categories.sql`
- `server/src/db/migrations/118_laundry_marketplace_categories.sql`
- `server/src/modules/marketplace/marketplace.schemas.ts`
- `server/src/modules/marketplace/marketplace.test.ts`
- `server/src/modules/moving/` (moving module and tests)
- `server/src/modules/garbage/` (garbage module and tests)
- `server/src/modules/laundry/` (laundry module and tests)
- `server/src/modules/home-maintenance/` (home-maintenance module and tests)
- `server/src/modules/cleaning-operations/` (cleaning/property-care module and tests)
- `server/src/modules/installation-operations/` (installation module and tests)
- `server/src/modules/finishing-operations/` (finishing module and tests)
- `Mobile/lib/features/marketplace/presentation/pages/marketplace_browse_page.dart`
- `Mobile/lib/features/marketplace/presentation/pages/marketplace_request_form_page.dart`
- `Mobile/lib/features/moving/presentation/state/moving_wizard_state.dart`

### Existing public website evidence

- `Client/src/app/(marketing)/page.tsx`
- `Client/src/app/(marketing)/about/page.tsx`
- `Client/src/app/(marketing)/benefits/page.tsx`
- `Client/src/app/(marketing)/contact/page.tsx`
- `Client/src/app/(marketing)/download/page.tsx`
- `Client/src/app/(marketing)/faq/page.tsx`
- `Client/src/app/(marketing)/features/page.tsx`
- `Client/src/app/(marketing)/how-it-works/page.tsx`
- `Client/src/app/(marketing)/privacy/page.tsx`
- `Client/src/app/(marketing)/terms/page.tsx`
- `Client/src/components/marketing-site.tsx`
- `Client/src/lib/site-config.ts`
- `Client/src/app/sitemap.ts`
- `Client/src/app/robots.ts`
- `Client/public/illustrations/`

The paths above establish repository implementation and existing website copy.
They do **not** establish successful test execution, production deployment,
active categories, actual provider availability, geographic coverage, or
service quality.
