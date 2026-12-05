# GetKeja Provider Marketplace & Role-Based Dashboards — Architecture Audit

**Task:** 14.8 (audit only)
**Status:** Complete — evidence-based
**Date:** 2026-11-27
**Scope:** Read-only inspection of `server/` and `Mobile/`. No source, migrations, routes, schema, data or Flutter screens were modified. No commits.
**Companion docs:** `getkeja-provider-marketplace-implementation-roadmap.md`, `docs/reports/TASK_14_8_PROVIDER_MARKETPLACE_DASHBOARDS_AUDIT_REPORT.md`.

> Evidence convention: `path:line` refers to the actual file/line opened during this audit. Table names are from real `CREATE TABLE` migrations (not inferred from filenames). Highest migration = `145`; next additive number = `146`.

---

## 1. Executive summary

GetKeja already has a **substantial, real marketplace and provider platform**, not a scaffold:

- **22 roles** are seeded in the DB (`005_create_roles_table.sql`, `036`), including every provider type named in the brief (landlord, tenant, house_seeker, letting_agent, caretaker, moving_company, individual_mover, garbage_provider, laundry_provider, service_provider) plus platform/org roles.
- **Provider profiles + verification** are real (`specialized_profiles` 055, `provider_profile_extensions` 056, `profile_verification_records` 060, `profile_verification_documents` 064, `profile_completion_metadata` 061).
- **A unified service-request marketplace** exists (`service_requests`/`service_quotations` 109) with a real lifecycle (open→quoted→accepted→in_progress→completed/cancelled/expired) and **domain operations** for moving (114), garbage (115), laundry (117), home maintenance (121), cleaning (123), installation (125), finishing (127), all tied to **unified scheduling** (119) with a no-overlap exclusion constraint.
- **Landlord listing + enquiry + viewing + application** flows are fully implemented (`property_listings` 069, `property_enquiries` 075, `site_visits` 047/087, `rental_applications` 048/093).
- **Messaging** (076), **reviews** (129), **notifications/outbox** (049–053) and **payments** (078/102/103/131/133/136) are real.
- **Flutter** has a unified provider dashboard (`provider_platform`), landlord/house-seeker dashboards, marketplace browse/request/track screens, and location capture/save.

**The material gaps are integration/UX, not missing foundations:**
1. **No role-based routing** — every authenticated user lands on `/dashboard` (`auth_navigation.dart:16`); `AuthUser.roles` is never used for access control in the router.
2. **No dedicated agent/caretaker dashboards** (they funnel through the generic dashboard + assignment-scoped APIs).
3. **No customer-facing provider profile / service-catalogue-with-providers discovery** — browse is category-only; no service search/nearby/compare.
4. **Marketplace provider monetization absent** — no commissions/payouts/earnings (migration 136 explicitly states provider settlement is NOT modelled); rent payments are full but marketplace payments are not.
5. **Role-storage inconsistency** — self-registration writes `user_roles` while permission resolution reads `role_assignments` (no sync).

Verdict details and matrices are in the companion report.

---

## 2. Roles, permissions & provider architecture (evidence)

### 2.1 Role registry — IMPLEMENTED
- `roles` table + seed: `005_create_roles_table.sql:4-27` (12 roles), extended by `036` (super_admin, security_admin, financial_admin, support_admin, moderator, compliance_officer, organization_owner/admin/member).
- `permissions` (031) + `role_permissions` (032) + seeds (`037`, `038`, `074`, `104`).
- `role_assignments` with `scope` enum `global|organization|resource` (`033:4-34`).
- There is **no literal `system` role**; "system" is the boolean `roles.is_system` (`005:8`) tested by `hasSystemRole` (`auth.repository.ts:150-159`).
- Self-registration only accepts `is_publicly_assignable` roles (`auth.service.ts:198-201`), default `house_seeker` (`auth.service.ts:534`).

### 2.2 Provider profiles & onboarding — IMPLEMENTED
- `specialized_profiles` (`055`) with `profile_category` enum incl. `moving_service_provider`, `garbage_collection_provider`, `laundry_service_provider`, `real_estate_agent`, `agency`, `property_manager`, `caretaker`; `verification_status` enum draft→incomplete→submitted→pending_review→approved/rejected/suspended.
- `provider_profile_extensions` (`056`): business name/logo, registration_number, tax_id, service_types, insurance, certifications, operating_status.
- Verification workflow + admin queue: `profile.routes.ts:165-195`, `verification-document.service.ts`.
- Provider access requires `verification_status='approved'` AND `operating_status='active'` (`provider.authorization.ts:61-84`).
- Provider-scoped onboarding endpoints: `provider.routes.ts:137-142`.

