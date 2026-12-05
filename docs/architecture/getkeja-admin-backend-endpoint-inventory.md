# Get Keja Admin Backend Endpoint Inventory

## Scope and evidence rules

This is a read-only, source-led inventory of administrative operations registered
by `server/src`. It distinguishes route discovery from proof that an endpoint
works. No backend/frontend implementation was changed, no tests were run for
this phase, and no database or live service was accessed. The checked-in test
files and the prior Phase 9A results are cited as evidence, not represented as
new Phase 9B executions.

An endpoint is included when its route or service explicitly grants access to
administrative roles/permissions, exposes administrative data, or performs an
administrative operation. Ordinary owner/provider/customer endpoints are not
counted just because an administrator could also use them while holding an
unrelated property or organization relationship. Conditional administrative
access is called out separately.

Status definitions used in the endpoint matrix:

- **VERIFIED** — credible request/response behavior was exercised against the
  actual backend in an isolated environment.
- **PARTIAL** — implementation and an applicable checked-in test or prior
  service-level result exist, but full endpoint behavior or authorization was
  not verified in this phase.
- **UNVERIFIED** — source route exists, but no credible applicable behavioral
  evidence was found.
- **BROKEN** — source demonstrates an implementation defect affecting the
  endpoint.
- **NOT APPLICABLE** — endpoint is not an administrative operation.

## Repository snapshot and route counts

- Repository: `/home/jamal/Desktop/collab/get-keja-repo`
- Branch: `main`
- Baseline status before this report:
  - 231 unstaged modified paths, 1 unstaged deletion, 356 untracked paths.
  - 6 staged Mobile renames: 2 `R ` and 4 `RM` worktree states.
  - `git diff --cached --name-status` showed exactly six `R100` renames.
- No staging/index operation was performed. The staged rename set is recorded
  at the end of this report for final comparison.

Runtime route composition is in [`server/src/app.ts`](../../server/src/app.ts):

- The auth router is mounted at `/api/v1/auth` and the legacy alias `/api/auth`.
- The profile router is mounted at `/api/v1/profile` and `/api/profile`.
- The remaining application routers are mounted at their `/api/v1/...` paths.
- There is no root `/api/v1/admin` router. Admin operations are distributed
  across auth, profile, landlord, complaints, reviews, payments, moving and RMS.
- Auth subrouters (account, roles/permissions, audit, sessions, organizations,
  notifications and resources) are nested by [`auth.routes.ts`](../../server/src/modules/auth/auth.routes.ts).

A TypeScript AST count of the mounted route modules found **954 declared
router-method calls in 40 route files**. Expanding the two auth mounts adds 155
registrations; expanding the two profile mounts adds 40; `/health` and `/ready`
add 2. Thus the source contains **1,151 effective route-method registrations**
under the application's mount graph, including both aliases. This is a source
registration count, not a claim that every route has been behavior-tested.

The administrative endpoint matrix below contains **106 unique method/path
templates** after deduplicating aliases. The auth and profile aliases expand
those to **129 effective Admin-capable registrations**. For route templates
with aliases, the table gives the local path and the mount prefixes above; all
applicable methods are registered under each prefix.

| Management area | Unique templates | Effective registrations |
|---|---:|---:|
| Auth user, role, permission and audit administration | 16 | 32 |
| Profile and organization verification | 7 | 14 |
| Listing moderation | 7 | 7 |
| Complaints | 7 | 7 |
| Review moderation | 2 | 2 |
| Payment administration | 3 | 3 |
| Moving tax administration | 1 | 1 |
| RMS financial administration | 63 | 63 |
| **Total** | **106** | **129** |

RMS breakdown: arrears 17, expenses 16, utilities 7, statements 8,
reconciliation 11, receipts 2 and finance ledger 2. Billing has no
platform/system/financial-admin override.

## Permission and role evidence

Do not treat labels or client-side guards as authorization evidence:

- The Admin permission IDs `admin.users.view`, `admin.users.suspend`,
  `admin.roles.manage`, `admin.permissions.manage` and `admin.audit.view` are
  seeded by [`037_seed_permissions.sql`](../../server/src/db/migrations/037_seed_permissions.sql).
- Platform/system role definitions and role-permission grants are in
  [`036_add_platform_roles.sql`](../../server/src/db/migrations/036_add_platform_roles.sql)
  and [`038_seed_role_permissions.sql`](../../server/src/db/migrations/038_seed_role_permissions.sql).
  `platform_admin` is seeded for admin/platform/financial categories;
  `financial_admin` receives financial-category permissions; `moderator`,
  `support_admin`, `security_admin` and `compliance_officer` are distinct
  system roles with narrower seeded grants.
- `property.moderate` is defined and granted to the moderator role in
  [`169_listing_moderation.sql`](../../server/src/db/migrations/169_listing_moderation.sql).
- `review.moderate` and `complaint.manage` are defined and granted to
  `platform_admin`/`super_admin` in
  [`129_provider_reviews.sql`](../../server/src/db/migrations/129_provider_reviews.sql).
- `requireSystemRole` calls `authz.hasSystemRole`; the repository predicate
  checks for any active, unexpired, unrevoked **global** assignment whose role
  has `is_system=true` ([`authorization.middleware.ts`](../../server/src/modules/auth/authorization.middleware.ts),
  [`auth.repository.ts`](../../server/src/modules/auth/auth.repository.ts)).
  It does not distinguish `security_admin`, `moderator`, `support_admin`,
  `financial_admin`, `compliance_officer` or `super_admin`.
- `finance.unmatched.manage` and `finance.reversals.manage` are referenced by
  payment controllers and tests, but were not found in migrations or seeded
  permission definitions. The Admin permission-management API can create
  permission records dynamically; therefore the routes are conditional on
  external/dynamic provisioning and are not enabled by the checked-in seed set.

## Endpoint matrix

For the tables below, response schemas are not separately validated by the
server. Responses are the handler/service JSON shapes shown; the cited route,
controller and service files are the contract source. “Test evidence” names
checked-in tests; unless explicitly identified as a prior result, those tests
were not run in Phase 9B.

### Auth: user administration, roles, permissions and authorization audit

Effective prefixes for every local path in this subsection:
`/api/v1/auth` and `/api/auth`.

The role router applies `requireAuth` and `admin.roles.manage` to all rows in
the role/permission/audit table. Individual controller checks additionally
require `admin.permissions.manage` for permission changes and
`admin.audit.view` for audit retrieval. System-role creation/change/assignment
and role deletion have `super_admin` restrictions. Route definitions are in
[`admin.routes.ts`](../../server/src/modules/auth/admin.routes.ts), handlers in
[`admin.controller.ts`](../../server/src/modules/auth/admin.controller.ts),
schemas in [`auth.schema.ts`](../../server/src/modules/auth/auth.schema.ts),
and persistence in [`auth.repository.ts`](../../server/src/modules/auth/auth.repository.ts).

