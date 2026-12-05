# Get Keja Phase 5D — Website Content Coverage Audit

**Audit date:** 2026-12-02
**Mode:** Read-only source and documentation review
**Branch at audit start:** `main`
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`
**Outcome:** This report is the only file created for Phase 5D. No application
source, tests, configuration, migration, or public asset was changed.

## 1. Executive summary

The public website now contains 19 marketing routes, including `/services`,
all eight service-family routes, and general product, support, and legal
information. Its service taxonomy matches the proposed eight-family
architecture. The category seed inventory contains **55 distinct IDs across
18 backend service domains**, reconciled from migrations 107, 109, 112, 116,
and 118. That is a repository seed count, not a production catalogue count.

The eight family pages collectively mention all service concepts represented
by the 55 IDs. One category is **underexplained rather than missing**:
`laundry_dry_clean` is a distinct seeded ID, but the laundry page presents one
generic “Dry cleaning” label alongside a separate seeded `laundry_dry_cleaning`
category and does not distinguish the two. The other 54 IDs have a clear
category example on the matching family page. This editorial count does not
mean every category has a tailored form or category-specific workflow.

**Availability is unverified for all 55 categories.** No production database,
deployed API, released mobile application, active provider offering, provider
coverage, capacity, or current customer-visible category list was checked.
Seeded category rows, test fixtures, and configurable provider offerings do
not prove live availability. This status is tracked separately from editorial
coverage; it is not added to the 55-category count a second time.

The strongest content and findability gaps are:

1. Homepage and Features service cards introduce the service families but do
   not take visitors to the service hub or relevant family pages. The hub's
   family cards also do not link through to the eight implemented pages.
2. The shared header and footer do not include a Services link, making the new
   service-content section difficult to discover outside contextual CTAs.
3. `/download` accurately discloses that store destinations are unpublished,
   but is therefore an app-status page, not a completed download path.
4. Several service pages use repository-oriented language (“seeded catalogue,”
   “reviewed app source”) that is cautious but less useful to customers than
   verified, release-specific guidance. Current release/availability evidence
   is not available to replace these caveats safely.
5. Privacy and Terms pages identify themselves as incomplete or requiring
   legal review while shared metadata marks them indexable. This requires an
   owner/legal decision, not an assumption that they are approved policy.
6. The Contact page and footer expose an email address while noting monitoring
   is unverified. That channel should be confirmed or clearly framed before it
   is relied upon.

The website's explicit non-guarantee and app-only language is generally
consistent with repository evidence. The audit found **no substantiated
service-specific guarantee on the reviewed service pages that clearly
overstates the source**. This does not establish that the broader product
claims are deployed or that written policy outside the repository has been
reviewed.

### Category coverage counts

| Classification | Count | Definition used for this audit |
|---|---:|---|
| Covered | 54 | A distinct category ID has a recognizable category example on its family page and is not merged ambiguously with another catalogue ID. |
| Underexplained | 1 | The service concept is present, but the page does not clearly distinguish a distinct seeded catalogue ID from a similar ID. |
| Missing | 0 | No seeded category is wholly absent as a service concept from all public pages. |
| Availability unverified | 55 | Separate evidence status: current production enablement, provider coverage, or provider availability was not checked for any ID. This is orthogonal to the preceding mutually exclusive content counts. |

These are content-audit classifications, not app selection or provider
readiness counts. The only underexplained ID is `laundry_dry_clean`; see the
coverage matrix and inventory for details.

## 2. Scope, evidence rules, and repository preservation

Reviewed current marketing route source, shared marketing navigation, page
metadata helpers, robots and sitemap code, service-family illustrations,
service seed migrations, Phase 5A and 5B reports, marketplace routes/schemas/
tests, family operations modules/tests, and Mobile marketplace request and
provider flows.

Evidence terms:

- **Seeded:** An insert appears in a repository migration. It does not show
  that the migration ran in production.
- **Selectable/requestable in source:** Mobile browses categories returned by
  the API, and the shared request endpoint accepts a valid active catalogue
  category. This is not a live check of a deployed database or API response.
- **Quotation capable in source:** Eligible providers with applicable active
  offerings can respond with a quotation; a customer can accept a quotation.
  This is not proof of an active provider or a response.
- **Family operations:** A domain-level job/order engine exists after the
  relevant request/quotation steps. It is not a unique lifecycle for every
  category.
- **Production/live verified:** Requires deployment or live operational
  evidence. No such check was made for these service categories.
- **Website coverage:** A current public route names a service category or
  explains its family. It does not establish that the app currently offers it.

The initial read-only preflight captured the complete `git status --short`,
branch, cached and uncached name-status output. The worktree was already
extensively dirty, including **six staged Mobile renames**, existing
`Client/src/app/globals.css` and `layout.tsx` modifications, many deleted
placeholder files, and hundreds of untracked files from prior work. At audit
start the aggregate status was 233 modified/other, 60 deleted, 371 untracked,
and six rename-status entries. The baseline was retained outside the
repository for final comparison. No staging, unstaging, reset, stash, revert,
clean, commit, or push operation was performed.

## 3. Public website route inventory

All 19 routes below are implemented under `Client/src/app/(marketing)`.
Marketing pages use `getPublicPageMetadata`, which supplies title, description,
Open Graph and Twitter title/description, and index/follow robots metadata.
Canonicals are included only when a valid `NEXT_PUBLIC_SITE_URL` is configured.
Descriptions below summarize current source content rather than verified
search performance.

| Route and title | Current communication and advertised capability | Content quality, evidence, and gap |
|---|---|---|
| `/` — “Get Keja” | Introduces the mobile platform, property discovery/management and service requests; lists eight broad service groups and audience entry points. | Useful high-level overview and the exact service availability qualification is present. Service cards are articles rather than links to `/services` or family pages. A mock app-screen area is explicitly labelled as a placeholder, not a verified screenshot. No live listing/provider/coverage evidence is presented. |
| `/about` — “About Get Keja” | Describes property discovery, property management and home-service requests; speaks to four audiences and product principles. | Positioning is clear but largely general; little verifiable company history, team, operating location or differentiating proof. Product purpose is supported as repository scope, but current release status is not independently verified. |
| `/benefits` — “Benefits” | Describes possible benefits for property seekers, eligible property teams, service customers and providers. | Availability and eligibility qualifiers improve accuracy. Benefits are not quantified or demonstrated with verified user outcomes; useful as an overview, but does not replace task-specific service instructions. |
| `/contact` — “Contact \| Get Keja” | Gives contact guidance and links to `support@getkeja.com`; directs users toward app workflows. | The page says email monitoring and help-centre status are unverified. The mail link still appears actionable; the owner should confirm the address and response process or explain its status. No support SLA is established. |
| `/download` — “Get the app \| Get Keja” | Describes Android/iOS status and the app-only boundary for property/service workflows. | Properly says official store destinations have not been published; store controls are disabled placeholders. It is honest, but users cannot complete an actual app download from this route. |
| `/faq` — “FAQs \| Get Keja” | Covers app scope, property search/roles, home-service requests, provider participation, support and availability. | Useful general questions and cautious answers, but overlaps `/how-it-works` and does not provide category-specific detail. It cannot resolve the unpublished download or unverified support channel. |
| `/features` — “Features” | Summarizes property-seeker tools, property-team operations, communications and the same eight service families. | Feature overview is reasonably broad; service entries do not give practical family explanations and do not link to the corresponding family pages. No release matrix or authentic interface evidence confirms each feature is currently shipped. |
| `/how-it-works` — “How it works” | Gives role-based sequences for property seekers, eligible property teams and service requests. | Service path explains the general request/possible-quotation model, with useful qualifiers. It is high-level and sends users to an app whose store destinations are unpublished. It does not replace family-specific intake/workflow boundaries. |
| `/privacy` — “Privacy information” | Summarizes data handling in app workflows and identifies unresolved practices. | The page itself says some practices remain unresolved and requires review. It is indexable via the shared metadata helper. Legal/privacy owner approval and a decision about indexation are needed before treating it as final policy. |
| `/terms` — “Terms information” | Summarizes app workflow scope and limitations. | The page says it requires company/legal review and lacks confirmed operative details (including entity/effective-date items). It is indexable via the shared helper. Treat as draft information, not finalized terms; obtain legal review and decide indexation. |
| `/services` — “Home services” | Explains mobile marketplace requests, a five-step request/possible-quotation sequence, eight editorial families, availability limits, FAQs, and app-only boundary. | Strongest general service explanation. Family cards are not links to the eight family routes, so the hub does not function as their navigation gateway. It correctly avoids guaranteed booking/availability language. |
| `/services/moving` — “Moving services” | Lists the moving catalogue categories, describes the household-specific wizard and qualifies the later moving job flow. | Useful distinction: the dedicated wizard submits `moving_household`; it is not generalized to all moving IDs. It separates older moving requests from the unified marketplace lifecycle. Some source-oriented wording could be replaced with release-specific customer guidance if confirmed. |
| `/services/waste-collection` — “Waste collection requests” | Lists residential, commercial, estate, scheduled, one-time, bulk, recycling, household, bulky and organic/green categories; distinguishes legacy and marketplace flows. | Useful caveats on material acceptance, recycling outcomes and recurring collection. Distinguishes catalogue labels from customer-visible availability. More customer guidance would depend on confirming which form/app journey is in the release. |
| `/services/laundry` — “Laundry services” | Lists laundry/textile categories, explains generic marketplace request/quotation versus later order operations, and distinguishes legacy laundry intake. | Strong request-versus-order boundary and no pickup/turnaround guarantee. The distinct `laundry_dry_clean` ID is not clearly distinguished from `laundry_dry_cleaning`; see inventory. Other category availability remains unknown. |
| `/services/cleaning-property-care` — “Cleaning and property care” | Names home, deep and office cleaning, pest control, gardening and landscaping as distinct categories and explains shared family operations. | Good distinctions and qualifications; does not overstate pest licensing, treatment result or grounds-care coverage. The service family page describes its source basis more than it confirms a released customer journey. |
| `/services/plumbing-electrical` — “Plumbing and electrical services” | Names four catalogue entries; explicitly treats emergency as a label, explains generic intake and possible family operations. | Good emergency/credential/booking qualification. Family operations are supported only after job creation and are not demonstrated for every category. |
| `/services/home-maintenance` — “Home maintenance and repairs” | Names HVAC, carpentry, appliance repair and handyman categories; explains generic form fallback and possible job operations. | Good distinction between optional server detail schemas and fields shown by the customer form. Does not promise universal repair/parts/credentials. |
| `/services/technical-installation` — “Technical installation services” | Names Wi-Fi, internet and solar categories; distinguishes their conditional intake and possible installation operations. | Good distinction between shared Wi-Fi/internet fields and separate solar fields. Does not claim ISP service, coverage, certification, equipment or performance. |
| `/services/finishing-renovation` — “Finishing and renovation services” | Names painting, roofing, flooring, tiling and Painting & Decoration; distinguishes conditional Painting & Decoration fields from generic fallback for other categories. | Good request/quotation/job boundary and accurate note that “renovation” is editorial grouping, not a separate seeded category. Does not guarantee materials, inspection, dates, qualifications or completion. |

### Navigation, CTA, and content depth

- Shared desktop and mobile header navigation contains About, How it works,
  Features and FAQs; it has no Services entry. The footer Explore column also
  omits Services. Contact and download are separate routes. Source:
  `Client/src/components/marketing-site.tsx` (navigation arrays and footer).
- Homepage and Features service groups are high-level content. The homepage
  service cards are `<article>` cards with illustration/title/description,
  not links to the hub or family pages:
  `Client/src/app/(marketing)/page.tsx` (service groups and `hr-service-card`
  rendering around lines 100–115 and 443–478).
- The hub presents all eight families but uses non-linking family cards:
  `Client/src/app/(marketing)/services/page.tsx` (family content around
  lines 20–91 and 210–245).
- Family pages link to `/services` and `/download`; they do not consistently
  offer contextual cross-links to `/how-it-works`, `/faq`, or a related family.
- CTA wording is generally honest (“See app availability”), but `/download`
  is not currently a verified store destination.

## 4. Catalogue and capability evidence

### 4.1 Complete category inventory

All listed IDs occur in migration source. `API-selectable` means the
implementation can return active database rows; no production API was queried.
All categories use the shared marketplace request/quotation path at source
level if present and active. Every provider-quotation and rich-operations
statement is conditional; no active provider, migration deployment, service
coverage, or release was verified.

| Family | Exact category ID | Seeded customer-facing label (effective source label) | Seed source; seed/release status | Mobile request intake | Generic marketplace request/quotation | Richer workflow evidence | Website route / representation |
|---|---|---|---|---|---|---|---|
| Moving & relocation | `moving_household` | Household moving | 107; seeded, production status unknown | Dedicated moving wizard; this ID only | Yes, if active; eligible provider may quote | Moving job lifecycle after accepted quote and provider job creation | `/services/moving`; named |
| Moving & relocation | `moving_apartment` | Apartment moving | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Moving family operations; not a category-specific lifecycle | `/services/moving`; named |
| Moving & relocation | `moving_office` | Office moving | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Moving family operations | `/services/moving`; named |
| Moving & relocation | `moving_commercial` | Commercial moving | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Moving family operations | `/services/moving`; named |
| Moving & relocation | `moving_local` | Local moving | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Moving family operations | `/services/moving`; named |
| Moving & relocation | `moving_long_distance` | Long-distance moving | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Moving family operations | `/services/moving`; named |
| Moving & relocation | `moving_furniture` | Furniture transport | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Moving family operations | `/services/moving`; named |
| Moving & relocation | `moving_appliance` | Appliance transport | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Moving family operations | `/services/moving`; named |
| Moving & relocation | `moving_packing` | Packing and unpacking | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Moving family operations | `/services/moving`; named |
| Moving & relocation | `moving_loading` | Loading and unloading | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Moving family operations | `/services/moving`; named |
| Waste collection | `garbage_residential` | Residential waste collection | 107; seeded, production status unknown | Generic form; separate legacy garbage form exists | Yes, if active; eligible provider may quote | Garbage collection-job operations after provider-created job | `/services/waste-collection`; named |
| Waste collection | `garbage_commercial` | Commercial waste collection | 107; 116 duplicate insert ignored; production status unknown | Generic form | Yes, if active; eligible provider may quote | Garbage family operations | `/services/waste-collection`; named |
| Waste collection | `garbage_estate` | Apartment/estate collection | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Garbage family operations | `/services/waste-collection`; named |
| Waste collection | `garbage_scheduled` | Scheduled collection | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Collection jobs and recurring-agreement operations exist; not a recurring-service promise | `/services/waste-collection`; named |
| Waste collection | `garbage_one_time` | One-time collection | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Garbage family operations | `/services/waste-collection`; named |
| Waste collection | `garbage_bulk` | Bulk waste collection | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Garbage family operations | `/services/waste-collection`; named |
| Waste collection | `garbage_recycling` | Recycling collection | 107; 116 duplicate insert ignored; production status unknown | Generic form | Yes, if active; eligible provider may quote | Garbage family operations; no downstream recycling outcome evidence | `/services/waste-collection`; named |
| Waste collection | `garbage_household` | Household garbage collection | 116; seeded, production status unknown | Generic marketplace form; separate legacy flow | Yes, if active; eligible provider may quote | Garbage family operations | `/services/waste-collection`; named |
| Waste collection | `garbage_bulky` | Bulky waste pickup | 116; seeded, production status unknown | Generic marketplace form; separate legacy flow | Yes, if active; eligible provider may quote | Garbage family operations | `/services/waste-collection`; named |
| Waste collection | `garbage_organic` | Organic / green waste | 116; seeded, production status unknown | Generic marketplace form; separate legacy flow | Yes, if active; eligible provider may quote | Garbage family operations; no treatment destination evidence | `/services/waste-collection`; named |
| Laundry & textile care | `laundry_washing` | Washing | 107; seeded, production status unknown | Generic marketplace form; separate legacy laundry form exists | Yes, if active; eligible provider may quote | Laundry order/item workflow after provider-created order | `/services/laundry`; named |
| Laundry & textile care | `laundry_drying` | Drying | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Laundry family operations | `/services/laundry`; named |
| Laundry & textile care | `laundry_ironing` | Ironing | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Laundry family operations | `/services/laundry`; named |
| Laundry & textile care | `laundry_dry_cleaning` | Dry cleaning | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Laundry family operations | `/services/laundry`; dry cleaning named, not ID-distinguished |
| Laundry & textile care | `laundry_folding` | Folding | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Laundry family operations | `/services/laundry`; named |
| Laundry & textile care | `laundry_bedding` | Bedding and linen cleaning | 107; 118 duplicate insert ignored; production status unknown | Generic form | Yes, if active; eligible provider may quote | Laundry family operations | `/services/laundry`; bedding and linen named |
| Laundry & textile care | `laundry_household` | Household laundry | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Laundry family operations | `/services/laundry`; named |
| Laundry & textile care | `laundry_commercial` | Commercial laundry | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Laundry family operations | `/services/laundry`; named |
| Laundry & textile care | `laundry_pickup_delivery` | Pickup and delivery | 107; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Laundry handover records/scheduling can exist after order creation | `/services/laundry`; named, explicitly not guaranteed |
| Laundry & textile care | `laundry_wash_fold` | Wash & Fold | 118; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Laundry family operations | `/services/laundry`; named |
| Laundry & textile care | `laundry_dry_clean` | Dry Cleaning | 118; distinct ID; production status unknown | Generic form | Yes, if active; eligible provider may quote | Laundry family operations | `/services/laundry`; underexplained: not distinguished from `laundry_dry_cleaning` |
| Laundry & textile care | `laundry_iron_only` | Ironing & Pressing | 118; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Laundry family operations | `/services/laundry`; named |
| Laundry & textile care | `laundry_textile` | Household Textiles | 118; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Laundry family operations | `/services/laundry`; named |
| Cleaning, pest & grounds care | `clean_home` | Home cleaning | 109; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Cleaning/property-care family operations after job creation | `/services/cleaning-property-care`; named |
| Cleaning, pest & grounds care | `clean_deep` | Deep cleaning | 109; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Cleaning/property-care family operations | `/services/cleaning-property-care`; named |
| Cleaning, pest & grounds care | `clean_office` | Office cleaning | 109; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Cleaning/property-care family operations | `/services/cleaning-property-care`; named |
| Cleaning, pest & grounds care | `pest_control_general` | Pest control | 109; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Cleaning/property-care family operations; no license or treatment outcome evidence | `/services/cleaning-property-care`; named |
| Cleaning, pest & grounds care | `landscaping_general` | Landscaping | 109; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Cleaning/property-care family operations | `/services/cleaning-property-care`; named |
| Cleaning, pest & grounds care | `gardening` | Gardening | 109; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Cleaning/property-care family operations | `/services/cleaning-property-care`; named |
| Plumbing & electrical | `plumbing_general` | Plumbing | 109; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Home-maintenance operations after provider creates job | `/services/plumbing-electrical`; named |
| Plumbing & electrical | `plumbing_emergency` | Emergency plumbing | 109; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Home-maintenance family operations; no emergency dispatch evidence | `/services/plumbing-electrical`; named with warning |
| Plumbing & electrical | `electrical_general` | Electrical | 109; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Home-maintenance family operations | `/services/plumbing-electrical`; named |
| Plumbing & electrical | `electrical_wiring` | Wiring and rewiring | 109; seeded, production status unknown | Generic form | Yes, if active; eligible provider may quote | Home-maintenance family operations | `/services/plumbing-electrical`; named |
| Home maintenance & repairs | `hvac_service` | HVAC service | 109; seeded, production status unknown | Generic form; server has optional details schema | Yes, if active; eligible provider may quote | Home-maintenance family operations; no HVAC-specific test of every job step established | `/services/home-maintenance`; named |
| Home maintenance & repairs | `carpentry` | Carpentry | 109; seeded, production status unknown | Generic form; server has optional details schema | Yes, if active; eligible provider may quote | Home-maintenance family operations | `/services/home-maintenance`; named |
| Home maintenance & repairs | `appliance_repair` | Appliance repair | 109; seeded, production status unknown | Generic form; server has optional details schema | Yes, if active; eligible provider may quote | Home-maintenance family operations | `/services/home-maintenance`; named |
| Home maintenance & repairs | `handyman` | Handyman | 109; seeded, production status unknown | Generic form; server has optional details schema | Yes, if active; eligible provider may quote | Home-maintenance family operations | `/services/home-maintenance`; named |
| Technical installation | `wifi_installation` | Wi-Fi Installation & Configuration | 112; seeded, production status unknown | Conditional tailored fields in reviewed Mobile source | Yes, if active; eligible provider may quote | Installation operations: assessments/plans/equipment/testing and completion paths | `/services/technical-installation`; named |
| Technical installation | `internet_installation` | Internet Installation & Connectivity | 112; seeded, production status unknown | Conditional fields shared with Wi-Fi; separate category ID | Yes, if active; eligible provider may quote | Installation family operations; not ISP provision | `/services/technical-installation`; named |
| Technical installation | `solar_installation` | Solar Installation & Maintenance | 112; seeded, production status unknown | Separate conditional solar fields | Yes, if active; eligible provider may quote | Installation family operations; no certification/output/approval guarantee | `/services/technical-installation`; named |
| Finishing & renovation | `painting` | Painting | 109; seeded, production status unknown | Generic Mobile form fallback; server has optional detail schema | Yes, if active; eligible provider may quote | Finishing/building operations after provider-created job | `/services/finishing-renovation`; named |
| Finishing & renovation | `roofing` | Roofing | 109; seeded, production status unknown | Generic Mobile form fallback; server has optional detail schema | Yes, if active; eligible provider may quote | Finishing/building operations; no structural assessment or emergency guarantee | `/services/finishing-renovation`; named |
| Finishing & renovation | `flooring` | Flooring | 109; seeded, production status unknown | Generic Mobile form fallback; server has optional detail schema | Yes, if active; eligible provider may quote | Finishing/building operations | `/services/finishing-renovation`; named |
| Finishing & renovation | `tiling` | Tiling | 109; seeded, production status unknown | Generic Mobile form fallback; server has optional detail schema | Yes, if active; eligible provider may quote | Finishing/building operations | `/services/finishing-renovation`; named |
| Finishing & renovation | `painting_decoration` | Painting & Decoration | 112; seeded, production status unknown | Conditional tailored painting/decoration fields | Yes, if active; eligible provider may quote | Finishing/building operations; not proof of materials or finish guarantee | `/services/finishing-renovation`; named |

**Inventory notes**

- `Yes, if active` does not mean “available now”; both API category state and
  provider offering/eligibility can vary. No production query was made.
- Migration 107 has 26 unique rows, migration 109 adds 18, and 112 adds four.
  Migrations 116 and 118 each attempt five inserts but add only three and four
  new IDs respectively: `garbage_commercial`/`garbage_recycling` and
  `laundry_bedding` already exist and are not overwritten due to conflict
  handling. The total is **55 distinct IDs, not 58 attempted rows**.
- Migration 155 extends moving marketplace behavior and does not seed a new
  service category. No later `service_categories` seed was found in the
  reviewed migration search. The source inventory reconciliation is documented
  in `docs/architecture/service-inventory-content-readiness-phase-5a.md`.
- The website pages and sitemap routes exist in repository source. Whether the
  deployed website is publicly indexed or has an approved production origin is
  not established by this source audit.

### 4.2 Request, quotation, and job lifecycle evidence

The following are distinct implementation layers:

1. **Catalogue row:** category ID/label/domain is seeded; `is_active` can
   affect listing. Not evidence of production application or service.
2. **Customer submission:** Mobile marketplace browses API-returned categories
   and submits a category plus description/details. A generic form is used for
   most categories; four categories have conditional detail UI, and moving has
   a separate household wizard.
3. **Provider response:** provider inbox/offering eligibility and context
   controls responses. Provider profile types in source are not a per-category
   professional credential system. An offering definition is not a current
   provider.
4. **Quotation:** an eligible provider can submit/revise/withdraw a quotation;
   customer acceptance is handled by the marketplace. No customer quote
   rejection action was established in Phase 5A/5B evidence. This does not
   confirm response time or quote receipt.
5. **Operational job/order:** a provider separately creates the family/domain
   job/order after quotation acceptance. The generic marketplace lifecycle is
   thinner than family operations. Do not equate request submission, accepted
   quotation, and provider-created job.
6. **Completion/confirmation:** family modules include different possible
   status, evidence, scheduling, completion, or customer-confirmation steps.
   The existence of a shared family module does not mean each category uses
   every step.

Category-specific Mobile intake evidence:

- Wi-Fi and Internet are distinct IDs and share a conditional network form
  branch; Solar uses a different branch.
- Painting & Decoration has a conditional finishing form.
- `moving_household` uses a dedicated multi-step wizard; this must not be
  generalized to other moving IDs.
- Other seeded categories fall back to generic Mobile marketplace fields,
  even where server schemas have optional category-specific fields.
- Legacy moving, garbage, laundry and maintenance forms exist separately.
  Their presence does not establish that legacy requests are automatically
  joined to the unified quote-linked operations lifecycle.

Family-level operations supported in source (not guaranteed per request or
per category):

| Backend family module | Examples of supported operations after a provider-created job/order | Test evidence inspected |
|---|---|---|
| Moving | Logistics, assessments, progress, rescheduling, amendments, checklists/evidence, completion and customer confirmation; a newer moving-specific invoice/payment surface also exists in source, but deployment/transactions were not verified. | `server/src/modules/moving/moving.test.ts`; related `task-14-*.test.ts` |
| Garbage collection | Collection jobs, progress/status, missed or failed collection handling, rescheduling, exceptions, completion/confirmation, and recurring agreements/occurrences. | `server/src/modules/garbage/garbage.test.ts` |
| Laundry | Order and item intake, inspection/discrepancy decisions, processing stages, handovers, amendments, completion/confirmation and overdue exceptions. | `server/src/modules/laundry/laundry.test.ts` |
| Home maintenance & repairs (Plumbing/Electrical and Home Maintenance families) | Provider-created jobs; inspection/diagnosis, work plans, parts proposals, amendments, scheduling, progress, exceptions and customer completion confirmation. The reviewed integration suite exercises a general plumbing example, not every category. | `server/src/modules/home-maintenance/home-maintenance.test.ts` |
| Cleaning, pest & grounds care | Assessments, checklists, area/material records, amendments, scheduling, evidence and customer confirmation; test coverage does not show identical steps for each service domain. | `server/src/modules/cleaning-operations/cleaning-operations.test.ts` |
| Installation & technical services | Assessments, plans, equipment/components, testing/commissioning, amendments, scheduling, progress, handover and customer confirmation; individual jobs may skip steps. | `server/src/modules/installation-operations/installation-operations.test.ts` |
| Finishing & building services | Inspection/measurement, plans/checklists, material records, quality inspection/corrective work, amendments, scheduling, handover and customer confirmation; individual jobs may skip steps. | `server/src/modules/finishing-operations/finishing-operations.test.ts` |

Relevant core source:

- `server/src/modules/marketplace/marketplace.routes.ts`
- `server/src/modules/marketplace/marketplace.schemas.ts`
- `server/src/modules/marketplace/marketplace.service.ts`
- `server/src/modules/marketplace/marketplace.test.ts`
- `Mobile/lib/features/marketplace/presentation/pages/marketplace_browse_page.dart`
- `Mobile/lib/features/marketplace/presentation/pages/marketplace_request_form_page.dart`
- `Mobile/lib/features/moving/presentation/state/moving_wizard_state.dart`
- `server/src/modules/{moving,garbage,laundry,home-maintenance,cleaning-operations,installation-operations,finishing-operations}/`
- Corresponding family test files listed in Phase 5A §5/§10.

The integration suites were inspected as source evidence, **not run** in this
read-only audit. Test-file presence is not a test result, production
deployment, or live availability verification.

## 5. Catalogue-to-website coverage matrix

`Covered`, `Underexplained`, and `Missing` are mutually exclusive editorial
statuses for this 55-ID inventory. `Availability unverified` applies
independently to all rows and is not a second content count.

| Family / count | Website representation | Editorial result | Availability status |
|---|---|---|---|
| Moving & relocation (10) | `/services/moving` lists all 10 IDs' category concepts, explains household wizard scope and request/quote/job distinction. | 10 covered | Unverified for all 10 |
| Waste collection (10) | `/services/waste-collection` lists the residential/commercial/estate/scheduled/one-time/bulk/recycling/household/bulky/organic group and qualifies outcomes and workflow differences. | 10 covered | Unverified for all 10 |
| Laundry & textile care (13) | `/services/laundry` lists the family categories and legacy/order boundary; `laundry_dry_cleaning` and `laundry_dry_clean` are not distinguished as two IDs. | 12 covered; 1 underexplained (`laundry_dry_clean`) | Unverified for all 13 |
| Cleaning, pest & grounds care (6) | `/services/cleaning-property-care` names each of home/deep/office cleaning, pest control, landscaping and gardening. | 6 covered | Unverified for all 6 |
| Plumbing & electrical (4) | `/services/plumbing-electrical` names general/emergency plumbing, electrical and wiring, with a specific emergency-label caveat. | 4 covered | Unverified for all 4 |
| Home maintenance & repairs (4) | `/services/home-maintenance` names HVAC, carpentry, appliance repair and handyman; distinguishes generic intake from optional backend fields. | 4 covered | Unverified for all 4 |
| Technical installation (3) | `/services/technical-installation` names Wi-Fi, Internet and Solar with distinct Mobile-form branches and limitations. | 3 covered | Unverified for all 3 |
| Finishing & renovation (5) | `/services/finishing-renovation` names Painting, Roofing, Flooring, Tiling and Painting & Decoration; says renovation is editorial grouping. | 5 covered | Unverified for all 5 |
| **Total (55)** | All eight family routes exist in source and are in the origin-gated sitemap. | **54 covered / 1 underexplained / 0 missing** | **55 unverified** |

The main usability gap is navigation, not a lack of a corresponding page:
current category explanations are not discoverable from the homepage,
Features, shared header/footer or hub family cards by a direct family link.

## 6. Missing, underexplained, and misrepresented content

### Missing

- **No catalogue service concept is wholly missing from the public website**
  based on the 55 seeded IDs and current family-page category lists.
- The site does lack a usable route from the homepage, Features, header/footer,
  and hub cards to those family explanations. This is a service-findability
  gap, not a missing category page.

### Underexplained

- **`laundry_dry_clean`** (`Dry Cleaning`, migration 118) is a distinct
  catalogue ID, but `/services/laundry` presents a generic “Dry cleaning” label
  beside `laundry_dry_cleaning` without distinguishing IDs. Do not silently
  merge them merely because their names are similar. Confirm intended app
  labels and whether both should be promoted before revising the public list.
- Homepage and Features descriptions give service-family labels but little
  process or category-specific information.
- Several service pages remain source-evidence oriented. That is safer than
  unsupported claims, but a visitor needs confirmed release behavior, not
  migration or internal implementation vocabulary. Keep cautious availability
  qualifications until product/operations evidence authorizes more direct
  wording.
- Provider explanations are thin on what a provider actually needs to do
  (eligibility, active offering, review/quote, quote revisions, quote
  acceptance, and the later job-creation step). The website should not imply
  that every provider role or credential is verified for each trade.
- `/faq` overlaps other general pages but could address the quote-to-job
  distinction and app access consistently; family-specific FAQs already carry
  many service-specific caveats.

### Misrepresented / unsupported claims requiring attention

No unqualified service guarantee on the eight current family pages was
substantiated as a source contradiction. Their important safeguards include
the exact availability qualification, request-not-booking statements,
emergency-label caveats, conditional job operations, and absence of fabricated
store URLs.

These are **verification risks**, not findings that the underlying statements
are false:

- `/contact` and the shared footer link to `support@getkeja.com` while
  explaining that email monitoring is not verified. Confirm the contact
  channel and escalation handling before inviting reliance on it.
- The `/download` CTA is an app-information/status destination, not a download
  destination, because official store links remain unpublished. Page copy
  communicates this honestly; CTA labels on other pages should continue to
  signal app availability/information rather than imply an immediate install.
- General positioning and feature pages describe property and provider
  workflows but do not prove release/deployment. Avoid reading interface
  illustrations or source code as release evidence.
- Privacy and Terms are explicit drafts/information summaries yet indexable.
  Legal review and a deliberate indexing decision are required. No legal
  compliance judgment is made in this audit.
- Catalog words such as “Emergency,” capability seed labels such as
  “certified,” and provider-entered configurations must never be treated as
  emergency response, verified licensing, insurance or certification.

## 7. Image and visual-content audit

The current service pages use local, stylized SVG illustrations. They are
appropriate as editorial illustrations, not as evidence of actual app screens,
provider identities, completed work or service outcomes. Alt text generally
states an illustration and its limits.

| Family / major group | Existing asset and placement | Assessment | Gap / suggested next step |
|---|---|---|---|
| Moving & relocation | `Client/public/illustrations/service-moving.svg`; `/services/moving` feature area and hub card. | Relevant moving-box/home illustration; not a real move or provider. | Sufficient for current explanatory page. Use a genuine process/photo only if provenance and permission are verified; avoid implying packing/transport guarantees. |
| Waste collection | `service-waste.svg`; waste family page/hub. | Relevant bin/recycling illustration; could imply outcomes if treated literally. Existing copy disclaims recycling outcomes. | Sufficient as labeled illustration. Do not use it as evidence of recycling or waste treatment. |
| Laundry & textile care | `service-laundry.svg`; laundry family page/hub. | Relevant editorial laundry illustration. | Sufficient for overview; no need to create category pages/photos without release evidence. |
| Cleaning, pest & grounds care | `service-cleaning.svg`; cleaning/property-care family page/hub. | Relevant to cleaning, but not a specific depiction of pest treatment, gardening, or landscaping. Page alt text explicitly avoids conflating those activities. | One existing asset is adequate for an umbrella illustration; separate category art only if actual family content justifies it. Never imply treatment methods or outcomes. |
| Plumbing & electrical | `service-maintenance.svg`; plumbing/electrical page. | General repair-tool illustration; relevant but not specifically plumbing/electrical. Alt text disclaims emergency response and credentials. | Potential future need for a clearly illustrative plumbing/electrical pair, especially if page becomes more trade-specific. Do not add badges or implied qualifications. |
| Home maintenance & repairs | `service-home-maintenance.svg`; home-maintenance page. | Relevant home repair illustration, not proof of technician credentials or repair completion. | Sufficient for current family page. |
| Technical installation | `service-installation.svg`; technical installation page. | Relevant technical-installation illustration; not proof of network coverage, solar output, certification or equipment. | Sufficient. Separate connectivity/solar art only if meaningful page content requires it; no visual performance gauges or certification marks. |
| Finishing & renovation | `service-finishing.svg`; finishing page. | Relevant general finishing-work illustration, not a completed project or endorsement. | Sufficient as illustration. Do not substitute fabricated before/after project images. |
| Homepage / app download | `hero-property-discovery.svg`, property/audience illustrations; homepage labels its interface mockup placeholder; download page labels art as illustration. | Does not present verified app screenshots. This is preferable to fabricated interface evidence. | If screenshots are needed, source them from an approved, current release and label release/context. |

The existing SVGs are scalable and have no fixed photo pixel dimensions. Keep
them responsive in their current feature blocks. If a family later needs
genuine replacement/supporting photography, a landscape **3:2 image at
1200 × 800 px or larger** is a reasonable source target for those blocks;
deliver responsive sizes/crops and meaningful alt text. This is a layout
recommendation, not a claim that new imagery is currently necessary.

The `Client/public` directory also contains JPEG assets named `GARBAGE.jpeg`,
`LAUNDARY.jpeg`, `HOME.jpeg`, `HOMELISTING.jpeg`, `HOMELIST.jpeg`,
`ROUTE.jpeg`, `rms.jpeg`, `LOGO1.jpeg`, and `MOBILELOGO.jpeg`. A source search
found they are not referenced in `Client/src`. Their names and mixed portrait,
square and landscape dimensions are not enough to establish provenance,
currency, rights, or whether the images depict actual product screens or
service work. Do not promote them in marketing until verified. The current
family-specific SVGs are more consistent and easier to contextualize.

No new asset is required to make the existing eight family pages intelligible.
If new content is later approved, prefer locally hosted authentic, consented
photos or clean illustrations with meaningful alt text. A typical family
feature block can use a landscape visual around 3:2 or 4:3 and responsive
delivery; select actual dimensions after testing the chosen source. Do not
create fake screenshots, fake provider/customer photos, reviews, or
before-and-after claims.

## 8. SEO and content-quality findings

### Verified technical implementation

- Marketing pages have distinct titles/descriptions via
  `getPublicPageMetadata`; Open Graph and Twitter title/description metadata
  are set. No shared OG image is supplied by the metadata helper.
- The service pages have one clear H1 in source and use ordered H2/H3 sections.
  Native `<details>/<summary>` disclosures are used for FAQs.
- Canonicals use the existing validated-origin helper:
  `Client/src/lib/site-config.ts`. Only HTTP(S) origin values without
  credentials, path, query or fragment are accepted.
- `Client/src/app/sitemap.ts` contains 19 marketing routes, including all
  service family pages, but returns an empty sitemap if no valid public origin
  is configured. `Client/src/app/robots.ts` includes a sitemap URL only when
  the same origin is configured. No production origin was invented.
- The generic helper marks marketing pages `index,follow`. Privacy and Terms
  currently inherit that state despite their draft/legal-review statements.
  This is a confirmed metadata configuration outcome; whether it should be
  changed is a policy decision requiring owner/legal approval.
- There is no verified ranking, traffic, query-volume, or keyword research in
  scope. No such figures are asserted.

### Content and linking recommendations

- Match informational intent: explain the request, possible provider quote,
  customer decision, and possible later family job; avoid transactional
  language such as guaranteed booking where unsupported.
- Keep unique family metadata; current titles/descriptions are distinct and
  mostly describe informational scope. Validate language with product
  stakeholders after deciding which categories are meant to be exposed.
- Repair internal linking: homepage service cards → `/services`; hub cards →
  each family; add a modest Services header/footer route; add contextual
  related-family or `/how-it-works`/`/faq` links only where useful.
- Avoid eight pages that merely repeat boilerplate. Current family pages have
  distinct intake/workflow limits and FAQs; no individual category routes are
  justified by this audit.
- Keep `/download` wording accurate until official store URLs are verified.
- Confirm production origin and sitemap behavior in deployment configuration;
  source safeguards are present, but the live origin/indexing configuration
  was not tested.
- Choose policy for indexing `/privacy` and `/terms` while drafts remain
  prominent. A content audit cannot decide legal publication readiness.

## 9. Prioritized implementation roadmap

This is a proposal only. Keep the work in small, related batches and wait for
approval before implementation.

### P0 — Confirm the facts that public copy cannot infer

Obtain product/operations/legal confirmation of:

- Which of the 55 migration-seeded IDs are enabled and intended for promotion
  in the target release.
- Current mobile build/release and store destinations.
- Provider offering/coverage facts and what “eligible/approved” means for
  non-legacy service domains.
- Whether the `laundry_dry_clean` and `laundry_dry_cleaning` IDs are both
  intended customer choices or duplicate labels.
- Support email monitoring and escalation; Privacy/Terms final text, effective
  date, entity details, approval and indexing.

No website copy should translate these unknowns into coverage, certification,
timing, price, quality, insurance, warranty, or response guarantees.

### P1 — Fix service findability without redesigning pages

One focused navigation/content-link batch:

- Link homepage service overview/cards to `/services` or the matching family.
- Make `/services` family cards link to their already implemented routes.
- Add one Services entry to shared header and footer.
- Add relevant family/context links only where they genuinely help navigation.

Target surfaces: homepage service section, Features service section, services
hub, and shared marketing navigation. Avoid unrelated layout redesign.

### P2 — Resolve category presentation and customer wording

- Confirm laundry alias intent and label distinction before choosing how to
  render both IDs.
- Review the eight family pages with product owners. Replace internal
  “seeded/source” terminology only when the customer-facing release supports a
  more concrete explanation.
- Preserve request-versus-quotation-versus-job boundaries and the exact
  availability qualification.
- Expand only explanations that answer a distinct customer question. Do not
  create one route per category by default.

### P3 — Improve general conversion/support and content consistency

- Confirm the support channel and contact expectations, then revise Contact
  and footer language.
- Align FAQ, How it works, homepage, Features, and service hub language around
  the actual current request/quotation/app-download state.
- Keep `/download` an honest status page until official store destinations can
  be verified.

### P4 — Legal publication and SEO/indexing decision

- Obtain legal/privacy approval for Privacy and Terms.
- Decide whether draft routes should remain indexable until approval; only
  then change robots metadata or sitemap inclusion.
- Verify canonical origin and sitemap in the intended deployment environment.
- Consider a shared social preview image only after brand/asset approval.

### P5 — Visual asset provenance and optional service imagery

- Verify origin, rights and currentness of the unused JPEG assets before use.
- Retain the current SVGs where they work; commission new genuine imagery only
  for a demonstrated content need and with approved sourcing/consent.
- Never publish simulated app screens as real product screenshots.

## 10. Source evidence index

### Website content and SEO

- `Client/src/app/(marketing)/page.tsx` — homepage overview and service cards.
- `Client/src/app/(marketing)/about/page.tsx`
- `Client/src/app/(marketing)/benefits/page.tsx`
- `Client/src/app/(marketing)/contact/page.tsx`
- `Client/src/app/(marketing)/download/page.tsx`
- `Client/src/app/(marketing)/faq/page.tsx`
- `Client/src/app/(marketing)/features/page.tsx`
- `Client/src/app/(marketing)/how-it-works/page.tsx`
- `Client/src/app/(marketing)/privacy/page.tsx`
- `Client/src/app/(marketing)/terms/page.tsx`
- `Client/src/app/(marketing)/services/page.tsx`
- `Client/src/app/(marketing)/services/{moving,waste-collection,laundry,cleaning-property-care,plumbing-electrical,home-maintenance,technical-installation,finishing-renovation}/page.tsx`
- `Client/src/components/marketing-site.tsx` — shared header, footer, CTAs,
  disabled store placeholders.
- `Client/src/lib/site-config.ts` — validated origin, canonical and page
  metadata helpers.
- `Client/src/app/sitemap.ts` and `Client/src/app/robots.ts`.
- `Client/public/illustrations/` and unused JPEG assets listed in §7.

### Catalogue, request and provider evidence

- `server/src/db/migrations/107_provider_service_catalogue.sql`
- `server/src/db/migrations/108_marketplace_service_domains.sql`
- `server/src/db/migrations/109_service_marketplace.sql`
- `server/src/db/migrations/111_marketplace_network_solar_domains.sql`
- `server/src/db/migrations/112_mandatory_marketplace_categories.sql`
- `server/src/db/migrations/116_garbage_marketplace_categories.sql`
- `server/src/db/migrations/118_laundry_marketplace_categories.sql`
- `server/src/db/migrations/155_moving_marketplace.sql` — later moving
  marketplace enhancement, no new category seed.
- `server/src/modules/marketplace/marketplace.routes.ts`
- `server/src/modules/marketplace/marketplace.schemas.ts`
- `server/src/modules/marketplace/marketplace.service.ts`
- `server/src/modules/marketplace/marketplace.test.ts`
- `server/src/modules/provider/provider-catalogue.test.ts`
- `Mobile/lib/features/marketplace/presentation/pages/marketplace_browse_page.dart`
- `Mobile/lib/features/marketplace/presentation/pages/marketplace_request_form_page.dart`
- `Mobile/lib/features/provider/presentation/pages/provider_services_page.dart`
- `Mobile/lib/features/provider/presentation/pages/provider_availability_page.dart`
- `Mobile/lib/features/moving/presentation/state/moving_wizard_state.dart`
- Separate legacy Mobile request forms under `features/{movers,garbage,laundries,maintenance}`.

### Family operations and architecture reports

- `server/src/modules/moving/moving.test.ts` and `task-14-*.test.ts`
- `server/src/modules/garbage/garbage.test.ts`
- `server/src/modules/laundry/laundry.test.ts`
- `server/src/modules/home-maintenance/home-maintenance.test.ts`
- `server/src/modules/cleaning-operations/cleaning-operations.test.ts`
- `server/src/modules/installation-operations/installation-operations.test.ts`
- `server/src/modules/finishing-operations/finishing-operations.test.ts`
- `docs/architecture/service-inventory-content-readiness-phase-5a.md`
- `docs/architecture/service-content-architecture-phase-5b.md`
- `docs/architecture/service-marketplace-audit.md`
- `docs/architecture/provider-service-catalogues-locations-and-availability.md`
- `docs/architecture/installation-technical-services-operations.md`
- `docs/architecture/finishing-building-services-operations.md`

## 11. Limitations and unresolved evidence

- No production database/API, applied migration state, active catalogue list,
  released Mobile build, provider record, real coverage area, capacity,
  quotation response, completed job, or service outcome was queried.
- No production website origin or deployed canonical/sitemap behavior was
  independently verified.
- Tests and builds were not run; the audit is read-only. Existing source and
  test files are cited as evidence, not reported as passing checks.
- Public claims that depend on business policy, provider vetting, legal
  approvals, app-store release, or support operations require confirmation
  outside the inspected source.
- The audit does not provide search-volume, ranking, traffic, conversion,
  accessibility-tool, or user-research measurements.
- The route/page completeness review reflects source present at audit time;
  deployment/publication status was not tested.

## 12. Read-only validation and final preservation status

The required `git diff --check` and cached diff check were run successfully
after writing this report. Final status comparison against the captured
pre-audit status found the report as the only added worktree path; all prior
staged, unstaged, deleted, and untracked entries remain unchanged. The six
staged Mobile renames remain staged. No application code, website page, test,
configuration, migration, or asset was modified, and nothing was staged or
committed.

**Stop condition:** Phase 5D audit complete. No website content implementation
has started.