### 2.3 Organization & staff — IMPLEMENTED
- `organisations` (011), `organisation_members` (012, role owner/admin/member/staff), `organisation_invitations` (034, hashed token/expiry).
- Staff/invitation logic: `organisation.service.ts` (create 66-103, invitations 234-290, accept 292-358, member update/remove 369-528).
- Provider org/staff endpoints: `provider.routes.ts:145-160`.
- No `staff` table; staff = `organisation_members.role='staff'` + per-job `*_staff_assignments`.

### 2.4 Provider-scoped APIs — IMPLEMENTED
Mounted in `app.ts:106-128`: `/provider`, `/provider/dashboard`, `/provider/reports`, `/marketplace`, `/moving`, `/garbage`, `/laundry`, `/home-maintenance`, `/cleaning-operations`, `/installation-operations`, `/finishing-operations`, `/reviews`, `/complaints`, `/scheduling`, `/payments`.
- `provider.routes.ts` (profile, orgs, staff, catalogue, offerings, capabilities, pricing, locations, service-areas, availability) — all `requireAuth`, resource-scoped in service layer (`provider.routes.ts:104-106`).

### 2.5 Authorization helpers — IMPLEMENTED (one gap)
`authorization.service.ts`: `hasPlatformRole` (416), `hasSystemRole` (421), `canAccessProperty` (450-541), `canAccessUnit` (546-601), `canAccessTenancy` (606-689), `canAccessPropertyDocument` (819-863) via `computeDocumentVisibilityAccess` (701-808, fail-closed), `canAccessSiteVisit`/`canManageAnySiteVisit` (875-990), `canAccessRentalApplication` (995-1071). Provider access is separate & resource-derived: `provider.authorization.ts:30-197`.

**Gap (evidence):** self-registration writes only `user_roles` (`auth.service.ts:152-155`); global permission resolution reads `role_assignments WHERE scope='global'` (`auth.repository.ts:3303-3309`, used `authorization.service.ts:113,417`). No trigger/service syncs the two. Effect is **fail-closed** (no permissions until a `role_assignments` row exists via admin/org flows), but it is an inconsistency that breaks role-driven behavior for self-registered users (see §7).

---

## 3. Landlord property-listing experience (end-to-end) — IMPLEMENTED

| Capability | Status | Evidence |
|---|---|---|
| Property/unit registration | Implemented | `properties` 039, `units` 042; `landlord.routes.ts` `/properties`,`/units` CRUD |
| Listing create/edit | Implemented | `property_listings` 069; `POST/PATCH /landlord/listings` (`landlord.controller.ts:124,160`) |
| Listing photos | Implemented | `images` JSONB (069:22, 039:20, 042:19) + gallery in Flutter |
| Amenities/description | Implemented | `amenities`/`features` JSONB (039/042/069) |
| Rent/deposit | Implemented | `rent_amount`,`deposit_amount` (069/042) |
| Availability | Implemented | `available_from/to` (069:15-16), `pricing_frequency` (084) |
| Publish/pause/resume/withdraw/archive | Implemented | `listing_status` enum (069:4) + transitions `landlord.controller.ts:218-303` + `listing_status_history` trigger (069:75-91) |
| Property documents | Implemented | `property_documents` 046; `/landlord/properties/documents` |
| Enquiries | Implemented | `property_enquiries` 075 (14-state `enquiry_status`), `/landlord/enquiries` |
| Viewing requests | Implemented | `site_visits` 047 + availability rules/exceptions 087; lifecycle `site-visit-lifecycle.ts` |
| Rental applications | Implemented | `rental_applications` 048/093; lifecycle `rental-application.lifecycle.ts`; onboarding sets unit occupied (`rental-onboarding.service.ts:253`) |

Dashboard separation: landlord has a dedicated `/landlord` dashboard plus **separate finance sub-dashboards** (`/landlord/billing`, `/landlord/utilities`, `/landlord/financials`, `/landlord/billing/expenses`, `/arrears`). Maintenance is via home-maintenance operations, not a landlord dashboard tile.

---

## 4. Provider types & independent dashboards

