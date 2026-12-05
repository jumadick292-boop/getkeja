# Task 14.8 — Provider Marketplace & Role-Based Dashboards Audit Report

**Status:** ✅ COMPLETE
**Verdict:** COMPLETE
**Date:** 2026-11-27
**Type:** Audit only (no source/migration/route/schema/data/Flutter changes; no commits).
**Companions:** `docs/architecture/getkeja-provider-marketplace-audit.md` (narrative + evidence), `docs/architecture/getkeja-provider-marketplace-implementation-roadmap.md` (dependency-ordered plan).

## Method
Read-only inspection of `server/` and `Mobile/`, opening actual files and migrations (not inferring from names). Highest migration = `145`; next additive = `146`. Evidence paths/lines are in the companion audit.

---

## A. Implementation matrix (per provider type)

Legend: Implemented / Partial / Missing.

| Capability | Landlord | Agent (letting_agent) | Caretaker | Mover | Laundry | Other service_provider |
|---|---|---|---|---|---|---|
| Account role | Implemented | Implemented | Implemented | Implemented | Implemented | Implemented |
| Provider profile | Implemented | Implemented (real_estate_agent/agency) | Implemented | Implemented | Implemented | Implemented |
| Onboarding | Implemented (generic) | Implemented (generic) | Implemented (generic) | Implemented (provider) | Implemented (provider) | Implemented (provider) |
| Independent dashboard | Implemented (`/landlord`) | **Missing** (generic `/dashboard`) | **Missing** (generic) | Implemented (unified `/provider/dashboard`) | Implemented (unified) | Implemented (unified) |
| Marketplace visibility | Implemented (listings 069) | Partial (assignment-scoped) | Missing | Implemented (service_requests) | Implemented | Implemented |
| Service catalogue | Partial (listings) | Missing | Missing | Implemented (offerings 107) | Implemented | Implemented |
| Incoming requests | Implemented (enquiries 075) | Partial (assigned enquiries) | Partial (assigned ops) | Implemented (inbox) | Implemented | Implemented |
| Quotations | Missing (rent proposals 077 instead) | Missing | Missing | Implemented (service_quotations 109) | Implemented | Implemented |
| Booking management | Implemented (site_visits 047) | Partial | Partial | Implemented (jobs 114 + sched 119) | Implemented (orders 117) | Implemented (*_jobs) |
| Messaging | Implemented (076) | Implemented | Implemented | Implemented | Implemented | Implemented |
| Reviews | Missing (no landlord rating) | Missing | Missing | Implemented (129) | Implemented | Implemented |
| Payments | Implemented (rent, 078/102/103/136) | Missing | Missing | **Missing** (no settlement) | **Missing** | **Missing** |

Notes: Agent/Caretaker have no dedicated dashboard and no service-catalogue/quotation/review/payments; they operate through assignment-scoped landlord APIs. Mover/Laundry/Other share the unified provider dashboard + domain ops. Marketplace provider **payments/commissions/payouts are absent for all** (migration 136: settlement not fabricated).

## B. Landlord listing matrix

| Capability | Status | Evidence |
|---|---|---|
| Create listings | Implemented | `POST /landlord/listings` (`landlord.controller.ts:124`), `property_listings` 069 |
| Edit listings | Implemented | `PATCH /landlord/listings/:id` (`:160`) |
| Upload property images | Implemented | `images` JSONB (069/039/042) + Flutter gallery |
| Publish listings | Implemented | `POST /landlord/listings/:id/publish` (`:218-303`) |
| Unpublish (pause/withdraw/archive) | Implemented | `pause/resume/withdraw/archive` transitions + `listing_status_history` |
| Manage available units | Implemented | `units` 042 CRUD; `available_from/to` on listing |
| Receive enquiries | Implemented | `property_enquiries` 075; `/landlord/enquiries` |
| Manage viewing requests | Implemented | `site_visits` 047/087; confirm/decline/reschedule/cancel/complete/no-show |
| Manage applications | Implemented | `rental_applications` 048/093 lifecycle + approve/onboard |

## C. Existing architecture inventory (actual)