| Method and local path | Operation / request and response | Persistent effect and audit | Frontend consumer | Evidence / status / risk |
|---|---|---|---|---|
| `GET /admin/roles` | List roles; response `{ roles }`. | Read roles and role metadata. | Admin Overview and Access page. | `task-1d-admin-alias.integration.test.ts` exists; prior frontend tests are mocked. **PARTIAL / Low**. |
| `POST /admin/roles` | Create role; `createRoleSchema` accepts `id`, `name`, optional `description`, `isSystem`, `isPubliclyAssignable`; returns `{ role }` with 201. | Inserts role, then records `role_created` authorization-audit event separately. | Access page. | Alias integration test exists; no Phase 9B run. **PARTIAL / Medium**: write and audit are not atomic. |
| `PATCH /admin/roles/:roleId` | Update name, description or public assignability; `updateRoleSchema`; returns `{ role }`. | Updates role, then records `role_updated` separately. | Access page. | Same test evidence. **PARTIAL / Medium**: no role-ID schema; audit/cache behavior needs route-level verification. |
| `DELETE /admin/roles/:roleId` | Delete a non-system role; no request body; returns `{ success: true }`. Only `super_admin` may delete. | Deletes role, then records `role_deleted` separately. | No Admin delete-role control. | Alias test checks denial for ordinary user; no Phase 9B run. **PARTIAL / Medium**. |
| `GET /admin/roles/:roleId/permissions` | Read role-permission mapping; response `{ permissions }`. | Read only. | Access page and user drawer. | Alias test source and mocked frontend tests. **PARTIAL / Low**. |
| `POST /admin/roles/:roleId/permissions/:permissionId` | Assign one permission; returns `{ success: true }`. Requires `admin.permissions.manage`. | Inserts role-permission mapping, then audits separately. | No single-permission mutation control; Access page uses bulk replace. | Alias integration test source. **PARTIAL / Medium**: route has no explicit parameter schema. |
| `DELETE /admin/roles/:roleId/permissions/:permissionId` | Remove one permission; returns `{ success: true }`. Requires `admin.permissions.manage`; only super admin can alter system roles. | Deletes mapping, then audits separately. | No single-permission mutation control. | Alias integration test source. **PARTIAL / Medium**: route has no explicit parameter schema. |
| `PUT /admin/roles/:roleId/permissions` | Replace permission set with `{ permissionIds: string[] }`; returns `{ success: true }`. | Replaces role-permission rows, then audits separately. | Access page. | Alias test source and mocked frontend regression. **PARTIAL / Medium**: no route-level Zod body schema; permission cache invalidation for all role members is not evident. |
| `GET /admin/permissions` | List permission definitions; response `{ permissions }`. | Read only. | Access page and user drawer. | Alias integration test source; mocked UI tests. **PARTIAL / Low**. |
| `POST /admin/permissions` | Create permission; `createPermissionSchema` accepts `id`, `name`, optional `description`, `category`, optional `isSystem`; returns `{ permission }` with 201. | Inserts permission then audits separately; only super admin may create system permission. | No Admin permission-creation UI. | Alias integration test source. **PARTIAL / Medium**. |
| `POST /admin/users/:targetUserId/roles` | Assign `{ roleId, scope?, organizationId?, resourceType?, resourceId?, expiresAt? }`; response `{ assignment }` with 201. | Writes `role_assignments`; global roles also update `user_roles`; invalidates target cache; audits afterward. | No role-assignment mutation UI. | `task-1c-mfa-http-authorization.integration.test.ts` source covers assignments; Phase 9C run stopped at the shared MFA-proof fixture before protected requests. **PARTIAL / Medium**: no target parameter schema and no explicit self-target restriction for non-system roles. |
| `DELETE /admin/users/:targetUserId/roles/:assignmentId` | Revoke assignment; returns `{ success: true }`. | Revokes assignment; removes unused global mirror; invalidates target cache; audits afterward. | No role-assignment mutation UI. | Same integration test; Phase 9C run stopped at the shared MFA-proof fixture. **PARTIAL / Medium**: no parameter schema; multi-write/audit sequence is not transactional. |
| `GET /admin/audit` | Query accepts optional `userId`, `sessionId`, `decision`, `permissionId`, `resourceType`, `resourceId`, `organizationId`, `fromDate`, `toDate`, `limit`, `offset`; response `{ events }`. | Reads authorization audit events; no mutation. | Audit page and Overview. | `task-1d-admin-alias.integration.test.ts` source; mocked filter/pagination tests. **PARTIAL / Low**: this is authorization audit, not a complete platform activity log. |
| `GET /admin/users` | Query accepts optional search/status/limit/offset; list response contains id, email, names, account status, verification/MFA flags and timestamps. Requires `admin.users.view`. | Read users. | Admin Overview and Users page. | `account.service.test.ts` plus mocked UI coverage; prior Phase 9A backend account suite: 13 passed (service-level, not this HTTP route). **PARTIAL / Low**. |
| `GET /admin/users/:targetUserId` | UUID parameter; returns account detail, roles and `{ provider, verified }` login-method metadata. Requires `admin.users.view`. | Reads user and login-identity provider/verification metadata; raw identifiers are excluded. | User drawer/direct user route. | Prior Phase 9A account-service test passed within 13 tests; mocked drawer test passed in the prior 21-test focused frontend run. **PARTIAL / Low**: no live HTTP route verification. |
| `PATCH /admin/users/:targetUserId/status` | UUID parameter and `{ action, reason }`; action is suspend/reinstate/lock/unlock/deactivate/reactivate, reason 3–500 chars. Requires `admin.users.suspend`; response contains resulting account status. | User update and critical `security_events` row are in one DB transaction; destructive statuses revoke sessions afterward. Self-target and non-super modification of super-admin are rejected. | User drawer/direct user route. | Account service tests and admin alias test source; Phase 9C alias HTTP test was blocked before the protected request; frontend is mocked. **PARTIAL / Low**: live session revocation not tested. |

`auditAdminMutation` writes after the main role/permission/assignment change using
a separate repository call. An audit-write failure can therefore follow a
committed mutation while the request returns an error. The `setRolePermissions`
route also lacks an input schema; malformed `permissionIds` can fail during
iteration instead of returning a schema-validation response.

### Profile and organization verification

Effective prefixes for every local path: `/api/v1/profile` and `/api/profile`.
The router handlers call profile controllers/services/repositories; relevant
validation is attached in [`profile.routes.ts`](../../server/src/modules/profile/profile.routes.ts).
Every route uses `requireSystemRole`, not a named verification permission.
Document list/download routes concern sensitive identity material.

| Method and local path | Operation | Persistence / audit | Frontend consumer | Evidence / status / risk |
|---|---|---|---|---|
| `GET /admin/verification-queue` | List profile verification work. | Read profile/verification records. | None in Admin workspace. | `profile-capability.integration.test.ts` was attempted in Phase 9C; both tests stopped at MFA-proof fixture setup. **PARTIAL / High**: any system role passes the source gate; no HTTP role matrix result. |
| `GET /admin/profiles/:id/verification-documents` | List profile verification documents. | Read identity-document metadata. | None. | Same blocked integration run. **PARTIAL / High**: generic system-role gate exposes sensitive document metadata; no HTTP result. |
| `GET /admin/verification-documents/:documentId/download-url` | Issue verification-document download URL. | Reads document metadata/storage pointer; returns signed access URL. | None. | Route/controller/service source only; blocked integration fixture did not request the URL. **PARTIAL / High**. |
| `POST /admin/profiles/:id/review` | Review profile; validated review body. | Persists review decision through profile service; review persistence is transactional. | None. | `profile-capability.integration.test.ts` was blocked at MFA-proof fixture setup. **PARTIAL / High**: review authority is generic system-role access; no HTTP result. |
| `GET /admin/organization-verification-queue` | List organization verification work. | Read organization verification records. | None. | The Phase 9C profile integration run stopped before the protected request. **PARTIAL / High**: generic system-role gate; no HTTP result. |
| `GET /admin/organizations/:organizationId/verification-documents` | List organization verification documents. | Read sensitive organization documents. | None. | The Phase 9C profile integration run stopped before the protected request. **PARTIAL / High**: generic system-role gate; no HTTP result. |
| `POST /admin/organizations/:organizationId/review` | Review organization; validated review body. | Persists review outcome transactionally. | None. | `profile-capability.integration.test.ts` was blocked at MFA-proof fixture setup. **PARTIAL / High**: generic system-role gate; no HTTP result. |

Source proves all seven routes use the broad predicate; whether every system
role is intended to review identity material is not specified in the role
definitions. This is recorded as a least-privilege risk, not as a tested
unauthorized HTTP result.

### Listing moderation

Mount: `/api/v1/landlord`. The router applies authentication. Six moderation
operations require `property.moderate`; history is additionally guarded by the
moderation controller/service. Handlers are in
[`landlord.controller.ts`](../../server/src/modules/landlord/landlord.controller.ts),
with persistence in [`landlord.repository.ts`](../../server/src/modules/landlord/landlord.repository.ts).