| Provider | Role(s) | Profile | Onboarding | Independent dashboard | Marketplace visibility | Ops |
|---|---|---|---|---|---|---|
| Landlord | landlord | specialized_profiles (landlord) | generic | **Yes** `/landlord` + finance | listings (069) | enquiries/visits/apps |
| House seeker | house_seeker | specialized_profiles (house_seeker) | generic | **Yes** `/house-seeker` | discovery | apply/enquire |
| Agent | letting_agent | specialized_profiles (real_estate_agent/agency) | generic | **Yes** `/agent` (Task 14.10) | via assignment | enquiry mgmt (assigned) |
| Caretaker | caretaker | specialized_profiles (caretaker) | generic | **Yes** `/caretaker` (Task 14.10) | n/a | assignment-scoped ops |
| Mover | moving_company / individual_mover | moving_service_provider | provider onboarding | **Unified** `/provider/dashboard` + `/provider/marketplace` + `/moving` | service_requests (moving) | moving_jobs 114 |
| Laundry | laundry_provider | laundry_service_provider | provider onboarding | **Unified** + `/laundry` | service_requests (laundry) | laundry_orders 117 |
| Garbage | garbage_provider | garbage_collection_provider | provider onboarding | **Unified** + `/garbage` | service_requests (garbage) | garbage_jobs 115 |
| Other (plumbing/electrical/cleaning/installation/finishing/home maintenance) | service_provider | service_provider | provider onboarding | **Unified** + domain ops | service_requests (domain) | *_jobs 121/123/125/127 |

All provider types are **real**. Movers/laundry/garbage/other share **one** unified provider dashboard (`provider_platform/.../provider_dashboard_page.dart`, route `/provider/dashboard`) plus domain job pages — this is the correct "unified shell" direction. Agent (`/agent`) and caretaker (`/caretaker`) dashboards were added in Task 14.10 (assignment-scoped, reusing existing landlord/utilities/maintenance infrastructure).

---

## 5. Marketplace & service-request lifecycle

### 5.1 Lifecycle (single reusable architecture) — IMPLEMENTED
`service_request_status` = `open, quoted, accepted, in_progress, completed, cancelled, expired` (`109:18-20`); `service_quotation_status` = `submitted, revised, accepted, declined, withdrawn, expired` (`109:24-26`).

| Step | Exists? | Evidence |
|---|---|---|
| 1 Select service | Yes | `marketplace_browse_page.dart`; `service_categories` (109:33) |
| 2 Location + details | Yes | `service_requests.saved_location_id/service_address/county/lat/lng` (109); `marketplace_request_form_page.dart` |
| 3 Attach photos | Yes | `service_request_attachments` (109) |
| 4 Deliver to eligible providers | Partial | provider inbox `GET /marketplace/provider/inbox` (routes:62); **no proactive matching/ranking** |
| 5 Accept/reject/request-info | Partial | accept via quotation; **no explicit "request more info"** transition (provider can revise/withdraw quotation) |
| 6 Quotation | Yes | `POST /provider/requests/:id/quotations` (routes:64), `service_quotations` |
| 7 Customer accept/decline | Yes | `acceptQuotation` (`marketplace.service.ts:322`) → status `accepted` |
| 8 Booking/scheduling confirmed | Yes | accepted + `scheduling_activities` (119) no-overlap constraint |
| 9 Provider starts | Yes | `advanceJob` accepted→in_progress (`marketplace.service.ts:412`) |
| 10 Provider completes | Yes | advance → completed (`:412-438`) |
| 11 Customer confirms | Partial | `customer_confirmation_status` on jobs; completion event emitted; no separate customer-confirm step in marketplace request |
| 12 Review | Yes | `provider_reviews` unique per (domain,resource) (`129`), post-completion |

### 5.2 Customer marketplace capabilities
Browse by category ✅; search by service+location ⚠️ (category browse only; nearby is property-only); nearby providers ❌; provider profiles ❌ (no customer-facing profile page); services/prices ⚠️ (provider-side catalogue; customer browse shows categories); availability ⚠️ (provider-side); compare ❌ (property compare only); contact ✅ (messaging 076); submit request ✅; quotations ✅; booking ✅ (quotation acceptance); track ✅; cancel ✅ / dispute ✅ (`complaints`); review ✅.

---

