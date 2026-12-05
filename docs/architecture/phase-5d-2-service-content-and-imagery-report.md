# Get Keja Phase 5D.2 — Service Content and Visual Improvements

**Date:** 2026-12-02
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`
**Branch:** `main`
**Scope delivered:** One family page, Laundry and Textile Care (`/services/laundry`), plus its focused tests and this report.

## 1. Executive summary

Inspected the Services hub and all eight implemented family pages. The Phase
5D audit found 54 of 55 seeded category IDs clearly represented and one
underexplained: `laundry_dry_clean`, a distinct ID whose customer-facing label
overlaps the earlier `laundry_dry_cleaning` entry. Laundry was selected as the
first content batch because this is a specific, source-verifiable information
gap and the family has a suitable existing illustration.

The laundry page now presents all 13 seeded category IDs in meaningful groups,
explicitly explains that the two dry-cleaning entries have no verified
customer-visible distinction, gives practical examples of what someone could
describe in a request, and clarifies the difference between a request, a
possible quotation, and a later provider-created order. It retains the exact
availability qualification and app-only boundary, adds links to related
service/process information, and continues to direct app-seeking visitors to
the app information page.

The existing laundry SVG was reused. No new images, screenshots, photos, or
assets were added. No other service-family pages, the Services hub, shared
navigation, backend, mobile app, API, database, or sitemap were changed.

## 2. Preflight and preservation

Repository root was `/home/jamal/Desktop/collab/get-keja-repo`; branch was
`main`. Before editing, the full `git status --short --untracked-files=all`,
cached name-status, and unstaged name-status were saved outside the repository
to `/tmp/phase-5d2-preflight-status.txt`,
`/tmp/phase-5d2-preflight-staged.txt`, and
`/tmp/phase-5d2-preflight-unstaged.txt`.

Preflight recorded 1,228 status lines, six staged rename entries, 297
unstaged tracked changes, 929 untracked paths, and 60 deleted paths (included
in the tracked changes). The six staged entries are pre-existing Mobile
renames. The worktree was already extensively dirty; these totals are a
baseline, not a clean-tree claim.

Read the Phase 5D audit and the Phase 5B service-content architecture report.
No separate Phase 5D.1 report file was present under `docs/architecture`;
the prior Phase 5D.1 completion summary and current navigation source were
used to establish the latest linking state. The audit report was not changed.

## 3. Families inspected and remaining content gaps

| Family and current route | Current coverage and evidence-aware gap | Existing visual and future need |
|---|---|---|
| Moving — `/services/moving` | Lists ten catalogue concepts, explains the household-only wizard, and separates request, quotation, and later moving-job steps. Future improvement: practical examples for move types, without implying other categories use the household wizard. | `service-moving.svg` is relevant as an editorial moving illustration; no replacement needed for this batch. |
| Waste Collection — `/services/waste-collection` | Distinguishes collection categories and legacy versus marketplace intake; cautions against assuming material acceptance, scheduled service, or recycling outcomes. Future improvement: help visitors describe a collection need while keeping accepted materials and provider capacity unverified. | `service-waste.svg` is relevant but its recycling motif is not evidence of recycling outcomes; existing copy qualifies this. |
| Laundry — `/services/laundry` | Previously grouped 12 visible labels for 13 seeded IDs and did not distinguish `laundry_dry_clean` from `laundry_dry_cleaning`. Its request/quotation/order boundaries were already described, but the categories and request-preparation guidance could be more useful to visitors. Addressed in this batch. | Existing `service-laundry.svg` depicts laundry care and is suitable as a labeled illustration. |
| Cleaning & Property Care — `/services/cleaning-property-care` | Separates cleaning, pest control, gardening, and landscaping categories and disclaims common credential/outcome assumptions. Future improvement: practical distinctions between request types; the current marketplace form does not provide a dedicated form for each category. | `service-cleaning.svg` depicts cleaning, not pest treatment or grounds work. If those explanations are expanded, consider distinct, clearly illustrative cleaning, pest-control, and grounds-care visuals. |
| Plumbing & Electrical — `/services/plumbing-electrical` | Names the categories, explicitly limits the “emergency” label, and explains the generic request and possible quotation path. Future improvement: practical examples without adding unsafe guidance or implying emergency response or trade qualifications. | `service-maintenance.svg` is a general repair-tools illustration, not a clear depiction of both trades. Consider a neutral plumbing/electrical illustration if the page is later expanded. |
| Home Maintenance — `/services/home-maintenance` | Identifies HVAC, carpentry, appliance repair, and handyman categories; distinguishes generic intake from optional backend details. Future improvement: customer-oriented examples, only where the current app prompts and available work can be verified. | `service-home-maintenance.svg` is relevant to the family; no immediate new image required. |
| Technical Installation — `/services/technical-installation` | Distinguishes Wi-Fi/internet from solar intake fields and preserves the conditional-field caveat. Future improvement: product-owner confirmation of the released form and useful category-specific customer examples. | `service-installation.svg` is a general installation illustration, not evidence of a network result or solar performance. Separate category illustrations are optional, not required for current content. |
| Finishing & Renovation — `/services/finishing-renovation` | Distinguishes five categories and the Painting & Decoration intake branch from generic fallback. It also separates a request from accepted work and a provider-created job. Future improvement: explain project scope without promising site visits, materials, dates, or completion. | `service-finishing.svg` is a general finishing illustration, not a completed project or workmanship example. |

The `/services` hub already explains the general request and possible
quotation path, has links to all eight families, and directs visitors to app
information. No hub change was needed for this content batch.

## 4. Why Laundry was prioritized

The audit's mutually exclusive editorial classification is **54 covered, 1
underexplained, and 0 missing** among 55 distinct seeded IDs. The single
underexplained ID is `laundry_dry_clean`; all 13 Laundry IDs are within the
selected family's scope. This is a more specific content defect than a
general request to add copy to every family.

Migration 107 seeds `laundry_dry_cleaning` as “Dry cleaning” and describes it
as “Dry cleaning (where offered).” Migration 118 adds a distinct
`laundry_dry_clean` ID labelled “Dry Cleaning.” Those source records do not
establish that a customer sees two separate services or what operational
difference, if any, they represent. The page now makes that ambiguity clear
instead of merging or inventing a distinction.

The family also has supporting source evidence for useful explanations:
Mobile's marketplace form uses category selection and free text for laundry
instead of a laundry-specific detail branch; the generic marketplace supports
request and possible quotation; and the laundry operations test exercises a
provider-created order after quotation acceptance. No evidence was used to
claim current provider supply, geographic coverage, prices, turnaround,
collection, service quality, or a released app version.

## 5. Pages and sections changed

Only these existing page and test files were edited:

- `Client/src/app/(marketing)/services/laundry/page.tsx`
  - Updated the unique meta description to reflect request preparation and
    the quotation/order distinction.
  - Reworked the introduction to orient visitors to garment care, household
    textiles, and commercial laundry while retaining app-only language.
  - Grouped and represented all 13 distinct category IDs. The IDs are
    retained in non-visible `data-category-id` attributes for test coverage;
    customer-facing labels and descriptions remain readable.
  - Added an explicit note that the two dry-cleaning labels have no verified
    customer-visible distinction.
  - Added practical, non-mandatory request examples and clarified that the
    reviewed marketplace form uses generic category/description fields for
    laundry.
  - Kept the older laundry request path clearly separate from the unified
    marketplace flow.
  - Expanded the FAQs for the duplicate labels and preparing a request.
  - Added links to Cleaning & Property Care, How it works, FAQs, and retained
    the `/services` and `/download` links.
  - Preserved the exact availability qualification:
    “Available categories and providers depend on current service coverage.
    Submitting a request does not guarantee provider availability or
    acceptance.”
- `Client/src/app/(marketing)/services/laundry/page.test.tsx`
  - Tests all 13 exact category IDs and their matching labels, duplicate-label
    disclosure, request guidance, workflow boundaries, unique metadata,
    availability wording, FAQs, internal links, and use of the existing
    illustration.
- `docs/architecture/phase-5d-2-service-content-and-imagery-report.md`
  - This report.

No page H1 change was needed: the page retains one descriptive H1,
“Laundry services through Get Keja.” Its title, description, canonical helper,
and indexing safeguards remain distinct and unchanged except for the updated
description.

## 6. Imagery

Reused the existing local illustration
`Client/public/illustrations/service-laundry.svg`. It depicts laundry-related
objects and is already placed in the page's responsive feature area with
`next/image`, responsive `sizes`, and alt text identifying it as an
illustration rather than an app screen. Browser validation confirmed it loaded.
No image source was invented and no asset was copied or created.

Other family imagery gaps are listed in §3. These are editorial
illustrations, not authentic customer jobs or proof of service outcomes. The
unused JPEGs noted in the Phase 5D audit remain unverified for provenance,
rights, and currentness and were not used.

## 7. Source evidence

### Website and prior content evidence

- `Client/src/app/(marketing)/services/laundry/page.tsx` — existing and
  updated family content, FAQs, availability caveat, internal links, and image
  usage.
- `Client/src/app/(marketing)/services/{moving,waste-collection,cleaning-property-care,plumbing-electrical,home-maintenance,technical-installation,finishing-renovation}/page.tsx`
  — inspected existing coverage for the other seven families.
- `Client/src/app/(marketing)/services/page.tsx` — current hub family
  navigation and request/quotation explanation.
- `Client/src/app/(marketing)/services/laundry/page.test.tsx` — existing
  focused page and metadata test conventions, updated for the content.
- `Client/src/app/globals.css` — existing responsive service-family layout,
  category grouping, image containment, button focus, and FAQ disclosure
  styles; no CSS change was needed.
- `docs/architecture/phase-5d-website-content-coverage-audit.md` — the 55-ID
  coverage inventory, category gap, source limitations, and image audit.
- `docs/architecture/service-content-architecture-phase-5b.md` — family
  briefs, content boundaries, and source-evidence requirements.

### Catalogue and workflow evidence

- `server/src/db/migrations/107_provider_service_catalogue.sql` — original
  laundry category IDs and labels, including `laundry_dry_cleaning`.
- `server/src/db/migrations/118_laundry_marketplace_categories.sql` — later
  laundry entries, including distinct `laundry_dry_clean`, Wash & Fold,
  Ironing & Pressing, Bedding, and Household Textiles.
- `Mobile/lib/features/marketplace/presentation/pages/marketplace_request_form_page.dart`
  — form branches for Wi-Fi, Internet, Solar, and Painting & Decoration; the
  generic category/description path used for laundry.
- `Mobile/lib/features/laundries/presentation/pages/laundry_request_form_page.dart`
  — separate older laundry request form and its category/collection/date/
  garment fields.
- `server/src/modules/marketplace/marketplace.routes.ts`,
  `server/src/modules/marketplace/marketplace.schemas.ts`, and
  `server/src/modules/marketplace/marketplace.service.ts` — shared
  marketplace request and quotation implementation.
- `server/src/modules/laundry/laundry.test.ts` — integration coverage for
  accepted quotation followed by provider-created order and later operational
  steps. The test source was inspected; this backend suite was not run in this
  content-only task.

These are source-level findings, not proof that migrations are deployed,
categories are live, a provider is active, or the reviewed Mobile code is in
the current release.

## 8. Validation results

Commands were run from `Client/` unless otherwise noted.

| Check | Command / method | Result |
|---|---|---|
| Focused content tests | `npm test -- 'src/app/(marketing)/services/laundry/page.test.tsx'` | Passed: 1 test file, 5 tests. |
| ESLint | `npx eslint 'src/app/(marketing)/services/laundry/page.tsx' 'src/app/(marketing)/services/laundry/page.test.tsx'` | Passed. |
| Prettier | `npx prettier --check 'src/app/(marketing)/services/laundry/page.tsx' 'src/app/(marketing)/services/laundry/page.test.tsx'` | Passed. |
| TypeScript before build | `npx tsc --noEmit` | Passed. |
| Production build | `npm run build` | Passed; Next.js compiled, ran its TypeScript step, generated the static pages, and listed `/services/laundry`. |
| Post-build TypeScript | `npx tsc --noEmit` | Passed. |
| Diff whitespace | `git diff --check && git diff --cached --check` | Passed. The edited page and test were already untracked at preflight, so this command does not by itself include them; Prettier checked both. |
| Axe availability | `npm ls --depth=0 axe-core @axe-core/playwright @axe-core/react` | Not available; none of these axe packages is installed. No axe result is claimed. |

## 9. Browser verification

Used the local Next.js development server and browser at 390px, 768px, and
1440px viewport widths.

| Viewport | Document width | H1s | Laundry image | Category IDs | Result |
|---:|---:|---:|---|---:|---|
| 390px | 375px | 1 | Loaded; no broken image | 13 | No horizontal overflow. |
| 768px | 753px | 1 | Loaded; no broken image | 13 | No horizontal overflow. |
| 1440px | 1425px | 1 | Loaded; no broken image | 13 | No horizontal overflow. |

The 15px difference between viewport and document widths reflects the
browser's vertical scrollbar; the document did not exceed the available
layout width. The unique title and description were present at all widths.

The related destinations `/services`, `/services/cleaning-property-care`,
`/how-it-works`, `/faq`, and `/download` each returned HTTP 200 and rendered
one H1. Keyboard Tab navigation reached a native FAQ `<summary>` with a solid
3px focus outline; pressing Enter expanded its disclosure. Store links remain
unpublished and no service-request form or account workflow was introduced.

## 10. Accessibility limitations

Native `<details>/<summary>` disclosures, descriptive link labels, the
existing visible focus styles, image alternative text, and responsive layout
were checked in browser. Focus and Enter-key disclosure operation were
verified. Axe could not be run because axe tooling is not installed. No
screen-reader user test or manual assistive-technology test was performed.

## 11. Final working-tree comparison

The final status was compared against the preflight snapshot. The six staged
Mobile renames and all pre-existing staged, unstaged, deleted, and untracked
paths remain unchanged. The only additional status path is this requested
report. The existing laundry page and test were already untracked before this
phase; their status classification did not change.

No files were staged or unstaged; no commit, push, reset, stash, revert, or
clean operation was performed. No unrelated existing file was overwritten.
No backend, mobile, database, API, authentication, authorization, shared
navigation, sitemap, or other family page was modified.

## 12. Remaining priorities

1. Ask product owners to confirm whether the two dry-cleaning IDs are intended
   as distinct customer choices and what, if anything, differentiates them.
2. Verify active categories and current release behavior before removing
   seed/source qualifications or implying availability.
3. Consider a separate, carefully scoped batch for practical visitor guidance
   on Cleaning & Property Care and Plumbing & Electrical; retain the
   emergency, qualification, and service-domain boundaries.
4. If cleaning, pest/grounds, or plumbing/electrical content is expanded,
   commission or source genuine, permission-cleared illustrations that
   accurately represent those distinct topics. Do not use the unverified
   JPEGs as marketing evidence.
5. Continue to keep customer requests and provider operations in the mobile
   app; do not turn informational family pages into booking or account flows.

**Stop condition:** This batch is complete. No additional family or
category-level page work has started.