| Method and path | Operation / validation | Persistence / audit | Frontend consumer | Evidence / status / risk |
|---|---|---|---|---|
| `POST /listings/:listingId/moderation/approve` | Approve pending listing. | Persists decision/history transactionally. | Moderator workspace; no Admin review action. | `task-16-11-moderation.test.ts` exists, not run. **PARTIAL / Low**. |
| `POST /listings/:listingId/moderation/reject` | Reject pending listing. | Persists decision/history transactionally. | Moderator workspace; no Admin review action. | Same test source. **PARTIAL / Low**. |
| `GET /listings/:listingId/moderation` | Read moderation history; controller/service authorizes moderation access. | Read history. | No Admin history view. | Same test source; not run. **PARTIAL / Medium**: route itself has no `requirePermission` declaration. |
| `GET /moderation/queue` | Moderation queue. | Read queue and total/pagination metadata. | Admin Overview only, and only when `property.moderate` is present; Moderator workspace also consumes queue. | `task-16-11-moderation.test.ts` and `admin-overview.test.tsx` exist; frontend test is mocked. **PARTIAL / Low**. |
| `GET /moderation/listings/:listingId` | Read moderation detail. | Read listing and moderation data. | Moderator workspace. | `task-16-11-moderation.test.ts` exists; not run. **PARTIAL / Low**. |
| `POST /moderation/bulk/approve` | Bulk approve; bounded validated listing IDs. | Per-item moderation decisions/history; items can commit independently. | Moderator workspace. | `task-16-13-bulk.test.ts` exists; not run. **PARTIAL / Medium**: batch is not all-or-nothing. |
| `POST /moderation/bulk/reject` | Bulk reject; bounded validated listing IDs. | Per-item moderation decisions/history; items can commit independently. | Moderator workspace. | Same test source. **PARTIAL / Medium**. |

`property.moderate` is granted to `moderator` by the checked-in migration. A
platform administrator is not automatically equivalent to a moderator; this
route is accessible only when the exact permission is granted.

### Complaints and support operations

Mount: `/api/v1/complaints`. All routes require authentication and apply route
schemas for IDs and request bodies. The service identifies platform admins by
`platform_admin` or `super_admin` role, not by the seeded `complaint.manage`
permission. See [`complaints.routes.ts`](../../server/src/modules/complaints/complaints.routes.ts),
[`complaints.service.ts`](../../server/src/modules/complaints/complaints.service.ts)
and [`complaints.repository.ts`](../../server/src/modules/complaints/complaints.repository.ts).

| Method and path | Operation | Persistence / audit | Frontend consumer | Evidence / status / risk |
|---|---|---|---|---|
| `GET /admin/queue` | Filtered admin queue; status/limit/offset query. | Read complaints and count. | None. | Two `complaints.authorization.test.ts` service tests passed for moderator/non-admin denial and platform-admin allowance; both authorization and repository are mocked. **PARTIAL / Medium**: no route, DB, or response contract was exercised. |
| `POST /:complaintId/assign` | Assign complaint to admin user. | Assignee update is a standalone pool query; no explicit audit/history event. | None. | Same test source. **PARTIAL / Medium**: assignment audit trail absent. |
| `POST /:complaintId/internal-notes` | Add private internal note. | Transactional note insert; not returned to non-admin actors. | None. | Same test source. **PARTIAL / Low**. |
| `GET /:complaintId` | Read detail when caller is customer, provider, or platform admin. | Read detail; internal notes included only for admin. | None. | Same test source. **PARTIAL / Low**. |
| `POST /:complaintId/messages` | Post actor-scoped message. | Transactional message insert. | None. | Same test source. **PARTIAL / Low**. |
| `POST /:complaintId/corrective-actions` | Add provider/admin corrective action; customer is denied. | Transactional corrective-action insert. | None. | Same test source. **PARTIAL / Low**. |
| `POST /:complaintId/status` | Apply lifecycle transition with optional reason/resolution data. | `updateStatus` uses a pool-level query while history/outbox writes use the transaction client. | None. | `complaints.authorization.test.ts` exists, not run. **BROKEN / Medium**: status may commit even if history/outbox transaction rolls back. |

### Reviews

Mount: `/api/v1/reviews`. The route uses the review controller/service and
repository; `POST` requires `review.moderate`, while `GET` permits that
permission to access review detail. The review migration grants the permission
to `platform_admin`/`super_admin`.

| Method and path | Operation / mutation | Frontend / evidence / status |
|---|---|---|
| `GET /:reviewId` | Read review detail, including for a moderator with `review.moderate`. | No Admin consumer; no dedicated moderation test found. **UNVERIFIED / Medium**. |
| `POST /:reviewId/moderate` | Validate review status/reason; persist moderation status/history transactionally. | No Admin consumer; no dedicated moderation test found. **UNVERIFIED / Medium**. |

Evidence: [`reviews.routes.ts`](../../server/src/modules/reviews/reviews.routes.ts),
[`reviews.service.ts`](../../server/src/modules/reviews/reviews.service.ts),
[`reviews.repository.ts`](../../server/src/modules/reviews/reviews.repository.ts).

### Payment administration

Mount: `/api/v1/payments`. The payment router requires authentication; the
controller performs `finance.unmatched.manage` or `finance.reversals.manage`
checks. These permissions were not found in migrations/seeds. There is no
Admin workspace consumer. Route/controller/service references:
[`payments.routes.ts`](../../server/src/modules/payments/payments.routes.ts),
[`payment.controller.ts`](../../server/src/modules/payments/payment.controller.ts),
[`payment.service.ts`](../../server/src/modules/payments/payment.service.ts).

| Method and path | Operation | Validation / persistence | Evidence / status / risk |
|---|---|---|---|
| `GET /unmatched` | List unmatched payment records; requires `finance.unmatched.manage`. | Controller-level authorization; no route-level Zod query schema. | `payment-extended.test.ts` failed 13/13 in Phase 9C before its intended authenticated workflows; 4 permission-cache tests passed but do not call this HTTP route. **PARTIAL / Medium**: permission not seeded; route behavior unverified. |
| `POST /unmatched/:unmatchedPaymentId/resolve` | Resolve unmatched payment; requires `finance.unmatched.manage`. | Required fields checked manually in controller; service mutation transactional. | Same Phase 9C test outcome. **PARTIAL / Medium**: permission not seeded; route body lacks Zod schema and endpoint result is unverified. |
| `POST /reversals` | Create payment reversal; requires `finance.reversals.manage`. | Required fields checked manually in controller; service mutation transactional. | Same Phase 9C test outcome. **PARTIAL / Medium**: permission not seeded; route body lacks Zod schema and endpoint result is unverified. |

The Admin permission-management API can create and grant these permission IDs,
but no checked-in default grant makes the payment administration operations
available automatically.

### Moving invoice tax

Mount: `/api/v1/moving/marketplace`.

| Method and path | Operation / request | Authorization and persistence | Frontend / evidence / status |
|---|---|---|---|
| `POST /invoices/:invoiceId/confirm-tax` | UUID invoice parameter; strict body with `status` (`tax_final` or `tax_exempt`), optional `taxRateId`, optional reason. | Service queries `user_roles` directly for `financial_admin` or `super_admin`, then transactionally records confirmation history. | `task-14-19-billing.test.ts` was attempted; all five cases failed at authenticated request setup with 401 before a confirm-tax authorization result. **BROKEN / High source risk; live behavior unverified**: direct legacy-mirror lookup ignores role-assignment expiry/revocation, bypassing canonical active-assignment checks. |

References: [`moving-marketplace.routes.ts`](../../server/src/modules/moving/marketplace/moving-marketplace.routes.ts),
[`moving-marketplace.service.ts`](../../server/src/modules/moving/marketplace/moving-marketplace.service.ts),
[`moving-billing.repository.ts`](../../server/src/modules/moving/billing/moving-billing.repository.ts).
The role-assignment mirror is maintained separately from expiry; therefore this
endpoint does not inherit the Phase 9A `hasSystemRole` expiry fix.

