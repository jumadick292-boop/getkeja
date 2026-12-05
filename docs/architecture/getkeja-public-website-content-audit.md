# Get Keja Public Website Content Audit

**Phase:** 1 — read-only frontend audit
**Date:** 2026-12-02
**Scope:** `Client/` public website, with source-level checks against `Mobile/`,
`server/`, and existing platform reports.
**Outcome:** Audit and recommendations only. No website, API, database, or
mobile implementation was changed. This report is the only file created for
this phase.

## Executive summary

The current working tree contains a coherent public marketing-site route group
at `Client/src/app/(marketing)/`. Its position in a Next.js route group makes
`(marketing)/page.tsx` the `/` route. The site already has a brand header and
footer, homepage, several informational pages, responsive CSS, and a cautious
download page. It correctly distinguishes the website from the mobile product
and does not fabricate app store links.

The most important release-to-content gap is conversion: all Google Play and
App Store destinations are explicitly unavailable, so the primary “Get the
app” action ends at an informational page rather than an install. Product
content is also broad and generic compared with real workflows verified in the
mobile app and backend. Several existing pictures are very small, text-heavy,
or visually unrelated to their current description. Search metadata is
minimal, and no sitemap, robots, canonical, Open Graph, or structured-data
implementation was found in `Client/`.

The site must remain a **public product and company introduction**, not a
tenant/landlord web application. The mobile app contains the customer and
provider workflows. The separate `/login`, `/admin/*`, and `/moderator/*`
workspaces are operational/internal and should not be advertised as public
customer portals.

This was a static source audit. No browser session, screen-reader/axe pass,
live app-store link, live support destination, or production service was
verified. “VERIFIED” below means implementation evidence was found in the
repository; it is not a claim that the live service is available everywhere or
that every workflow passed a fresh end-to-end test.

## 1. Existing frontend architecture

### Next.js route groups and page inventory

Route groups in parentheses are omitted from the URL. The current public pages
are:

| Public path | Source | Current purpose/content |
|---|---|---|
| `/` | [`Client/src/app/(marketing)/page.tsx`](../../Client/src/app/(marketing)/page.tsx) | Homepage with hero, platform strip, three onboarding steps, three audience cards, benefits, trust/safety note, FAQ preview, and download CTA. |
| `/about` | [`Client/src/app/(marketing)/about/page.tsx`](../../Client/src/app/(marketing)/about/page.tsx) | Short overview of the mobile-first product and audiences. |
| `/benefits` | [`Client/src/app/(marketing)/benefits/page.tsx`](../../Client/src/app/(marketing)/benefits/page.tsx) | “Who it’s for” cards for seekers, landlords/managers, agents, and service providers; explicitly says no customer web portals. |
| `/contact` | [`Client/src/app/(marketing)/contact/page.tsx`](../../Client/src/app/(marketing)/contact/page.tsx) | Email and external help-centre links plus a warning not to send secrets/payment-card data. |
| `/download` | [`Client/src/app/(marketing)/download/page.tsx`](../../Client/src/app/(marketing)/download/page.tsx) | Mobile-app introduction; clearly says official store links are not yet available. |
| `/faq` | [`Client/src/app/(marketing)/faq/page.tsx`](../../Client/src/app/(marketing)/faq/page.tsx) | Six short questions on the product, audience, download status, support, and listing verification. |
| `/features` | [`Client/src/app/(marketing)/features/page.tsx`](../../Client/src/app/(marketing)/features/page.tsx) | Four broad feature cards: discovery, property connections, home services, and exploring at one’s pace. |
| `/how-it-works` | [`Client/src/app/(marketing)/how-it-works/page.tsx`](../../Client/src/app/(marketing)/how-it-works/page.tsx) | Three high-level steps: use the app, explore, connect and verify. |
| `/privacy` | [`Client/src/app/(marketing)/privacy/page.tsx`](../../Client/src/app/(marketing)/privacy/page.tsx) | Wrapper linking to `https://getkeja.com/privacy`; local page does not contain the policy. |
| `/terms` | [`Client/src/app/(marketing)/terms/page.tsx`](../../Client/src/app/(marketing)/terms/page.tsx) | Wrapper linking to `https://getkeja.com/terms`; local page does not contain the terms. |

[`Client/src/app/(marketing)/layout.tsx`](../../Client/src/app/(marketing)/layout.tsx)
wraps those pages in the shared marketing header and footer from
[`Client/src/components/marketing-site.tsx`](../../Client/src/components/marketing-site.tsx).
`InfoPage` supplies a shared eyebrow/title/intro, main content region, and
repeated download CTA.

Other routes in the current tree are deliberately separate from the public
site:

- `(auth)/login/page.tsx` is labelled “Internal access” and states that it is
  for administrators and moderators; ordinary customer/provider accounts use
  the mobile app.
- `(portal)/admin/*` and `(portal)/moderator/*` are internal operational
  workspaces. Do not add them to public navigation or present them as user
  dashboards.
