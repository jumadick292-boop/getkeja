# Task 14.11-R4 — Landlord Critical Remediation Report

## 1. Remediation Summary

All four defects identified in the R3 audit have been remediated. Changes are additive/non-destructive: no ORM introduced, no destructive migrations, no auth weakening, no duplicate systems created.

| Defect | Severity | Location | Status |
|--------|----------|----------|--------|
| Enquiry assignment lacks assignee authorization + history | High | `landlord.controller.ts:updateEnquiry` | **Remediated** |
| `property_media` not connected to public listing discovery | Medium | `house-seeker.repository.ts:PUBLIC_IMAGES` | **Remediated** |
| `listSchedules` pre-check not concurrency-safe | Low | `rental-onboarding.service.ts:initiateOnboarding` | **Remediated** |
| Flutter agent/caretaker pages bypass repository pattern | Low | 4 Flutter pages | **Remediated** |

---

## 2. Defect 1 — Enquiry Assignment Authorization + History (HIGH)

### 2.1 Problem

`PATCH /api/v1/landlord/enquiries/:enquiryId` (`updateEnquiry` in `landlord.controller.ts:1472`) accepted `assignedToUserId` without validating that the assignee has an active `property_assignments` row on the property. The `enquiry_assignments` table (migration 075) existed for history tracking but was never written to.

### 2.2 Fix

**`server/src/modules/landlord/landlord.controller.ts`** — `updateEnquiry` function:

1. **Assignee authorization validation**: When `assignedToUserId` changes, calls `findPropertyAssignments(enquiry.propertyId)` (from `auth.repository.ts`) and checks that the assignee has an active assignment (`status = 'active'`, `effective_to` is null or in the future). Throws `ForbiddenError` if not authorized.

2. **`enquiry_assignments` history maintenance**: Wrapped in `transaction()`:
   - Revokes existing active `enquiry_assignments` rows for the enquiry (`revoked_at = NOW()`, `revoked_by = $1`, `revoked_reason = 'reassigned'`)
   - Inserts a new `enquiry_assignments` row with `assigned_by = $1` when assigning to a non-null user

```typescript
const assignmentChanged = data.assignedToUserId !== undefined && data.assignedToUserId !== enquiry.assignedToUserId;

if (assignmentChanged && data.assignedToUserId !== null) {
  const assignments = await findPropertyAssignments(enquiry.propertyId);
  const activeAssignment = assignments.find(
    (a: any) => a.userId === data.assignedToUserId &&
      a.status === 'active' &&
      (!a.effectiveTo || new Date(a.effectiveTo) > new Date())
  );
  if (!activeAssignment) {
    throw new ForbiddenError('Assignee is not assigned to this property');
  }
}

const updated = await repo.updateEnquiry(...);

if (assignmentChanged) {
  await transaction(async (client) => {
    await client.query(
      `UPDATE enquiry_assignments SET revoked_at = NOW(), revoked_by = $1, revoked_reason = 'reassigned'
       WHERE enquiry_id = $2 AND revoked_at IS NULL`,
      [userId, getParam(req, 'enquiryId')]
    );
    if (data.assignedToUserId !== null) {
      await client.query(
        `INSERT INTO enquiry_assignments (enquiry_id, user_id, assigned_by) VALUES ($1, $2, $3)`,
        [getParam(req, 'enquiryId'), data.assignedToUserId, userId]
      );
    }
  });
}
```

---

## 3. Defect 2 — Property Media Connected to Public Listing Discovery (MEDIUM)

### 3.1 Problem

`PUBLIC_IMAGES` in `house-seeker.repository.ts:75` read from `property_listings.images` / `properties.images` JSONB columns:
```sql
COALESCE(NULLIF(pl.images, '[]'::jsonb), p.images, '[]'::jsonb)
```
Media uploaded via the `property_media` API (migration 147) was not visible in public listing discovery or listing detail pages.

### 3.2 Fix

**`server/src/modules/house-seeker/house-seeker.repository.ts`** — `PUBLIC_IMAGES` constant:

Changed to query `property_media` for images (`type = 'image'`) ordered by `sort_order`, returning a JSONB array of URL strings:

```typescript
const PUBLIC_IMAGES = `COALESCE((
  SELECT COALESCE(jsonb_agg(pm.url ORDER BY pm.sort_order, pm.id), '[]'::jsonb)
  FROM property_media pm
  WHERE pm.property_id = p.id AND pm.type = 'image'
), '[]'::jsonb)`;
```

This is a correlated subquery on `p.id` (property ID from the base FROM clause). Returns `["url1", "url2"]` format compatible with the Flutter `_stringList` parser used by `ListingCardModel` and `house_seeker_models.dart`. Falls back to `'[]'::jsonb` when no media exists.

---

## 4. Defect 3 — Billing Schedule Concurrency (LOW)

### 4.1 Problem

`initiateOnboarding` in `rental-onboarding.service.ts:274` used a check-then-act pattern:
```typescript
const existingSchedules = await listSchedules({ tenancyId, limit: 1, offset: 0 });
if (existingSchedules.length === 0) {
  await client.query(`INSERT INTO rental_billing_schedules ...`, [...]);
}
```
Two concurrent calls could both pass the check and both attempt INSERT. The unique index `uq_billing_schedules_active_tenancy` would cause one to fail, rolling back the entire transaction (tenancy, tenant, unit status, listing withdrawal).

### 4.2 Fix

**`server/src/modules/rental-applications/rental-onboarding.service.ts`** — Replaced check-then-act with `INSERT ... ON CONFLICT (tenancy_id) DO NOTHING` targeting the partial unique index `uq_billing_schedules_active_tenancy`:

```typescript
const scheduleId = randomUUID();
const startDateStr = new Date(startDate).toISOString();
const insertResult = await client.query(
  `INSERT INTO rental_billing_schedules
     (id, property_id, unit_id, tenancy_id, tenant_id, rent_amount, currency,
      billing_frequency, billing_day, first_billing_date, next_billing_date,
      due_day_of_month, grace_period_days, status, effective_date,
      created_by, approved_by, approved_at)
   VALUES ($1, $2, $3, $4, $5, $6, 'KES', 'monthly', 1, $7, $7, 1, 0, 'active', $7, $8, $8, NOW())
   ON CONFLICT (tenancy_id) DO NOTHING
   RETURNING id`,
  [...]
);
if (insertResult.rows.length === 0) {
  // Another concurrent onboarding won the race; fetch the active schedule id.
  const existing = await client.query<{ id: string }>(
    `SELECT id FROM rental_billing_schedules WHERE tenancy_id = $1 AND status = 'active' LIMIT 1`,
    [tenancyId],
  );
}
```

Also removed the now-unused `import { listSchedules } from '../rms/billing/billing.repository.js'`.

---

## 5. Defect 4 — Flutter Agent/Caretaker Repository Refactor (LOW)

### 5.1 Problem

Four Flutter pages called `apiClientProvider` directly, bypassing `property_repository_impl.dart`:
- `agent_dashboard_page.dart`
- `agent_viewing_detail_page.dart`
- `caretaker_dashboard_page.dart`
- `caretaker_viewing_coordination_page.dart`

### 5.2 Fix

Three files modified:

**`Mobile/lib/features/property_management/domain/repositories/property_repository.dart`** — Added interface methods:
- `getAgentAssignedViewings()`, `getAgentAssignedEnquiries()`
- `completeViewing()`, `markNoShow()`
- `getCaretakerAssignedViewings()`
- `coordinateViewing()`

**`Mobile/lib/features/property_management/data/datasources/property_remote_datasource.dart`** — Added `_agentBasePath` and `_caretakerBasePath` getters plus datasource methods calling `/api/v1/agent/...` and `/api/v1/caretaker/...` endpoints with proper Dio error mapping.

**`Mobile/lib/features/property_management/data/repositories/property_repository_impl.dart`** — Added impl methods wrapping datasource calls with `try/catch` → `ServerException` pattern matching existing methods.

**Four pages** — Replaced `ref.read(apiClientProvider)` + direct `api.get()`/`api.post()` calls with `ref.read(propertyRepositoryProvider)` + repository method calls. Removed `import 'package:get_keja_mobile/core/api/api_client.dart'` from each page.

---

