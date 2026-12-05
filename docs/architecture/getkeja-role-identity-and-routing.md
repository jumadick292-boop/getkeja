# GetKeja Role Identity & Role-Based Routing Architecture

**Task:** 14.9
**Status:** Implemented
**Date:** 2026-11-27
**Companion:** `docs/reports/TASK_14_9_ROLE_IDENTITY_ROUTING_REPORT.md`.

## 1. Source of truth (per role category)

| Category | Source of truth | Notes |
|---|---|---|
| Account identity | `users` | Unique email/phone; never duplicated. |
| Account roles (authorization) | `role_assignments` scope=`global`, active (`revoked_at IS NULL`, unexpired) | Authoritative for permissions (`getUserGlobalRoleIds`, `hasPlatformRole`). |
| Account role registry (display) | `user_roles` | Mirrored for **global** roles only; used by `findUserWithRolesById` (auth response `roles`) and `hasSystemRole`. |
| Organization roles | `role_assignments` scope=`organization` | Never mirrored to `user_roles` (no broadening). |
| Resource-scoped roles | `role_assignments` scope=`resource` (`resource_type`/`resource_id`) | Property/unit/tenancy scoped; never global. |
| Provider profile type | `specialized_profiles` / extensions / verification | **Not** proof of authorization; provider access requires approved profile (`provider.authorization.ts`). |
| Active dashboard context | `user_profiles.active_role_context` | Validated against active global roles on read and on selection. |
| Permissions | `permissions` + `role_permissions` via role assignments | Resource-scoped checks are the final enforcement layer. |

A provider profile is never treated as authorization; a client-supplied role label is never trusted; the backend resolves roles/permissions from DB records only.

## 2. Root cause of the 14.8 divergence (S2)
- Registration (`createUserWithRole`, email/phone/Google) wrote **only** `user_roles`.
- Admin `assignRoleToUser` and organization flows wrote **only** `role_assignments`.
- Permission resolution (`getUserGlobalRoleIds`) read `role_assignments`; display/`hasSystemRole` read `user_roles`.
- `getUserGlobalRoleIds` also ignored `revoked_at`, so revoked global roles still resolved.
Net: self-registered users had a display role but no effective permissions (fail-closed), and revoked roles could linger.

## 3. Synchronization strategy (implemented)
- **Registration** (email/phone/Google): insert `user_roles` **and** a global `role_assignments` row in the same transaction.
- **Admin global assign**: `createRoleAssignment` + mirror into `user_roles` (`assignRoleToUser`). Org/resource scopes are **not** mirrored.
- **Admin revoke**: `revokeRoleAssignment` + `removeUserRoleMirrorIfUnused` (drops `user_roles` only when no other active global assignment of that role remains).
- **Reactivation**: `ensureGlobalRoleAssignment` (idempotent) + `mirrorUserRole`.
- **Idempotency/concurrency**: `ensureGlobalRoleAssignment` uses `INSERT … WHERE NOT EXISTS` (safe under concurrency; verified by test).
- **Revocation correctness**: `getUserGlobalRoleIds` now requires `revoked_at IS NULL`.

## 4. Reconciliation (migration 146, additive, idempotent)
- `ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS active_role_context`.
- `role_reconciliation_runs` log table (inserted/unresolved counts).
- Backfill: for every `user_roles` row lacking an active global `role_assignments` row, insert exactly one global assignment. `user_roles` has no scope ⇒ every entry is account-level; org/resource assignments are never created. No ambiguous/elevated assignments are activated. Re-runnable (idempotent); records counts + unresolved (0 expected).

## 5. API
- `GET /api/v1/auth/contexts` → `{ roles, activeContext, contexts:[{role,dashboard,available}] }` (active global roles only).
- `POST /api/v1/auth/context` `{role}` → validates role ∈ active global roles (403 otherwise), persists `active_role_context`, returns updated context.
- `GET /api/v1/auth/me` now includes `activeContext` + `contexts`.
- Login/refresh/logout/account-linking unchanged (backward compatible).

## 6. Flutter routing
- `features/authentication/domain/role_context.dart`: `dashboardForRole`, `contextHasDashboard`, `routeForContext`, `homeRouteForRoles(roles, activeContext)`, `canAccessDashboardRoute`.
- `auth_navigation.dart`: authenticated → role home.
- `app_router.dart`: authenticated on auth routes / `/` / `/dashboard` → role home; role guards on `/landlord`, `/house-seeker|/tenant`, `/provider` (redirect to role home if not permitted).
- `RoleContextSwitcher` on the dashboard (multi-role accounts); `AuthNotifier.selectContext(role)` calls the backend and updates `AuthUser.activeContext`.
- Routing per context: house_seeker/tenant → `/house-seeker`; landlord/property_manager → `/landlord`; mover/laundry/garbage/other → `/provider/dashboard`; agent → `/agent`; caretaker → `/caretaker`; organization → `/dashboard` (no org dashboard yet). Multiple roles → active context or preference order (landlord > house-seeker > provider > agent > caretaker).

## 7. Security decisions
- Revoked global role ⇒ `getUserGlobalRoleIds`/`hasPlatformRole` false immediately (cache invalidated on assign/revoke).
- Org/resource assignments never become global; no privilege broadening.
- Context switch validated server-side; a dashboard switch never grants backend permissions (resource-scoped checks remain final).
- Stale `activeContext` (role no longer active) is ignored on read and on routing.
- Role changes auditable via existing `role_assignments` history + `revoked_*` columns; reconciliation logged in `role_reconciliation_runs`.

## 8. Limitations
- Agent/caretaker/organization have no dedicated dashboard yet (safe `/dashboard` landing) — dashboards are a later workstream (14.8 roadmap W3).
- `createProperty` (and some landlord routes) lack a role gate (pre-existing); resource-scoped checks apply once a property exists. Not changed here.
- Full-repo `tsc` OOMs in this environment; auth verified via vitest (runtime) + scoped checks.