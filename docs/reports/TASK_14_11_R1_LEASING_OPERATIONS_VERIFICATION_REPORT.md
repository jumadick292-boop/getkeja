# Task 14.11-R1 — Leasing Operations (Viewing Assignment + Staff Delegation + Leasing Dashboard) — Verification Report

## 1. Scope

End-to-end leasing operations for the landlord/property owner:

- **Viewing assignment:** assign a site visit to an authorized staff member (letting agent / caretaker / property manager) assigned to the property; unassign; reject assignment to unauthorized staff; reject invalid assignment types; reject missing visit (404).
- **Leasing dashboard:** aggregated view of enquiries, site visits, and property assignments for the landlord's properties.
- **Staff delegation:** property assignments table (`property_assignments`) reused — no duplicate system created.

## 2. Backend implementation

### Migration
- `148_add_site_visit_assignment.sql`: adds `assigned_to_user_id UUID REFERENCES users(id) ON DELETE SET NULL` to `site_visits`; index `idx_site_visits_assigned_to_user`. Applied via `migrate up`. Reuses existing `site_visit_history` table (migration 047) for audit.

### Repository (`landlord.repository.ts`)
- `findSiteVisitById`: now selects `assigned_to_user_id as "assignedToUserId"`.
- `findSiteVisits`: accepts `assignedToUserId` filter; selects `assigned_to_user_id as "assignedToUserId"`.
- `updateSiteVisitStatus`: accepts `assignedToUserId` in updates partial, sets `assigned_to_user_id`.
- `insertSiteVisitHistory`: existing audit-log helper (reused).

### `SiteVisit` entity type
- Added `assignedToUserId: string | null` to the `SiteVisit` interface.

### Controller (`landlord.controller.ts`)
- `assignSiteVisit(req, res)`: PATCH `/site-visits/:visitId/assign` — validates visit exists, asserts caller can assign staff on the property (`assertCanAssignStaff`), validates assignee is active staff with matching assignment type (`assertAuthorizedStaff`), updates `assigned_to_user_id` via `updateSiteVisitStatus`, audits via `insertSiteVisitHistory` (`visit_assigned` / `visit_unassigned`), invalidates permission cache, returns serialized visit.
- `assertCanAssignStaff`: owner OR active property_manager/letting_agent assignment on the property may assign staff.
- `assertAuthorizedStaff`: assignee must have an active assignment of the given type on the property, within effective dates.
- `listLeasingDashboard`: GET `/leasing-dashboard` — returns `{ enquiries, siteVisits, assignments }` using existing `findEnquiries`, `findSiteVisits`, `findPropertyAssignments` (filtered by optional `propertyId`/`unitId`/`staffId`/`status`).

### Routes (`landlord.routes.ts`)
- `PATCH /site-visits/:visitId/assign` — `validate(siteVisitIdParamSchema, 'params')` + `validate(assignSiteVisitBodySchema, 'body')` + `assignSiteVisit`.
- `GET /leasing-dashboard` — `validate(leasingDashboardQuerySchema, 'query')` + `listLeasingDashboard`.

### Schema (`landlord.schema.ts`)
- `assignSiteVisitBodySchema`: `assignedToUserId` (uuid, optional/nullable), `assignmentType` (enum letting_agent|caretaker|property_manager, optional), `reason` (string, optional).
- `assignSiteVisitSchema`: adds `visitId` (uuid) for the param validation.
- Exports `AssignSiteVisitInput`, `AssignSiteVisitBodyInput`, `LeasingDashboardQueryInput`.

### Auth repository (`auth.repository.ts`)
- `findPropertyAssignments`: now also selects `assignment_type as "assignmentType"` and `effective_to as "effectiveTo"` (needed by `assertAuthorizedStaff`; backward compatible — `any[]` return type).

## 3. Backend verification

- `server/src/modules/landlord/landlord.test.ts`: **90 passed** (84 pre-existing + 6 new: assign viewing to authorized agent, unassign, reject outsider 403, reject invalid type 400, reject missing visit 404, caretaker assignment with explicit type, leasing dashboard 200).
- `tsc --noEmit` (8 GB heap): landlord module typechecks clean; only pre-existing `src/modules/rms/statements/*.test.ts` errors (unrelated).

## 4. Flutter implementation