- `(public)/properties`, `(public)/movers`, `(public)/laundries` and several
  `(portal)` feature directories currently contain `.gitkeep` placeholders,
  not public pages.
- `Client/src/app/page.tsx` is deleted in the current worktree. The
  `(marketing)/page.tsx` route-group page supplies `/` in the current tree.
  Preserve that existing worktree state; do not restore or stage the old page
  as part of this phase.
- `Client/src/app/forbidden/page.tsx` is an internal access-denied page, not a
  marketing page.

### Existing navigation, calls to action, and shell

`MarketingHeader` links to About, How it works, Features, and Download. The
mobile menu additionally includes Contact. `MarketingFooter` links to Explore,
Contact/support, Privacy, and Terms. `/benefits` and `/faq` are reachable from
homepage content/footer but are not both primary header links.

The homepage’s main “Explore the app” CTA goes to `/download`. The store
elements are non-links marked `aria-disabled` and say “Link coming soon.”
There are no app installation links, email-capture flow, or registration flow
in the public site. Contact links are `mailto:support@getkeja.com` and
`https://help.getkeja.com`; their operation was not verified during this
source-only audit.

### Design system and shared UI

[`Client/src/app/globals.css`](../../Client/src/app/globals.css) contains
Tailwind v4 imports, shadcn integration, shared color tokens, and extensive
custom CSS for marketing, authentication, admin, and moderator workspaces.
Marketing styling uses Get Keja navy/green with terracotta/amber tokens
available globally, Arial/Helvetica typography, restrained cards, a sticky
header, and custom layout classes. The wordmark in `Brand` is rendered with a
Lucide house icon and text rather than the provided logo files.

The styles are in one large global file shared across unrelated experiences.
Keep future marketing styles scoped to `.marketing-site` or extracted
marketing-specific CSS; avoid changing internal workspace styling to restyle
the public website.

## 2. Current homepage sections

In source order, the homepage contains:

1. **Hero:** “Find your next keja,” broad property/home-service description,
   app CTA, How-it-works link, and audience note.
2. **Platform strip:** one mobile platform, property discovery, home services,
   everyday needs.
3. **Three-step summary:** get the app, explore, connect.
4. **Audience cards:** property seekers, property owners/managers, home
   services. Each card links to Features.
5. **Benefit split section:** route illustration, general property and
   provider statements, plus a link to Benefits.
6. **Trust/safety panel:** advises visitors to check listings and confirm
   arrangements before commitment; links to FAQ.
7. **FAQ preview:** website-vs-app, download availability, support.
8. **Download banner:** store destinations remain unavailable.

This gives the homepage a recognizable start-to-finish narrative and a
prudent safety message, but most of the platform’s verified capabilities are
not yet explained. There is no dedicated, visual product walkthrough or
specific, well-scoped explanation of what providers can do.

## 3. Verified platform capability inventory

The public website is not itself a search portal. The mobile client has
property-seeker, landlord, agent, caretaker, and service-provider screens.
Relevant backend routers are mounted in
[`server/src/app.ts`](../../server/src/app.ts); the house-seeker and provider
routers require authentication. The following statuses describe source
evidence:

- **VERIFIED:** corresponding mobile/app and backend implementation was found.
- **PARTIALLY IMPLEMENTED:** a catalogue, screen, or shared API exists, but
  significant workflow stages or provider/operational details are incomplete
  or not established.
- **NOT IMPLEMENTED:** no supporting implementation was found in the reviewed
  source.
- **UNVERIFIED:** evidence was insufficient to make a product claim.