### RMS financial administration

All paths below are under `/api/v1/rms/...`, with no aliases. The listed
endpoint templates have a financial/system/platform administrator path; they
are not a claim that every neighboring RMS route is globally available to an
administrator. `G` means a global role path; `P` means the request is still
subject to property access. All cited test files exist but were not run in
Phase 9B. Service-level query shapes do not have response Zod schemas.

| Area and endpoint templates | Admin authorization / scope | Data effects and audit | Evidence / status / risk |
|---|---|---|---|
| **Arrears (17)** — `GET /summary`, `GET /invoices`, `GET /invoices/:invoiceId`, `GET /properties/:propertyId/summary`, `GET /tenancies/:tenancyId/summary`, `GET /ageing`, `POST /promises`, `POST /promises/:promiseId/respond`, `GET /promises`, `POST /disputes`, `GET /disputes`, `GET /disputes/:disputeId`, `POST /disputes/:disputeId/review`, `POST /disputes/:disputeId/withdraw`, `POST /reminders/generate`, `GET /reminders`, `GET /activity`. `GET /mine` is excluded as tenant-only. | `financial_admin || hasSystemRole`. Unfiltered reports/lists have global paths (G); property, invoice and dispute operations require property access (P). Tenant-first branches remain tenant-scoped. | Reads derived from invoices; promises/disputes/reminders write activity records and transactional outbox events as applicable. | Phase 9C `arrears.test.ts`: 14/15 failures; authenticated setup blocked by missing session MFA proof. **PARTIAL / High**: generic system-role check includes non-financial system roles; no endpoint role matrix verified. |
| **Expenses (16)** — `POST /`, `GET /`, `GET /reports`, `GET /suppliers`, `POST /suppliers`, `GET /schedules`, `POST /schedules`, `POST /schedules/:id/status`, `GET /:id`, `PATCH /:id`, `POST /:id/submit`, `POST /:id/approve`, `POST /:id/reject`, `POST /:id/cancel`, `POST /:id/payments`, `POST /:id/payments/:paymentId/reverse`. | `financial_admin || hasSystemRole` permits global suppliers, and unfiltered list/reports/schedules. Property-specific operations require `canAccessProperty` before the admin path (P). | Expenses, approvals, payments and reversals use transactional accounting/activity mechanisms; exact endpoint results are service DTOs. | Phase 9C `expenses.security.test.ts` and `expenses.reversal.test.ts`: 9/9 failures, blocked at authenticated setup. **PARTIAL / High**: generic system-role access; property scope remains on scoped actions; no route role matrix verified. |
| **Utilities (7)** — `GET /configurations`, `POST /providers`, `PATCH /providers/:id`, `POST /providers/:id/status`, `GET /accounts`, `GET /meters`, `GET /groups`. | Global `financial_admin || hasSystemRole`; provider writes additionally accept landlord role. Account listing is filtered for ordinary users but returns all for admin roles. | Registry/configuration reads; provider status/profile writes; account list contains masked references. Sensitive account reveal is not in this global-role subset and requires property management. | Phase 9C `utilities.registry.test.ts` and `utilities.readings.test.ts`: 16/16 failures, blocked at authenticated setup. **PARTIAL / High**: broad system-role access to finance-adjacent data and provider configuration; no route role matrix verified. |
| **Statements (8)** — `GET /dashboard`, `POST /preview`, `POST /`, `GET /`, `GET /:id`, `GET /:id/transactions`, `GET /:id/reconciliation`, `GET /:id/export`. | `financial_admin || hasSystemRole`. Dashboard/history/detail/reconciliation/export include admin paths; property-scoped preview/generation still checks property access where a property is requested. | Derived immutable statement snapshots and exports; service reads financial source records and records generated metadata. | Phase 9C `statements.test.ts` and `statements.integrity.test.ts`: 19/19 failures, blocked at authenticated setup. **PARTIAL / High**: generic system-role financial access; no route role matrix verified. |
| **Reconciliation (11)** — `POST /batches/import`, `GET /batches`, `GET /batches/:batchId`, `POST /batches/:batchId/run`, `GET /batches/:batchId/matches`, `GET /batches/:batchId/unmatched`, `GET /exceptions`, `GET /exceptions/:exceptionId`, `POST /exceptions/:exceptionId/assign`, `POST /exceptions/:exceptionId/resolve`, `POST /exceptions/:exceptionId/reject`. | All use `financial_admin || hasSystemRole`, globally. | Evidence import and reconciliation are transactional/idempotent; exception assignments/resolutions persist financial control records. | Phase 9C `reconciliation.test.ts`: 9/9 failures, blocked at authenticated setup. **PARTIAL / High**: generic system-role authorization; no route role matrix verified. |
| **Receipts (2)** — `POST /:receiptId/correct`, `POST /:receiptId/void`, under `/api/v1/rms/finance/receipts`. | Global `financial_admin || hasSystemRole` path, with property-manager access as an alternative. `GET /` and `GET /:receiptId` do not have this admin-role bypass and are excluded. | Correction is transactional/audited; void update and audit are separate writes. | Phase 9C `reconciliation.test.ts` failed 9/9 at authenticated setup; no receipt mutation response or persistence/audit result was obtained. **PARTIAL / Medium**: generic system-role access; void/audit atomicity unverified. |
| **Finance ledger (2)** — `GET /ledger`, `GET /ledger/:entryId/lines`, under `/api/v1/rms/finance`. | Explicit `financial_admin`, `platform_admin` or `super_admin`; these handlers do not use generic `hasSystemRole`. | Read-only ledger and journal-line reads. | Phase 9C `finance.test.ts` passed 11/11 service/database integrity tests; it does not exercise these GET routes or their authorization. **PARTIAL / Medium**: no Admin frontend; endpoint behavior unverified. |

The RMS administrative template count is **63** (17 arrears + 16 expenses + 7
utilities + 8 statements + 11 reconciliation + 2 receipts + 2 ledger).
**61/63** use generic `hasSystemRole`; the two ledger routes use named platform
roles. Generic system-role checks do not remove the property checks noted above,
but unscoped report/list routes can return system-wide financial data.

RMS references: [`arrears.routes.ts`](../../server/src/modules/rms/arrears/arrears.routes.ts),
[`arrears.schema.ts`](../../server/src/modules/rms/arrears/arrears.schema.ts),
[`expenses.routes.ts`](../../server/src/modules/rms/expenses/expenses.routes.ts),
[`expenses.schema.ts`](../../server/src/modules/rms/expenses/expenses.schema.ts),
[`utilities.routes.ts`](../../server/src/modules/rms/utilities/utilities.routes.ts),
[`utilities.schema.ts`](../../server/src/modules/rms/utilities/utilities.schema.ts),
[`statements.routes.ts`](../../server/src/modules/rms/statements/statements.routes.ts),
[`statements.schema.ts`](../../server/src/modules/rms/statements/statements.schema.ts),
[`reconciliation.routes.ts`](../../server/src/modules/rms/reconciliation/reconciliation.routes.ts),
[`reconciliation.schema.ts`](../../server/src/modules/rms/reconciliation/reconciliation.schema.ts),
[`finance.routes.ts`](../../server/src/modules/rms/finance/finance.routes.ts),
[`finance.schema.ts`](../../server/src/modules/rms/finance/finance.schema.ts),
and their same-name controllers/services/repositories under `server/src/modules/rms`.
`/api/v1/rms/billing` routes are property-owner/assigned-manager scoped; no
platform/system/financial-admin override was found. Other scoped finance routes
in the finance and utilities routers are likewise not counted as global Admin
operations.

## Test evidence and verification status

No test command was run in Phase 9B. Phase 9C subsequently ran the focused
isolated-service checks described below. Existing evidence:

