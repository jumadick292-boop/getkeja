# Task 17.1 UI/UX audit and role dashboard plan

Audit performed against the current Flutter source, GoRouter route table, backend role-context service, role migrations, Riverpod providers, and EN/SW ARB files. The working tree already contained extensive staged and unstaged work before this task; this inventory describes that current tree and does not treat those existing changes as work completed here.

## Findings

- Navigation is split between a generic dashboard, a newer responsive `DashboardShell`, feature-specific dashboards, and legacy standalone pages. The router contains many authenticated routes, but most enforce sign-in only; screen-level backend authorization remains essential.
- The shared design system already defines brand colors, typography, spacing, radii, and reusable `AppCard`, `AppCardSection`, `AppNotice`, and loading widgets. Several dashboards still use raw Material cards and repeated one-off metric tiles.
- Role switching is sourced from the authenticated user's server-provided roles. Backend and Flutter role-context maps were out of sync: Flutter had agent, caretaker, driver contexts; backend marked agent/caretaker unavailable and omitted driver. This is corrected for roles that have real dashboard routes.
- Dashboard state is mixed: tenant, landlord, provider, moving, and operations screens use existing Riverpod/repository/API state; some dashboards still use manually managed state or feature-specific legacy state. No new endpoint or fabricated metric is introduced.
- EN and SW ARB resources and generated localization files exist. Existing screens still contain hard-coded strings; new shared components accept localized strings from their callers and add no copy of their own.
- Guest discovery is implemented in the house-seeker discovery experience, but the generic unauthenticated entry route remains onboarding/welcome. A clean public-home route was not introduced in this stage.

## Role-to-dashboard inventory and proposed hierarchy

| Role / account type | Current landing and evidence | First / primary content | Below / secondary navigation | Status and gaps |
|---|---|---|---|---|
| Guest | `/welcome`, `/house-seeker`; discovery uses featured listings and search providers | Search and property discovery | Saved items, provider marketplace, moving, sign-in/register | Discovery exists; public landing is not yet consolidated |
| House seeker / tenant | `/house-seeker`; `/tenant/dashboard` for tenancy | Search, featured properties, saved/comparison actions | Enquiries, visits, applications, tenancy, payments, maintenance and services | Real property providers exist; tenancy empty state/active tenancy split needs further review |
| Landlord / property manager | `/landlord` | Portfolio/stat cards and primary management actions | Properties, listings, enquiries, applications, visits, maintenance, billing and documents | Existing backend integrations retained; permission-gate financial and moderation destinations |
| Letting agent | `/agent` and `/agent/dashboard` | Assigned viewings and enquiries | Notifications, account, viewing detail | Two related dashboard routes exist; assigned scope comes from repository calls |
| Caretaker | `/caretaker` and `/caretaker/dashboard` | Assigned work, maintenance, inspections/readings where available | Coordination, request details, notifications, account | Two overlapping dashboard implementations; keep financial controls out |
| Moving company / individual mover | `/provider/dashboard` and moving-specific provider routes | Unified provider metrics and eligible requests | Quotations, bookings/jobs, fleet, invoices, reports and profile | Reuse moving workflows; distinguish moving company permissions from driver |
| Company-issued driver | `/driver` | Password/compliance attention, active and upcoming jobs | Job detail, progress, compliance, notification/account | Existing driver portal and authentication preserved |
| Laundry provider | `/provider/dashboard`, `/laundry/provider/orders` | Provider summary and incoming/active orders | Order details, service setup, schedule, business profile | Existing laundry order workflows; unified summary is domain-agnostic |
| Cleaning / other service provider | `/provider/dashboard`, category operation routes | Eligible requests and assigned jobs | Category-specific jobs, appointments, reviews and profile | Existing service-specific routes; no duplicate provider dashboard added |
| Organization owner/admin/member | `/dashboard` fallback or provider scope | Organization context and assigned operational view | Organization/profile and scoped provider functions | No dedicated organization-wide dashboard route; backend permissions remain authoritative |
| Moderator | `/moderator` | Moderation queue | Listing detail and review actions | Separate route; do not expose by profile; permission check required |
| Platform admin / super admin | No distinct dashboard route found in the inspected router inventory | Platform overview and operational queues should be the future structure | User/org management, verification, reports, audit | Role IDs exist in migrations; no admin dashboard was evidenced, so none is claimed |

## Existing versus target structure