| Audience/capability | Status | Implementation evidence and safe public wording |
|---|---|---|
| Search available property listings | **VERIFIED** | Mobile `house_seeker_search_page.dart` and `house_seeker_remote_datasource.dart`; backend `modules/house-seeker/house-seeker.routes.ts` and app mount `/api/v1/house-seeker`. Search includes query/location/property-type/rent/bedroom and other filters, sorting, pagination, map bounds, and listing details. Phrase as “search and explore listings in the mobile app”; do not imply public website search or guaranteed inventory. |
| Save listings and saved searches | **VERIFIED** | Mobile house-seeker datasource/pages and backend saved-listing/saved-search routes. Safe to explain as app tools to keep track of options and criteria. |
| Compare listings | **VERIFIED** | Mobile `house_seeker_compare_page.dart` and datasource comparison methods; backend comparison routes. Safe to say “compare selected options in the app,” not imply every listing has complete comparable data. |
| Enquiries/contact and messaging | **VERIFIED** | Backend house-seeker enquiry routes, landlord/agent enquiry APIs, plus `/api/v1/messaging`; mobile house-seeker conversations and messaging screens/data sources. Explain that users can start a conversation or enquiry in-app. Do not promise instant replies or verified identities without supporting service policy. |
| Request/manage site visits | **VERIFIED** | House-seeker and landlord site-visit routes, agent/caretaker viewing operations, mobile seeker visit and landlord/agent/caretaker screens. Public wording should say request/coordinate a viewing, not promise booking availability. |
| Rental applications and proposals | **VERIFIED** | House-seeker application/proposal routes and screens, plus landlord/agent application surfaces. No promise of approval or rental outcome. |
| Landlord property, unit, listing workflows | **VERIFIED, with a specific limit** | Mobile `property_management` pages and `property_remote_datasource.dart`; backend `/api/v1/landlord` routes support property/unit/listing operations, media, enquiries and visits. Existing `TASK_16_2_INVENTORY_DISCOVERY_REPORT.md` records that provider-side create/edit UX for student room/bed listings is incomplete. Describe the implemented property workflow without claiming every inventory type is publishable. |
| Real-estate agent workflows | **PARTIALLY IMPLEMENTED** | Mobile agent dashboard/viewing pages and `server/src/modules/agent/agent.routes.ts` support assigned listings, enquiries, viewings, follow-ups and applications. Existing `TASK_14_8_PROVIDER_MARKETPLACE_DASHBOARDS_AUDIT_REPORT.md` notes agent operations are assignment-scoped and a dedicated independent agent dashboard is missing. Avoid implying a full agent CRM or independent listing marketplace. |
| Caretaker workflows | **PARTIALLY IMPLEMENTED** | Mobile caretaker dashboard, maintenance and viewing-coordination pages; backend `/api/v1/caretaker` supports assigned property/maintenance/readings/viewing operations. The existing provider audit notes a dedicated caretaker dashboard and full service catalogue are missing. Describe coordination/assigned operational work only. |
| Provider onboarding and organizations | **PARTIALLY IMPLEMENTED** | Mobile provider onboarding/services pages and backend `/api/v1/provider` provide profiles, organizations, offerings, service areas and availability. Onboarding UI lists landlord, caretaker, agent/agency, property manager, moving, garbage and laundry categories; a source category list is not proof of an approved provider in a visitor’s area. |
| Shared home-service request/quotation marketplace | **PARTIALLY IMPLEMENTED** | Mobile marketplace browse/request/provider inbox and backend `/api/v1/marketplace` provide category browsing, customer requests, provider quotations, acceptance and job advancement. Migration `109_service_marketplace.sql` seeds categories including cleaning, plumbing, electrical, HVAC, pest control, landscaping, carpentry, painting, roofing, flooring, tiling, appliances and handyman; `112_mandatory_marketplace_categories.sql` adds networking, solar and painting categories. A seeded category is not proof of local provider availability or a complete operational lifecycle. |
| Moving, laundry, garbage, cleaning, home-maintenance, installation and finishing jobs | **VERIFIED as implemented domains; service availability is not verified** | Corresponding mobile features and backend modules/routes exist: `moving`, `laundry`, `garbage`, `cleaning-operations`, `home-maintenance`, `installation-operations`, `finishing-operations`. Some have domain-specific provider/customer job screens and lifecycle APIs. The 2026-11-27 provider category audit (`TASK_13_11_PROVIDER_CATEGORY_VALIDATION_REPORT.md`) documents that generic marketplace categories do not all have the same scheduling, staff assignment, customer approval, evidence, and operations support. Use only individually confirmed capabilities in copy. |
| Public website-based account, tenant, landlord, agent, or provider dashboard | **NOT IMPLEMENTED / intentionally out of scope** | Marketing pages and shared header/footer are public; user workflows live in the mobile app. `/login` is explicitly internal admin/moderator access. Do not add customer signup, dashboards, or admin entry points to the public content plan. |
| Public claims about service coverage, provider counts, customer numbers, ratings, prices, partnerships, or certifications | **UNVERIFIED** | No authoritative substantiation was found in the reviewed public-site source. Do not add numerical, geographic, testimonial, price, or assurance claims until the company supplies approved evidence. |

The relevant existing reports add implementation detail and caveats:
[`TASK_14_8_PROVIDER_MARKETPLACE_DASHBOARDS_AUDIT_REPORT.md`](../reports/TASK_14_8_PROVIDER_MARKETPLACE_DASHBOARDS_AUDIT_REPORT.md),
[`TASK_13_11_PROVIDER_CATEGORY_VALIDATION_REPORT.md`](../reports/TASK_13_11_PROVIDER_CATEGORY_VALIDATION_REPORT.md),
and
[`TASK_16_2_INVENTORY_DISCOVERY_REPORT.md`](../reports/TASK_16_2_INVENTORY_DISCOVERY_REPORT.md).
These documents are source evidence, not a fresh live-service certification.

## 4. Missing and weak public content

### Content inventory

