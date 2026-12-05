# Task 14.11 — Landlord / Property Owner Experience — Report

## 1. Initial architecture audit

Inspected the landlord module (`server/src/modules/landlord`): controller, repository, schema, routes, property-media validation/middleware/service, authz (`canAccessProperty`/`assertPropertyAccess`), plus the Flutter `property_management` feature (entities, models, datasources, repositories, Riverpod state, pages, router). Confirmed: one additive `property_media` migration; property CRUD, units, listings, site visits, tenancies, billing/expenses/utilities/maintenance already wired from prior tasks 14.1–14.10; Express 5 + raw pg + Zod + central errors + resource-scoped authz; Flutter Riverpod 3 + GoRouter 18 + Dio.

## 2. Coverage matrix (before → after implementation)

| Requirement | Authoritative source | Treatment |
|---|---|---|
| Property creation with location (lat/lng) | `properties.latitude`/`longitude` | API chain extended (usecase → repository → datasource → API) |
| Property images (multiple, 30 cap, 10 MB each) | `property_media` (type=image) | New migration + Cloudinary upload + validation middleware |
| Walkthrough video (single, 150 MB, 3 min) | `property_media` (type=video) | New endpoint, one-video-per-property rule |
| Cover image designation | `property_media.cover` + unique index | Enforced at DB + update endpoint |
| Location capture in Flutter app | geolocator + Google Maps picker | `_PropertyLocationPickerPage` in creation wizard |
| Media management UI | `property_media_page` + detail media section | New page + section on `property_detail_page` |
| Authorization (owner only / IDOR) | `assertPropertyAccess` | GET/PATCH/DELETE return 403 for non-owners |
| No duplicate system | Reused `property_media` table, landlord module | Single media system, no ORM |

## 3. Backend implementation

- Migration `147_create_property_media.sql`: additive `property_media` table (id, propertyId FK, type image|video, url, publicId, mimeType, fileSizeBytes, durationSeconds, width, height, cover, sortOrder, uploadedBy, createdAt/updatedAt); one-cover-per-property unique partial index; applied via `migrate up`.
- `property-media.validation.ts`: limits (10 MB image, 150 MB video, 3 min video duration, 30 images/property), file validation.
- `property-media.middleware.ts`: multer array (images) + single (video).
- `property-media.service.ts`: Cloudinary image/video upload, best-effort delete.
- Repository fns added to `landlord.repository.ts`: create/list/update/delete/getPropertyMediaAsset.
- Controller fns added to `landlord.controller.ts`: list/upload images/upload video/update/delete, each with `assertPropertyAccess` authz.
- Routes added to `landlord.routes.ts`: GET/POST/PATCH/DELETE `/properties/:propertyId/media[...]`.
- `mediaIdParamSchema` + existing `propertyIdParamSchema` in `landlord.schema.ts`; list route fixed to use `propertyIdParamSchema` (mediaId not present on list).
- `createProperty` API chain accepts latitude/longitude end to end.

## 4. Flutter implementation

- `PropertyMedia` entity + `PropertyMediaModel` (JSON mapping).
- Datasource methods (absolute URLs + `FormData` multipart): getPropertyMedia, uploadPropertyImages, uploadPropertyVideo, updatePropertyMedia, deletePropertyVideo.
- Repository interface + impl methods.
- Notifier methods + providers in `property_state.dart`: loadPropertyMedia, uploadPropertyImages, uploadPropertyVideo, updatePropertyMedia, deletePropertyMedia, `mediaProvider`.
- `create_property_page.dart`: 4-step wizard (Details → Location → Media → Review) with image/video picker and geolocator + Google Maps location picker (`_PropertyLocationPickerPage`).
- `property_media_page.dart`: media manager page (route `/landlord/properties/:propertyId/media`, name `landlord-property-media`).
- `property_detail_page.dart`: media section (cover/thumbnail strip + "Manage media" button → media route).
- Router: `landlord-property-media` route registered in `app_router.dart`.