- The prior Phase 9A report records 13 passing account-service tests and 21
  passing focused frontend user tests; the backend result is service-level, not
  live HTTP verification. See
  [`getkeja-web-redesign-implementation-report.md`](getkeja-web-redesign-implementation-report.md#phase-9a--security-remediation-verification).
- Auth alias integration coverage is checked in at
  [`task-1d-admin-alias.integration.test.ts`](../../server/src/modules/auth/task-1d-admin-alias.integration.test.ts);
  test source covers mount equivalence, permission denial and role/permission
  changes. No Phase 9B result is claimed.
- Admin UI tests (`admin-overview.test.tsx`, `admin-users-workflow.test.tsx`,
  `access-workflow.test.tsx`, `audit-workflow.test.tsx`) mock `apiFetch`; these
  verify UI behavior, not backend contracts.
- In Phase 9B, moderation, profile, complaint, payment and RMS test names were
  inspected but not executed; Phase 9C execution results are recorded below.
- No review-specific or moving tax authorization test was found.

The following status totals remain the source-inventory baseline over the
**106 unique method/path templates**; Phase 9C did not promote any endpoint to
`VERIFIED`:

| VERIFIED | PARTIAL | UNVERIFIED | BROKEN | NOT APPLICABLE |
|---:|---:|---:|---:|---:|
| 0 | 102 | 2 | 2 | 0 |

The two `BROKEN` templates are complaint status transition (non-atomic state
and history/outbox writes) and moving tax confirmation (legacy role-mirror
authorization ignores expiry/revocation). The high-risk broad system-role conditions remain source-confirmed risks, but
the intended role policy and protected HTTP behavior were not established in
Phase 9C.

## Phase 9C isolated verification evidence

Disposable services were used only: PostgreSQL database `phase9c` on
`127.0.0.1:55439` and Redis on `127.0.0.1:56386`, both in named containers
`phase9c-postgres` and `phase9c-redis`. The dedicated database received 177
migrations. Test guards were enabled with `TEST_DATABASE_ISOLATED=true` and
`TEST_REDIS_ISOLATED=true`, and `DATABASE_URL` matched `TEST_DATABASE_URL`.
No production/shared service was used and no test fixture was weakened.

### Results

| Target and effective endpoint(s) | Test and actor/data setup | Expected versus actual | Result |
|---|---|---|---|
| MFA session proof prerequisite used by protected Admin, profile, moving and RMS requests; `POST /api/v1/auth/mfa/verify` | `auth.mfa.test.ts` — `MFA Challenge and Verification > verifies valid TOTP code and issues session`; disposable MFA-enrolled user and real login/TOTP verification | Initial Phase 9C run returned HTTP 200 and tokens, but `sessions.mfa_verified_at` was `NULL`; an authenticated request then received 401. The authorized follow-up now persists the timestamp and passes a protected `GET /api/v1/auth/sessions` regression test. | **FIXED in authorized follow-up.** `createManagedSession` now inserts and returns the session proof. Other downstream MFA routes still have separate 500/runtime defects; see follow-up details. |
| Admin aliases and protected role/user/audit operations under `/api/v1/auth` and `/api/auth` | `task-1c-mfa-http-authorization.integration.test.ts` (6 tests) and `task-1d-admin-alias.integration.test.ts` (1 test); intended role fixtures establish MFA through the shared helper | The fixture stopped after successful MFA response because the session proof query returned no row with `mfa_verified_at`. No role, permission, user-status, audit, or alias protected response was obtained. | **UNVERIFIED / High.** |
| Seven identity/organization verification routes under `/api/v1/profile` and `/api/profile` | Initial Phase 9C run failed at MFA fixture setup. Authorized follow-up `limits all verification endpoints to super_admin and security_admin` ran live HTTP requests. | The `security_admin` and `super_admin` queue requests returned 200; `support_admin` received 403 on all seven routes; `moderator`, `financial_admin`, and `compliance_officer` received 403 on the queue. | **PARTIAL / High, authorization gate fixed.** Document/download success contracts were not exercised for allowed roles; profile review approval returned 200 in the existing integration workflow, but that workflow later exposed a separate suspension/revocation defect. |
| RMS arrears, expenses, utilities, statements, reconciliation and receipts (61 endpoint templates in the inventory) | Focused `arrears.test.ts`, `expenses.security.test.ts`, `expenses.reversal.test.ts`, `utilities.registry.test.ts`, `utilities.readings.test.ts`, `statements.test.ts`, `statements.integrity.test.ts`, and `reconciliation.test.ts` | The runner reported respectively 14/15, 7/7, 2/2, 9/9, 7/7, 12/12, 7/7 and 9/9 failures in these suites. The relevant setup failures include absent session MFA proof; no attempt is counted as a passing route authorization check. | **UNVERIFIED / High.** Individual endpoints below are not represented as exercised merely because their module suite ran. |
| `POST /api/v1/moving/marketplace/invoices/:invoiceId/confirm-tax` and related moving billing paths | `task-14-19-billing.test.ts` (5 tests) | All 5 tests failed before reaching their intended business assertions; request setup expected 201 and received 401 because the fixture session lacked persisted MFA proof. The confirm-tax assignment-expiry/revocation cases therefore received no expected/actual authorization status. | **UNVERIFIED live behavior; source risk remains.** Do not treat this as proof of the specific legacy-mirror bypass. |
| Payment administration: `GET /api/v1/payments/unmatched`, `POST /api/v1/payments/unmatched/:unmatchedPaymentId/resolve`, `POST /api/v1/payments/reversals` | `payment-extended.test.ts` (13 tests) plus `permission-cache-revocation.test.ts` (4 tests) | The payment workflow suite had 13/13 failures; its permission/cache suite passed 4/4 checks. Those cache tests exercise permission resolution/cache behavior, not these three HTTP endpoints or their mutation responses. | **UNVERIFIED endpoint behavior.** Cache tests are limited supporting evidence only. |
| Complaint platform queue and complaint lifecycle mutation routes | `complaints.authorization.test.ts` — `denies moderators and other non-admin system roles` and `allows a platform administrator with global role scope` (2 tests) | Both unit tests passed, but they mock both authorization and repository modules. No HTTP response, DB persistence, history/outbox atomicity, or concurrent transition was exercised. | **PARTIAL / Medium** for queue service authorization only; lifecycle/data-integrity behavior remains unverified. |
| RMS ledger/allocation service behavior | `finance.test.ts` — 11 service/database tests | All 11 passed, including idempotent allocation, persisted invoice balances and balanced journals. These are service-level DB checks and do not establish RMS route middleware or broad-system-role authorization. | **PARTIAL / Low** for tested service behavior; endpoint authorization remains unverified. |

### Individual Phase 9C endpoint status ledger

Every endpoint below is separately marked **UNVERIFIED** for Phase 9C HTTP
behavior unless explicitly noted. Suite execution is not endpoint evidence:
the affected authenticated fixtures failed before these endpoint responses
could be observed. RMS paths below are the effective `/api/v1/rms/...`
prefixes. Auth administrative paths also have the `/api/auth/...` alias in
addition to `/api/v1/auth/...`.

#### Core Admin, identity, complaints and payment endpoints

| Effective method and path | Phase 9C evidence | Status |
|---|---|---|
| `GET /api/v1/auth/admin/roles` | `task-1c`/`task-1d` protected HTTP suites blocked at MFA-proof fixture setup. | **UNVERIFIED** |
| `POST /api/v1/auth/admin/roles` | Same blocked Admin fixture; no role-create response or DB/audit check. | **UNVERIFIED** |
| `PATCH /api/v1/auth/admin/roles/:roleId` | Same blocked Admin fixture; no update response or DB/audit/cache check. | **UNVERIFIED** |
| `DELETE /api/v1/auth/admin/roles/:roleId` | Same blocked Admin fixture; no deletion response or DB/audit check. | **UNVERIFIED** |
| `GET /api/v1/auth/admin/roles/:roleId/permissions` | Same blocked Admin fixture; no response observed. | **UNVERIFIED** |
| `POST /api/v1/auth/admin/roles/:roleId/permissions/:permissionId` | Same blocked Admin fixture; no mutation response or persistence/audit check. | **UNVERIFIED** |
| `DELETE /api/v1/auth/admin/roles/:roleId/permissions/:permissionId` | Same blocked Admin fixture; no mutation response or persistence/audit/cache check. | **UNVERIFIED** |
| `PUT /api/v1/auth/admin/roles/:roleId/permissions` | Same blocked Admin fixture; no request validation, mutation or audit result. | **UNVERIFIED** |
| `GET /api/v1/auth/admin/permissions` | Same blocked Admin fixture; no response observed. | **UNVERIFIED** |
| `POST /api/v1/auth/admin/permissions` | Same blocked Admin fixture; no mutation response or audit check. | **UNVERIFIED** |
| `POST /api/v1/auth/admin/users/:targetUserId/roles` | `task-1c` suite blocked before assignment route response or role/mirror/cache/audit inspection. | **UNVERIFIED** |
| `DELETE /api/v1/auth/admin/users/:targetUserId/roles/:assignmentId` | `task-1c` suite blocked before revocation route response or role/mirror/cache/audit inspection. | **UNVERIFIED** |
| `GET /api/v1/auth/admin/audit` | Admin alias suite blocked before audit route; no response fields or audit query evidence. | **UNVERIFIED** |
| `GET /api/v1/auth/admin/users` | Admin alias suite blocked before user-list route; no response fields observed. | **UNVERIFIED** |
| `GET /api/v1/auth/admin/users/:targetUserId` | Admin alias suite blocked before user-detail route; no response fields observed. | **UNVERIFIED** |
| `PATCH /api/v1/auth/admin/users/:targetUserId/status` | Admin alias suite blocked before status mutation; no status/session/audit persistence result. | **UNVERIFIED** |
| `GET /api/v1/profile/admin/verification-queue` | Allowed `security_admin` and `super_admin` returned 200; `support_admin`, `moderator`, `financial_admin`, and `compliance_officer` returned 403. | **PARTIAL** — route authorization verified for tested roles; response/data shape not audited. |
| `GET /api/v1/profile/admin/profiles/:id/verification-documents` | `support_admin` received 403 before document access. | **PARTIAL** — denied role verified; authorized document response unverified. |
| `GET /api/v1/profile/admin/verification-documents/:documentId/download-url` | `support_admin` received 403 before URL issuance. | **PARTIAL** — denied role verified; authorized signed URL unverified. |
| `POST /api/v1/profile/admin/profiles/:id/review` | `support_admin` received 403; existing security-admin approval request returned 200. | **PARTIAL** — role gate and one approval response verified; lifecycle suspension consistency remains broken/unverified. |
| `GET /api/v1/profile/admin/organization-verification-queue` | `support_admin` received 403 before queue access. | **PARTIAL** — denied role verified; allowed response unverified. |
| `GET /api/v1/profile/admin/organizations/:organizationId/verification-documents` | `support_admin` received 403 before document access. | **PARTIAL** — denied role verified; authorized document response unverified. |
| `POST /api/v1/profile/admin/organizations/:organizationId/review` | `support_admin` received 403 before review validation or mutation. | **PARTIAL** — denied role verified; authorized review/persistence unverified. |
| `GET /api/v1/complaints/admin/queue` | Two service tests passed with auth/repository mocks; no HTTP route was called. | **UNVERIFIED endpoint** (service authorization only: PARTIAL) |
| `POST /api/v1/complaints/:complaintId/assign` | No assignment route request; service tests do not cover mutation/audit. | **UNVERIFIED** |
| `POST /api/v1/complaints/:complaintId/internal-notes` | No note route request or persisted note check. | **UNVERIFIED** |
| `GET /api/v1/complaints/:complaintId` | No complaint detail route request or response check. | **UNVERIFIED** |
| `POST /api/v1/complaints/:complaintId/status` | No lifecycle route request; no status/history/outbox transaction or concurrency check. | **UNVERIFIED** |
| `GET /api/v1/payments/unmatched` | `payment-extended.test.ts` failed 13/13; permission-cache tests do not call this endpoint. | **UNVERIFIED** |
| `POST /api/v1/payments/unmatched/:unmatchedPaymentId/resolve` | No endpoint mutation response or DB/audit result. | **UNVERIFIED** |
| `POST /api/v1/payments/reversals` | No endpoint mutation response or DB/audit result. | **UNVERIFIED** |
| `POST /api/v1/moving/marketplace/invoices/:invoiceId/confirm-tax` | Moving billing suite failed at authenticated setup (401); no confirm-tax allow/deny case reached the route. | **UNVERIFIED live behavior**; legacy-mirror risk remains source-confirmed. |

#### RMS financial routes (61 individually unverified endpoints)

The corresponding suite names and aggregate pass/failure counts are in the
preceding evidence table. This ledger does not claim that any one of these
routes passed merely because a sibling route or service test ran.

| Effective method and path | Status |
|---|---|
| `GET /api/v1/rms/arrears/summary` | **UNVERIFIED** |
| `GET /api/v1/rms/arrears/invoices` | **UNVERIFIED** |
| `GET /api/v1/rms/arrears/invoices/:invoiceId` | **UNVERIFIED** |
| `GET /api/v1/rms/arrears/properties/:propertyId/summary` | **UNVERIFIED** |
| `GET /api/v1/rms/arrears/tenancies/:tenancyId/summary` | **UNVERIFIED** |
| `GET /api/v1/rms/arrears/ageing` | **UNVERIFIED** |
| `POST /api/v1/rms/arrears/promises` | **UNVERIFIED** |
| `POST /api/v1/rms/arrears/promises/:promiseId/respond` | **UNVERIFIED** |
| `GET /api/v1/rms/arrears/promises` | **UNVERIFIED** |
| `POST /api/v1/rms/arrears/disputes` | **UNVERIFIED** |
| `GET /api/v1/rms/arrears/disputes` | **UNVERIFIED** |
| `GET /api/v1/rms/arrears/disputes/:disputeId` | **UNVERIFIED** |
| `POST /api/v1/rms/arrears/disputes/:disputeId/review` | **UNVERIFIED** |
| `POST /api/v1/rms/arrears/disputes/:disputeId/withdraw` | **UNVERIFIED** |
| `POST /api/v1/rms/arrears/reminders/generate` | **UNVERIFIED** |
| `GET /api/v1/rms/arrears/reminders` | **UNVERIFIED** |
| `GET /api/v1/rms/arrears/activity` | **UNVERIFIED** |
| `POST /api/v1/rms/expenses` | **UNVERIFIED** |
| `GET /api/v1/rms/expenses` | **UNVERIFIED** |
| `GET /api/v1/rms/expenses/reports` | **UNVERIFIED** |
| `GET /api/v1/rms/expenses/suppliers` | **UNVERIFIED** |
| `POST /api/v1/rms/expenses/suppliers` | **UNVERIFIED** |
| `GET /api/v1/rms/expenses/schedules` | **UNVERIFIED** |
| `POST /api/v1/rms/expenses/schedules` | **UNVERIFIED** |
| `POST /api/v1/rms/expenses/schedules/:id/status` | **UNVERIFIED** |
| `GET /api/v1/rms/expenses/:id` | **UNVERIFIED** |
| `PATCH /api/v1/rms/expenses/:id` | **UNVERIFIED** |
| `POST /api/v1/rms/expenses/:id/submit` | **UNVERIFIED** |
| `POST /api/v1/rms/expenses/:id/approve` | **UNVERIFIED** |
| `POST /api/v1/rms/expenses/:id/reject` | **UNVERIFIED** |
| `POST /api/v1/rms/expenses/:id/cancel` | **UNVERIFIED** |
| `POST /api/v1/rms/expenses/:id/payments` | **UNVERIFIED** |
| `POST /api/v1/rms/expenses/:id/payments/:paymentId/reverse` | **UNVERIFIED** |
| `GET /api/v1/rms/utilities/configurations` | **UNVERIFIED** |
| `POST /api/v1/rms/utilities/providers` | **UNVERIFIED** |
| `PATCH /api/v1/rms/utilities/providers/:id` | **UNVERIFIED** |
| `POST /api/v1/rms/utilities/providers/:id/status` | **UNVERIFIED** |
| `GET /api/v1/rms/utilities/accounts` | **UNVERIFIED** |
| `GET /api/v1/rms/utilities/meters` | **UNVERIFIED** |
| `GET /api/v1/rms/utilities/groups` | **UNVERIFIED** |
| `GET /api/v1/rms/statements/dashboard` | **UNVERIFIED** |
| `POST /api/v1/rms/statements/preview` | **UNVERIFIED** |
| `POST /api/v1/rms/statements` | **UNVERIFIED** |
| `GET /api/v1/rms/statements` | **UNVERIFIED** |
| `GET /api/v1/rms/statements/:id` | **UNVERIFIED** |
| `GET /api/v1/rms/statements/:id/transactions` | **UNVERIFIED** |
| `GET /api/v1/rms/statements/:id/reconciliation` | **UNVERIFIED** |
| `GET /api/v1/rms/statements/:id/export` | **UNVERIFIED** |
| `POST /api/v1/rms/finance/reconciliation/batches/import` | **UNVERIFIED** |
| `GET /api/v1/rms/finance/reconciliation/batches` | **UNVERIFIED** |
| `GET /api/v1/rms/finance/reconciliation/batches/:batchId` | **UNVERIFIED** |
| `POST /api/v1/rms/finance/reconciliation/batches/:batchId/run` | **UNVERIFIED** |
| `GET /api/v1/rms/finance/reconciliation/batches/:batchId/matches` | **UNVERIFIED** |
| `GET /api/v1/rms/finance/reconciliation/batches/:batchId/unmatched` | **UNVERIFIED** |
| `GET /api/v1/rms/finance/reconciliation/exceptions` | **UNVERIFIED** |
| `GET /api/v1/rms/finance/reconciliation/exceptions/:exceptionId` | **UNVERIFIED** |
| `POST /api/v1/rms/finance/reconciliation/exceptions/:exceptionId/assign` | **UNVERIFIED** |
| `POST /api/v1/rms/finance/reconciliation/exceptions/:exceptionId/resolve` | **UNVERIFIED** |
| `POST /api/v1/rms/finance/reconciliation/exceptions/:exceptionId/reject` | **UNVERIFIED** |
| `POST /api/v1/rms/finance/receipts/:receiptId/correct` | **UNVERIFIED** |
| `POST /api/v1/rms/finance/receipts/:receiptId/void` | **UNVERIFIED** |

### Exact test runs and overall outcome

The broadest Phase 9C focused command was:

```text
npm test -- src/modules/profile/profile-capability.integration.test.ts \
  src/modules/auth/task-1c-mfa-http-authorization.integration.test.ts \
  src/modules/auth/task-1d-admin-alias.integration.test.ts \
  src/modules/rms/arrears/arrears.test.ts \
  src/modules/rms/expenses/expenses.security.test.ts \
  src/modules/rms/expenses/expenses.reversal.test.ts \
  src/modules/rms/utilities/utilities.registry.test.ts \
  src/modules/rms/utilities/utilities.readings.test.ts \
  src/modules/rms/statements/statements.test.ts \
  src/modules/rms/statements/statements.integrity.test.ts \
  src/modules/rms/reconciliation/reconciliation.test.ts \
  src/modules/rms/finance/finance.test.ts \
  src/modules/moving/task-14-19-billing.test.ts \
  src/modules/payments/payment-extended.test.ts \
  src/modules/payments/permission-cache-revocation.test.ts \
  src/modules/complaints/complaints.authorization.test.ts
```

The two follow-up invocations, also from `server/` with the same isolated
database/Redis environment, were:

```text
npm test -- src/modules/auth/auth.mfa.test.ts
npm test -- src/modules/complaints/complaints.authorization.test.ts \
  src/modules/payments/permission-cache-revocation.test.ts \
  src/modules/rms/finance/finance.test.ts
```

Result: **13 test files failed, 3 passed; 94 tests failed, 18 passed**
(16 files, 112 tests). The first failing precondition was the missing persisted
MFA proof. A separate narrow run of `auth.mfa.test.ts` resulted in **14 failed,
14 passed** (28 tests); besides the missing session proof, two recovery-code
tests throw `TypeError: replaceMfaRecoveryCodes is not a function`, and
authenticated requests expecting 200 receive 401. A final isolated run of
`complaints.authorization.test.ts`, `permission-cache-revocation.test.ts`, and
`finance.test.ts` passed **3 files / 17 tests**. Passing service/unit tests do
not verify the requested protected HTTP endpoints.

The server typecheck was also attempted. `npm run typecheck` exhausted the
default Node heap; retrying with
`NODE_OPTIONS=--max-old-space-size=4096 npm run typecheck` completed and
reported **49 TypeScript diagnostics** (exit 2), including existing auth
repository/MFA API mismatches and unrelated server diagnostics. No source was
changed in Phase 9C, so none of these diagnostics was introduced by this
verification; this run does not establish which were present before the
current dirty worktree.

**Verification stop condition:** do not continue endpoint authorization or
mutation testing until session-level MFA proof persistence is corrected and
the isolated protected-route fixtures can establish valid sessions. No
endpoint-level result is inferred from a fixture setup failure.

## Authorized security-remediation follow-up

After the Phase 9C audit, the user authorized two selected high-severity
remediations. The audit itself remained read-only; these changes were made
only in the follow-up.

### Persisting MFA proof in managed sessions

[`auth.repository.ts`](../../server/src/modules/auth/auth.repository.ts) now
selects `sessions.mfa_verified_at` as `mfaVerifiedAt` and includes the
`mfaVerifiedAt` provided by `createSessionForUser` in the managed-session
insert. This fixes the demonstrated gap between successful MFA verification
and later session-bound authorization.

Regression test:
`auth.mfa.test.ts` — `persists session MFA proof and allows an authenticated
session list request`: **1 passed** against the disposable PostgreSQL/Redis
environment. It verifies a persisted database timestamp and an HTTP 200 from
`GET /api/v1/auth/sessions`.

The existing broader MFA workflow remains incomplete: later `/api/v1/auth/me`
and MFA status/management requests returned HTTP 500, and the recovery-code
repository API still reports `replaceMfaRecoveryCodes is not a function`.
These are separate issues and were not included in the authorized scope.

### Restricting identity verification roles

[`authorization.middleware.ts`](../../server/src/modules/auth/authorization.middleware.ts)
adds `requireAnyPlatformRole`; all seven profile and organization
verification routes in
[`profile.routes.ts`](../../server/src/modules/profile/profile.routes.ts) now
allow exactly `super_admin` and `security_admin`, using canonical platform
role checks. This replaces the previous generic `requireSystemRole` gate.

Regression test:
`profile-capability.integration.test.ts` —
`limits all verification endpoints to super_admin and security_admin`:
**1 passed**. Against live isolated HTTP routes, the two allowed roles received
200 on the verification queue; `support_admin` received 403 on all seven
routes; and `moderator`, `financial_admin`, and `compliance_officer` received
403 on the queue.

The complete profile capability file resulted in **2 passed / 1 failed**. The
remaining failure is the existing profile-role suspension lifecycle: an
approval request returned 200, but suspension did not revoke the active role.
Allowed document metadata/download responses and the unversioned `/api/profile`
alias were not independently exercised.

### Post-remediation verification and limits

- The selected MFA persistence regression passed **1/1**.
- The selected identity-role matrix regression passed **1/1**.
- The full profile capability file had **2 passed / 1 failed**, for the
  unrelated suspension/revocation defect described above.
- `NODE_OPTIONS=--max-old-space-size=4096 npm run typecheck` completed with
  **48 TypeScript diagnostics (exit 2)**. This is not a passing typecheck;
  auth/MFA API mismatches remain. There is no clean-worktree baseline to
  attribute every diagnostic to this follow-up.
- The 106-template endpoint status totals earlier in this inventory describe
  the initial Phase 9C assessment. The identity routes now have the additional
  partial HTTP authorization evidence recorded above; other endpoint families
  remain at their prior evidence level.

## Staged Mobile rename preservation

Initial `git diff --cached --name-status` recorded exactly:

```text
R100 Mobile/lib/features/notifications/presentation/pages/notification_preferences_page.dart Mobile/lib/features/account/sections/preferences/notification_preferences_page.dart
R100 Mobile/lib/features/profile/presentation/pages/profile_management_page.dart Mobile/lib/features/account/sections/profile/profile_management_page.dart
R100 Mobile/lib/features/profile/presentation/pages/profile_page.dart Mobile/lib/features/account/sections/profile/profile_page.dart
R100 Mobile/lib/features/devices/presentation/pages/devices_page.dart Mobile/lib/features/account/sections/security/devices_page.dart
R100 Mobile/lib/features/mfa/presentation/pages/mfa_management_page.dart Mobile/lib/features/account/sections/security/mfa_management_page.dart
R100 Mobile/lib/features/devices/presentation/pages/sessions_page.dart Mobile/lib/features/account/sections/security/sessions_page.dart
```

The report additions are unstaged. Phase 9C itself made no implementation
changes; the subsequent, separately authorized follow-up changed only the
identified backend auth/profile files and related regression tests. The final
index check must continue to show the same six rename pairs and no other
staged changes.

## Phase 9C remediation evidence: MFA failures and role revocation

This follow-up addressed the remaining MFA HTTP 500s and suspension-related
role revocation. Verification used only `phase9c-postgres` and
`phase9c-redis`, bound to loopback ports `55439` and `56386`. PostgreSQL
reported database `phase9c`, version `16.16`; Redis reported role `master`.
`DATABASE_URL` and `TEST_DATABASE_URL` pointed to that disposable database,
`TEST_DATABASE_ISOLATED=true` and `TEST_REDIS_ISOLATED=true` were set, and
the database had the 177 repository migrations applied. No shared or
production service was used.

### Root causes and changes

| Defect | Root cause and exact change | HTTP/database regression evidence |
|---|---|---|
| Authenticated MFA workflows returned HTTP 500 after successful verification. | `/api/v1/auth/me` called role-context repository functions that were absent; MFA status and recovery-code replacement called absent repository functions. Added `listActiveGlobalRoles`, `getActiveRoleContext`, `setActiveRoleContext`, `countUnusedLegacyRecoveryCodes`, and transactional `replaceMfaRecoveryCodes` in [`auth.repository.ts`](../../server/src/modules/auth/auth.repository.ts). Managed-session MFA proof persistence is also retained there. | `auth.mfa.test.ts`: `verifies valid TOTP code and issues session`, `persists session MFA proof and allows an authenticated session list request`, and `creates recovery codes and returns MFA status over authenticated HTTP`. The final full file passed **30/30**; the tests verify authenticated HTTP responses and stored session proof/recovery hashes. |
| Recovery codes could not be consumed reliably. | Recovery verification passed a stored row ID to a repository query that compared that value with `code_hash`. [`mfa/recovery.ts`](../../server/src/modules/auth/mfa/recovery.ts) now calls the repository with user ID, MFA method ID, and row ID; the repository atomically consumes the matching unused row. Replacement locks the method, consumes the verification code, invalidates the old set, inserts new hashes, and updates metadata in one transaction. | The 30-test MFA run includes `stores Argon2id recovery hashes and allows a recovery code to complete only one concurrent MFA challenge`, `rejects another user's recovery code and preserves the rightful owner's code`, `consumes a legacy recovery code at most once across concurrent attempts`, `rolls back failed replacement without invalidating the previous set`, and `regenerates recovery codes`; all passed. |
| Admin account suspension returned HTTP 500. | PostgreSQL reported SQLSTATE `42P08` because the status parameter was inferred as both `text` and `character varying`. [`account.service.ts`](../../server/src/modules/auth/account.service.ts) casts the status parameter to `varchar` in the affected comparisons and assignment. | `profile-capability.integration.test.ts` passed **4/4**, including `revokes an account-suspended user session over HTTP without affecting another account`; it checks the existing token is rejected, the session revocation reason is persisted, and the unrelated account remains usable. |
| Revoked or expired system-role assignments could survive through role lookup/cache state. | `getUserGlobalRoleIds` in [`auth.repository.ts`](../../server/src/modules/auth/auth.repository.ts) now reads only global assignments with `revoked_at IS NULL` and no expiry or a future expiry. [`authorization.service.ts`](../../server/src/modules/auth/authorization.service.ts) validates cached global roles against those canonical active assignments on cache hits, so natural expiry does not wait for a mutation hook. The profile suspension path revokes only its profile-sourced assignment; stale `user_roles` mirrors do not restore role context. | The same profile HTTP suite passed `activates a profile-sourced role only after admin approval and revokes it on suspension` and `does not revoke an independently provisioned role when a profile grant is suspended`. Those tests also verify stale mirrors/expired assignments do not restore the suspended role and unrelated roles remain active. |

### Verification results and remaining failures

| Command/test | Outcome |
|---|---|
| `DATABASE_URL=... TEST_DATABASE_URL=... TEST_DATABASE_ISOLATED=true TEST_REDIS_URL=... TEST_REDIS_ISOLATED=true npm test -- src/modules/auth/auth.mfa.test.ts` | **30 passed / 30** against the disposable services. |
| Same isolation variables with `npm test -- src/modules/profile/profile-capability.integration.test.ts` | **4 passed / 4**, including actual HTTP suspension, session invalidation, canonical role revocation, and unrelated-account checks. |
| Same isolation variables with `npm test -- src/modules/auth/task-1c-mfa-http-authorization.integration.test.ts` | **4 passed / 2 failed / 6 total**. `scopes balances, invoice and payment reads, allocations, and ledger to authorized actors` expected the property-manager request to return 200 but received 403. `authorizes role administration and audit access only for platform administrators and persists role state` received 500 from `GET /api/v1/auth/admin/audit`. The query in `getAuthorizationAuditEvents` selects `authorization_audit.action`, while migration 035 defines `decision` and `permission_id` and no `action` column. These are unresolved endpoint/RMS issues, not presented as passing evidence. |
| `NODE_OPTIONS=--max-old-space-size=4096 npm run typecheck` from `server/` | **34 TypeScript diagnostics; exit 2**. The saved pre-remediation baseline had 48. A file/code/message multiset comparison found **0 newly introduced diagnostics** and 14 fewer diagnostics; remaining errors include pre-existing repository API mismatches, authorization audit argument shapes, Redis typing, and unrelated RMS/landlord/tenant tests. This is not a passing typecheck. |
| `Client/node_modules/.bin/prettier --check --single-quote --trailing-comma all` on the six changed backend files and two reports | Reported style issues in all eight files. No whole-file formatting was applied because the files contain existing unrelated dirty work. |
| `git diff --check` and `git diff --cached --check` | Passed after report edits. |

The middleware integration failures do not change the phase scope. RMS broad
system-role authorization, moving-tax legacy `user_roles` checks, the
property-manager response discrepancy, the audit schema/query mismatch, and
all other unverified Admin endpoints remain unresolved. These focused fixes
do not establish overall Admin release readiness or complete endpoint
verification.

### Final repository and service safety

The checkout remains `/home/jamal/Desktop/collab/get-keja-repo` on branch
`main`. No staging, unstaging, commit, push, deployment, reset, stash, revert,
or cleanup operation was performed. The complete staged diff contains exactly
six entries: the same six `R100` Mobile account-file rename pairs recorded
above. Four show additional unstaged content edits (`RM` in `git status`);
none were staged by this follow-up. At final inspection,
`git status --short` reported 358 untracked, 60 deleted, 233 modified, two
staged-rename-only, and four staged-rename-plus-unstaged-modification entries.
The report/code/test changes remain unstaged. The disposable containers must
be stopped after final checks.