| Proposed content | What it should communicate / audience | Why it belongs | Image needed? | Feature status |
|---|---|---|---|---|
| Clear product promise and app-vs-website explanation | Everyone: the site explains Get Keja; property and service workflows happen in the mobile app. | Prevents visitors mistaking the website for a listing portal or customer dashboard. | Yes: authentic app-on-phone hero visual or approved product screenshots. | **VERIFIED** mobile-first product architecture. |
| Seeker journey | Seekers: discover/filter, save/compare, enquire/message, request visits, apply/respond to proposals. | Converts vague “find a keja” copy into a clear, credible journey. | Yes: actual app screenshots covering discovery, saved/compare and enquiry/visit steps. | **VERIFIED** in mobile/backend source; access requires app authentication. |
| Provider/property workflow | Landlords and managers: represent property, manage listings and respond to interest. | Makes the supply-side value understandable without suggesting a web portal. | Yes: approved property/listing-management app screens and representative property photography. | **VERIFIED with inventory-creation limits** noted above. |
| Agent and caretaker roles | Agents: assignment-scoped listings, enquiries and viewings. Caretakers: assigned maintenance/viewing coordination. | These are distinct users; current page groups them into a single generic “Agents” card. | Prefer actual in-app screenshots or approved role photography; no dashboard mockups invented. | **PARTIALLY IMPLEMENTED**. |
| Home-service catalogue and workflows | Customers/providers: group the supported categories, show a representative request/quotation/job path, explain that availability depends on approved providers and area. | “Home services” is too broad to help visitors understand real offerings. | Yes: separate real photos for supported service groups; at least one actual app flow image. | **PARTIALLY IMPLEMENTED** across categories; operational depth differs. |
| Trust and safe property decisions | Seekers: explain what Get Keja does and does not verify, safe contact/payment behavior, reporting/help routes. | Current safety note is useful but too small to establish practical expectations. | Optional real customer-support or verification process illustration. | **PARTIALLY IMPLEMENTED** workflows exist; exact public policy/assurances require confirmation. |
| Company/about information | Everyone: approved company description, mission, team/location if public, support ownership and product scope. | Current About page is only two short sections and lacks company-specific evidence. | Optional authentic team/product image, only if approved. | **UNVERIFIED** company facts; request approved copy before publishing. |
| Actionable app download | All audiences: verified Google Play/App Store destinations and supported platform availability. | Current primary CTA ends at “Link coming soon”; no install path. | Store badges/logos only when official links are confirmed; app screenshots optional. | **NOT IMPLEMENTED** public destinations in current source. |
| Audience FAQs and support | Seekers, providers and organizations: eligibility, how to start, listing/provider availability, support and safety boundaries. | Current six FAQs do not explain core app journeys, providers, or availability caveats. | No image required. | **PARTIALLY IMPLEMENTED** FAQ/support pages exist; answers need approved product policy. |
| Search-intent content | People looking for the app, rental discovery, property listing management or supported home services. | Current pages use broad words but provide few specific use cases or search snippets. | Images only where they clarify the real workflow. | Based on **VERIFIED/PARTIAL** capabilities above; no unsupported location pages. |

### Weaknesses in existing copy

- “Property and home services” and “one mobile platform” are directionally
  useful, but the Features page has only four generic cards and omits the
  strongest verified seeker journey.
- Benefits conflates property managers with landlords and gives agents,
  caretakers, and different provider types little explanation.
- “Connect with the right contact” and “home-related services” do not
  distinguish a listing enquiry, a viewing, an application, a quotation, or a
  service job.
- The site should distinguish *catalogue exists* from *service/provider
  available here*. Do not imply service coverage in every town or a guaranteed
  response.
- About has no approved company history, mission detail, founding/team
  information, or operational footprint. These are gaps to resolve with the
  company, not facts to write speculatively.
- Privacy and Terms are thin local wrappers pointing to the same-domain
  official URLs. Confirm the canonical legal locations and keep only one
  authoritative version.
- The Contact page calls the links “verified channels,” but this audit checked
  only source strings, not external service availability. Confirm both before
  treating them as live support commitments.

## 5. Recommended website sitemap and navigation

Keep the public site small and task-oriented; do not create a separate thin
route for every role or service category.

### Recommended public routes

1. `/` — Home and platform overview.
2. `/about` — Approved company/product story and mobile-first positioning.
3. `/for-you` (or retain `/benefits` as the route) — One substantial audience
   page with anchored sections for:
   - Property seekers.
   - Landlords/property managers.
   - Real-estate agents/caretakers.
   - Home-service providers.
4. `/services` (or retain `/features`) — Search/discovery and service-category
   overview, with feature depth and implementation caveats.
5. `/how-it-works` — Seeker journey and provider journey, clearly separated.
6. `/download` — Official store destinations and platform details once
   confirmed; until then, an explicit unavailable state.
7. `/faq` and `/contact` — Practical answers and verified support options.
8. `/privacy` and `/terms` — Canonical legal content or clearly maintained
   official links.

Suggested header: **Explore** (audience page), **Services**, **How it works**,
**About**, **FAQs**, and a visually distinct **Get the app** action. Put
Contact in header/footer or under Help; retain legal links in the footer.
Maintain current routes or redirects when consolidating `/benefits` and
`/features`, rather than breaking existing links. Do not add role-based web
portals or a public listings-search route in this content phase.

## 6. Proposed homepage section order