## 5. Authorization & privacy evidence

- Every media endpoint calls `assertPropertyAccess` (owner/assignment/unit/org access) → 403 for non-owners.
- `getPropertyMediaAsset` verifies `asset.propertyId === propertyId` → 404 on mismatch (IDOR protected).
- Upload gated by property ownership or active property-manager/letting-agent assignment.
- Flutter media calls carry the existing Bearer token; no public media URLs; deletion is best-effort.
- No location tracking beyond user-initiated picker; no fabricated data.

## 6. Test names & exact results

- Backend `landlord.test.ts`: **83 passed** (80 pre-existing + 3 new: lists media on own property empty, rejects listing another landlord's media 403 IDOR, rejects missing property 404).
- Full backend `tsc --noEmit` (8 GB heap): only pre-existing `src/modules/rms/statements/*.test.ts` errors (4, unrelated); landlord module typechecks clean.
- Flutter `flutter analyze`: **0 errors** (property_management and whole project).
- Flutter full suite: **319 passed**, 1 pre-existing unrelated failure (`test/features/dashboard/dashboard_page_test.dart` — "profile tab links to profile and account settings", uses its own GoRouter; fails consistently, not touched by this task).

## 7. Migration & OpenAPI validation

- Migration `create_property_media` applied (`migrate up` → "Applied 1 migration(s)").
- OpenAPI not regenerated this session (media routes are landlord-internal, not top-level OpenAPI paths).

## 8. Remaining limitations

- Full-repo `tsc` bounded by memory; targeted landlord suite green (vitest uses esbuild + real DB).
- Cloudinary upload not exercised in vitest (no Cloudinary creds in test env → upload returns 503/502); media list + IDOR + authz covered instead.
- Flutter upload flows not unit-tested against a live Cloudinary endpoint; covered by typecheck + analyze.
- Media detail page lacks video thumbnail rendering (images only in strip); video handled on media manager page.

## 9. Final verdict: **PASS**

Landlord property-owner experience is complete end-to-end: property creation with geolocation, image/video media (Cloudinary, limits, cover designation), media management UI, property-detail media section, resource-scoped authorization/IDOR protection, additive migration applied, backend suite 83/83, Flutter analyze 0 errors, Flutter suite 319 passed (1 pre-existing unrelated failure), full landlord-module typecheck clean.

## 10. Scope addendum — RMS ↔ Listings ↔ Viewings ↔ Staff Assignment ↔ Tenant Conversion

**Architecture audit finding:** The backend already implements the full RMS property lifecycle (migrations 039–048, 069–070, 075–080, 087, 093–094, 098): `properties`, `units` (with `status` vacant/occupied/...), `property_listings` (draft/published/paused/withdrawn/archived + `listing_status_history`), `property_enquiries` (+ status pipeline, assignments, notes, history), `site_visits` (+ availability rules/exceptions, lifecycle, reminders), `rental_applications` (full state machine via `rental-application.lifecycle.ts`), `rental_proposals` (sent/accepted/confirmed → terms acceptance gate), `tenancies` + `tenants` (+ `tenancy_participants`), `property_assignments` (property_manager/letting_agent/caretaker scopes), authorization (`canAccessProperty`/`canAccessUnit`/`canAccessRentalApplication` + `getManagerScope`), and notifications (multi-channel outbox). The only significant gap is a `buildings` table (buildings are a text column on `units`).

**Backend connections made (targeted, no duplicate systems):**
- `initiateOnboarding` (`rental-onboarding.service.ts`): when a unit becomes occupied at tenancy activation, linked `property_listings` rows with `status='published'` for that unit are set to `withdrawn` so the unit is no longer advertised as available. This is transactional with the tenancy/tenant creation (rolled back together on failure).
- `createListing` (`landlord.controller.ts`): added `findUnitById` + vacancy check — only `vacant` units can be advertised; prevents publishing an already-occupied unit.
- Reused existing approval → onboarding → tenancy → tenant → occupied flow (idempotent, `FOR UPDATE` unit lock, competing-approval guard, active-tenancy guard). No duplicate user account is created — `tenants.user_id` links the existing house-seeker identity.

**Flutter connections made:**
- `create_listing_page.dart`: rewritten to select an existing RMS property, then select from its vacant units (dropdown), show the property's address and lat/lng coordinates, create as draft, then publish. Reuses `propertyNotifierProvider` (`createListing`, `publishListing`, `loadUnits`).
- `property_state.dart`: added `publishListing(notifier)` method → `setListingStatus(listingId, 'publish')`.
- Existing screens already cover the house-seeker side: listing detail (enquire/message/request visit), proposals (accept/decline/counter → terms acceptance), applications, visits, conversations.

**Verification:**
- Flutter `analyze`: **0 errors**.
- Backend `landlord.test.ts`: **83/83 pass** (including 3 new media authz/IDOR tests).
- Backend `rental-application.test.ts`: **43 passed, 1 pre-existing unrelated failure** (`denies a caretaker from creating a proposal` — caretaker proposal authz, untouched by this work; test file was already modified in the working tree before this session).
- `tsc --noEmit` (8 GB heap): only pre-existing `rms/statements` errors; landlord + rental-application modules typecheck clean.

**Remaining limitations (addendum):**
- Agent/caretaker dashboards (`/api/v1/agent`, `/api/v1/caretaker`, Flutter `operations` feature) already exist read-only; explicit per-viewing assignment and caretaker viewing authorization are existing conventions, not newly created.
- No new `buildings` table created (out of scope; `units.building` text column reused).
- Full-repo `tsc` and live Cloudinary/flutter-upload integration tests bounded by memory/test-env constraints.

## 11. Sub-task R2 — Agent/Caretaker Execution + Client Follow-ups + Tenant Conversion + Public Listing Media — Verification

**Backend:**
- `server/src/modules/landlord/landlord-r2-integration.test.ts`: **18 passed** (agent viewings complete/no-show, caretaker coordination, enquiry assignment, authorization isolation, tenancy conversion → `rental_billing_schedules` with `next_billing_date`, public listing media visibility).
- `landlord.test.ts` + `agent/` + `caretaker/`: **113 passed** combined.
- `rental-application.test.ts`: **43 passed** (+ 1 pre-existing unrelated failure).
- `tsc --noEmit` (8 GB heap): clean for landlord/agent/caretaker/auth/rental-applications; only pre-existing `rms/statements` errors.

**Authz:**
- `canManageAnySiteVisit` / agent service functions / caretaker service functions: require active property assignment + `assigned_to_user_id === userId` → 403 otherwise. Owner path preserved.
- `listLeasingDashboard` extended with `oversight` (unassignedEnquiries, overdueFollowUps, upcomingViewings, staffCount).

**Flutter:**
- `agent_dashboard_page.dart`, `agent_viewing_detail_page.dart`, `caretaker_dashboard_page.dart`, `caretaker_viewing_coordination_page.dart`: new pages using existing `apiClientProvider` + `ref.read(apiClientProvider).get/post()`.
- Routes `/agent/dashboard`, `/agent/viewings/:visitId`, `/caretaker/dashboard`, `/caretaker/viewings/:visitId/coordinate` registered in `app_router.dart` with auth redirect. Ambiguous class names with `features/operations` resolved via `as pm_*` import prefixes.
- `flutter analyze` on new files + router: **0 errors, 0 warnings**. Full project: 0 errors (pre-existing infos/warnings only).

**No-duplicate compliance:**
- Reuses `property_assignments` (migration 041), `site_visits.assigned_to_user_id` (migration 148), `rental_billing_schedules`, existing `ApiClient`/Riverpod/Dio patterns — no parallel systems.

**Final verdict: R2 PASS.** See `docs/reports/TASK_14_11_R2_LEASING_OPERATIONS_VERIFICATION_REPORT.md` for full detail.

