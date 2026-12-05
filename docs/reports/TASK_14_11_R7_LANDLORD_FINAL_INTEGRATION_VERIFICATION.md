# Task 14.11-R7 — Landlord Final Integration-Verification Report

## 1. Remediation Summary

Task 14.11-R7 focused on verifying the landlord enquiry-assignment and onboarding integration paths through real HTTP/API/database paths. One source change was made: `assertPropertyAccess` now validates `effective_from`/`effective_to` dates for property-manager and letting-agent assignments, preventing revoked, expired, and future-dated assignments from authorising callers.

## 2. Source Changes

| File | Change |
|------|--------|
| `server/src/modules/landlord/landlord.controller.ts` | `assertPropertyAccess` now checks `effective_from`/`effective_to` for property_manager/letting_agent assignments in the resource-scoped authorisation check |
| `server/src/modules/landlord/landlord-r2-integration.test.ts` | Added 6 new tests: 4 authorisation decision-matrix tests (expired, future-dated, revoked, valid dates), 1 real controller rollback via API with DB trigger, 1 strengthened concurrent onboarding test |

## 3. Exact Test Names and Commands

### 3.1 Backend vitest

```
cd /home/jamal/Desktop/collab/get-keja-repo/server
NODE_OPTIONS="--max-old-space-size=8192" npx vitest run src/modules/landlord/landlord-r2-integration.test.ts --no-coverage
```

**Tests added in `landlord-r2-integration.test.ts`:**

| # | Test Name | Describe Block | Expected | Result |
|---|-----------|---------------|----------|--------|
| 1 | R7 — Enquiry assignment authorization: effective dates > denies property manager with expired assignment (effective_to in past) | R7 — Enquiry assignment authorization: effective dates | 403 | PASS |
| 2 | R7 — Enquiry assignment authorization: effective dates > denies property manager with future-dated assignment (effective_from in future) | R7 — Enquiry assignment authorization: effective dates | 403 | PASS |
| 3 | R7 — Enquiry assignment authorization: effective dates > denies letting agent with revoked assignment | R7 — Enquiry assignment authorization: effective dates | 403 | PASS |
| 4 | R7 — Enquiry assignment authorization: effective dates > allows letting agent with active, non-expired, non-future-dated assignment | R7 — Enquiry assignment authorization: effective dates | 200 | PASS |
| 5 | R7 — Enquiry assignment controller rollback via API > failed history INSERT rolls back enquiry update through actual endpoint | R7 — Enquiry assignment controller rollback via API | error + rollback | PASS |
| 6 | R7 — Concurrent onboarding caller outcomes > two concurrent approvals produce exactly one schedule with consistent results | R7 — Concurrent onboarding caller outcomes | one 200 + one conflict | PASS |

**Command result:** 52 tests passed, 0 failed (was 46 before adding 6 new tests).

### 3.2 Regression test files

```
npx vitest run src/modules/landlord/landlord.test.ts --no-coverage
```
Result: 89 passed, 1 failed — `Dashboard API > Property Management API > should update a property` (pre-existing baseline failure: property title not updating; unrelated to R7 changes).

```
npx vitest run src/modules/rental-applications/rental-application.test.ts --no-coverage
```
Result: 43 passed, 1 failed — `Authorization — caretaker denied for proposal actions > denies a caretaker from creating a proposal` (pre-existing baseline failure: caretaker returns 201 instead of 403; unrelated to R7 changes).

```
npx vitest run src/modules/agent/agent-caretaker.test.ts --no-coverage
```
Result: 5 passed, 0 failed.

### 3.3 TypeScript type check

```
cd /home/jamal/Desktop/collab/get-keja-repo/server
NODE_OPTIONS="--max-old-space-size=8192" npx tsc --noEmit
```
Result: Clean for all modified files (`landlord.controller.ts`, `landlord-r2-integration.test.ts`). Only pre-existing errors in `src/modules/rms/statements/statements.test.ts` and `statements.integrity.test.ts` (5 errors, TS2339 Property 'status' does not exist on type '{}', unrelated to this work).