- Existing: dashboard implementations are feature-owned and have overlapping agent/caretaker routes; navigation is partly drawer/sidebar-based and differs by feature; summary cards vary between `StatCard`, `Card/ListTile`, and bespoke containers.
- Target: keep feature pages and backend ownership intact, use the shared `DashboardShell` for authenticated workspaces, give each role only its relevant primary destinations, and reuse common summary and intentional empty-state components. Keep long-tail administration and account destinations in secondary navigation.

## Shared UI inventory

- Foundation: `AppColors`, `AppTypography`, `AppSpacing`, `AppBorderRadius`, and `AppElevation` in `app/theme/design_system.dart`.
- Existing shared pieces: `AppCard`, `AppCardSection`, `AppSectionHeader`, `AppNotice`, `AppLoadingIndicator`, and `AppOverlayLoader` in `core/widgets/design_widgets.dart`.
- Added in this task: `AppDashboardSummaryCard` (caller-supplied live value, optional navigation, semantic tone) and `AppDashboardEmptyState` (title/message and optional next action).
- Navigation: `DashboardShell` with a five-item mobile bottom bar and responsive rail/sidebar; role-specific destinations in `DashboardMenus`.

## Route and access notes

`app_router.dart` contains the primary guest/auth routes, property search and management, tenant lifecycle, landlord billing/RMS, provider marketplace and category operations, moving/driver workflows, notifications/messaging, account/security, and moderation routes. Route presence alone does not establish authorization. GoRouter redirects provide authentication checks on many routes; backend authorization is the source of truth for resource scope. Server role context now reports agent, caretaker, and driver dashboards available because matching Flutter routes exist.

## Verification scope and remaining limitations

This task's changes do not introduce API endpoints, sample data, provider/property seeding, or replacement workflows. Remaining broad work includes consolidating duplicate agent/caretaker dashboard destinations, converting remaining hard-coded EN/SW copy, auditing every leaf route's loading/error/empty state and permission boundary, and adding role-specific screenshot coverage. These are not claimed complete by the shared shell and role-context changes in this audit.

## Unified navigation implementation update

The shared `DashboardShell` now renders the same five mobile destinations for every dashboard: three role-specific destinations, Messages in position four, and Profile in position five. Each item has an icon, visible localized label, selected semantics, and a 48 dp minimum touch target. The bar is fixed above the device safe area and is not replaced by a drawer. Medium screens use a navigation rail; wide screens use the same five destinations in a sidebar. Selecting a destination pushes its existing GoRouter route so Android back returns to the previous page and tab content remains in the navigation stack.

All destinations use the shared shell app bar. It shows a compact role switcher when multiple authoritative account contexts exist, an inbox action with the backend unread count, a separate notifications action with the notifications unread count, and page-specific actions such as refresh. The Messages destination opens a new inbox page using the existing authenticated messaging list and unread-count endpoints. Opening a conversation continues to use the existing message-history route and invalidates inbox/unread providers after marking it read.

| Role / dashboard route | Mobile primary destinations (left to right) | Shared shell | Remaining gap |
|---|---|---|---|
| House seeker `/house-seeker` | Home, Explore, Saved, Messages, Profile | Yes | Saved/search operations retain their existing feature pages |
| Tenant `/tenant/dashboard` | Home, Explore, Saved, Messages, Profile | Yes | Some tenancy leaf pages remain standalone routes |
| Landlord `/landlord` | Overview, Properties, Tenants, Messages, Profile | Yes | There is no separate tenant directory page; Tenants opens the existing leasing workspace |
| Letting agent `/agent` and `/agent/dashboard` | Overview, Visits, Alerts, Messages, Profile | Yes on both current implementations | Two agent dashboard routes remain because the current implementations cover different assigned-work views |
| Caretaker `/caretaker` and `/caretaker/dashboard` | Overview, Tasks, Alerts, Messages, Profile | Yes on both current implementations | Tasks/maintenance remain split between the two existing dashboards |
| Moving company / individual mover `/provider/dashboard` | Overview, Requests, Jobs, Messages, Profile | Yes | Existing moving workflow pages are retained; no new workflow was built |
| Laundry provider `/provider/dashboard` | Overview, Requests, Orders, Messages, Profile | Yes | Existing order detail and scheduling routes remain secondary pages |
| Garbage provider `/provider/dashboard` | Overview, Requests, Jobs, Messages, Profile | Yes | Existing category workflows remain secondary pages |
| Cleaning / other service provider `/provider/dashboard` | Overview, Requests, Services, Messages, Profile | Yes | `service_provider` spans multiple categories, so category-specific operations remain in existing service pages |
| Driver `/driver` | Home, Compliance, Alerts, Messages, Profile | Yes | Current driver dashboard already groups active, upcoming, and completed jobs; there is no separate driver schedule route |
| Moderator / admin with `property.moderate` | Queue, Alerts, Account, Messages, Profile | Yes | The router has moderation screens, but no separate platform-wide user/organization admin dashboard was found |
| Organization roles | Uses the current active role context; no dedicated organization dashboard was found | Shared shell when landing on a dashboard | Organization-wide dashboard coverage is not claimed |
| Guest / unauthenticated | Not applicable; authenticated-only shell is not shown | No | Guest discovery remains the existing welcome/onboarding and property discovery experience |