**Migrations (real CREATE TABLE):** roles(005), user_roles(010), organisations(011), organisation_members(012), permissions(031), role_permissions(032), role_assignments(033), organisation_invitations(034); properties(039), property_ownerships(040), property_assignments(041), units(042), unit_access_assignments(043), property_documents(046), property_listings(069); site_visits(047), site_visit_availability_rules/exceptions(087), property_enquiries(075); tenancies(044), tenants(070), rental_applications(048/093), rental_proposals(077), rental_agreements(080); conversations/messages/attachments(076); specialized_profiles(055), provider_profile_extensions(056), profile_verification_records(060), profile_completion_metadata(061), profile_verification_documents(064); saved_locations(058), provider_service_areas(059), provider_operating_hours/availability_exceptions(107); service_requests/service_quotations/service_request_attachments(109); moving_jobs(114), garbage_jobs(115), laundry_orders(117), home_maintenance_jobs(121), cleaning_jobs(123), installation_jobs(125), finishing_jobs(127), scheduling_activities(119); provider_reviews(129); notification_templates(049)/notifications(050)/preferences(051)/delivery(052)/outbox(053); invoices/payment_transactions/payment_allocations(078), receipts(102), reversals/unmatched(103), recurring billing(131), ledger(133), reconciliation(136).
**Absent (no CREATE TABLE):** `staff`, `appointments` (=site_visits), `amenities` (JSONB), `work_orders` (=*_jobs), `commissions`, `payouts`, `daraja` (MPesa via enum), `ratings` (columns on provider_reviews).

**Backend modules/routes (`app.ts:93-128`):** auth, profile, listings, location-sharing, landlord, house-seeker, messaging, rental-applications, tenant, provider/dashboard, provider/reports, provider, marketplace, moving, garbage, laundry, home-maintenance, cleaning-operations, installation-operations, finishing-operations, reviews, complaints, scheduling, payments, rms/* (billing, finance, reconciliation, receipts, arrears, expenses, statements, utilities).
**Shared services:** `authorization.service.ts`, `provider.authorization.ts`, `transactional-outbox.service.ts`, `notification.worker.ts`, `document-signed-url.service.ts`.
**Flutter screens/routes (`Mobile/lib/app/router/app_router.dart`):** `/landlord` (+ finance sub-dashboards), `/house-seeker` (+ search/detail/compare/apply/visits), `/dashboard` (generic), `/provider/dashboard` (unified), `/provider/marketplace`, `/marketplace` (+ request/new, requests, requests/:id), `/scheduling/*`, `/reviews/mine`, `/complaints/*`, `/profile/location`, `/properties/nearby`.
**Tests:** `provider-platform.test.ts`, `marketplace`/domain ops tests, `utilities.*`, `statements`, `billing`, auth `document-authorization.test.ts`/`tenancy.test.ts` (existing, unmodified).

## D. Gap analysis

| Gap | Priority | Rationale |
|---|---|---|
| S1 No role-based routing (all → `/dashboard`) | **Critical launch** | Role separation is UX-only; every provider/role shares one home |
| S2 `user_roles`↔`role_assignments` no sync | **Critical launch** | Self-registered roles don't resolve permissions (fail-closed but broken role behavior) |
| Agent & Caretaker dashboards missing | **High** | Named provider types lack an appropriate dashboard |
| Customer-facing provider profile + service-catalogue discovery | **High** | Marketplace browse is category-only; providers not discoverable/verifiable |
| Service search/filter/nearby/compare | **High** | Discovery limited; nearby is property-only |
| Marketplace provider payments (commission/payout/earnings/deposits) | **High (if monetizing)** | No settlement model (136); rent payments live but marketplace not |
| "Request more info" lifecycle step | Medium | No explicit clarification transition |
| Customer confirm-completion step | Medium | Completion → review gating implicit |
| Proactive request→provider matching/ranking | Medium | Inbox is pull-only |
| Guided profile-completion wizard (Flutter) | Medium | Backend completion metadata exists; UX not guided |
| Agent listing delegated-publish UX | Medium | Assignment authz exists; no agent-specific surface |
| Advanced analytics/ranking/pricing | Later | Enhancements after core |

## E. Implementation roadmap
See `getkeja-provider-marketplace-implementation-roadmap.md` — 12 dependency-ordered workstreams: (1) shared foundations + role routing/identity, (2) onboarding/profile completion, (3) provider-specific dashboards on a unified shell, (4) service catalogue/areas, (5) discovery/search, (6) request+quotation lifecycle gaps, (7) scheduling/booking, (8) messaging/notifications, (9) reviews, (10) marketplace payments, (11) analytics, (12) security/testing/launch. Critical path = W1.

## Verification
Audit-only: no source/migration/route/schema/data/Flutter modified; no commits; uncommitted work preserved. Evidence from actual paths/migrations/routes/tests (cited in companion audit). Existing tests not modified.

## Verdict
**COMPLETE** — all 10 acceptance criteria met: every provider type identified; each dashboard audited; landlord listing flow audited end-to-end; customer marketplace audited; request lifecycle mapped; onboarding/profile completeness assessed; existing vs missing payments distinguished; authz/privacy gaps documented (S1–S5); reusable infrastructure inventoried; dependency-aware roadmap produced. Implementation (Task 14.9) not started, pending review/approval.