1. **Sticky header:** compact brand, few public links, one app CTA.
2. **Hero:** plain product promise, explicitly state “Use the Get Keja mobile
   app”; pair it with an authentic app screen/device photo. Until stores are
   live, the primary CTA should lead to the honest download-status page, with
   “How it works” as a useful secondary path.
3. **Audience entry points:** seekers and providers, with provider roles
   explained without implying separate web dashboards.
4. **Seeker journey:** discover → save/compare → enquire/request a visit →
   apply or continue messaging. Use only steps supported by the app.
5. **Property-provider journey:** present property → manage listing interest
   and visits. State app-only workflow.
6. **Service categories:** show verified groups (e.g. moving, laundry, waste
   collection, cleaning and repairs/installations) and qualify actual
   availability/operations as service- and location-dependent.
7. **How it works:** install/open app → explore → connect and confirm details.
8. **Trust and safety:** actionable, accurate guidance and clear limits; do
   not claim verification/guarantees absent an approved policy.
9. **FAQ preview:** questions that resolve audience, download, availability,
   and safety concerns.
10. **Download CTA and footer:** only live store buttons when official
    destinations are provided; otherwise a transparent no-link state.

This improves the product story and visitor journey without implying the
website itself supports searches, applications, or provider management.

## 7. Service and feature content plan

| Section/page | Content to build from verified capability | Audience | Status / guardrail |
|---|---|---|---|
| Find and compare homes | Advanced search/filter/map, saved listings/searches, compare, listing detail. | Seekers | **VERIFIED** mobile/API. Say “in the app”; do not imply public website inventory or guarantee listing completeness. |
| Enquire, visit, apply | Enquiry and messaging, request a viewing, rental applications and proposals. | Seekers and property providers | **VERIFIED** source workflows; do not promise a viewing slot, response time, application acceptance, or contract. |
| Present and manage property | Property/listing/unit management, listing publication workflow, enquiries and visits. | Landlords/property managers | **VERIFIED with limits**; avoid claims that all student room/bed listing creation is available. |
| Agent/caretaker operations | Assigned enquiry/viewing and property-support activities. | Agents/caretakers and owners | **PARTIALLY IMPLEMENTED**; describe assignment-scoped tasks, not full CRM/standalone dashboard. |
| Service marketplace | Browse service categories, submit a request, receive/respond to quotations, follow the applicable job workflow. | Customers and providers | **PARTIALLY IMPLEMENTED**; category exists does not mean provider/coverage. Detail each service only after validating its whole lifecycle. |
| Service stories | Moving; laundry; garbage collection; cleaning; home maintenance; installation; finishing. | Customers and providers | Dedicated mobile/backend surfaces exist. Confirm operational sequence and availability category-by-category before making detailed promises. |
| Provider profile/offering | Onboarding/profile, service catalogue, service area, availability and provider requests. | Service providers | **PARTIALLY IMPLEMENTED**; avoid implying approval, visibility, lead volume, earnings, or payments/payouts without evidence. |
| Safety/help | Listing verification advice, official support, privacy and terms. | Everyone | Existing safety copy can be expanded after company policy confirms exact advice and responsibilities. |

No public page should state property counts, customer numbers, review scores,
provider counts, prices, geographic coverage, partnership names, or
verification/certification guarantees without supplied and approved evidence.

## 8. Image requirements and placement plan

### Existing public assets

Dimensions are from local file metadata; suitability is visual/source
inspection, not licensing verification.

| Asset | Dimensions | Current use/observed content | Recommendation |
|---|---:|---|---|
| [`Client/public/HOMELIST.jpeg`](../../Client/public/HOMELIST.jpeg) | 236×236 | Homepage hero; handshake/keys with house background. Small and not an app/listing image. | Replace as hero when a real app/device or property hero is supplied. Do not scale as a product screenshot. |
| [`Client/public/HOMELISTING.jpeg`](../../Client/public/HOMELISTING.jpeg) | 736×920 | Homepage seeker card; stylized key handover/property image. | Potential secondary property-provider concept image if source/rights are confirmed; prefer genuine local photo. |
| [`Client/public/HOME.jpeg`](../../Client/public/HOME.jpeg) | 735×591 | Homepage provider card; actually a red location-pin “Home” graphic, not a welcoming home. | Remove from that placement; it is misleading for the current alt text. |
| [`Client/public/LAUNDARY.jpeg`](../../Client/public/LAUNDARY.jpeg) | 736×736 | Homepage services card; illustrated washing machine, with “LAUNDARY” spelling. | Replace with correctly branded laundry photo/illustration; do not use misspelled text artwork in polished marketing. |
| [`Client/public/ROUTE.jpeg`](../../Client/public/ROUTE.jpeg) | 736×736 | Homepage benefits section; generic route/map-pin illustration. | Retain only if the product actually presents a map journey and visual style is approved; otherwise replace with an authentic app map/search view. |
| [`Client/public/GARBAGE.jpeg`](../../Client/public/GARBAGE.jpeg) | 736×1318 | Waste collection illustration with embedded “GARBAGE COLLECTOR” text. | Potential support image for a dedicated waste-service section, subject to style/rights review; prefer text-free photo. |
| [`Client/public/rms.jpeg`](../../Client/public/rms.jpeg) | 736×1308 | “Rental Management” graphic with house/keys. | Potential property-management supporting image; embedded text and portrait crop make it unsuitable for general hero use. |
| [`Client/public/LOGO1.jpeg`](../../Client/public/LOGO1.jpeg) | 1408×768 | Get Keja wordmark graphic. | Review as a source logo; currently marketing `Brand` does not reference it. Prefer approved transparent SVG/PNG/vector source if available. |
| [`Client/public/MOBILELOGO.jpeg`](../../Client/public/MOBILELOGO.jpeg) | 1408×768 | App icon/brand graphic. | Suitable only after confirming current app branding and obtaining a transparent/responsive export; not referenced by marketing code. |
| `next.svg`, `file.svg`, `window.svg`, `globe.svg`, `vercel.svg` | SVG | Starter/default assets; no marketing-page use was found. | Keep out of the public brand experience unless repurposed intentionally. |