EN and SW resources were synchronized for the shared navigation and inbox, and generated localization output was refreshed. Dashboard card metrics reuse the existing design system; the landlord `StatCard` now delegates to the shared summary card, and the messaging inbox uses the shared empty-state card. The new shell test checks five items, Messages at position four, top-bar count separation, back navigation, each role-menu builder, and Swahili Messages text.

Screenshots were not captured. The available Android device is a personal phone without a known authenticated role session or configured reachable API for realistic role dashboards; screenshots with missing/guessed user data would not satisfy the request for actual role screens. A debug APK was built successfully at `Mobile/build/app/outputs/flutter-apk/app-debug.apk`.

## Mandatory card-system addition

The existing customer-facing property card (`HouseSeekerListingCard`) already uses real listing media, price labels, optional attributes, persisted save/compare actions, and the listing's detail callback; it remains the shared discovery card for search/home/saved/recommendation surfaces that use this widget. Landlord property cards now load the real cover/first image from the existing authenticated property-media endpoint, with a designed placeholder when no usable image exists. Unit/inventory cards remain distinct and show unit type, supported dimensions, rent, and actual availability state. Landlord listing cards retain publication lifecycle badges and edit navigation.

Added `core/widgets/dashboard_card_family.dart` with distinct provider discovery, service catalogue, workflow/request/job, financial transaction, and quick-action cards. Provider discovery uses real provider records and only displays location/description fields present in the response; optional claims remain absent when the API does not supply them. Moving-company discovery uses the existing company logo/cover, verification flag, and rating/count, and its action enters the existing moving-request wizard. Laundry and garbage discovery currently have no provider-specific customer request detail route; their action continues to the existing service catalog. Service category cards and customer marketplace request cards now use the shared family, as do moving job rows and deposit transaction history. Provider dashboards continue to use shared summary cards.

This addition is not a complete migration of every leaf screen: several older operation, tenant lifecycle, moving-driver, billing and admin cards remain feature-owned, and some card collections still need a systematic loading skeleton/error/empty-state and localization pass. Images, prices, ratings, verification and availability are not synthesized when the available API does not provide them. Card screenshot coverage was not captured for the same missing authenticated role/API session noted above. Status remains **PARTIAL**.

## Master UI/UX assignment baseline (continuing)

The current Flutter tree contains 422 Dart files, approximately 200 page classes and 215 page/widget presentation files. The shared dashboard shell is consumed by 19 dashboard or dashboard-like screens. A source scan found roughly 169 asynchronous `when` render branches, 107 dialog/bottom-sheet call sites, 359 text-input call sites and 1,371 literal UI-string matches; these counts are search baselines, not claims that each occurrence is user-visible or defective. They show why application-wide adoption remains in progress rather than complete.

