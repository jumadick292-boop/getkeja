# GetKeja Provider Marketplace — Implementation Roadmap

**Task:** 14.8 (roadmap deliverable, post-audit)
**Status:** Proposed — awaiting review/approval before Task 14.9
**Date:** 2026-11-27
**Companion:** `getkeja-provider-marketplace-audit.md`, `docs/reports/TASK_14_8_PROVIDER_MARKETPLACE_DASHBOARDS_AUDIT_REPORT.md`.

This roadmap is **dependency-ordered** from the actual repository state (see audit). It reuses existing foundations (`specialized_profiles`, `service_requests`/`service_quotations`, domain `*_jobs`, `scheduling_activities`, `provider_reviews`, `notification_outbox`, `saved_locations`/`provider_service_areas`, `payments`). Nothing here is implemented yet.

## Design invariants (every phase)
- Additive migrations only (`NNN_snake_case.sql`, checksum-tracked); next number **146**; never mutate history.
- Resource-scoped authz (`canAccessProperty/Unit/Tenancy/PropertyDocument`, `provider.authorization`); role never grants cross-landlord access.
- Money `DECIMAL(12,2)`; readings/consumption `DECIMAL(18,6)`; location is user-selected/captured & saved (no continuous GPS).
- Reuse one request architecture (`service_requests`) + one scheduling engine (`scheduling_activities`); no per-provider duplicate apps.
- Flutter thin pattern; l10n en+sw + `flutter gen-l10n`; widget tests.
- All new jobs idempotent (`idempotency_key`), Africa/Nairobi dates.

---

## Workstream 1 — Shared provider marketplace foundations (role routing + identity) — ✅ DONE (Task 14.9)
**Why first:** S1/S2 block every role-specific experience; everything else depends on correct role resolution and role-aware navigation.
- ✅ Fixed role storage sync: registration (email/phone/Google) now writes `user_roles` **and** a global `role_assignments` row in one transaction; admin global assign mirrors to `user_roles`; revoke removes the mirror when unused; `getUserGlobalRoleIds` now filters `revoked_at`.
- ✅ Additive, idempotent reconciliation migration `146` backfills global assignments from `user_roles` (org/resource scopes untouched) + `role_reconciliation_runs` log + `user_profiles.active_role_context`.
- ✅ Flutter: role-aware home/redirect + dashboard guards (`role_context.dart`), context switcher, `activeContext` in `AuthUser`.
- ✅ Endpoints: `GET /auth/contexts`, `POST /auth/context`; `/me` includes `activeContext`+`contexts`.
**Acceptance:** met — see `docs/reports/TASK_14_9_ROLE_IDENTITY_ROUTING_REPORT.md`.

## Workstream 2 — Provider onboarding & profile completion
- Guided completion wizard over `profile_completion_metadata` (missing_fields/can_submit) + verification doc upload (reuse `profile_verification_documents`).
- Distinguish account → registration → verification → publication in UI; publication/visibility controls (operating_status, offering status).
**Acceptance:** provider can reach `can_submit`, submit, be reviewed, and publish; incomplete profiles cannot publish.

## Workstream 3 — Provider-specific dashboards (unified shell + role widgets) — PARTIAL (Task 14.10)
- ✅ Agent dashboard (`/agent`) and Caretaker dashboard (`/caretaker`) implemented (assignment-scoped, reuse existing APIs).
- ✅ Unified provider dashboard retained for mover/laundry/garbage/other (`/provider/dashboard`).
- ⏳ Per-type widget filtering within the unified dashboard (show only relevant actions per provider category) remains a refinement.
**Acceptance:** each provider type has an appropriate dashboard; no separate app per type.

## Workstream 4 — Service catalogue & service-area management (customer-facing)
- Customer-facing **provider profile** + **service catalogue with providers** (read `offerings`/`capabilities`/`pricing`/`provider_service_areas`/`provider_operating_hours`).
- Provider-side catalogue/area/availability already exist (`provider.routes.ts:162-196`) — surface read models for discovery.
**Acceptance:** customer can view a provider profile, its services/prices, coverage and availability.

## Workstream 5 — Marketplace discovery & search
- Service search by category + location (reuse `saved_locations` + `provider_service_areas` + PostGIS-style indexes `066`), nearby providers, filters, and **compare**.
- Ranking/matching (initially simple: verification, rating, distance, price); feeds Workstream 6 step 4 (proactive delivery).
**Acceptance:** customer can search/filter/nearby/compare providers; results respect service areas.

## Workstream 6 — Service requests & quotation lifecycle (complete the gaps)
- Add explicit **`request_information`** transition (provider → customer) to `service_request_status`/history.
- Add **customer confirm completion** step (consume `customer_confirmation_status`) before review unlocks.
- Proactive delivery to eligible providers (uses Workstream 5 ranking) writing provider inbox.
**Acceptance:** all 12 lifecycle steps exist with authz at each transition; request ≠ booking ≠ payment remain distinct.

## Workstream 7 — Scheduling & booking management
- Surface `scheduling_activities` (119) + `reschedule_requests` + reminders in dashboards; booking confirmation UX; no-overlap already enforced.
**Acceptance:** provider & customer see schedule; reschedule/cancel audited; double-booking impossible.

## Workstream 8 — Messaging & notifications
- Reuse `conversations` (076) + `notification_outbox` (053) + workers; add marketplace event templates (request received, quotation, accepted, scheduled, completed) and provider/customer preferences.
**Acceptance:** each event notifies once (idempotent); messaging linked to request/job context.

## Workstream 9 — Reviews & reputation
- Reuse `provider_reviews` (129, unique per job) + rating summary; ensure review unlocks only after confirmed completion; provider responses/reports/moderation already exist.
**Acceptance:** post-completion reviews only; integrity (one per job, moderated) intact; rating feeds discovery.

## Workstream 10 — Payment & commercial workflows (marketplace)
- **New** (absent today): booking deposits, platform commission, provider earnings, payouts/settlement — reuse `payment_transactions`/`receipts`/`ledger_accounts` patterns; do NOT fabricate settlement (per 136). Distinguish from rent payments (already live).
**Acceptance:** quotation → deposit → completion → payout/commission ledger ties; rent payments unaffected (regression).

## Workstream 11 — Analytics & provider reporting
- Extend `provider-reporting` (`/operational`, `/service-performance`, `/customer-experience`) with earnings, conversion, response-time, rating trends (from existing tables).
**Acceptance:** provider sees performance metrics; data sourced from real tables.

## Workstream 12 — Security, testing & launch readiness
- Close S1–S5; IDOR/privacy regression suite; location-privacy tests; document-access tests; full RMS + Flutter + scoped tsc green; docs finalized.
**Acceptance:** authorization/privacy findings closed; full regression green; launch checklist signed off.

---

## Dependency graph
W1 → (W2, W3) → W4 → W5 → W6 → W7 → W8 → W9 → W10 → W11; W12 spans all (security gates each phase). W10 depends on W6/W7 (a confirmed, completed job) and existing payments/ledger. Reorder note: W1 is the true critical path (role routing/identity); marketplace monetization (W10) is intentionally late and optional for launch.

## Risks & mitigations
- Role-sync change → additive/back-compatible; cover with authz regression.
- Discovery ranking → start deterministic (verification/rating/distance), iterate.
- Marketplace payments → reuse ledger; never fabricate provider settlement.
- Unified shell → avoid per-provider app sprawl; role widgets only.
- Precision → readings vs money column types kept separate.