The current homepage directly references `HOMELIST.jpeg`, `HOMELISTING.jpeg`,
`HOME.jpeg`, `LAUNDARY.jpeg`, and `ROUTE.jpeg`. Other listed files were found
in `Client/public/`; the reviewed marketing components do not reference them.

### Pictures/screenshots to request

1. **Hero:** one approved, high-quality local home/neighbourhood image paired
   with an actual Get Keja app screenshot in a real device frame, or an
   approved product illustration based on real UI. Landscape 3:2 or 16:10;
   source at least 1800×1200 px.
2. **Seeker flow:** actual app screenshots for search/filter/map, listing
   detail, saved/compare, and enquiry/visit. Supply clean 9:19–9:20 portrait
   screenshots at native device resolution; redact personal data and use
   approved sample listings.
3. **Property provider:** authentic property/property-management image and
   screenshots of listing/property/visit screens. Landscape 4:3 or 3:2,
   source at least 1400×1050 px.
4. **Provider roles:** real, permissioned photos representing property
   managers/agents/caretakers and service providers. Portrait 4:5 or landscape
   3:2, ideally at least 1200 px on the short edge.
5. **Service categories:** text-free images for the actual service groups the
   company wants to promote (for example moving, laundry, waste collection,
   cleaning, maintenance, installation/finishing). Prefer one contact sheet
   of approved category coverage before collecting dozens of near-duplicate
   assets.
6. **Brand:** authoritative logo files (transparent SVG or high-resolution
   transparent PNG), app icon, approved brand color/type guidance, and any
   store badge requirements.

Use landscape 3:2 for hero/story photos, 4:3 for service cards, and native
portrait for app screenshots. Request original files without embedded copy or
watermarks; publish responsive optimized derivatives with crop/alt text
reviewed against the actual image. Confirm ownership, model releases, and
permission before use. No images were generated, changed, or replaced during
this audit.

## 9. SEO and accessibility findings

### SEO and discoverability

- Root metadata in [`Client/src/app/layout.tsx`](../../Client/src/app/layout.tsx)
  is only title `Get Keja` and a generic description. Individual marketing
  pages set titles but no page-specific descriptions.
- No `metadataBase`, canonical URL, Open Graph/Twitter card metadata, robots
  file, sitemap file, JSON-LD/structured data, or matching SEO package/config
  was found under `Client/`.
- The public pages have one primary `<h1>` by source structure: homepage
  heading or shared `InfoPage` title. Homepage subsections use `<h2>/<h3>`;
  page heading/content structure is a good starting point.
- Pages are distinct, but many are too thin/generic to target search intent.
  Build helpful audience/service copy first, then assign unique titles and
  descriptions. Do not create location landing pages, market coverage claims,
  or duplicate pages for every service category without real service evidence.
- Add canonical URLs and Open Graph fields only after confirming the
  production hostname and canonical legal URLs. Add a sitemap/robots policy
  from the final intended public routes; explicitly exclude internal
  `/admin`, `/moderator`, `/login`, and forbidden routes as appropriate.
- Use structured data conservatively: Organization/WebSite only with approved
  factual identity and canonical URL. Do not mark up reviews, ratings,
  properties, or local coverage that the public website does not substantiate.
- Meaningful homepage `Image` components have non-empty `alt` text, but
  `HOME.jpeg`’s described alt (“A welcoming residential home”) conflicts with
  its actual graphic. Re-audit every alt after imagery changes. Decorative
  Lucide icons are generally marked `aria-hidden`.
- Internal linking exists between homepage, Features, Benefits, How it works,
  FAQ, Download, and footer pages, but the header omits audience-specific
  discovery and Contact. Plan links around visitor tasks, not keyword stuffing.

### Accessibility