## 6. Provider onboarding & profile completeness — IMPLEMENTED (backend), PARTIAL (UX)
`profile_completion_metadata` (061) computes `completion_percentage`/`missing_fields`/`can_submit`; `specialized_profiles.completion_percentage` (055). Verification docs (064) with access log. Publication/visibility via `operating_status` + `verification_status` + offering `status` (activate/pause/archive `provider.routes.ts:170-172`). Distinction is clean: **account creation** (`users`/`user_roles`) → **provider registration** (`specialized_profiles`) → **verification** (`profile_verification_records`) → **publication** (approved+active+offering active). Flutter exposes provider profile management but **not a guided completion wizard**.

---

## 7. Security & authorization findings

| # | Finding | Severity | Evidence |
|---|---|---|---|
| S1 | ~~No role-based route guards; all authenticated users share `/dashboard`~~ **RESOLVED in 14.9** (role-aware redirects + guards) | Medium | `app_router.dart` now redirects to role home; `role_context.dart` |
| S2 | ~~`user_roles`↔`role_assignments` no sync~~ **RESOLVED in 14.9** (transactional sync + backfill migration 146; `getUserGlobalRoleIds` now filters revoked) | Medium | `auth.service.ts` register sync; `146_role_identity_sync_and_context.sql` |
| S3 | No customer-facing provider profile → providers not publicly discoverable/verifiable by customers | Medium (product) | browse is category-only |
| S4 | Marketplace provider monetization absent (no commission/payout/earnings) | High if monetizing at launch | migration 136 note; no `commissions`/`payouts` tables |
| S5 | "Request more info" step missing in request lifecycle | Low | status enum lacks it |
| — | Property/unit/tenancy/document access, provider request visibility, review integrity (unique per job), location privacy (`saved_locations.visibility`, expiring `location_sharing_sessions` 067) | OK (strong) | `authorization.service.ts`, `provider.authorization.ts`, `129`, `067` |

IDOR posture is **strong**: resource-scoped checks on every property/unit/tenancy/document/visit/application; provider access derived from approved profiles/assignments, not role names.

---

## 8. Payments & commercial workflows (existing vs missing)

**Existing (rent/landlord domain, full):** `payment_provider` enum `mpesa|mpesa_paybill|mpesa_till|pesapal|bank_transfer|cash|cheque|manual|other` (078/103); `payment_transactions`, `payment_allocations`, `receipts` (102), `payment_reversals` + `unmatched_payments` (103), `reconciliation_*` (136), `ledger_accounts/journal_entries` (133), `tenant_deposits`. Callbacks: `/payments/mpesa|paybill|till|pesapal/callback` (`payments.routes.ts:74-80`). **No Daraja-specific table** (MPesa via enum).

**Missing (marketplace provider commercial):** no `commissions`, no `payouts`, no provider `earnings`, no booking deposits for services, no platform commission. Migration `136` explicitly: "Provider settlement is NOT fabricated." Marketplace `service_quotations.total_amount` exists but no payment/settlement flow consumes it.

**Distinction:** rent payments = implemented end-to-end; marketplace provider payments = not implemented (future).

---

## 9. Reusable infrastructure inventory (for roadmap reuse)
- Auth/RBAC: `authorization.service.ts`, `provider.authorization.ts`, `role_assignments` (033), `organisation_members` (012).
- Profiles: `specialized_profiles` (055), extensions (056), verification (060/064), completion (061).
- Catalogue/areas: `service_categories`/`offerings`/`capabilities`/`locations`/`service_areas` (107), `provider_service_areas` (059), `saved_locations` (058), operating hours (107).
- Requests/jobs: `service_requests`/`service_quotations` (109) + domain `*_jobs` (114–127) + `scheduling_activities` (119).
- Messaging: `conversations/messages/attachments` (076).
- Reviews: `provider_reviews` (129).
- Notifications: templates (049), notifications (050), preferences (051), delivery (052), outbox (053) + workers (`notification.worker.ts`, `site-visit-reminder.worker.ts`, `scheduling-reminders.worker.ts`).
- Payments: 078/102/103/131/133/136.
- Flutter: `provider_platform` (unified dashboard, marketplace inbox, reviews, complaints), `marketplace`, `house_seeker`, `property_management`, `profile/location_picker_page`.

---

## 10. Verification performed
Read-only only. No source/migration/route/schema/data/Flutter changes; no commits; uncommitted work untouched. Evidence gathered by opening files and migrations (paths/lines cited above). Existing tests were not modified; this audit did not require running them.