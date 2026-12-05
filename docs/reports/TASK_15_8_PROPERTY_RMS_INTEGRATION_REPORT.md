# Task 15.8 — Property-to-RMS Integration Report

**Scope:** Integrate the operational path from a published listing through
enquiry → viewing → rental application → review → offer/proposal → acceptance →
RMS unit allocation → tenancy creation → tenant onboarding → RMS management,
honouring RMS-as-authoritative, no duplicate tenancy/tenant/invoice/payment
tables, no ORM, no SQL in controllers, and no git commits.

**Verdict: COMPLETE**

The end-to-end conversion path already existed and was sound; this task
audited it end to end, added the missing database-level concurrency guard and
tenancy audit trail, and added consolidated backend + Flutter coverage. No
duplicate operational tables were introduced and no existing flow was rewritten.

---

## 1. Summary
- Audited the full listing→tenancy path (Phase A).
- Confirmed inventory↔RMS mapping via `property_inventory_units.rms_unit_id`.
- Confirmed the application→decision→proposal→acceptance→approval→onboarding
  workflow and its idempotent, row-locked conversion service.
- Added migration `166_property_rms_integration_guards.sql`: a partial unique
  index guaranteeing one active tenancy per unit, plus a `tenancy_history`
  audit trigger.
- Added 24 backend integration tests and 13 Flutter logic tests.
- Verified advertised pricing never becomes contractual rent; deposits are not
  marked paid and no invoice is auto-created at conversion.

## 2. Phase A — Audit
A read-only audit mapped every stage. Key findings:
- Conversion service: `rental-onboarding.service.ts` `initiateOnboardingWithClient`
  (idempotent, `SELECT ... FOR UPDATE` on the unit, competing-approval and
  active-tenancy guards, participant seeding, unit→occupied, listing withdrawal,
  billing-schedule creation with `ON CONFLICT`).
- Trigger points: application `approve` action
  (`rental-application.service.ts:495-497`) and `POST /applications/:id/onboard`
  → `retryOnboarding` (manager-scoped).
- Role authority: `getManagerScope` with
  `APPROVAL_ASSIGNMENT_TYPES = {property_manager, letting_agent}`
  (`rental-application.repository.ts:180`); caretakers excluded.

## 3. Phase B — Inventory ↔ RMS mapping
- `units` (RMS, migration 042) is the canonical rentable record.
- `property_inventory_units.rms_unit_id` (migration 164) links an inventory unit
  to its RMS unit; partial unique index `uq_property_inventory_units_active_rms`
  prevents double-mapping. No mapping/allocation duplication was added.
- Test: inventory unit `rms_unit_id` equals the tenancy's `unit_id`.

## 4. Phase C — Application → decision workflow
- Lifecycle: `rental-application.lifecycle.ts` (submit → under_review →
  shortlisted/negotiation/proposal_sent → approved/rejected/withdrawn).
- Proposals: `rental_proposals` (077, +097 `rental_application_id`); landlord
  create/send/accept/confirm via `landlord.controller.ts`; seeker accept via
  house-seeker `respond`.
- Acceptance alone never creates a tenancy (verified by test).

## 5. Phase D — Transactional idempotent conversion
- `initiateOnboarding` wraps `initiateOnboardingWithClient` in a transaction.
- Idempotent: an application already carrying `tenancy_id` returns the existing
  tenancy (`alreadyOnboarded: true`).
- Race-safe: serialises on the application row then the unit row (`FOR UPDATE`).
- **New:** DB partial unique index `uq_tenancies_active_unit`
  (`tenancies(unit_id) WHERE status='active'`) is the authoritative backstop
  against any second concurrent active tenancy.
- Tests: idempotent retry, DB rejection of a second active tenancy, competing
  approved application rejected (409), billing schedule created exactly once.

## 6. Phase E — Tenant onboarding + RMS handover
- On approval: tenancy (status `active`) + `tenants` row (linked `user_id`,
  `tenancy_id`) + `primary_tenant` participant + unit `occupied` + listing
  withdrawn + billing schedule.