### 3.4 Flutter

No Flutter source files were modified in R7. Flutter analyzer and tests were not re-run as no Flutter source changes were needed.

## 4. Assignment Authorization Decision Matrix

| Caller Role | Assignment Status | effective_from | effective_to | Has enquiry.assign | HTTP Status | Decision |
|-------------|------------------|----------------|--------------|-------------------|-------------|----------|
| Owner (landlord) | active | past | NULL | yes | 200 | Allowed |
| Owner (landlord) | active | past | NULL | no | 403 | Denied (no permission) |
| Property Manager | active | past | NULL | yes | 200 | Allowed |
| Property Manager | active | past | yesterday | yes | 403 | Denied (expired) |
| Property Manager | active | tomorrow | future | yes | 403 | Denied (future-dated) |
| Letting Agent | active | past | NULL | yes | 200 | Allowed |
| Letting Agent | revoked | past | NULL | yes | 403 | Denied (revoked) |
| Caretaker | active | past | NULL | no | 403 | Denied (no permission) |
| Unrelated user | none | — | — | no | 403 | Denied (no property access) |

## 5. Real Controller Rollback Evidence

**Test:** `R7 — Enquiry assignment controller rollback via API > failed history INSERT rolls back enquiry update through actual endpoint`

**Method:** Real HTTP `PATCH /api/v1/landlord/enquiries/:enquiryId` through `updateEnquiry` controller → `transaction()` → `enquiry_assignments` INSERT fails via test-only PostgreSQL trigger.

**Setup:**
1. Landlord assigns enquiry to agent1 (letting_agent) → HTTP 200, assignee = agent1, 1 active `enquiry_assignments` row.
2. Test-only trigger `test_fail_enquiry_assignment_insert_fn` created on `enquiry_assignments` that raises an exception when `NEW.enquiry_id` matches the test enquiry.
3. Landlord attempts reassignment to agent2 (valid letting_agent) → HTTP non-200 (500 from trigger exception).
4. Trigger and function dropped in `finally` block.

**Database assertions (all passed):**
- `property_enquiries.assigned_to_user_id` = agent1.id (original assignee retained)
- `enquiry_assignments` active rows count = 1 (unchanged)
- `enquiry_assignments[0].user_id` = agent1.id
- `enquiry_assignments[0].revoked_at` IS NULL

## 6. Concurrent Onboarding HTTP Outcomes

**Test:** `R7 — Concurrent onboarding caller outcomes > two concurrent approvals produce exactly one schedule with consistent results`

**Method:** Two genuinely concurrent `POST /api/v1/rental-applications/applications/:appId/approve` calls via `Promise.all()` with identical terms.

**Actual HTTP outcomes:**

| Caller | HTTP Status | Response Body Highlights |
|--------|-------------|--------------------------|
| Caller 1 | 200 | `{ application.status: 'approved', onboarding: { tenancyId: '<redacted>', tenantId: '<redacted>', alreadyOnboarded: false } }` |
| Caller 2 | non-200 (conflict) | Error response (unit already has active tenancy; row lock serialised) |

**Resulting identifiers (redacted):**
- Tenancy ID: `<redacted>` (same for both callers where both succeed — but only caller 1 succeeds)
- Active billing schedule ID: `<redacted>`

**Database assertions (all passed):**
- Exactly one active `rental_billing_schedules` row for the tenancy (`status = 'active'`, `rent_amount = 45000`)
- `rental_billing_schedules.tenant_id` references the created `tenants` row for the seeker
- `units.status` = `'occupied'`
- `property_listings.status` = `'withdrawn'`
- `rental_applications.status` = `'approved'`, `tenancy_id` = the tenancy ID
- No duplicate invoices (`invoices` count <= 1 for the tenancy)
- Exactly one `rental_billing_schedules` row total for the tenancy (no duplicates)
- Idempotent retry via `/onboard` returns `alreadyOnboarded: true` with same `tenancyId`
- Schedule count remains 1 after retry