| Area | Existing foundation / work in place | Coverage still needed |
|---|---|---|
| Design system and global components | Central `AppColors`, `AppTypography`, `AppSpacing`; shared buttons, fields, cards, notices, list skeletons, summary/empty states; dashboard shell | Audit and migrate individual feature screens, dialogs, status colors, typography and copy |
| Dashboards and navigation | Shared responsive shell, five mobile destinations, Messages and separate Notifications actions, role menus | Reconcile duplicate agent/caretaker implementations, inspect remaining authenticated dashboard entry points and verify wider breakpoints |
| Card family | Property discovery, management and unit cards; provider/service/workflow/financial/quick-action components; several discovery and transaction migrations | Migrate older operational, tenant, driver, finance, admin and moderator cards; improve consistent loading/empty/error behavior |
| Search and discovery | Property search includes backend-backed filters, sort, count, debouncing, pagination and map entry; provider and moving discovery use existing APIs | Compare all service discovery filters, location behavior, retained filters, result counts and map/list parity; avoid unsupported filter UI |
| Detail screens | House-seeker property details include gallery, attributes, amenities, related listings, map and supported actions | Provider/service public profile details lack a corresponding public detail endpoint/route; audit other job and booking detail screens |
| Forms and workflows | Existing form architecture, validation, upload, location, moving wizard, listing and application flows | Cross-flow consistency review for progress, error preservation, upload retry, drafts, and submission confirmations |
| Trust, communication, finance | Shared shell Messages/unread count, separate notification count; existing status and payment records | Normalize lifecycle badges without conflating states; review all financial proof/status display and user-facing error copy |
| Loading, empty, errors, offline | Shared list skeleton, loading indicator, notice, dashboard empty state; several pages have retry controls | Systematically inspect collections and detail pages; standardize permission/offline/upload failure feedback |
| Profile and settings | Account/security pages and account navigation were consolidated in the existing tree | Review role-specific profile/company settings, localization and settings discoverability |
| Responsive/accessibility/performance | Shell responsive breakpoints, semantics on mobile destinations, image placeholders in key cards | Run device-size and screen-reader checks, audit focus/keyboard, image caching and lower-end device performance |
| Visual verification | No role screenshot set captured | Requires authenticated sessions plus a reachable API/device setup; no mock records or concept images will be presented as evidence |

The shared `AppSearchField` now owns search input styling and supports input-change, submit, and clear callbacks; the house-seeker results screen uses it, so the clear affordance appears as the user types and clears the actual query. Its focused widget test and the existing search screen tests pass. This is one additional migrated discovery surface; it does not imply that all forms or detail pages have been audited end-to-end.

The shared widgets file now also exposes `showAppBottomSheet`, which standardizes the mobile sheet surface, top corners, drag handle, and safe-area behavior. The house-seeker filter and enquiry sheets use it; their existing filters, submission, and API behavior are unchanged. The search suite passes with the shared framing. Other dialog and sheet call sites still require migration and review.

The house-seeker search enquiry flow now uses localized inline required-field validation, a submission loading state, a retryable in-sheet failure message, generic user-facing API failure copy, and controller cleanup. The backend submission contract and successful-enquiry invalidation remain unchanged. This addresses one real workflow end-to-end; other forms still need their own review before the workflow area can be marked complete.

`AppTimeline` now provides consistent, screen-reader-labelled workflow history rows with actual event timestamps, neutral/success/warning/error tones and an intentional empty message. Rental application history and customer moving-job history use this component. `showAppConfirmationDialog` standardizes confirm/cancel actions, shape and destructive styling; the rental application withdraw action now uses it with localized copy. These changes affect only presentation; backend lifecycle values and authorization are unchanged.

Additional verification: 16 search tests passed; 11 tests passed across the shared card/timeline/dialog widgets and rental application workflows; 3 moving tracking tests passed. Focused analyzer checks reported only 6 style/deprecation infos across the shared widget and migrated workflow files. The debug APK rebuilt successfully, and `git diff --check` passed.

For this master-assignment pass, 16 focused tests passed across `app_search_field_test.dart` and `house_seeker_search_test.dart`; focused analysis of the edited shared search and search-page files found informational style/deprecation lints only. A debug APK was rebuilt with `API_BASE_URL` configured. Full-app checks and role screenshot inspection remain outstanding.

The assignment remains active at the audit and shared-foundation stages. A provider's authenticated `/provider/profiles/:profileId` API is owner-scoped (`getMyProviderProfile`), not a public customer profile endpoint. Customer-facing provider detail pages must not use that endpoint to expose private profile data; a public detail experience requires a supported public API contract or should remain limited to the fields already returned by discovery.

The property-detail surface now uses the shared bottom-sheet frame for listing reports, landlord enquiries, and direct messages. Report reasons, labels, success/failure feedback, and form hints are localized in English and Swahili. Enquiry and message submissions validate required message text, disable and show progress while submitting, and retain a recoverable in-sheet error; the resulting direct conversation opens after the sheet closes. API payloads and permissions are unchanged. Focused house-seeker detail/search, shared card, and rental-application suites passed (48 tests total). Focused analysis found no errors; it reports pre-existing warning-level unused declarations in the large detail page plus informational style/deprecation lints. This covers three detail actions and is not a full audit of all detail or form surfaces.