- No tenant invitation/email-activation flow exists; the tenant user is created
  via standard registration and linked at conversion (documented as a deferred
  enhancement, not a blocker).
- Test: created tenancy discoverable from the tenant record as `active`.

## 7. Phase F — Delegated role scoping
- Owners and active `property_manager` / `letting_agent` assignments may manage
  and convert; `caretaker`, `maintenance`, `security` and unrelated users may not.
- Tests: letting_agent and property_manager can approve/onboard; caretaker
  assignment yields `isManager=false`; unrelated seeker gets 403.

## 8. Phase G — Viewings
- `site_visits` (047) with `visit_status`
  (scheduled/confirmed/completed/cancelled/no_show/rescheduled), `hosted_by_user_id`,
  `outcome`, and `site_visit_history` audit.
- Viewings are independent of tenancy creation (test schedules → confirms →
  completes a viewing with no tenancy created).

## 9. Phase H — Advertised vs contractual pricing
- Contractual rent derives from approved (then proposed) amounts only; the
  advertised listing price is never used.
- Deposit starts unpaid; no invoice is auto-created at conversion.
- Backend tests assert tenancy rent = approved 40000 while listing advertises
  45000, `deposit_paid=false`, and zero invoices.
- Flutter `contractualRent()` mirrors the rule (advertised ignored).

## 10. Phase I — Flutter
- Added `presentation/state/conversion_logic.dart` (pure Dart):
  `canManageApplications`, `contractualRent`, `depositPaidAtConversion`,
  `initialTenancyStatus`, `isIdempotentRetry`.
- Existing operational screens (proposals, enquiries, site visits, property
  detail, inventory, pricing) remain in use; this task adds the gating/terms
  logic they rely on rather than duplicating screens.

## 11. Database changes
- `166_property_rms_integration_guards.sql` (applied):
  - `uq_tenancies_active_unit` partial unique index.
  - `record_tenancy_history()` trigger (AFTER INSERT OR UPDATE) writing
    `tenancy_history` (`created` / `status_changed` / `updated`).
- No new tenancy/tenant/invoice/payment/deposit/ledger tables.

## 12. Backend tests
`server/src/modules/rental-applications/task-15-8-integration.test.ts` — 24 tests:
submit creates no tenancy; acceptance alone creates none; approval without an
accepted proposal → 409; approval creates active tenancy+tenant; application
linked to tenancy; unit occupied only at conversion; listing withdrawn;
participant seeded; history audit row; contractual≠advertised rent; deposit
unpaid; no invoice; idempotent retry; DB rejects 2nd active tenancy; competing
approved rejected; billing schedule once; letting_agent/property_manager can
convert; caretaker excluded; unrelated seeker 403; inventory↔RMS mapping;
viewing independent; withdrawn cannot onboard; RMS tenant visibility.

## 13. Flutter tests
`Mobile/test/features/property_management/conversion_logic_test.dart` — 13 tests
across role gating, contractual-rent selection, and conversion invariants.

## 14. Verification
- `npm run migrate up` → applied `property_rms_integration_guards`.
- Backend: `task-15-8-integration.test.ts` 24/24 pass;
  `rental-application.test.ts` 44/44 pass (no regression).
- `tsc --noEmit`: 0 errors.
- Flutter: `conversion_logic_test.dart` 13/13 pass; full
  `test/features/property_management/` 79/79 pass.
- `flutter analyze` on new files: no issues.

## 15. Constraints honoured
- RMS authoritative; no duplicate operational tables.
- No ORM; raw SQL confined to repositories/services (none in controllers).
- No commits made.
- Advertised price never auto-becomes contractual rent.

## 16. Deferred / notes
- No tenant invitation/activation email flow (tenant linked at conversion via
  standard registration).
- Caretaker role enforces MFA at login (no access token without enrolment), so
  caretaker exclusion is proven at the authorization layer (`getManagerScope`)
  rather than via HTTP.
- Richer Flutter conversion screens can be layered on the new gating logic in a
  follow-up without backend changes.