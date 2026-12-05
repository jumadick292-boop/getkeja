# Task 14.9 — Role Identity Synchronization & Role-Based Navigation Report

**Status:** ✅ COMPLETE
**Verdict:** PASS
**Date:** 2026-11-27
**Scope:** Fix S1 (no role-based routing) and S2 (`user_roles`/`role_assignments` divergence) from Task 14.8. No provider discovery, new dashboards, new service workflows, or marketplace payments. No commits.

## 1. Root cause of the two role-system divergence
- Registration (`createUserWithRole`, email/phone/Google) wrote **only** `user_roles` (`auth.service.ts`).
- Admin `assignRoleToUser` and organization flows wrote **only** `role_assignments` (`admin.controller.ts`, `organisation.service.ts`).
- Permission resolution `getUserGlobalRoleIds` read `role_assignments` (global); display/`hasSystemRole` read `user_roles`.
- `getUserGlobalRoleIds` did not filter `revoked_at`, so revoked global roles still resolved.
Result: self-registered users had a display role but no effective permissions (fail-closed), and revoked roles could linger.

## 2. Canonical role-resolution architecture
Single authority per category (see `docs/architecture/getkeja-role-identity-and-routing.md`):
- Authorization roles = `role_assignments` scope=global, active (revoked_at IS NULL, unexpired).
- Account role registry (display) = `user_roles`, mirrored for global roles only.
- Organization/resource roles = `role_assignments` (org/resource scope), never mirrored/global.
- Provider profile ≠ authorization; client labels never trusted.
- Active dashboard context = `user_profiles.active_role_context`, validated against active global roles.
New `role-context.service.ts` resolves `{roles, activeContext, contexts}` from DB.

## 3. Reconciliation results (migration 146, additive, idempotent)
- Added `user_profiles.active_role_context` and `role_reconciliation_runs` log.
- Backfilled a global `role_assignments` row for every `user_roles` entry lacking an active global assignment (org/resource untouched; no ambiguous/elevated activation).
- Idempotent (`INSERT … WHERE NOT EXISTS`); records inserted/unresolved counts; unresolved expected 0.
- `migrate status`: 146 applied, Pending 0.

## 4. Migration details
`146_role_identity_sync_and_context.sql` — additive only; no destructive changes; preserves history; safe to re-run.

## 5. API changes
- `GET /api/v1/auth/contexts` — active global roles + dashboard contexts + active context.
- `POST /api/v1/auth/context` `{role}` — validates role ∈ active global roles (403 otherwise), persists context.
- `GET /api/v1/auth/me` — now includes `activeContext` + `contexts`.
- Login/refresh/logout/Google linking unchanged (backward compatible).

## 6. Flutter routing changes
- `role_context.dart` maps authoritative roles → existing routes; `homeRouteForRoles`, `canAccessDashboardRoute`.
- `auth_navigation.dart` + `app_router.dart` role-aware redirect + guards on `/landlord`, `/house-seeker|/tenant`, `/provider`; root/`/dashboard` → role home.
- `RoleContextSwitcher` (multi-role) + `AuthNotifier.selectContext`; `AuthUser.activeContext`.
- Routing: house_seeker/tenant→`/house-seeker`; landlord/property_manager→`/landlord`; mover/laundry/garbage/other→`/provider/dashboard`; agent/caretaker→safe `/dashboard` (no dedicated dashboard yet); org→`/dashboard`. Multi-role → active context or preference (landlord>house-seeker>provider). Stale context ignored.

## 7. Multi-role behavior
Backend validates every context switch against active global roles; a switch never grants permissions. Flutter shows only assigned contexts; unauthorized direct navigation is redirected. Session restore reads `/me` (activeContext + roles), so revoked roles drop out and stale contexts reset.

## 8. Security decisions
- Revoked global role ⇒ `getUserGlobalRoleIds`/`hasPlatformRole` false immediately (cache invalidated on assign/revoke).
- Org/resource scopes never broadened to global.
- Context switch server-validated; resource-scoped checks remain the final enforcement layer.
- Role changes auditable (`role_assignments` history + `revoked_*`; `role_reconciliation_runs`).

## 9. Test results
- Backend `role-sync.test.ts` — **9 passed** (registration sync, revocation removes access + mirror, reactivation, org/property scope preserved, context selection valid/invalid, multi-role switch, `/me` after revocation, concurrent idempotency).
- Backend regression `src/modules/auth` + `provider-platform` — **163 passed** (11 files).
- Flutter `role_routing_test.dart` — **21 passed** (per-role routing, multi-role, active/stale context, guards).
- Flutter `test/features/authentication` — **25 passed** (incl. existing auth form/state).
- `flutter analyze lib` — 0 errors. `migrate status` — Pending 0.
- Note: full-repo `tsc` OOMs in this environment (documented); auth verified via vitest runtime + `flutter analyze`.

## 10. Remaining limitations
- Agent/caretaker/organization lack dedicated dashboards (safe `/dashboard` landing) — later workstream (14.8 roadmap W3).
- Some landlord routes (e.g., `createProperty`) lack a role gate (pre-existing); resource-scoped checks apply once a property exists. Not in scope.
- Full-repo `tsc` memory limitation.

## Acceptance criteria
1. Divergence identified & safely resolved ✅ (sync + migration 146).
2. Consistent authoritative resolution ✅ (`role-context.service.ts`, `role_assignments` global).
3. Existing roles/scopes preserved ✅ (org/resource untouched; tests).
4. Role-based routing for every account type ✅ (Flutter tests).
5. Multi-role safe switching ✅ (backend validation + switcher).
6. Onboarding resumes in correct context ✅ (role home from roles/activeContext).
7. Revoked roles cannot use protected dashboards/APIs ✅ (getUserGlobalRoleIds filter + cache invalidation + tests).
8. Existing dashboards remain functional ✅ (163 backend + 25 Flutter regression).
9. Backend + Flutter tests demonstrate behavior ✅.
10. Documentation & evidence complete ✅.

**Verdict: PASS.**