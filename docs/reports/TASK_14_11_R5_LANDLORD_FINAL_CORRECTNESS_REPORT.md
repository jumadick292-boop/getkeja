# Task 14.11-R5 — Landlord Final Correctness Remediation Report

## 1. Remediation Summary

All R5 defects identified in the R4 audit have been remediated. Changes are additive/non-destructive: no ORM introduced, no destructive migrations, no auth weakening, no duplicate systems created.

| Defect | Severity | Location | Status |
|--------|----------|----------|--------|
| `updateEnquiry` authorization: owner short-circuit bypasses `enquiry.assign` permission | High | `landlord.controller.ts:assertPropertyAccess` | **Remediated** |
| `updateEnquiry` not atomic: assignment update + history not in single transaction | High | `landlord.controller.ts:updateEnquiry` | **Remediated** |
| `assertPropertyAccess` resource-scoped check uses wrong column alias | High | `landlord.controller.ts:assertPropertyAccess` | **Remediated** |
| Enquiry assignment rollback test FK violation on ghost UUID | Medium | `landlord-r2-integration.test.ts` rollback test | **Remediated** |
| R7 authorization tests missing property manager / letting agent coverage | Medium | `landlord-r2-integration.test.ts` | **Added** |

---

## 2. Defect 1 — Owner Short-Circuit Bypasses `enquiry.assign` Permission (HIGH)

### 2.1 Problem

`assertPropertyAccess` previously had an owner/landlord short-circuit that allowed property owners to bypass the explicit `enquiry.assign` permission check. This meant any property owner could assign enquiries even without the `enquiry.assign` permission on their role.

### 2.2 Fix

**`server/src/modules/landlord/landlord.controller.ts`** — `assertPropertyAccess` function:

Removed the owner short-circuit. Every caller must now:
1. Pass basic property access (`canAccessProperty`)
2. Hold the explicit `enquiry.assign` permission (`hasPermission`)
3. Be resource-scoped authorized: be the property owner OR hold an active `property_manager`/`letting_agent` assignment on the property

```typescript
if (requiredPermission) {
  const hasPerm = await authz.hasPermission(userId, requiredPermission);
  if (!hasPerm) {
    throw new ForbiddenError(`Permission '${requiredPermission}' required`);
  }
  const ownerships = await findPropertyOwnerships(propertyId);
  const isOwner = ownerships.some((o) => o.userId === userId && o.status === 'active');
  if (!isOwner) {
    const assignments = await findPropertyAssignments(propertyId);
    const isManagerOrAgent = assignments.some(
      (a) =>
        a.userId === userId &&
        a.status === 'active' &&
        (a.assignmentType === 'property_manager' || a.assignmentType === 'letting_agent'),
    );
    if (!isManagerOrAgent) {
      throw new ForbiddenError('Insufficient property access for this action');
    }
  }
}
```

`findPropertyAssignments` was also updated (`auth.repository.ts`) to include `effective_from` and `effective_to` columns.

---

## 3. Defect 2 — `updateEnquiry` Not Atomic (HIGH)

### 3.1 Problem

`updateEnquiry` performed the enquiry update and `enquiry_assignments` history maintenance outside a transaction. A failure between the two operations could leave the enquiry updated without corresponding history (or vice versa).

### 3.2 Fix

**`server/src/modules/landlord/landlord.controller.ts`** — `updateEnquiry` function:

Rewrapped the entire assignment change flow inside `transaction()`:
1. Re-reads and locks the enquiry row via `findEnquiryByIdWithClient` (`SELECT ... FOR UPDATE`)
2. Re-verifies property access with `enquiry.assign` permission on the locked row
3. Validates the assignee's active `property_assignments` row (letting_agent type, effective dates)
4. Updates the enquiry via `updateEnquiryWithClient`
5. Revokes previous active `enquiry_assignments` rows
6. Inserts new `enquiry_assignments` row

Also added `findEnquiryByIdWithClient` and `updateEnquiryWithClient` to `landlord.repository.ts` (using `PoolClient`), and `findPropertyAssignmentsWithClient` to `auth.repository.ts`.

---

## 4. Defect 3 — Wrong Column Alias in Resource-Scoped Check (HIGH)

### 4.1 Problem

`assertPropertyAccess` checked `a.assignment_type` (snake_case) but `findPropertyAssignments` returns `assignmentType` (camelCase alias). The column was always `undefined`, so every non-owner caller (property manager, letting agent) failed the resource-scoped check with 403 — even when they had valid assignments and the `enquiry.assign` permission.