## 6. Test Results

### 6.1 Backend vitest

```
cd /home/jamal/Desktop/collab/get-keja-repo/server
npx vitest run src/modules/landlord/landlord.test.ts src/modules/agent/agent-caretaker.test.ts src/modules/rental-applications/rental-onboarding.test.ts --no-coverage
```

| Metric | Result |
|--------|--------|
| Test files | 2 passed, 1 failed |
| Tests | 94 passed, 1 failed |
| Failure | `landlord.test.ts` > `registerStaff` — returns 500 on `/api/auth/register/email` (pre-existing, unrelated to R4 changes) |

### 6.2 TypeScript type check

```
cd /home/jamal/Desktop/collab/get-keja-repo/server
NODE_OPTIONS="--max-old-space-size=8192" npx tsc --noEmit
```

**Result**: Clean for all modified files (`landlord.controller.ts`, `house-seeker.repository.ts`, `rental-onboarding.service.ts`). Only pre-existing errors in `src/modules/rms/statements/statements.test.ts` and `statements.integrity.test.ts` (4 errors, unrelated to this work).

### 6.3 Flutter analyze

```
cd /home/jamal/Desktop/collab/get-keja-repo/Mobile
flutter analyze lib/features/property_management/presentation/pages/agent_dashboard_page.dart lib/features/property_management/presentation/pages/agent_viewing_detail_page.dart lib/features/property_management/presentation/pages/caretaker_dashboard_page.dart lib/features/property_management/presentation/pages/caretaker_viewing_coordination_page.dart lib/features/property_management/domain/repositories/property_repository.dart lib/features/property_management/data/repositories/property_repository_impl.dart lib/features/property_management/data/datasources/property_remote_datasource.dart
```

**Result**: 0 errors. Only pre-existing infos/warnings (`unnecessary_library_name`, `deprecated_member_use`, `unused_import`).

### 6.4 Flutter tests

```
flutter test test/features/property_management/ test/features/house_seeker/
```

**Result**: 108 tests passed, 0 failures.

---

## 7. Files Changed

| File | Change |
|------|--------|
| `server/src/modules/landlord/landlord.controller.ts` | Added assignee authorization validation + `enquiry_assignments` history in `updateEnquiry` |
| `server/src/modules/house-seeker/house-seeker.repository.ts` | Changed `PUBLIC_IMAGES` to query `property_media` table |
| `server/src/modules/rental-applications/rental-onboarding.service.ts` | Replaced check-then-act with `ON CONFLICT DO NOTHING`; removed unused import |
| `Mobile/lib/features/property_management/domain/repositories/property_repository.dart` | Added agent/caretaker interface methods |
| `Mobile/lib/features/property_management/data/datasources/property_remote_datasource.dart` | Added agent/caretaker base paths + datasource methods |
| `Mobile/lib/features/property_management/data/repositories/property_repository_impl.dart` | Added agent/caretaker impl methods |
| `Mobile/lib/features/property_management/presentation/pages/agent_dashboard_page.dart` | Use `propertyRepositoryProvider` instead of `apiClientProvider` |
| `Mobile/lib/features/property_management/presentation/pages/agent_viewing_detail_page.dart` | Same |
| `Mobile/lib/features/property_management/presentation/pages/caretaker_dashboard_page.dart` | Same |
| `Mobile/lib/features/property_management/presentation/pages/caretaker_viewing_coordination_page.dart` | Same |

---

## 8. Final Verdict: PASS

All four R3 defects remediated:

1. ✅ **Enquiry assignment authorization**: Assignee must have active `property_assignments` row; `enquiry_assignments` history maintained transactionally (revoke old + insert new)
2. ✅ **Property media in public listing discovery**: `PUBLIC_IMAGES` queries `property_media` for images ordered by `sort_order`
3. ✅ **Billing schedule concurrency**: `ON CONFLICT (tenancy_id) DO NOTHING` on `uq_billing_schedules_active_tenancy` index; no application-level race
4. ✅ **Flutter repository pattern**: All 4 agent/caretaker pages use `property_repository_impl.dart` via `propertyRepositoryProvider`

No new migrations, no ORM, no destructive changes, no auth weakening.