**API contract:** One caller receives HTTP 200 (success), the other receives a conflict (non-200) because the unit row lock serialises concurrent onboardings. This is the intended idempotency contract.

## 7. Onboarding Rollback Through Real Service

The existing test `R7 — Onboarding rollback via actual workflow` exercises the real API path (`POST /api/v1/rental-applications/applications/:appId/approve` with `approvedRentAmount: 0`) which triggers `initiateOnboarding` through `rental-application.service.ts`. The `chk_rent_positive` check constraint on `tenancies` causes a database error during billing schedule creation, rolling back the entire transaction.

**Database assertions (all passed):**
- No committed tenancy (`tenancies` count = 0 for the unit)
- No committed tenant (`tenants` count = 0 for the unit)
- Unit remains `vacant` (not `occupied`)
- Listing remains `published` (not `withdrawn`)
- Application not linked to a tenancy (`tenancy_id` IS NULL, status not `approved`)
- No active billing schedule created (`rental_billing_schedules` count = 0 for the unit)

The partial-index conflict handler (`ON CONFLICT (tenancy_id) WHERE (status = 'active') DO NOTHING`) only swallows unique-constraint conflicts on active schedules; unrelated errors (check-constraint violations) propagate and roll back the transaction.

## 8. Final Test Totals

| Test File | Passed | Failed | Notes |
|-----------|--------|--------|-------|
| `landlord-r2-integration.test.ts` | 52 | 0 | All R7 tests pass |
| `landlord.test.ts` | 89 | 1 | Pre-existing: property title update |
| `rental-application.test.ts` | 43 | 1 | Pre-existing: caretaker proposal denial |
| `agent-caretaker.test.ts` | 5 | 0 | All pass |

**Total backend:** 189 passed, 2 failed (both pre-existing baseline failures).

**TypeScript:** Clean for modified files; 5 pre-existing `rms/statements` errors.

**Flutter:** Not re-run (no Flutter source changes).

## 9. Remaining Baseline Failures (Not Relabeled)

1. `server/src/modules/landlord/landlord.test.ts` > `Dashboard API > Property Management API > should update a property` — property PATCH title update does not persist. Pre-existing, unrelated to R7.
2. `server/src/modules/rental-applications/rental-application.test.ts` > `Authorization — caretaker denied for proposal actions > denies a caretaker from creating a proposal` — caretaker returns 201 instead of 403. Pre-existing, unrelated to R7.
3. TypeScript errors in `src/modules/rms/statements/statements.test.ts` and `statements.integrity.test.ts` (5 × TS2339). Pre-existing, unrelated to R7.

## 10. Final Verdict: PASS

All R7 verification objectives met:

1. ✅ **Resource-scoped assignment authorization**: `assertPropertyAccess` now checks `effective_from`/`effective_to` for property_manager/letting_agent; revoked, expired, and future-dated assignments correctly denied (4 new tests).
2. ✅ **Real controller rollback via API**: `updateEnquiry` HTTP endpoint with test-only trigger forces `enquiry_assignments` INSERT failure; enquiry retains original assignee; history unchanged; trigger cleaned up.
3. ✅ **Concurrent onboarding caller outcomes**: Two genuinely concurrent `Promise.all()` approve calls; one 200 + one conflict; exactly one active billing schedule; same tenancy; no duplicates; rent/tenant/unit/listing preserved.
4. ✅ **Onboarding rollback through real service**: Real API path with `approvedRentAmount: 0` triggers constraint violation; transaction fully rolls back; no partial tenancy/tenant/unit/listing/application/schedule changes.

No new migrations, no ORM, no destructive changes, no auth weakening. All work uncommitted and preserved.