- Positive evidence: semantic header/nav/main/footer landmarks, labeled
  navigation, button `aria-label`/`aria-expanded`/`aria-controls` on the mobile
  menu, native `<details>/<summary>` FAQ patterns, decorative icon hiding, and
  text alternatives for current homepage images.
- `Client/src/components/marketing-site.test.tsx` covers main navigation,
  mobile navigation state, and the absence of fabricated store links. This
  audit did not run it.
- No marketing-specific skip link, focus-visible rule, or focus-management
  behavior for opening/closing the mobile menu was found. Add a keyboard
  review, skip-to-content, visible focus states, and a decision about
  focus/escape handling as part of implementation.
- No automated contrast, keyboard-only, screen-reader, or browser accessibility
  verification was performed. Recheck color contrast, zoom/reflow, and focus
  order after visual changes.

## 10. Responsive design findings

`globals.css` has marketing breakpoints at 900px and 700px. The hero changes
from two columns to one, navigation switches to a labeled expandable mobile
menu, widths and typography are adjusted, and layouts use fluid `clamp()`
values. The homepage, audience cards, content columns, and footer have
responsive rules. Reduced-motion handling also exists in the global stylesheet
(though it is shared with internal portal CSS).

Source indicates deliberate responsive behavior, but no browser viewport,
real-device, or overflow test was run. Validate at narrow mobile, large
mobile, tablet, laptop, and wide desktop widths. In particular:

- Recheck 3-column step/card layouts, two-column feature/contact cards, and
  footer columns around their stacking breakpoints.
- Check the sticky header and expanded mobile menu with keyboard and touch,
  including content below the menu and 200% zoom.
- Verify the hero image crop and caption do not cover the subject or CTA on
  small screens.
- Check minimum text size, line length, long support URLs/email wrapping, and
  download placeholder wrapping.
- Ensure app screenshots remain legible on mobile and do not become decorative
  thumbnails with unreadable UI.

## 11. Implementation roadmap

This is a recommended sequence for a later approved implementation phase; no
part of it was started here.

### Phase 2 — Content and evidence sign-off

- Confirm official company description, public contact/support destinations,
  legal destinations, app store URLs/platform availability, and approved
  audience wording.
- Confirm which marketplace and provider categories are currently offered,
  which are operational end-to-end, supported areas, and any limitations.
- Approve safety statements, identity/listing verification wording, and any
  operational commitments.
- Collect authentic app screenshots, approved local service/property images,
  authoritative logos, image rights, and alt-text intent.

### Phase 3 — Information architecture and copy

- Agree small public sitemap and navigation; retain redirects for existing
  paths if consolidating Benefits/Features.
- Write distinct, evidence-based pages/sections for seekers and property
  providers; keep agent/caretaker and service-provider descriptions scoped.
- Expand the feature/service list from validated app workflows; build FAQs
  around actual onboarding, availability, safety, and support.
- Keep all in-app operation directions app-only. Do not add public portals.

### Phase 4 — Visual and conversion implementation

- Refresh homepage hierarchy and audience paths using approved imagery and
  real app screens.
- Replace misleading/small assets, improve responsive image crops, and wire
  only confirmed app-store links. Keep explicit unavailable status until then.
- Preserve Get Keja’s navy/green identity; scope styles to the marketing site.
- Add clear, reachable CTAs without fake forms, download URLs, or user
  dashboards.

### Phase 5 — SEO, accessibility, and quality verification

- Add per-page metadata, canonical/OG tags, robots and sitemap for approved
  public routes; add only factual structured data.
- Audit heading semantics, alt text, keyboard/focus, contrast, mobile menu,
  reflow, and responsive image performance.
- Run existing targeted marketing tests, then appropriate frontend checks and
  production build; review public pages in a browser at mobile and desktop
  sizes. Verify external links only when authorized/live.

## 12. Dependencies, risks, and unresolved questions

1. **App-store destinations:** What are the official Google Play and App Store
   URLs? Which platforms/regions are currently released? Until answered, the
   site cannot complete its intended download funnel.
2. **Official corporate facts:** What short company description, mission,
   public location/coverage, team imagery, and contact/support ownership are
   approved for publication?
3. **Service launch scope:** Which of the seeded service categories are
   currently being offered to the public, and in which areas? Which have
   provider supply and fully supported customer/provider lifecycles?
4. **Provider eligibility:** Which landlord/property-manager/agent/caretaker
   and service-provider onboarding categories are open to users, and what
   verification/approval does the company actually perform?
5. **Trust language:** What safety/verification checks are conducted, and what
   should the website explicitly say users must independently confirm?
6. **Legal/support URLs:** Are `https://getkeja.com/privacy`,
   `https://getkeja.com/terms`, `https://help.getkeja.com`, and
   `support@getkeja.com` canonical and operational?
7. **Image rights:** Are the existing JPEGs owned/licensed for publication?
   Are the logo files current, and can approved real app screenshots be
   supplied with private data redacted?
