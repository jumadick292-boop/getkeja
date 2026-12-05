# Task 14.10 — Agent & Caretaker Dashboards + Unified Provider Adaptation Report

**Status:** ✅ COMPLETE
**Verdict:** PASS WITH LIMITATIONS
**Date:** 2026-11-27
**Builds on:** 14.9 role identity/routing. No new provider discovery, commissions/payouts, second request/maintenance/inspection system, or rent-payment changes. No commits.

## 1. New and reused APIs
**New (read-only, resource-scoped):**
- `GET /api/v1/agent/dashboard` — summary (authorizedProperties, listingsTotal/Published/Draft, enquiriesNew, viewingsPending, applicationsAwaiting).
- `GET /api/v1/agent/listings|enquiries|viewings|applications` — scoped lists.
- `GET /api/v1/agent/profile` — agent `specialized_profiles` (403 if none).
- `GET /api/v1/caretaker/dashboard` — summary (assignedProperties, openMaintenance, completedMaintenance, meterReadingsPending).
- `GET /api/v1/caretaker/properties|maintenance|readings` — scoped lists.
- `GET /api/v1/caretaker/profile`.
**Reused:** existing landlord listing/enquiry/viewing/application endpoints (already `assertPropertyAccess` with letting_agent/caretaker delegation), utilities meter readings (14.7.3, caretaker submit via `assertAccess`), maintenance_requests (079), messaging, notifications/outbox. No duplicate tables/systems.

## 2. Agent capabilities
Profile (view; 403 if none), authorized listings (scoped by active `letting_agent` property_assignments), enquiries/viewings/applications lists + summary counts. Actions (create/edit/publish/verify) reuse existing landlord endpoints which enforce ownership/delegation (`assertPropertyAccess` → owner OR `property_manager`/`letting_agent` assignment). Agents never gain unrestricted landlord permissions; cross-property/organization access denied by scoping.

## 3. Caretaker capabilities
Assigned properties (active `caretaker` assignments), open/completed maintenance (maintenance_requests by property or assigned_to_user_id), pending meter readings (submitted readings on assigned properties' meters), summary. Meter submission/verification reuse 14.7.3 (caretaker submit allowed; verify/correct require manage → denied). No financial access. Revoked assignment → zero access.

## 4. Provider-specific dashboard behavior
Unified `/provider/dashboard` retained for mover/laundry/garbage/other (no separate apps). Per-type relevance is driven by the provider's `specialized_profiles` category + domain job pages (`/moving`, `/laundry`, `/garbage`, domain ops). Limitation: the unified dashboard does not yet filter widgets/actions per category (all providers see the same shell); domain-specific operations are reached via their existing routes.

## 5. Authorization rules
- Agent: scoped to active `letting_agent` property_assignments; cannot see unassigned properties' listings/enquiries/viewings/apps; cannot change another landlord's listing (backend `assertPropertyAccess`); revoked assignment removes access.
- Caretaker: scoped to active `caretaker` assignments; cannot view unrelated properties/tenants; cannot verify/correct readings (manage-only); no financial functions.
- Provider: own profile/requests only (existing `provider.authorization`).
- A dashboard is not an authorization boundary; backend scoping + resource checks are authoritative.

## 6. Flutter routes and screens
- `role_context.dart`: agent→`/agent`, caretaker→`/caretaker` (available); guards for `/agent`,`/caretaker`.
- `app_router.dart`: `/agent` (AgentDashboardPage), `/caretaker` (CaretakerDashboardPage) with auth redirect + role guard.
- `features/operations/`: datasource (centralized Dio), providers, agent + caretaker dashboards (summary cards + lists, loading/error/empty).
- en/sw l10n. Existing landlord/house-seeker/provider dashboards unchanged.

## 7. Tests and results
- Backend `src/modules/agent/agent-caretaker.test.ts` — **5 passed** (agent scoping/isolation/revocation, profile 403; caretaker scoping/isolation/revocation).
- Backend regression `agent + landlord + rms/utilities + provider-platform` — **113 passed** (5 files).
- Flutter `role_routing_test.dart` (updated) + `operations_dashboard_test.dart` — **26 passed**.
- `flutter analyze lib` — 0 errors. No new migration (reused 146 schema).

## 8. Known limitations
- Unified provider dashboard does not yet filter widgets per provider category (domain ops via existing routes).
- Caretaker "inspections" use maintenance_requests; `home_maintenance_inspections` is provider-domain (job-scoped) — a dedicated caretaker inspection model is future work.
- Complaints (130) are provider-complaints, not tenant→caretaker; not surfaced in caretaker dashboard.
- Agent/caretaker profile *editing* screens are not built (profile view + 403 state only); profile management reuses existing profile module.
- Full-repo `tsc` OOM (documented); backend verified via vitest.

## Acceptance criteria
1. Agent dashboard functional & role-protected ✅
2. Caretaker dashboard assignment-scoped ✅
3. Agent listing permissions respect landlord authorization ✅ (reuse `assertPropertyAccess`)
4. Agent enquiries/viewings/applications use existing infra ✅
5. Caretaker maintenance/meter-reading use existing infra ✅ (inspections limited)
6. Other providers retain unified dashboard ✅ (per-type filtering partial)
7. Backend prevents cross-property/org/provider access ✅ (tests)
8. Flutter navigation/workflows work ✅ (tests)
9. en/sw localization ✅
10. Tests & docs ✅

**Verdict: PASS WITH LIMITATIONS** (limitations above; no acceptance criterion fully unmet, but provider per-type filtering and caretaker inspections/profile editing are partial).