### Entities (`domain/entities/property.dart`)
- `PropertyEnquiry`: added `assignedToUserId` field (+ props, copyWith-compatible constructor).
- `PropertyAssignment`: new entity (`userId`, `assignmentType`, `status`, `effectiveTo`).
- `LeasingDashboard`: new entity (`enquiries`, `siteVisits`, `assignments`).

### Models (`data/models/property_model.dart`)
- `PropertyEnquiryModel`: added `assignedToUserId` to constructor, `fromJson`, `toJson`.
- `PropertyAssignmentModel`: new model with `fromJson`/`toJson`.
- `LeasingDashboardModel`: new model with `fromJson` (maps `enquiries`, `siteVisits`, `assignments` lists).

### Repository (`domain/repositories/property_repository.dart`)
- Added `assignSiteVisit({visitId, assignedToUserId, assignmentType, reason})`.
- Added `getLeasingDashboard({propertyId, unitId, staffId, status})`.

### Repository impl (`data/repositories/property_repository_impl.dart`)
- Implements both methods delegating to remote datasource, with `AppException` passthrough and `ServerException` wrapping.

### Remote datasource (`data/datasources/property_remote_datasource.dart`)
- `assignSiteVisit`: `PATCH /api/v1/landlord/site-visits/:visitId/assign` with JSON body.
- `getLeasingDashboard`: `GET /api/v1/landlord/leasing-dashboard` with query params.

### State (`presentation/state/property_state.dart`)
- `PropertyState`: added `assignments` (List<PropertyAssignment>) and `leasingDashboard` (LeasingDashboard?) fields + `copyWith`.
- `PropertyNotifier.assignSiteVisit(...)`: updates site visit in list + selected site visit.
- `PropertyNotifier.loadLeasingDashboard(...)`: populates `leasingDashboard`, `enquiries`, `siteVisits`, `assignments`.
- Providers: `leasingDashboardProvider`, `assignmentsProvider`.

### Pages (`presentation/pages/leasing_dashboard_page.dart`) — new
- `LeasingDashboardPage`: TabBarView with three tabs:
  - **Enquiries:** list of property enquiries with name, property, status, assigned staff.
  - **Viewings:** list of site visits with visitor, status, assigned staff; "Assign staff" button for unassigned visits (letting agent picker from current assignments); navigate to site visit detail.
  - **Staff:** list of property assignments with type, status, effective dates.
- Pull-to-refresh via `loadLeasingDashboard`.

### Routes (`app/router/app_router.dart`)
- `GET /landlord/leasing-dashboard` → `LeasingDashboardPage`, name `landlord-leasing-dashboard`, auth redirect.
- Existing `PATCH` assignment handled from the viewings tab (no separate route needed).

## 5. Flutter verification

- `flutter analyze lib/features/property_management/ lib/app/router/app_router.dart`: **0 errors**.
- `flutter test`: **319 passed**, 1 pre-existing unrelated failure (`test/features/dashboard/dashboard_page_test.dart` — "profile tab links to profile and account settings", pre-existing, untouched by this work).

## 6. Authorization & IDOR evidence

- `assertCanAssignStaff`: only property owner or active property_manager/letting_agent assignment may assign staff → 403 otherwise.
- `assertAuthorizedStaff`: assignee must have active assignment of the matching type on the property → 403 otherwise.
- Missing visit → 404.
- Invalid assignment type → 400 (Zod enum).
- Unassigning (assignedToUserId=null) skips staff authorization check.
- Flutter assignment picker only shows letting agents with active assignments on the property.

## 7. No-duplicate-system compliance

- Reuses `property_assignments` table (migration 041) for staff delegation — no new assignment table.
- Reuses `site_visit_history` table (migration 047) for audit — no new history table.
- Reuses existing `findEnquiries`/`findSiteVisits`/`findPropertyAssignments` repository functions — no duplicate query paths.
- Flutter `PropertyAssignment`/`LeasingDashboard` entities model existing backend response shapes — no parallel domain model.

## 8. Final verdict: **PASS**

Leasing operations (viewing assignment + staff delegation + leasing dashboard) are complete end-to-end: backend migration + repository + controller + routes + schema + authz, Flutter entities/models/repository/datasource/notifier/providers + dashboard page + route, all backend tests pass (90/90), tsc clean for landlord module, Flutter analyze 0 errors, Flutter suite 319 passed (1 pre-existing unrelated failure).