8. **Worktree state:** The Client tree is already highly modified. The new
   marketing route group and portal/auth pages are untracked, the old
   `Client/src/app/page.tsx` is deleted, and many `.gitkeep` files are deleted.
   These changes predate this audit and were not altered. Review/commit them
   under their original workstream; do not attribute them to this report.

## 13. Exact files reviewed

### Client

- `Client/AGENTS.md`, `Client/package.json`
- `Client/src/app/layout.tsx`, `Client/src/app/globals.css`
- `Client/src/app/(marketing)/layout.tsx`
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
- `Client/src/app/(auth)/login/page.tsx`
- `Client/src/app/forbidden/page.tsx`
- `Client/src/components/marketing-site.tsx`
- `Client/src/components/marketing-site.test.tsx`
- Public asset inventory: `Client/public/GARBAGE.jpeg`, `HOME.jpeg`,
  `HOMELIST.jpeg`, `HOMELISTING.jpeg`, `LAUNDARY.jpeg`, `LOGO1.jpeg`,
  `MOBILELOGO.jpeg`, `ROUTE.jpeg`, `rms.jpeg`, and the default SVG files
  (`file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`).

### Mobile product evidence

- `Mobile/lib/app/router/app_router.dart`
- `Mobile/lib/features/house_seeker/data/datasources/house_seeker_remote_datasource.dart`
- `Mobile/lib/features/house_seeker/presentation/state/house_seeker_state.dart`
- `Mobile/lib/features/house_seeker/presentation/pages/house_seeker_search_page.dart`
- `Mobile/lib/features/property_management/data/datasources/property_remote_datasource.dart`
- `Mobile/lib/features/marketplace/data/datasources/marketplace_remote_datasource.dart`
- `Mobile/lib/features/messaging/data/datasources/messaging_remote_datasource.dart`
- `Mobile/lib/features/provider/presentation/pages/provider_services_page.dart`
- `Mobile/lib/features/provider/presentation/pages/provider_onboarding_page.dart`

### Backend and reports

- `server/src/app.ts`
- `server/src/modules/house-seeker/house-seeker.routes.ts`
- `server/src/modules/marketplace/marketplace.routes.ts`
- `server/src/modules/landlord/landlord.routes.ts`
- `server/src/modules/agent/agent.routes.ts`
- `server/src/modules/caretaker/caretaker.routes.ts`
- `server/src/modules/messaging/messaging.routes.ts`
- `server/src/modules/listings/listings.routes.ts`
- `server/src/modules/provider/provider.routes.ts`
- `server/src/modules/house-seeker/house-seeker.test.ts` (test evidence inspected;
  not executed)
- `server/src/db/migrations/107_provider_service_catalogue.sql`
- `server/src/db/migrations/109_service_marketplace.sql`
- `server/src/db/migrations/112_mandatory_marketplace_categories.sql`
- `docs/reports/TASK_13_11_PROVIDER_CATEGORY_VALIDATION_REPORT.md`
- `docs/reports/TASK_14_8_PROVIDER_MARKETPLACE_DASHBOARDS_AUDIT_REPORT.md`
- `docs/reports/TASK_16_2_INVENTORY_DISCOVERY_REPORT.md`

Searches were also made for sitemap/robots/canonical/Open Graph/schema
metadata, public store links, responsive breakpoints, and marketing focus
styles under `Client/`. No browser verification or test command was run.

## 14. Repository safety and completion

Initial repository root was `/home/jamal/Desktop/collab/get-keja-repo`,
branch `main`. Before writing this report, the staged diff contained exactly
these six 100%-similar Mobile account-file renames:

```text
R100 Mobile/lib/features/notifications/presentation/pages/notification_preferences_page.dart -> Mobile/lib/features/account/sections/preferences/notification_preferences_page.dart
R100 Mobile/lib/features/profile/presentation/pages/profile_management_page.dart -> Mobile/lib/features/account/sections/profile/profile_management_page.dart
R100 Mobile/lib/features/profile/presentation/pages/profile_page.dart -> Mobile/lib/features/account/sections/profile/profile_page.dart
R100 Mobile/lib/features/devices/presentation/pages/devices_page.dart -> Mobile/lib/features/account/sections/security/devices_page.dart
R100 Mobile/lib/features/mfa/presentation/pages/mfa_management_page.dart -> Mobile/lib/features/account/sections/security/mfa_management_page.dart
R100 Mobile/lib/features/devices/presentation/pages/sessions_page.dart -> Mobile/lib/features/account/sections/security/sessions_page.dart
```

No stage/unstage, commit, push, reset, stash, revert, clean, package install,
implementation edit, or database operation was performed. The only new file
from this audit is this report. Final `git status --short` totals were 359
untracked, 60 deleted, 233 modified, two staged-rename-only entries, and four
staged-rename entries with unstaged modifications. The staged diff still
contains exactly the same six `R100` pairs shown above and no other staged
entries. The full pre-existing worktree remains preserved.

**Stop point:** Phase 1 audit is complete. Wait for approval before changing
website code or assets.
