# Phase 6B.1 — Tenant / House Seeker Portal Read-Only Audit

**Audit snapshot:** 2026-12-02
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`
**Branch / HEAD:** `main` / `ae828a56698f8d5bd168220d3e9de0a650d036b8`

## 1. Executive summary

The Flutter app has a broad House Seeker journey: authenticated listing discovery, filters and map, saved homes and searches, comparison (maximum four), enquiries, conversations, visits, rental applications, proposals, notifications and a rental-journey summary. There is also a separate active-tenant workspace for existing tenancies, payments, documents, maintenance, lifecycle requests, utilities and tenancy participants. Both are backed by Express routes and PostgreSQL records; this is not just a collection of screens.

The most important verified blocker is in `Mobile/lib/core/api/api_client.dart`: the authentication interceptor reads the stored access token but writes the literal `******` as the `Authorization` header, including on a retry after refresh. The checked-in test in `Mobile/test/core/api/api_client_test.dart` expects that placeholder. The backend validates bearer access tokens and MFA-complete sessions, so protected app requests cannot authenticate with this header. This is a client transport defect, not evidence that the backend permits unauthorized access.

There are additional client/server contract and UI-state defects:

1. The filter UI exposes neighborhood and advanced search criteria, but the Flutter search repository/request omits neighborhood. The backend accepts neighborhood.
2. Saved-search serialization sends facets not accepted by the backend's strict saved-search schema (including intent, market category, floor area, guest count, bed count, price basis and facilities). Saving those filter combinations will be rejected.
3. The filter sheet's Reset clears its local controls, but applying them through `HouseSeekerFilter.copyWith` preserves existing non-null values when a field is passed as null. The unit test covers the helper's explicit `clear: true` path, not this UI reset path.
4. The recently-published and featured mobile data-source methods both call `/listings/featured`; the server response includes both result groups, so this is redundant transport rather than proof that recent listings are unavailable.

Backend source and test files show useful user/tenancy scoping and IDOR checks for saved content, enquiries, visits, applications, proposals, comparison and messaging. Those findings are source-level evidence only; tests were not run for this audit. No emulator or mobile-app screenshots were available, so visual, keyboard, Android-back and TalkBack behavior remain unverified.

**Recommendation:** make the authenticated Mobile API transport the next implementation task. Do not treat the portal as verified until the interceptor sends `Bearer <access token>` on both first attempts and retries, and focused tests prove that behavior against authenticated requests.

## 2. Scope, preflight and evidence limits

- Read-only inspection only. No source, tests, configuration or database files were changed; this report is the only file created for this audit.
- Preflight confirmed the repository root, `main`, and HEAD above.
- The preflight status was saved before inspection in `/tmp/phase-6b-1-preflight-status.txt`, with staged and unstaged tracked-path snapshots in `/tmp/phase-6b-1-preflight-staged.txt` and `/tmp/phase-6b-1-preflight-unstaged.txt`.
- The initial status contained 1,230 lines, 931 untracked entries, six staged `R100` account-file renames, and a separate 297-line unstaged tracked-path snapshot. These are separate Git views; do not add them as mutually exclusive categories. The pre-existing work includes extensive Mobile, Client, server, documentation and generated/untracked content. None was altered.
- No local tests, analyzer, build, migration or database commands were run. This avoided touching generated files or depending on the dirty worktree's environment.
- Read-only GitHub Actions inspection found the latest Mobile CI and Backend CI runs for this HEAD were both failures on 2026-11-26. Mobile CI exited during `flutter analyze --no-fatal-infos` with code 1; the workflow did not establish a passing test/build result. Backend CI failed typecheck at `src/modules/rms/billing/billing.test.ts(133,16)` because `GeneratedInvoiceRow` has no `source` property. These are whole-repository CI results for the committed HEAD, not test results for the current uncommitted local worktree.
- The Release workflow for the same HEAD also reported failure on 2026-11-26; its failure cause was not inspected.
- No mobile emulator/browser screenshot evidence was available. Browser tabs associated with earlier work were public marketing pages, not this Flutter app.

## 3. Screen, route, state and model inventory

### 3.1 Authentication and onboarding

`Mobile/lib/app/router/app_router.dart` registers:

| Route(s) | Screen / purpose |
|---|---|
| `/splash`, `/onboarding`, `/welcome` | Startup, service onboarding and welcome |
| `/sign-in`, `/register`, `/register/email`, `/register/phone`, `/register/phone-otp`, `/register/google` | Sign-in and registration method/account-type selection |
| `/forgot-password`, `/reset-password`, `/restore-account`, `/account-recovery` | Password and account recovery |
| `/verify-email`, `/verify-phone` | Contact verification / OTP |
| `/mfa/enroll`, `/mfa/enroll/add`, `/mfa/challenge`, `/mfa/manage` | MFA enrollment, challenge and management redirect |

The registration screen offers House Seeker and Service Provider account types. Authentication navigation and backend policy enforce enrollment/challenge states. Backend `validateAccessToken` checks session validity, account state and `sessionHasCompletedMfa`; the registered route alone is not proof that an authenticated journey succeeds end-to-end.

### 3.2 House Seeker routes and implementation files

| Route | Screen |
|---|---|
| `/house-seeker` | `HouseSeekerHomePage` |
| `/house-seeker/search` | `HouseSeekerSearchPage` |
| `/house-seeker/map` | `HouseSeekerMapPage` |
| `/house-seeker/listings/:listingId` | `HouseSeekerListingDetailPage` |
| `/house-seeker/saved` | `HouseSeekerSavedPage` |
| `/house-seeker/saved-searches` | `HouseSeekerSavedSearchesPage` |
| `/house-seeker/compare` | `HouseSeekerComparePage` |
| `/house-seeker/enquiries` | `HouseSeekerEnquiriesPage` |
| `/house-seeker/visits` | `HouseSeekerVisitsPage` |
| `/house-seeker/conversations` | `HouseSeekerConversationsPage` |
| `/house-seeker/conversations/:conversationId` | `HouseSeekerConversationPage` |
| `/house-seeker/applications` | `HouseSeekerApplicationsPage` |
| `/house-seeker/proposals` | `HouseSeekerProposalsPage` |
| `/house-seeker/journey` | `HouseSeekerJourneyPage` |
| `/house-seeker/preferences` | `HouseSeekerPreferencesPage` |
| `/applications/:applicationId` | Shared rental-application detail route |

All the listed House Seeker routes redirect unauthenticated users to `/sign-in`. Their primary source files are under `Mobile/lib/features/house_seeker/`:

- Screens: `presentation/pages/` (the 15 House Seeker page classes above) and the shared rental-application detail page in the rental-application feature.
- Shared UI/helpers: `presentation/widgets/listing_card.dart`, `listing_format_utils.dart`, `price_label_logic.dart`.
- State/providers: `presentation/state/house_seeker_state.dart`. It defines the repository/data-source providers, search and map notifiers, and providers for listing details, related listings, saved listings/searches, enquiries, preferences, site visits, conversations/messages, applications, proposals, journey and comparison.
- Domain models: `domain/entities/house_seeker_models.dart`, including listing cards/details, search results/facets, saved records, enquiries, visits, conversations/messages, applications, proposals, journey and comparison models.
- Data layers: `domain/repositories/house_seeker_repository.dart`, `data/repositories/house_seeker_repository_impl.dart`, and `data/datasources/house_seeker_remote_datasource.dart`.

### 3.3 Account, location and notifications

The app also registers authenticated account/profile/security routes: `/account`, `/account/profile`, `/account/profile/manage`, `/account/profile/manage/edit`, `/account/profile/personal/edit`, `/account/personal-information`, `/account/login-methods`, `/account/connected-accounts`, `/account/security/mfa`, `/account/security/devices`, `/account/security/sessions`, `/account/security-activity`, `/account/privacy`, `/account/preferences`, `/account/preferences/notifications`, `/account/status`, and `/account/organization-access`. `/profile/location` is the location/profile entry. `/notifications`, `/notifications/preferences` and `/messages` provide shared app notifications and messaging entry points. Several older paths redirect to the current account-section paths.

The account overview exposes profile, contact details, password/login methods, MFA, connected accounts, sessions/devices, privacy/data, notification preferences, account status and organization access. This audit inspected route wiring and representative screens, not every account form's runtime behavior.

### 3.4 Existing tenant workspace

The active-tenant area is separate from the pre-tenancy House Seeker journey. Its principal routes are:

| Route | Screen / capability |
|---|---|
| `/tenant/dashboard` | `TenantHomePage`; active-tenancy summary and links |
| `/tenant/tenancies`, `/tenant/tenancies/:tenancyId` | Tenancy list and detail |
| `/tenant/tenancies/:tenancyId/documents` | Tenancy documents |
| `/tenant/tenancies/:tenancyId/participants` | Authorized tenancy participants |
| `/tenant/lifecycle-requests` | Renewal, notice and related lifecycle requests |
| `/tenant/utilities` | Tenant utility records |
| `/tenant/maintenance`, `/tenant/maintenance/:requestId` | Maintenance list and detail |
| `/tenant/garbage`, `/tenant/movers`, `/tenant/laundries` | Tenant service request surfaces |
| `/tenant/payments`, `/tenant/payments/invoices`, `/tenant/payments/invoices/:invoiceId` | Payments and invoice views |
| `/tenant/payments/methods`, `/tenant/payments/receipts`, `/tenant/payments/statement` | Payment method, receipt and statement views |
| `/tenant/payments/deposits`, `/tenant/payments/deposits/:depositId` | Deposit views |
| `/tenant/notifications` | Tenant notifications |

The mobile tenancy data layer is under `Mobile/lib/features/tenancies/` and calls `/api/v1/tenant` for dashboard and tenancies. Payment, document, maintenance and service child pages have their own feature data layers; they should be checked against the corresponding route modules before changing them.

## 4. Feature implementation matrix

Status labels distinguish implementation evidence from successful runtime verification. “Implemented but insufficiently tested” means source and checked-in tests exist, but this audit did not execute them.

| Feature | Status | Evidence / current limitation |
|---|---|---|
| Registration, login, phone/email verification, Google entry points, recovery | Implemented but insufficiently tested | Routes and auth state/screens exist; CI currently fails before a passing Mobile test result. End-to-end external provider and OTP delivery were not exercised. |
| Mandatory MFA and authenticated session policy | Implemented but insufficiently tested | Mobile routes/state exist; backend `mfa-policy.ts`, `session.service.ts` and `auth.middleware.ts` enforce completed MFA/session checks. CI/test execution was not performed here. |
| Profile and location | Implemented but insufficiently tested | Profile/location routes and account screens exist. Device location is requested on action and has permission/error handling; GPS, geocoding and privacy behavior were not device-tested. |
| Listing feed, search, facets, sorting and pagination | Partially implemented | Mobile calls authenticated listing endpoints and has search state/tests. Neighborhood is not passed through the repository/request despite being a visible filter and backend-supported query. |
| Map discovery | Implemented but insufficiently tested | Map route/notifier and bounds endpoint exist; the screen guards a missing Google Maps key and has a default Nairobi center. Real map tiles/device location were not verified. |
| Property detail, related listings, images/gallery | Implemented but insufficiently tested | Detail and gallery source, loading/error handling and a detail widget test exist. No real image/network or small-screen visual run was performed. |
| Saved properties | Implemented but insufficiently tested | Create/list/remove endpoints and mobile screens exist; backend queries are user-scoped and migration 083 defines saved listings. No test was run in this audit. |
| Saved searches and alerts | Partially implemented | CRUD, run, alert preference controls and notification UI exist. Strict backend criteria validation rejects several criteria the mobile filter serializes. Alert dispatch cadence/delivery was not exercised. |
| Property comparison | Implemented but insufficiently tested | Backend and mobile enforce a four-item maximum; comparison screen and server test exist. Concurrency behavior and persistence were not run here. |
| Enquiries | Implemented but insufficiently tested | Listing surfaces submit an enquiry; House Seeker can list/withdraw; backend has ownership checks and migration-backed history. Tests exist; no runtime request was made. |
| Conversations and messages | Implemented but insufficiently tested | Conversation/message screens, read/send APIs and backend participant/context checks exist. Messaging tests include unauthorized-counterpart and internal-note non-disclosure cases; no test was run here. |
| Site visits | Implemented but insufficiently tested | Availability, request, list, reschedule and cancel flows are present. Backend checks seeker ownership; tests exist. No calendar/device behavior was verified. |
| Rental applications | Partially implemented | House Seeker can submit/list/withdraw via `/api/v1/house-seeker/applications`. A newer `/api/v1/rental-applications` lifecycle supports drafts/documents and manager transitions; the House Seeker flow inspected does not demonstrate that the richer workflow end-to-end. |
| Rental proposals | Implemented but insufficiently tested | House Seeker proposal list/respond is connected to its API; backend ownership is prospective-renter scoped. Tests exist but were not run. |
| Journey summary | Implemented but insufficiently tested | Read-oriented aggregate endpoint and page summarize saved homes, enquiries, visits, proposals and applications. It is not a booking or accepted tenancy. |
| App notifications | Implemented but insufficiently tested | Shared authenticated notification list/read/preferences and saved-search deep links exist. Delivery, push permission and OS notification behavior were not verified. |
| Active-tenant dashboard and tenancy records | Implemented but insufficiently tested | Tenant dashboard/list/detail APIs and pages exist; backend derives records from authenticated user/tenant and checks tenancy access for detail. Empty/no-tenancy state is explicit. |
| Tenant finance, maintenance, documents, lifecycle, utilities and participants | Implemented but insufficiently tested | Tenant routes/controllers/repositories, validators and tests exist. Access is tied to tenant/tenancy relationships; actual payment providers, document storage and deployment configuration were not exercised. |
| Saved-search alert delivery, location services, third-party auth and live notification delivery | Blocked by external/runtime verification | Code paths and settings are present, but dependent services/secrets/devices were not available or exercised in this audit. |
| Property comparison cap | Implemented but insufficiently tested | Four-item maximum is exposed in mobile state and enforced by the backend schema/handler; test in `house-seeker.test.ts` asserts the limit. |

## 5. Backend, API and database mapping

### 5.1 House Seeker API

The Express app mounts `/api/v1/house-seeker` in `server/src/app.ts`. `house-seeker.routes.ts` applies `requireAuth` router-wide, validates inputs with Zod, and rate-limits search, enquiry and report submissions. `house-seeker.controller.ts` delegates to `house-seeker.repository.ts`; schemas live in `house-seeker.schema.ts`.

| Mobile capability | Backend endpoint group | Data/access evidence |
|---|---|---|
| Search, featured/recent, map, facets, detail, related | `GET /listings`, `/listings/featured`, `/listings/map`, `/listings/filters`, `/listings/:listingId`, `/listings/:listingId/related` | Published listing queries and bounded query schemas; route requires auth. Search schema accepts neighborhood and multiple category facets. |
| Saved homes | `POST/GET /saved-listings`, `DELETE /saved-listings/:listingId` | Migration 083 creates `saved_listings`, unique per user/listing; repository scopes records by user ID. |
| Saved searches | `POST/GET /saved-searches`, `PATCH/DELETE /saved-searches/:searchId`, `GET /saved-searches/:searchId/run` | Migration 083 creates `saved_searches`; owner-scoped repository operations; strict `searchCriteriaSchema` is narrower than mobile `HouseSeekerFilter.toCriteria()`. |
| Comparison | `GET/POST/DELETE /comparison`, `DELETE /comparison/:listingId` | Migration 086 creates comparison tables; schema/backend maximum is four; mobile state also caps at four. |
| Preferences and reports | `GET/PUT /preferences`, `POST /listing-reports` | Migration 083 creates preferences and listing reports; input validation and report rate limit are present. |
| Enquiries | `POST/GET /enquiries`, `GET /enquiries/:enquiryId`, `POST /enquiries/:enquiryId/withdraw` | Migration 075 creates enquiry/history/note tables. Controller/repository scope seeker reads and withdrawal to the authenticated user. |
| Site visits | `POST/GET /site-visits`, `GET /site-visits/:visitId`, availability, cancel and reschedule routes | Migration 047 plus availability/link/reminder migrations 087–089; requester ownership checks and status logic are present. |
| Messaging | Conversation start/list/detail/messages/read and `POST /messages` | Migrations 076/090 and related conversation-link migrations; central messaging service validates participants/context. Tests check IDOR and internal enquiry-note isolation. |
| Applications | `POST/GET /applications`, `GET /applications/:applicationId`, withdraw | Migration 048 and lifecycle/document migrations 093–095; House Seeker controller scopes applications to the authenticated prospective renter. |
| Proposals and journey | `GET /proposals`, respond; `GET /journey` | Migration 077 and proposal/application link migrations; proposal access checks prospective renter. Journey is an aggregate, not a workflow mutation. |

The Mobile datasource currently implements both featured and recently-published retrieval by requesting `GET /listings/featured` and selecting different response fields. This is functionally supported by the combined response, but creates duplicate requests if both providers are loaded separately.

### 5.2 Active-tenant API

`server/src/modules/tenant/tenant.routes.ts` applies `requireAuth` router-wide and attaches Zod validation to writes and selected queries. `tenant.controller.ts` resolves the authenticated user, derives their tenant records, and uses `authorization.service.ts` / `canAccessTenancy` for tenancy access. `tenant.repository.ts` queries tenant-owned or authorized tenancy data. The module also contains lifecycle and document handling.

Routes cover dashboard, tenancies/detail, invoices/payments, maintenance requests (including comments and resolution feedback), garbage/moving/laundry requests, signed document URLs/uploads, lifecycle requests, deposit settlement, authorized participants and utilities. The app's tenancy repository calls `/api/v1/tenant/dashboard` and `/api/v1/tenant/tenancies`; the broader child routes are distributed across their respective Mobile feature datasources.

Relevant database evidence includes migrations 044/047/048/053/070/075/076/077/083/086/087/089/093–097 for tenancy, visits, applications, notifications, enquiry, messaging, proposal and House Seeker data. Tenant tests exercise wrong-unit/provider rejection, ownership, lifecycle status history, document category restrictions, utilities scoping and unauthorized tenancy access. Schema and migration presence do not prove a production database has applied them.

### 5.3 Mobile/backend contract gaps

1. **Authorization header:** `AuthInterceptor.onRequest` and the retry branch set literal `******` rather than `Bearer <stored token>`. `api_client_test.dart` asserts the placeholder, so the current test protects the defect instead of detecting it.
2. **Neighborhood search:** `HouseSeekerFilter` and the UI support neighborhood and the server `searchQuerySchema` accepts it, but `HouseSeekerRepository.searchListings`, `HouseSeekerSearchNotifier.search` and datasource query parameters do not pass it. The selected neighborhood therefore has no effect on search results.
3. **Saved-search schema mismatch:** `toCriteria()` serializes `intent`, `marketCategory`, `floorAreaMin/Max`, `maxGuestsMin/Max`, `minAvailableBeds`, student/short-stay price basis, `facilities`, and `landAreaUnit`. The server's strict `searchCriteriaSchema` omits those keys. Selecting these supported search filters and then saving the search produces a validation failure rather than a saved alert.
4. **Filter reset behavior:** the filter sheet `_reset()` clears local state, then `_apply()` passes null-valued fields into `copyWith`; that method uses `value ?? this.value`, preserving the original values. The helper's `clear: true` unit test does not exercise the sheet reset/apply interaction.
5. **Application generation split:** the Mobile House Seeker datasource uses the direct House Seeker application endpoints. The server has a separate richer rental-application lifecycle with draft/resubmit/document operations; source inspection did not establish that the House Seeker UI integrates those operations.

## 6. UI/UX and accessibility assessment

### Positive source evidence

- House Seeker screens use shared design-system components and Riverpod async state. Search, saved content, applications, visits and notifications have loading, empty and error/retry states.
- Search has paging/state preservation; the map has a missing-key guard; listing images have fallback handling in inspected cards/details; detail includes a gallery and gestures.
- The saved-search editor has explicit alert frequency and enabled controls. Enquiry and listing-report sheets validate required choices before submission.
- The active-tenant dashboard handles no linked tenancy, loading, refresh, summary and links into tenancy operations.
- Most main House Seeker controls are Material controls; route redirects are present for authenticated screens.

### Observed gaps and unverified behavior

- Several search filter labels, tenant dashboard texts, account help labels and House Seeker activity strings are hard-coded English alongside localized strings. The existence of localization regression tests does not establish full coverage.
- The enquiry form/sheet is repeated across home, search, saved and detail surfaces; duplicated implementations can drift in validation, localization and error handling.
- Reset/apply state handling and saved-search validation are functional issues described above, not merely polish.
- Some error handling shows generic messages or catches operation errors to display a toast; error taxonomy and recovery are inconsistent across screens.
- No emulator pass assessed small screens, orientation, keyboard/insets, Android back navigation, screen-reader focus/labels, contrast or focus order. Do not infer accessibility compliance from Material widgets alone.
- The map's configured-key guard and default Nairobi center are source facts; no real map, geocoder, GPS permission flow or location accuracy was tested.
- No live listing images were fetched. Asset loading/failure and privacy implications of image/provider URLs were not independently verified.

## 7. Security and data-integrity findings

### Confirmed controls in inspected source

- `requireAuth` protects House Seeker and tenant route groups. `validateAccessToken` checks JWT/session state, expiry/revocation, account status and completed MFA.
- House Seeker reads/writes are generally keyed by authenticated user: saved records/searches, enquiries, visits, applications and proposals. Comparison records are per-user.
- Messaging authorization is centralized around participant/context checks. `messaging.test.ts` includes an unauthorized counterpart IDOR case and confirms internal enquiry notes are not exposed through message APIs.
- Tenant detail/document/lifecycle access checks tenant/tenancy authorization. Tenant tests include wrong-unit, ownership, revoked-access, restricted document-category and cross-tenant conversation cases.
- Input validation is applied at route boundaries; sensitive operations have rate limits where inspected (search, enquiry, listing report).

### Material risks and limits

| Finding | Assessment |
|---|---|
| Mobile token is not transmitted as a bearer token | **P0 functionality/authentication blocker.** Protected requests will not authenticate correctly. No bypass or data exposure was demonstrated. The checked-in Mobile test asserts the bad value. |
| Strict saved-search criteria mismatch | **P1 reliability/data-contract defect.** Filter combinations accepted by the search API are rejected when saved; not an authorization bypass. |
| Filter reset does not clear active values through the UI path | **P1 usability/correctness defect.** A user can believe criteria were reset while old criteria remain applied. |
| Search location omitted in Mobile request | **P1 correctness/privacy expectation issue.** Neighborhood selection is not honored; the server does accept the field. No unintended location disclosure was observed. |
| Ownership/security test results | Positive source/test coverage, but **not runtime verified in this audit**. |
| Transactionality/idempotency | Outbox/idempotency patterns and lifecycle transaction code exist in parts of the platform. This audit did not establish atomicity for every enquiry, visit, saved-search alert, application or payment path; do not assume uniform guarantees. |

No confirmed cross-tenant/House-Seeker IDOR was identified from the reviewed source. This is not a formal penetration test or a complete backend security review. Payment-provider settlement, external storage permissions, production MFA enforcement/configuration, secrets, deployed migrations and log redaction were not independently verified.

## 8. Test and build evidence

### Checked-in test coverage (inventory only; not run here)

- Mobile: `Mobile/test/features/house_seeker/` contains screen/state/model coverage for search/filter, detail, home, map, saved homes/searches, comparison, enquiries, visits, messaging, applications, proposals, journey, localization, audience/category filters, maps configuration and pricing.
- Mobile API: `Mobile/test/core/api/api_client_test.dart` currently expects `Authorization: ******`.
- Backend: `server/src/modules/house-seeker/house-seeker.test.ts` covers published listings, saved homes/searches, enquiry/preferences, own visit/conversation access, journey aggregation and the four-item comparison cap.
- Backend: `server/src/modules/messaging/messaging.test.ts` includes participant IDOR and internal-note isolation cases.
- Backend: `server/src/modules/tenant/tenant.test.ts` and `tenant-lifecycle.test.ts` cover tenant request ownership, validation, lifecycle, documents, utilities and access revocation.
- Backend auth tests include MFA policy and session checks.

### Results

| Check | Result |
|---|---|
| Local Flutter tests / analyzer | Not run in this read-only audit |
| Local backend tests / typecheck | Not run in this read-only audit |
| Local build / migration tests | Not run |
| Latest remote Mobile CI at audited HEAD | Failed in `flutter analyze --no-fatal-infos` (exit 1); no passing test/build evidence from that workflow |
| Latest remote Backend CI at audited HEAD | Failed typecheck: `src/modules/rms/billing/billing.test.ts(133,16)`, `GeneratedInvoiceRow` has no `source` |
| Latest remote Release workflow at audited HEAD | Failed; cause not inspected |
| Emulator/browser visual test | Not available/performed |

These CI failures are existing whole-repository findings, not defects introduced by this audit. The backend failure is unrelated to the Tenant/House Seeker module, but means the checked-in backend state did not have a passing CI typecheck.

## 9. Prioritized recommendations

### P0 — Authentication transport blocker

**Work:** Correct Mobile bearer-token transport and its regression tests.

- Affected: Mobile API client; all authenticated House Seeker and tenant features.
- Relevant files: `Mobile/lib/core/api/api_client.dart`, `Mobile/test/core/api/api_client_test.dart`; backend contract in `server/src/modules/auth/auth.middleware.ts`.
- Backend dependency: existing bearer-token/session/MFA validation; no API or database change expected.
- Acceptance: initial requests carry `Authorization: Bearer <stored access token>`; refresh retries carry the newly stored token; no token means no malformed authorization header; tests cover initial, refresh and missing-token behavior; authenticated test request reaches a protected route; no stored token appears in logs.
- Dependencies/blockers: resolve in Mobile before treating downstream portal/API tests as meaningful.

### P1 — Search/filter contract correctness

**Work:** Align search filter state, request serialization, saved-search schema and UI reset semantics.

- Affected: Mobile House Seeker and `server/src/modules/house-seeker`.
- Relevant files: `house_seeker_state.dart`, `house_seeker_search_page.dart`, House Seeker repository/datasource, `house-seeker.schema.ts`, `house-seeker.test.ts`.
- Backend dependency: current search schema already accepts neighborhood and many advanced facets; saved-search schema is narrower.
- Database change: none expected; migration 083 already stores criteria as JSON.
- Acceptance: each displayed criterion is sent and applied by search/map where supported; save/update/run round-trip all supported criteria; unsupported facets are not presented as saveable; Reset clears visible, state and server query criteria; focused widget, serialization and API validation tests pass.
- Dependency: complete P0 transport first for authenticated end-to-end tests.

### P1 — Rental application flow reconciliation

**Work:** Decide and implement a single connected House Seeker application experience using the intended lifecycle.

- Affected: Mobile House Seeker, rental-application API/service.
- Relevant files: House Seeker applications/detail pages and datasource; `server/src/modules/house-seeker/house-seeker.routes.ts`; `server/src/modules/rental-applications/` (module paths to confirm before implementation).
- Backend dependency: existing direct submit/list/withdraw API and separate draft/document lifecycle.
- Database change: inspect migrations 048 and 093–097 before deciding; avoid duplicating existing document/history tables.
- Acceptance: applicant can start, review, submit, track and withdraw according to server transitions; documents are ownership-checked; tests cover duplicate/retry, invalid transition and cross-user access.

### P2 — Tenant portal workflow integration verification

**Work:** Add focused integration tests for tenant dashboard → tenancy → documents/maintenance/lifecycle and verify Mobile routes/datasources against the server.

- Affected: Mobile tenancy and server tenant module.
- Relevant files: `Mobile/lib/features/tenancies/`, tenant feature datasources, `server/src/modules/tenant/tenant.routes.ts`, controller and tests.
- Dependencies: auth transport fixed; test DB and private-document storage mocks configured.
- Acceptance: direct-tenant and cross-tenant requests, unauthorized tenancy IDs, document category boundaries, empty tenancy state and validation failures are asserted through HTTP/mobile repository boundaries.

### P3 — Localization, accessibility and resilient UX

- Localize remaining tenant and House Seeker copy; consolidate repeated enquiry form logic; add semantic image descriptions where meaningful; verify form errors, keyboard/insets, Android back, TalkBack and screen scaling on supported device sizes.
- Acceptance: no overflow or trapped keyboard on target screens; every interactive control has a meaningful accessible name; translated content and status messages are covered by targeted tests; image failures retain understandable placeholders.

### P4 — Discovery and alert enhancements

- Verify scheduled saved-search alert execution and delivery/idempotency, map/location service behavior and richer listing/application discovery only after current flows are reliable.
- Acceptance: scheduler/outbox behavior has repeat-safe integration tests and a clear disabled/failed delivery state; no availability, booking or notification delivery claim without runtime evidence.

## 10. Proposed phases and highest-priority next task

1. **Phase 6B.2 — Repair and verify authenticated Mobile API transport (recommended next).** This is the single highest-priority Tenant / House Seeker task because every protected route depends on a valid bearer token and the current interceptor/test use a placeholder. Acceptance criteria are the P0 criteria above.
2. **Phase 6B.3 — Search filters and saved-search contract.** Fix the search/reset/strict-schema mismatch and prove round-trip criteria coverage.
3. **Phase 6B.4 — Tenant and House Seeker journey integration.** Once authenticated transport works, test enquiry, visits, application and existing-tenant operations across mobile/API/database ownership boundaries.
4. **Phase 6B.5 — UX/accessibility and external integrations.** Use real Android devices/emulators and configured test services for location, maps, notifications and document handling.

Do not claim production readiness based on this source scan. The above phases require fresh test/build results against a known worktree and a configured test environment.

## 11. Known limitations and remaining unknowns

- No local tests/builds or migrations were run; checked-in tests indicate intended coverage but do not prove current pass status.
- CI logs are for committed HEAD, while the repository contains extensive uncommitted changes. CI results do not validate those changes.
- No mobile emulator/browser screenshots, device accessibility tests, live API calls, database state, external OTP/Google auth, maps, push delivery or private storage were available.
- The exact deployment migration state, production coverage/availability, third-party credentials, payment settlement, notification delivery and operational data retention were not verified.
- The current source establishes several ownership controls, but this audit is not a complete security assessment of every shared endpoint or downstream service.

## 12. Worktree preservation record

The preflight status snapshots remain the comparison baseline. Final status contains 1,231 lines versus 1,230 initially: the sole additional entry is this untracked report, `docs/architecture/phase-6b-1-tenant-portal-audit.md`. The six staged account renames and all pre-existing tracked unstaged paths match the preflight snapshots; the untracked-entry count increased by exactly one. No existing staged, unstaged, deleted, renamed or untracked file was modified, staged, committed, reverted or removed.

## 13. Phase 6B.1A — Coverage completion

This section supplements and, where more specific, supersedes the summarized API and inventory sections above. The evidence below is from the current source tree at the audited HEAD; tests and runtime calls were not executed as part of this continuation.

### 13.1 Complete portal component inventory

#### House Seeker

- **Routes/pages:** `/house-seeker` (`HouseSeekerHomePage`), `/house-seeker/search` (`HouseSeekerSearchPage`), `/house-seeker/map` (`HouseSeekerMapPage`), `/house-seeker/listings/:listingId` (`HouseSeekerListingDetailPage`), `/house-seeker/saved` (`HouseSeekerSavedPage`), `/house-seeker/saved-searches` (`HouseSeekerSavedSearchesPage`), `/house-seeker/compare` (`HouseSeekerComparePage`), `/house-seeker/enquiries` (`HouseSeekerEnquiriesPage`), `/house-seeker/visits` (`HouseSeekerVisitsPage`), `/house-seeker/conversations` and `/house-seeker/conversations/:conversationId` (`HouseSeekerConversationsPage`, `HouseSeekerConversationPage`), `/house-seeker/applications` (`HouseSeekerApplicationsPage`), `/house-seeker/proposals` (`HouseSeekerProposalsPage`), `/house-seeker/journey` (`HouseSeekerJourneyPage`), and `/house-seeker/preferences` (`HouseSeekerPreferencesPage`). Shared `/applications/:applicationId` opens `RentalApplicationDetailPage`.
- **Shared widgets/forms:** `ListingCard`; listing formatting and price-label helpers; enquiry bottom sheets repeated in home/search/saved/detail; listing-report and site-visit forms/sheets embedded in detail; comparison and saved-search actions embedded in their pages. No separate reusable House Seeker form module was found in the enumerated feature tree.
- **State:** `house_seeker_state.dart` provides `HouseSeekerSearchNotifier`, `HouseSeekerMapNotifier`, `HouseSeekerToggleSaveNotifier`, `HouseSeekerSavedSearchesNotifier`, `ComparisonNotifier`, plus providers for featured/facets/detail/related listings, saved IDs/listings/searches, enquiries, preferences, visits, conversations/messages, applications, proposals and journey.
- **Repository/data/model:** `HouseSeekerRepository` / `HouseSeekerRepositoryImpl`; `HouseSeekerRemoteDataSource`; `HouseSeekerFilter` and search/map states; `house_seeker_models.dart` contains listing, facets/results, saved listing/search, preference, enquiry, visit, conversation/message, application, proposal, journey and comparison models.
- **Mobile tests present:** `category_filter_logic_test.dart`, `house_seeker_applications_test.dart`, `house_seeker_audience_filter_test.dart`, `house_seeker_category_filters_test.dart`, `house_seeker_compare_page_test.dart`, `house_seeker_detail_test.dart`, `house_seeker_enquiries_test.dart`, `house_seeker_home_page_test.dart`, `house_seeker_journey_test.dart`, `house_seeker_l10n_regression_test.dart`, `house_seeker_map_notifier_test.dart`, `house_seeker_messaging_test.dart`, `house_seeker_patterns_test.dart`, `house_seeker_proposals_test.dart`, `house_seeker_saved_page_test.dart`, `house_seeker_saved_searches_page_test.dart`, `house_seeker_search_test.dart`, `house_seeker_visits_test.dart`, `inventory_discovery_test.dart`, `maps_config_test.dart`, and `price_label_logic_test.dart`. `house_seeker_test_utils.dart` and `house_seeker_saved_test_utils.dart` are test helpers, not test cases.

#### Active tenant

- **Routes/pages:** `/tenant/dashboard` (`TenantHomePage`), `/tenant/tenancies` (`TenanciesPage`), `/tenant/tenancies/:tenancyId` (`TenancyDetailPage`), `/tenant/tenancies/:tenancyId/documents` (`PropertyDocumentsPage`), `/tenant/tenancies/:tenancyId/participants` (`TenantParticipantsPage`), `/tenant/lifecycle-requests` (`LifecycleRequestsPage`), `/tenant/utilities` (`TenantUtilitiesPage`), `/tenant/maintenance` (`MaintenancePage`), `/tenant/maintenance/:requestId` (`TenantMaintenanceDetailPage`), `/tenant/garbage` (`GarbagePage`), `/tenant/movers` (`MovingPage`), `/tenant/laundries` (`LaundryPage`), and the tenant payment routes `/tenant/payments`, `/tenant/payments/invoices`, `/tenant/payments/invoices/:invoiceId`, `/tenant/payments/methods`, `/tenant/payments/receipts`, `/tenant/payments/statement`, `/tenant/payments/deposits`, `/tenant/payments/deposits/:depositId`, plus `/tenant/notifications`.
- **Forms/components:** `MaintenanceRequestFormPage`, `GarbageRequestFormPage`, `MovingRequestFormPage`, `LaundryRequestFormPage`, `LifecycleRequestFormPage`, `TenancyCard`; payment pages include `FinancialDashboardPage`, `PaymentsPage`, `InvoiceListPage`, `InvoiceDetailPage`, `PaymentMethodSelectionPage`, `ReceiptsPage`, `StatementPage`, `DepositsPage`, payment initiation/provider pages and deposit-management pages.
- **State/data/model:** tenancy `TenancyNotifier` and dashboard/detail/landlord tenancy providers; `TenantLifecycleRemoteDataSource` with lifecycle page state; maintenance repository/state; garbage, movers and laundries each have feature-specific repository/state/data source; `DocumentRemoteDataSource` and `propertyDocumentsProvider`/`tenancyDocumentsProvider`; payment repository/data source and payment/deposit providers; models include tenant/tenancy, lifecycle response maps, maintenance/garbage/moving/laundry request, property document, invoice/payment/receipt/statement/deposit data.
- **Tests present:** `maintenance_mobile_completion_test.dart`; `garbage_ops_test.dart`; `laundry_test.dart`; and moving tests (`moving_billing_test.dart`, `driver_portal_test.dart`, `moving_marketplace_test.dart`, `provider_fleet_test.dart`, `moving_r2_wizard_test.dart`, `driver_compliance_test.dart`, `moving_job_tracking_test.dart`, `moving_test.dart`). These cover broad service/provider features and do not establish that every active-tenant route or tenant-specific cancel path has a widget/API test. Payment tests are `deposit_management_pages_test.dart`, `payment_method_selection_test.dart`, `payment_models_test.dart`, and `payment_repository_test.dart`. No dedicated tenant dashboard/tenancy/lifecycle/document Mobile test file was found in the enumerated feature test directories.

#### Shared account, profile, messaging and notifications

- **Routes/pages:** onboarding/auth routes listed in §3.1; `/account` (`AccountOverviewPage`); profile, profile-management/editor, personal-information, login-methods, connected-accounts, MFA, sessions, devices, security activity, privacy/data, preferences, notification preferences, recovery, account status and organization-access pages; `/profile/location` (`LocationPickerPage`); `/notifications` (`NotificationsPage`); `/messages` (`MessagingInboxPage`) and `/messaging/conversations/:conversationId` (`ConversationPage`). Older `/mfa/manage` and `/notifications/preferences` redirect to current pages.
- **Data/state:** `AuthNotifier` uses shared `ApiClient` and secure token storage; account sections use that client directly; location picker calls profile endpoints; notification repository/data source/state provides list/read/unread/preferences; messaging repository/state/data source serves contextual messaging separate from House Seeker's property-context endpoints.
- **Tests present:** authentication (`auth_form_narrow_layout_test.dart`, `auth_state_test.dart`, `google_sign_in_policy_test.dart`, `live_backend_auth_test.dart`, live MFA/recovery/refresh/logout journeys, `role_routing_test.dart`); account (`account_overview_page_test.dart`); profile (`profile_layout_test.dart`, `profile_page_layout_test.dart`, `profile_photo_avatar_test.dart`); notifications (`notification_model_test.dart`, `notification_notifier_test.dart`, `notification_repository_test.dart`); messaging (`comms_test.dart`, `messaging_inbox_datasource_test.dart`). Live tests may require external test configuration and were not run here.

### 13.2 Mobile-to-backend endpoint and data mapping

Paths below are the literal paths called by Mobile, with `/api/v1` prefixes included. The backend route file is relative to the router mount shown. Owner checks are source observations, not proof from an executed test. “Tests” names checked-in coverage; none were run for this audit.

#### Authentication, account, profile and location

| Capability; Mobile page/data layer | Mobile HTTP calls | Backend handler/service, data and access | Relevant test evidence |
|---|---|---|---|
| Sign-in/registration/OTP/Google/MFA/recovery; auth pages + `AuthNotifier` / `ApiClient` | `POST /api/v1/auth/register/{email,phone,phone-otp,google}`; `POST /login/{email,phone,google}`; `POST /login/email/otp/{request,verify}` and `/login/phone/otp/{request,verify}`; `POST /mfa/{verify,challenge,challenge/request-code,enrollment/start,enrollment/verify,enrollment/request-code}`; `POST /forgot-password`, `/reset-password`, `/verify-email/{request,confirm}`, `/verify-phone/{request,confirm}`; `POST /refresh`, `/logout`; `GET /me`. | `auth.routes.ts` → auth controllers/services and session service; users (`001_create_users_table.sql`), sessions (`002_create_auth_sessions_table.sql`), plus MFA/auth migrations. Public auth calls are rate-limited/validated as configured; authenticated MFA/account actions require auth and completed/recent MFA where specified. Protected API middleware expects `Bearer` access token and verifies session/account/MFA. | Mobile `auth_state_test.dart`, Google policy, live auth/MFA/recovery/refresh/logout tests; backend `auth.mfa.test.ts`, `mfa-policy.test.ts` and related auth tests. Not executed. |
| Profile/account/contact/preferences/privacy; profile/account pages + direct shared `ApiClient` | `GET/PATCH /api/v1/auth/account/profile`; `GET /account/connected-accounts`; `GET/PATCH /account/preferences`; `GET/PATCH /account/privacy`; `POST /account/email/change-{request,confirm}`, `/account/phone/change-{request,confirm}`, `/account/password/change`, `/account/data-export`, `/account/pause`; `DELETE /account`; `GET /account/status/{suspension,lock}` | `auth/account.routes.ts` → account controller/service/repository; users and account preference/contact-change records (migrations 001 and 062). Endpoints explicitly require auth; password/pause/delete require fresh MFA; request schemas/rate limits apply where declared. | Mobile `account_overview_page_test.dart`; backend `account.service.test.ts` and auth/account tests. No full profile/account flow test run. |
| Sessions/devices/security events/MFA management; account security pages + `AuthNotifier` | `GET /api/v1/auth/sessions`, `/sessions/current`, `/devices`, `/mfa/status`, `/mfa/methods`, `/security-events`; `POST /devices/register`, `/logout-all`, `/mfa/methods/{add,request-code,verify,disable,set-primary}`, `/mfa/recovery-codes/regenerate`; `DELETE /sessions/:id`, `/devices/:id` | `auth/session.routes.ts`, `auth.routes.ts` → session/MFA/security handlers; `auth_sessions` (002), `devices` (026), user/MFA schema. Session/device routes require auth; token revocation is user-scoped; MFA writes require auth and validation. | Mobile live auth journeys, account screens; backend MFA policy/auth tests. No session/device UI integration run. |
| Saved profile locations and place lookup; profile/location picker + direct `ApiClient` | `GET/POST/DELETE /api/v1/profile/locations[/:locationId]`; `GET /places/autocomplete`, `GET /places/:placeId` | `profile.routes.ts` → `profile.controller.ts`, `profile.repository.ts`, `google-places.service.ts`; saved locations table migration 058; authenticated profile router, places rate-limited, location record operations use caller identity. Place lookup depends on configured external Places service. | Backend profile schema/repository and Google Places service tests; Mobile profile/location has no dedicated location picker test found. External runtime not verified. |
| House Seeker preferences and location context; preferences/home pages + House Seeker datasource | `GET/PUT /api/v1/house-seeker/preferences`; home additionally `GET /api/v1/profile/locations` | `house-seeker.routes.ts` → House Seeker controller/repository; `house_seeker_preferences` migration 083 and saved location migration 058; router-wide auth and user-keyed preference queries. | House Seeker preferences are within `house-seeker.test.ts`; home/widget and profile tests listed §13.1. Not run. |

#### Property discovery and House Seeker activities

| Capability; Mobile page/data layer | Mobile HTTP calls | Backend handler/service, data and access | Relevant test evidence |
|---|---|---|---|
| Listing feed/search/filter, featured/recent, facets, map, detail and related listings; home/search/map/detail + `HouseSeekerRepositoryImpl` / `HouseSeekerRemoteDataSource` | `GET /api/v1/house-seeker/listings`, `/listings/featured`, `/listings/map`, `/listings/filters`, `/listings/:listingId`, `/listings/:listingId/related`; query filters and bounds are sent on search/map. **Neighborhood is absent from Mobile search request signature/serialization.** Featured and recent each call the same `/listings/featured`. | `house-seeker.routes.ts` → `house-seeker.controller.ts` → `house-seeker.repository.ts`; listing/property/unit tables and listing migrations. Router-wide auth; Zod query schemas bound numeric ranges, pages and bounds; only published results are exposed. Featured handler returns both `featured` and `recent` arrays in one response. | Mobile search/detail/home/map/inventory/filter tests; server `house-seeker.test.ts`, search/filter/inventory/publication tests. Not run. |
| Saved listings; home/search/detail/saved + House Seeker datasource/repository | `POST/GET /api/v1/house-seeker/saved-listings`; `DELETE /saved-listings/:listingId` | House Seeker controller/repository; `saved_listings`, unique `(user_id, listing_id)` in migration 083; per-user lookup/mutation and auth. | Mobile saved page tests; server House Seeker saved-home tests. Not run. |
| Saved searches and alerts; search/saved-searches + datasource/repository/state | `GET/POST /api/v1/house-seeker/saved-searches`; `PATCH/DELETE /saved-searches/:searchId`; `GET /saved-searches/:searchId/run` | House Seeker controller/repository plus `search-alert.service.ts`; `saved_searches` migration 083; user-scoped routes, strict Zod criteria and alert frequency validation. Criteria accepted by search API exceed the current saved-search schema. Alert jobs/outbox delivery require scheduler/notification runtime validation. | Mobile saved-search page and search tests; server `house-seeker.test.ts`; notification tests cover notification ownership. Not run. |
| Comparison; comparison page and comparison state/repository | `GET/POST/DELETE /api/v1/house-seeker/comparison`; `DELETE /comparison/:listingId` | House Seeker controller/repository; comparison lists/items migration 086; user-owned list and max four. | Mobile comparison page test and server test “enforces a maximum of 4 properties”. Not run. |
| Enquiries and listing reports; repeated listing enquiry sheets, enquiries page and detail report sheet + House Seeker datasource/repository | `POST/GET /api/v1/house-seeker/enquiries`; `GET /enquiries/:enquiryId`; `POST /enquiries/:enquiryId/withdraw`; `POST /listing-reports` | House Seeker controller/repository; `property_enquiries`, status history/assignments/notes migration 075; listing reports migration 083. Router auth, submission rate limits and requester ownership checks; landlords separately use `/api/v1/landlord/enquiries`. | Mobile enquiry tests; server House Seeker enquiry and ownership tests. Not run. |
| Conversations/messages (property context); House Seeker inbox/detail + House Seeker datasource/repository | `POST/GET /api/v1/house-seeker/conversations`; `GET /conversations/:id/messages`; `POST /messages`; `POST /conversations/:id/read` | House Seeker router/controller delegates to messaging service; `conversations`, participants, messages/read state migration 076 and later communication migrations. Router auth plus centralized participant/context authorization. | Mobile House Seeker messaging tests; server `messaging.test.ts` covers unauthorized counterpart and private enquiry-note leakage. Not run. |
| Shared app messaging (service contexts); `/messages`, `/messaging/conversations/:id` + `MessagingRemoteDataSource` and messaging state | `GET /api/v1/messaging/conversations`, `/conversations/unread-count`, `/conversations/:id/messages`; `POST /conversations`, `/conversations/:id/messages`, `/conversations/:id/read` | `messaging.routes.ts` → messaging controller/service/repository; same conversation/message tables; auth and context/participant validation. | Mobile `comms_test.dart`, inbox datasource test; backend `messaging.test.ts`. Not run. |
| Site visits; listing detail and visits page + House Seeker datasource/repository | `POST/GET /api/v1/house-seeker/site-visits`; `GET /site-visits/:id`; `GET /listings/:listingId/availability`; `POST /site-visits/:id/{cancel,reschedule}` | House Seeker controller and site-visit service/repository; `site_visits`/history migration 047 plus availability/link/reminder migrations 087–089; requester ownership, availability/conflict and lifecycle validation; generic resource routes are manager-only. | Mobile visits/detail tests; server House Seeker/site-visit tests. Not run. |
| Direct rental applications and proposals; application/proposal/detail/journey pages + House Seeker datasource/repository | `POST/GET /api/v1/house-seeker/applications`; `GET /applications/:id`; `POST /applications/:id/withdraw`; `GET /proposals`; `POST /proposals/:id/respond`; `GET /journey` | House Seeker controller/repository and proposal service; `rental_applications`/history migration 048, lifecycle/documents migrations 093–095, proposals migration 077 and links 097. User ownership checks prospective renter. Separate richer API is mounted at `/api/v1/rental-applications`; Mobile House Seeker datasource does not call it. | Mobile application/proposal/journey tests; server House Seeker/application/proposal tests. Not run. |

#### Notifications, active tenancy, payments and operational requests

| Capability; Mobile page/data layer | Mobile HTTP calls | Backend handler/service, data and access | Relevant test evidence |
|---|---|---|---|
| Notifications and preferences; `/notifications`, account notification preferences + notification data source/repository/state | `GET /api/v1/auth/notifications`, `/unread-count`, `/notifications/:id`, `/notifications/preferences`; `POST /mark-read`, `/mark-all-read`; `PATCH /preferences`; `DELETE /notifications/:id` | Auth router mounts notification router; `notification.routes.ts` applies `requireAuth`, then notification controller/service/repository. Tables `notifications`, preferences, delivery attempts/outbox migrations 050–053. Controller operations are scoped to authenticated user. | Mobile notification model/notifier/repository tests; server `notification.test.ts` tests cross-user read/get/delete IDOR and metadata exposure. Not run. |
| Tenant dashboard/tenancies; dashboard/list/detail + `TenancyRemoteDataSource` / `TenancyRepositoryImpl` | `GET /api/v1/tenant/dashboard`, `/tenant/tenancies`, `/tenant/tenancies/:tenancyId` | `tenant.routes.ts` → `tenant.controller.ts` / `tenant.repository.ts`; `tenancies` migration 044, `tenants` 070, tenancy history; router-wide auth, tenant derived by `user_id`, detail uses `canAccessTenancy`. | Server `tenant.test.ts`, `auth/tenancy.test.ts`; no dedicated Mobile tenancy test found. Not run. |
| Invoices, payment history and dashboard; invoice/payment pages + `PaymentRemoteDataSource` / payment repository | `GET /api/v1/tenant/invoices`, `/tenant/invoices/:invoiceId`, `/tenant/payments`, `/tenant/dashboard` | `tenant.routes.ts` → tenant controller/repository; payment controller and tenant resolver also enforce authenticated tenant/active-tenancy; invoice/payment/allocations/tenant-deposit schema in migration 078 and ledger migrations. | `server/src/modules/rms/billing/billing.test.ts` has tenant invoice scoping cases; payment tests. Latest Backend CI failed in that billing test file on a TypeScript type error before tests could be considered passing. |
| Payment provider selection/payment initiation/status; `/tenant/payments/methods`, invoice payment flows + payment datasource/repository | `GET /api/v1/payments/providers`; `POST /payments/initiate`, `/payments/deposits/:depositId/payments`; `GET /payments/status/:providerTransactionId` | `payments.routes.ts` → `payment.controller.ts`, `payment.service.ts`, M-Pesa/Pesapal providers; migrations 078, 103 and related financial reconciliation; auth, tenant/active-tenancy resolution, invoice/deposit ownership, rate limit and idempotency validation. `PaymentMethodSelectionPage` chooses configured providers; it is not saved-card/payment-instrument management. | Mobile `payment_method_selection_test.dart`, `payment_repository_test.dart`; server payment tests. Not run. |
| Receipts and statements; receipts/statement pages + payment datasource/repository | `GET /api/v1/payments/receipts`, `/receipts/:receiptId`, `/receipts/:receiptId/download`, `/statement` | `payments.routes.ts` → payment controller/service; receipts and callback audit migration 102, financial ledger migrations; auth plus tenant ownership on receipts and tenant/ledger-scoped statement. Signed downloads check receipt ownership before URL issuance. | Mobile payment repository/model tests; backend `payment.test.ts`, `payment-extended.test.ts`, and `caretaker-authorization.test.ts` (tenant allowed, caretaker denied statement). Not run. |
| Deposits; deposits/list/detail and tenant settlement UI + payment datasource, plus lifecycle datasource for settlement summary | `GET /api/v1/payments/deposits`, `/payments/deposits/:depositId`, `/payments/deposits/:id/eligibility`; `GET /api/v1/tenant/deposit-settlement`; deposit initiation/evidence/respond endpoints exist in payment datasource for richer management views. | `payments.routes.ts` and `tenant.routes.ts` → payment/deposit controllers/services; tenant deposits/payment transactions migration 078, deposit payment core/management migrations 171–172. `listTenantDeposits` scopes to authenticated tenant; manager mutations check property permissions, tenant membership or settlement permission and record actor. | Mobile deposit management/payment tests; backend payment and tenant lifecycle tests, caretaker authorization tests. Not run. |
| Persistent payment-method management | **No Mobile datasource/API operation found** for listing, creating, updating or deleting a user's stored payment instrument. The `/tenant/payments/methods` page selects a configured provider from `/payments/providers` and routes to payment flows. | Backend providers/payment initiation exist, but no tenant-owned saved-instrument CRUD route or verified data table was identified in the routes/migrations inspected. | `payment_method_selection_test.dart` covers provider selection only; no saved-instrument tests found. Classified **Missing** for persistent instrument management, not for provider selection. |
| Maintenance; tenant list/form/detail + maintenance datasource/repository/state and lifecycle datasource | `GET/POST /api/v1/tenant/maintenance-requests`; `GET/DELETE /maintenance-requests/:requestId`; `POST /maintenance-requests/:requestId/comments`, `/maintenance-requests/:requestId/resolution-feedback`. | `tenant.routes.ts` → tenant controller/repository and lifecycle repository; `maintenance_requests` migration 079 and tenant lifecycle/history migration 149; auth, active tenancy/unit ownership and request ownership checks. | Mobile `maintenance_mobile_completion_test.dart`; server `tenant.test.ts`, `tenant-lifecycle.test.ts`. Not run. |
| Tenant documents and upload | `PropertyDocumentsPage` uses `DocumentRemoteDataSource`: `GET/POST /api/v1/auth/documents`, `GET /documents/:id/signed-url`, `DELETE /documents/:id`; `TenantLifecycleRemoteDataSource` uploads multipart via `POST /api/v1/tenant/documents` and requests signed URLs via `POST /tenant/documents/signed-url`. | Auth resource routes → property-document handlers and `requireDocumentAccess`; tenant routes → tenant controller, private-document storage and signed-URL service. Tables `property_documents`/access log migration 046, lease-document/access-event migration 080, tenant lifecycle/document migrations 149 and subsequent schema additions. Ownership/participant/document-visibility checks and upload category/content validation are present. | Backend `auth/document-authorization.test.ts`, private storage tests and `tenant-lifecycle.test.ts` test ownership, outsider denial, revocation/category boundaries and signed URLs. Mobile test coverage for tenant upload/list was not found. Not run. |
| Lifecycle, participants and utilities; lifecycle form/list, participant and utility pages + lifecycle datasource/state | `GET/POST /api/v1/tenant/lifecycle-requests`; `GET /lifecycle-requests/:id`; `POST /:id/withdraw`; `GET /tenancies/:id/participants`; `GET /utilities`; `GET /deposit-settlement` | `tenant.routes.ts` → tenant controller and `tenant-lifecycle.repository.ts`; migration 149 for lifecycle/history; utility configuration/provider/tariff/meter migrations 143–144 and linked tenancy utility records. Auth, active tenancy / participant access and row scoping. | Server `tenant-lifecycle.test.ts` covers lifecycle transitions/history, revoked participant, utility scoping and tenant statement reconciliation; no dedicated Mobile test found. Not run. |
| Garbage, moving and laundry tenant requests; three tenant service pages/forms + feature-specific tenant datasource/repository/state | `GET/POST/DELETE /api/v1/tenant/garbage-requests`, `/moving-requests`, `/laundry-requests` (DELETE is server-only from Mobile perspective; see below). | `tenant.routes.ts` → tenant controller/repository, unit/tenant scoped; migrations 072/100/101 for request records and histories, with operational expansions 114–117. | Server tenant tests cover wrong-unit/provider and tenant ownership; Mobile tests cover broader garbage/moving/laundry operations but not proven tenant-route cancellation. Not run. |

**Tenant request cancellation gap:** the backend declares `DELETE` cancellation handlers for maintenance, garbage, moving and laundry requests and checks request ownership. The tenant `MaintenanceRemoteDataSource`, `GarbageRemoteDataSource`, `MovingRemoteDataSource` under `features/movers`, and `LaundryRemoteDataSource` expose read/create methods only; the inspected tenant list pages have no cancel action. Other feature datasources expose cancellation for operational jobs/orders on different `/api/v1/{moving,garbage,laundry}` routes, which is not the same tenant request API. Classify tenant-side request cancellation as **Missing** in Mobile while the corresponding backend operation exists.

### 13.3 Classification reconciliation

The audited source has no feature that qualifies as **Complete and verified** because this audit did not execute tests or verify end-to-end runtime behavior. The exact classifications below supersede any overly broad interpretation of the prior matrix:

| Capability | Classification | Evidence and dependency |
|---|---|---|
| Protected Mobile requests across the portal | **Partially implemented** | Secure token retrieval/refresh exists, but interceptor sends a placeholder on initial/retry; authenticated backend routes require a valid Bearer token. |
| House Seeker search filters and saved-search criteria | **Partially implemented** | Search and persistence screens/backends exist, but neighborhood is omitted from search request and strict saved-search criteria reject mobile facets. |
| Filter reset | **Partially implemented** | Reset UI exists; null values passed through `copyWith` retain old criteria. |
| Featured and recent feeds | **Implemented but insufficiently tested** | Server returns both collections at one endpoint; Mobile parses separate fields but performs duplicate endpoint calls. |
| Direct House Seeker application lifecycle | **Partially implemented** | Submit/list/withdraw API exists and is used. It is not shown integrated with the separate draft/document lifecycle. |
| Persisted tenant payment instruments | **Missing** | UI selects configured payment providers; no Mobile CRUD operation or matching saved-instrument API/table was found. |
| Tenant-side cancel actions for maintenance/garbage/moving/laundry requests | **Missing** | Backend DELETE routes/handlers exist; the tenant datasources/pages inspected expose no cancel action. Operational job cancellation routes are different functionality. |
| Auth, profile, notifications, discovery activities and active-tenant operations with connected routes/data sources | **Implemented but insufficiently tested** | Source wiring and test files exist; no local tests were run, and Mobile CI for this HEAD fails analyzer. |
| Google Places/geolocation, external auth and OS push delivery | **Blocked by backend or external dependency** | API/code paths exist, but provider credentials, runtime location permissions and actual third-party/push behavior were not exercised. |
| A confirmed House Seeker/tenant UI-only prototype | **UI-only prototype: none confirmed** | The reviewed portal flows have data-source/API paths; this is a source inventory judgment, not emulator verification. No assertion is made for unreviewed shared screens. |

### 13.4 Security and test evidence by boundary

| Boundary | Source-level control | Existing tests (not run) | Runtime verification |
|---|---|---|---|
| Auth/session/MFA | Bearer parsing in `auth.middleware.ts`; session expiry/revocation/account/MFA checks in session service; account destructive/password operations require fresh MFA | auth MFA policy/challenge/session suites; Mobile auth state and live journey suites | None in this audit; Mobile currently transmits a placeholder token |
| House Seeker records | Router-wide `requireAuth`; per-user repository filters for saved items/searches, enquiries, visits, applications, proposals and comparisons; messaging context checks | `house-seeker.test.ts`, `messaging.test.ts`, Mobile feature tests | No local test/API call; source only |
| Notifications | Auth router applies `requireAuth`; notification service scopes records and mark/delete actions to current user | `auth/notification.test.ts` has another-user read/get/delete and metadata checks; Mobile repository/notifier tests | No local test/API call |
| Tenant maintenance/lifecycle/service requests | Tenant router auth; tenant derived from authenticated user; unit/tenancy access and own-request checks; validation at route boundary | `tenant.test.ts`, `tenant-lifecycle.test.ts`; mobile maintenance completion test only | No local test/API call |
| Documents | `requireDocumentAccess`, tenant access checks, signed-URL authorization, visibility/category/content validation and private storage | `auth/document-authorization.test.ts`, tenant lifecycle/private storage tests | No upload or signed-URL request performed |
| Payments, receipts, statements, deposits | Payment controllers resolve the authenticated tenant; invoice/deposit/receipt owner comparisons; deposit manager property permission; tenant-only records and explicit finance permission paths | `payment.test.ts`, `payment-extended.test.ts`, `caretaker-authorization.test.ts`, billing tests and tenant lifecycle statements | No local tests/API calls; CI typecheck failure in billing test code |

All entries in the “Existing tests” column are inventory evidence, not pass claims. The current backend route coverage includes public payment provider callbacks that are intentionally unauthenticated; tenant payment read/write routes described above require authentication. Do not infer that every controller or deployment configuration was security-tested.

### 13.5 Reconciled priorities

The previously identified six findings remain accurate at source level:

1. **P0 unchanged:** incorrect Authorization header blocks the authenticated transport foundation. It impacts portal calls broadly but is not evidence of an authorization bypass.
2. **P1 unchanged:** neighborhood omitted from Mobile search requests.
3. **P1 unchanged:** mobile saved-search criteria can be rejected by strict backend schema.
4. **P1 unchanged:** filter Reset does not clear provider state through the UI apply path.
5. **P2 efficiency/reliability:** duplicate featured/recent calls are unnecessary because the server returns both collections together; no separate recent endpoint is currently used.
6. **P1 workflow gap:** direct application flow does not use the richer lifecycle/document endpoints; reconcile before relying on draft/document workflow.
7. **Additional P1/P2 findings:** persistent saved payment-method CRUD is not present in the inspected portal contract (**Missing**); active-tenant cancellation UI/data-source calls are absent although backend DELETE operations exist (**Missing**). These are not blockers to fixing the authentication interceptor, but should be recorded for later implementation planning.

### 13.6 Continuation validation and readiness decision

- Fresh Phase 6B.1A preflight: root `/home/jamal/Desktop/collab/get-keja-repo`, branch `main`, HEAD `ae828a56698f8d5bd168220d3e9de0a650d036b8`.
- At this continuation's preflight, the report was already one untracked file among 1,231 status lines; there were six staged account renames, 297 unstaged tracked entries and 932 untracked paths. Those are the baseline for this continuation, not a clean-tree claim.
- No application source, tests, migrations or configuration were edited. Only this existing audit report was updated. No tests, builds, emulator/browser checks or migrations were run.
- `git diff --check`, `git diff --cached --check` and `git diff --no-index --check /dev/null docs/architecture/phase-6b-1-tenant-portal-audit.md` passed; the preflight and final status, staged, unstaged and untracked snapshots are identical.
- **Readiness decision: Yes.** With the endpoint/component/test mapping and limitations recorded, Phase 6B.1 is sufficiently comprehensive to begin the narrowly scoped Phase 6B.2 authenticated Mobile transport fix. This decision does not mean the portal is verified or production-ready; Phase 6B.2 must correct the bearer header and add passing focused initial/retry/no-token tests before downstream journey testing.