### 4.2 Fix

Changed `a.assignment_type` to `a.assignmentType` in `assertPropertyAccess` (`landlord.controller.ts:51-55`).

---

## 5. Defect 4 — Rollback Test FK Violation on Ghost UUID (MEDIUM)

### 5.1 Problem

The R7 rollback test inserted a ghost UUID (`00000000-0000-0000-0000-000000000000`) into `property_assignments`, but `property_assignments.user_id` has a foreign key to `users(id)`. The INSERT itself failed before the endpoint was ever called.

### 5.2 Fix

Rewrote the rollback test to use a real registered user who is NOT assigned as letting_agent on the property. The endpoint rejects with 403 (assignee not eligible), and the enquiry + history are verified unchanged.

---

## 6. Defect 5 — Missing R7 Authorization Test Coverage (MEDIUM)

### 5.1 Problem

The R7 authorization test suite lacked coverage for property managers and letting agents with valid `enquiry.assign` permission and valid property assignments.

### 5.2 Fix

Added 3 tests to `landlord-r2-integration.test.ts`:

- **R7.2** — Owner without `enquiry.assign` permission cannot assign (403)
- **R7.3** — Property manager with permission and valid assignment can assign (200)
- **R7.4** — Letting agent with permission and valid assignment can assign (200)

Migration 081 already grants `enquiry.assign` to `landlord`, `property_manager`, and `letting_agent` roles.

---

## 7. Test Results

### 7.1 Backend vitest — `landlord-r2-integration.test.ts`

```
cd /home/jamal/Desktop/collab/get-keja-repo/server
NODE_OPTIONS="--max-old-space-size=8192" npx vitest run src/modules/landlord/landlord-r2-integration.test.ts --no-coverage
```

| Metric | Result |
|--------|--------|
| Test files | 1 passed |
| Tests | 46 passed, 0 failed |

All 4 previously failing R7 tests now pass:
- R7.2: owner without `enquiry.assign` → 403 ✅
- R7.3: property manager with permission → 200 ✅
- R7.4: letting agent with permission → 200 ✅
- R7 rollback: invalid assignee rejected, data unchanged ✅

### 7.2 TypeScript type check

```
cd /home/jamal/Desktop/collab/get-keja-repo/server
NODE_OPTIONS="--max-old-space-size=8192" npx tsc --noEmit
```

**Result**: Clean for all modified files (`landlord.controller.ts`, `landlord.repository.ts`, `auth.repository.ts`). Only pre-existing errors in `src/modules/rms/statements/statements.test.ts` and `statements.integrity.test.ts` (5 errors, unrelated to this work).

---

## 8. Files Changed

| File | Change |
|------|--------|
| `server/src/modules/landlord/landlord.controller.ts` | Removed owner short-circuit in `assertPropertyAccess`; rewrote `updateEnquiry` inside `transaction()` with row locking, assignee validation, atomic history revoke+insert; fixed `assignment_type` → `assignmentType` column alias |
| `server/src/modules/landlord/landlord.repository.ts` | Added `findEnquiryByIdWithClient` (`SELECT ... FOR UPDATE`), `updateEnquiryWithClient` |
| `server/src/modules/auth/auth.repository.ts` | `findPropertyAssignments` includes `effective_from`/`effective_to`; added `findPropertyAssignmentsWithClient` |
| `server/src/modules/landlord/landlord-r2-integration.test.ts` | Added R7.2/R7.3/R7.4 authorization tests; fixed rollback test (real user instead of ghost UUID); updated `afterAll` cleanup |

---

## 9. Final Verdict: PASS

All R5 defects remediated:

1. ✅ **Owner short-circuit removed**: Every caller must hold `enquiry.assign` permission AND be resource-scoped authorized
2. ✅ **Atomic update**: `updateEnquiry` wrapped in `transaction()` with `SELECT ... FOR UPDATE` row locking
3. ✅ **Column alias fixed**: `assertPropertyAccess` uses `a.assignmentType` matching repository output
4. ✅ **Rollback test fixed**: Uses real user instead of ghost UUID violating FK
5. ✅ **R7 authorization coverage**: R7.2/R7.3/R7.4 tests for owner denial, property manager, letting agent

No new migrations, no ORM, no destructive changes, no auth weakening. All 46 integration tests pass. Changes are uncommitted per instructions.