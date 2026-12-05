# Get Keja Admin Capability Gap Report

## Executive summary

This report is the companion to the
[backend endpoint inventory](./getkeja-admin-backend-endpoint-inventory.md).
It records source-discovered capability and authorization gaps, with a
verification-only Phase 9C addendum. No implementation was changed during the
audit itself. A separately authorized follow-up later applied two selected
security fixes, documented below. Phase 9B ran no tests or database checks;
Phase 9C and the follow-up used disposable isolated services only. This
inventory does not establish production readiness.

**Release decision: NOT READY.** The selected MFA-proof persistence and
identity-verification role-gate fixes passed focused isolated regressions, but
the high-risk system-role scope on RMS financial endpoints and the moving-tax
legacy-role check remain unresolved or unverified. The profile suspension
workflow still fails to revoke an active role, broader MFA requests still
produce 500 responses, and most Admin endpoint behavior has not been verified
against the backend. The selected fixes are not sufficient for release
approval.

The source inventory found 954 declared route-method calls in 40 route files,
or 1,151 effective registrations after expanding the auth/profile aliases and
including `/health` and `/ready`. It contains 106 unique Admin-capable
method/path templates (129 effective registrations including aliases). In the
initial Phase 9C assessment, none received successful endpoint-level
authorization verification. That run initially blocked most protected HTTP
workflows when the shared test-session fixture exposed a persisted MFA-proof
defect. The follow-up verified session proof persistence and the
identity-verification role gate, but did not complete endpoint-wide
authorization verification.

## A. Backend-supported operations with an Admin frontend

The Admin web workspace uses a narrow subset of the backend:

| Admin surface | Backend operations consumed | Coverage |
|---|---|---|
| Dashboard | User list, role list, authorization audit; listing moderation queue only when `property.moderate` is present. | No dedicated aggregate dashboard API. Active-user, verification and support metrics are explicitly unavailable. |
| User management | List/search users, read user detail, update account status. | Role assignment is read-only; there is no role-assignment mutation or assignment-list interface. |
| Role & permission management | List roles/permissions, read role permissions, replace role permission set, create role, update role metadata. | Backend also supports permission creation, role deletion, single permission grants/revokes, and user role assignment/removal; those actions have no Admin UI. |
| Audit & activity | Read filtered authorization audit events. | This is authorization decision/admin mutation audit data, not a broad platform activity stream. UI omits the supported `sessionId` filter. |

Frontend references:

- Dashboard: [`Client/src/app/(portal)/admin/page.tsx`](<../../Client/src/app/(portal)/admin/page.tsx>)
- User directory/detail: [`Client/src/app/(portal)/admin/users/page.tsx`](<../../Client/src/app/(portal)/admin/users/page.tsx>),
  [`Client/src/app/(portal)/admin/users/[userId]/page.tsx`](<../../Client/src/app/(portal)/admin/users/[userId]/page.tsx>)
- Role/permission UI: [`Client/src/app/(portal)/admin/access/page.tsx`](<../../Client/src/app/(portal)/admin/access/page.tsx>)
- Audit UI: [`Client/src/app/(portal)/admin/audit/page.tsx`](<../../Client/src/app/(portal)/admin/audit/page.tsx>)
- Shared API client: [`Client/src/lib/api/client.ts`](../../Client/src/lib/api/client.ts)

No Admin frontend request was found without a corresponding backend route and
handler. The frontend workflow tests are mocked and do not prove that the
backend contract works.

## B. Backend-supported operations without an Admin interface

1. **Access administration**
   - Assign/revoke role assignments on a user.
   - Create permission definitions.
   - Delete custom roles.
   - Grant/revoke individual role permissions.
   - No endpoint/page exposes the full user-role-assignment directory for
     review. The drawer explicitly presents role assignment as read-only.
2. **Identity and organization verification**
   - Profile and organization queues, document lists/download URLs, and review
     decisions exist under `/api/v1/profile/admin/...` and `/api/profile/admin/...`.
   - No Admin page consumes these routes.
3. **Listing moderation**
   - Approve/reject, detail, history and bulk moderation APIs exist under
     `/api/v1/landlord`.
   - The Admin Overview can display a permission-gated queue count/list, but
     there is no Admin moderation workflow. The Moderator workspace is a
     separate consumer and should not be represented as Admin coverage.
4. **Complaints and reviews**
   - Complaint queues, assignment, internal notes, messages, corrective actions
     and lifecycle updates exist; review detail/moderation also exists.
   - No Admin complaints or review interface was found.
5. **Financial operations**
   - Financial reconciliation, statements, arrears, expenses, receipts,
     provider utilities and ledger operations exist in RMS; payment unmatched
     and reversal handlers also exist.
   - No Admin financial workspace consumes these endpoints. Some RMS operations
     are property-scoped and should not be treated as globally available merely
     because a caller has an Admin label.
6. **Moving tax**
   - Invoice tax confirmation exists but has no Admin consumer.

## C. Frontend Admin actions without a backend implementation

No missing backend handler was identified for a request currently made by the
Admin pages. All observed Admin `apiFetch` calls map to source routes.

The Dashboard intentionally labels aggregate active-user, verification and
support counts unavailable rather than fabricating them. Those are capability
gaps, not unsupported frontend requests.

## D. Authorization gaps and risks

### High — broad system-role access to identity verification

All seven profile/organization verification routes use `requireSystemRole`.
That middleware accepts any valid global assignment to a role with
`roles.is_system=true`; it does not require a verification-specific permission
or named role. The role set includes `moderator`, `support_admin`,
`compliance_officer`, `financial_admin`, `security_admin` and `super_admin`.
The routes expose identity-document metadata and signed download URLs in
addition to review actions.

Source establishes the broad gate, but no authenticated HTTP test was run and
the intended role allowlist is undocumented. Treat this as a high-priority
least-privilege review, not as a tested unauthorized access result.

### High — generic system-role predicate used for financial operations

`hasSystemRole` is a boolean predicate for any active global system role. It is
used alongside `financial_admin` in 61 RMS endpoint templates:

- 17 arrears
- 16 expenses
- 7 utilities
- 8 statements
- 11 reconciliation
- 2 receipt correction/void

Some mutations still require property access, but unfiltered list/report,
statement and reconciliation routes have global branches. The role model
distinguishes financial, support, moderator, security and compliance roles;
the services do not consistently require `financial_admin` specifically.
The exact data scope and intended system-role policy need isolated HTTP
verification and an explicit authorization decision.

### High — moving tax confirmation bypasses assignment expiry/revocation

`POST /api/v1/moving/marketplace/invoices/:invoiceId/confirm-tax` directly
queries the legacy `user_roles` mirror for `financial_admin` or `super_admin`.
The mirror has no expiry/revocation predicate, so this check does not inherit
the Phase 9A fix to `hasSystemRole`/canonical global assignments. No route test
was found or run. The endpoint remains a source-confirmed authorization
regression risk until it uses the canonical role-assignment check and is tested.

### Medium — payment permissions absent from checked-in seeds

Payment controllers require `finance.unmatched.manage` and
`finance.reversals.manage`. Those IDs are not defined/granted in checked-in
migrations. They can potentially be provisioned through dynamic role/permission
administration, but no default role can use them from the checked-in seed
state. The three payment operations are therefore conditionally available,
not proven broken at runtime.

### Medium — complaint mutation consistency

- `POST /api/v1/complaints/:complaintId/status` updates complaint status via a
  pool-level query while history and outbox writes use a transaction client.
  A history/outbox failure can leave status changed without the corresponding
  record/notification.
- `POST /api/v1/complaints/:complaintId/assign` performs a standalone assignee
  update and has no explicit audit/history write.

### Medium — admin role/permission writes and audit

Admin role, permission and assignment mutations write the primary change and
then call `auditAdminMutation` separately. A failure during audit can happen
after the change has committed. Role assignment also writes the assignment,
global `user_roles` mirror and audit in separate operations. `PUT
/admin/roles/:roleId/permissions` has no route-level Zod body schema, and
several role/assignment paths have no explicit parameter schemas.

Role permission changes do not visibly invalidate caches for every user who
holds the role; resolved permissions have a 60-second cache TTL. Assignment
changes invalidate the target user's cache. The exact revocation delay should
be verified before relying on role permission edits for immediate access
removal.

## E. Validation, mutation, audit and transaction gaps

- Payment unmatched/reversal routes use manual controller validation rather
  than route-level Zod request schemas.
- Admin role/permission endpoints do not define response schemas; clients rely
  on implementation-specific JSON shapes.
- Complaint status and assignment have the transaction/audit gaps above.
- Role/permission/assignment audit writes are not atomic with the changes.
- Listing moderation bulk actions persist item-by-item, not as a single
  all-or-nothing batch. This is surfaced in source comments/tests and must be
  kept explicit in operator UX.
- Profile verification queue routes do not show query validation on the route
  declarations; pagination behavior should be checked in the controller/service.
- Auth role/permission changes and payment permission-cache behavior have
  checked-in tests, but were not executed in Phase 9B.

## F. Frontend/backend contract gaps

- No material request path mismatch was found among Admin frontend calls.
- The Audit backend accepts `sessionId`; the Admin Audit UI does not expose it.
- The UI lacks role-assignment list/mutation endpoints and does not provide
  controls for role deletion, individual permission grant/revoke or permission
  creation.
- Backend audit provides authorization events; it does not establish complete
  audit coverage for every domain operation (notably complaint assignment).
- Frontend tests mock `apiFetch`; they demonstrate presentation behavior only.

## G. Duplicate, legacy or alias routes

- Auth administrative paths are registered under both `/api/v1/auth/...` and
  `/api/auth/...`.
- Profile administrative paths are registered under both `/api/v1/profile/...`
  and `/api/profile/...`.
- The alias integration test is checked in and covers equivalent access
  behavior; no Phase 9B test was run. Preserve compatibility until consumers are
  inventoried; do not remove either mount based solely on naming.
- Auth also contains legacy login aliases, but they are outside the Admin
  endpoint set.
- No separate root `/api/v1/admin` router exists.

## H. Areas without a central Admin management capability

No global Admin operations/interface were found for:

- Platform dashboard aggregates (beyond deriving small summaries from user,
  role, audit and a permission-gated listing queue endpoint).
- General property, landlord, house-seeker, tenant, tenancy and rental
  application administration. Existing APIs are owner/member/actor-scoped.
- Global provider, service-category or operational-job administration.
- Organization administration by platform Admin; organization routes are
  member/owner-scoped.
- Global messaging, notification broadcast, support operations beyond the
  complaint subsystem, platform settings/configuration, payout management,
  geographic administration, or identity-verification UI.
- Complete platform activity audit across complaints, listings, finance,
  payments and account/security events.

These are documented absences, not recommendations to expand product scope in
this phase.

## Recommended next phase

The selected session-proof correction now has a focused isolated-database and
protected-HTTP regression test. Before broad endpoint-level verification,
resolve or isolate the remaining MFA recovery/status and downstream 500
failures; do not bypass MFA or substitute a mocked session. Then approve a
bounded endpoint-verification phase:

1. Use only disposable isolated services to test canonical system-role expiry,
   revocation and future-date behavior, RMS financial access, and moving-tax
   assignments.
2. Validate the seeded permission catalog and Admin access paths for payment
   unmatched/reversal operations.
3. Verify complaint status/history/outbox atomicity and assignment audit
   expectations.
4. Exercise the Admin alias and role/permission/user endpoints against the
   isolated backend; distinguish those results from mocked frontend tests.
5. Verify permitted identity-verification document/review response contracts,
   aliases, and the separate profile-role suspension/revocation lifecycle.

Do not run broad backend suites or begin another Admin feature until that scope
is approved. This audit alone does not declare the Admin workspace
production-ready.

## Phase 9C verification outcomes and additional risks

### Isolated services and test results

Verification used only disposable `phase9c-postgres` and `phase9c-redis`
containers on loopback ports `55439` and `56386`. The dedicated `phase9c`
database received 177 migrations. `TEST_DATABASE_ISOLATED=true` and
`TEST_REDIS_ISOLATED=true` were enabled, with `DATABASE_URL` matching the test
database URL. No implementation, authorization policy, or test fixture was
changed.

The 16-file focused run produced **13 failing files / 3 passing files and 94
failed tests / 18 passed tests** (112 total). The MFA-specific run produced
**14 failed / 14 passed** (28 total). The narrower independent follow-up run
passed **17/17** service/unit tests from `complaints.authorization.test.ts`,
`permission-cache-revocation.test.ts`, and `finance.test.ts`. Those passes
provide only limited service-level evidence: the complaints tests mock
authorization and repository code, permission-cache tests do not exercise the
payment HTTP endpoints, and finance tests exercise services rather than route
middleware.

`npm run typecheck` exhausted the default Node heap. Retrying as
`NODE_OPTIONS=--max-old-space-size=4096 npm run typecheck` completed with
**49 TypeScript diagnostics** (exit 2). The diagnostics include unresolved
auth/MFA repository API mismatches and unrelated server files. No source was
changed in Phase 9C, so this verification did not introduce them; without a
clean-worktree baseline, their age relative to other existing changes is
unknown.

### High — successful MFA verification did not persist session proof (fixed)

The focused `auth.mfa.test.ts` case
`MFA Challenge and Verification > verifies valid TOTP code and issues session`
received HTTP 200 and access/refresh tokens from `POST /api/v1/auth/mfa/verify`,
but read `NULL` from `sessions.mfa_verified_at`. Its subsequent authenticated
`GET /api/v1/auth/me` assertion expected 200 and received 401. This behavior
also prevents the shared MFA fixture from reaching the protected Admin,
profile, moving, and RMS endpoints.

Source trace: `auth.login.service.completeMfaChallenge` advances the user's
`last_mfa_verified_at` and calls `sessionService.createSessionForUser`, which
passes `mfaVerifiedAt`; `auth.repository.createManagedSession` neither accepts
that field nor inserts it into `sessions`. Migration 174 adds and backfills
the session field, and session authorization expects session-bound proof.
Therefore these failures are not merely a missing browser login fixture:
the repository and isolated HTTP test establish a real session-proof
persistence defect. The authorized follow-up fixed this specific persistence
defect; see the remediation evidence below. Broader protected-route behavior
remains incomplete because separate MFA/runtime failures remain.
See [`auth.login.service.ts`](../../server/src/modules/auth/auth.login.service.ts),
[`session.service.ts`](../../server/src/modules/auth/session.service.ts),
[`auth.repository.ts`](../../server/src/modules/auth/auth.repository.ts),
and [`174_enforce_session_mfa_verification.sql`](../../server/src/db/migrations/174_enforce_session_mfa_verification.sql).

The original focused MFA test run also reported two recovery-code tests
failing with `TypeError: replaceMfaRecoveryCodes is not a function`; the
authenticated management requests in that run received 401. Follow-up testing
now gets past the persisted-proof assertion in the new regression, but other
MFA routes still return 500 and the recovery-code API mismatch remains
unresolved. These are separate backend defects outside the two selected fixes.

### Required system-role expiry and revocation cases

The following expected decisions remain **NOT VERIFIED** over protected HTTP;
the role-specific request was not reached because the MFA fixture found no
session proof:

| Caller assignment state | Expected | Actual evidence |
|---|---|---|
| Active global system-role assignment | Grant only the intended authorized route. | No protected response obtained. |
| Expired assignment | Deny. | No protected response obtained. |
| Revoked assignment | Deny. | No protected response obtained. |
| Future-dated assignment | Deny. | No protected response obtained. |
| Expired legacy `user_roles` mirror | Must not restore access. | No protected response obtained. |
| One active assignment plus unrelated expired assignments | Continue granting the active role's authorized access. | No protected response obtained. |
| Role change or revocation followed by the user's next request | Apply the documented cache/revocation behavior; no stale grant. | No protected response obtained. |

### Endpoint-specific evidence and limits

| Area | Phase 9C evidence | Assessment |
|---|---|---|
| Core Admin roles, permissions, users and audit aliases | `task-1c-mfa-http-authorization.integration.test.ts` (6 tests) and `task-1d-admin-alias.integration.test.ts` (1 test) fail during shared fixture proof verification. No protected action response, mutation, persistence or audit result was obtained. | **UNVERIFIED**. |
| Profile and organization identity verification | Initial tests stopped at fixture proof verification. Follow-up HTTP role-matrix test denied `support_admin` on all seven routes; `security_admin` and `super_admin` received 200 on the queue. An existing approval request returned 200, but suspension did not revoke the role. | **PARTIAL** — broad role gate fixed and tested; allowed document/download contracts and lifecycle consistency remain unverified/broken. |
| RMS finance | The ledger/allocation service tests passed 11/11 and inspect DB accounting effects. Arrears, expenses, utilities, statements and reconciliation test suites reported failures at or before authenticated setup; they do not prove route-level role behavior. | **PARTIAL** service integrity evidence; **UNVERIFIED** endpoint authorization. |
| Moving tax | All five tests in `task-14-19-billing.test.ts` received 401 during request setup; no confirm-tax role/expiry/revocation response was observed. | **UNVERIFIED live behavior.** The direct legacy `user_roles` authorization remains source-confirmed and should be tested after the MFA blocker is resolved. |
| Payment unmatched/reversals | All 13 `payment-extended.test.ts` cases failed; 4 permission-cache tests passed but did not call the three payment administration endpoints. | **UNVERIFIED endpoint behavior.** |
| Complaints | Two queue authorization service tests passed with both authorization and repository mocked. | **PARTIAL** queue-service unit coverage only. Complaint mutation atomicity, history, outbox, assignment, and concurrency remain unverified. |

### Security-review findings requiring separate authorization decisions

The source review independently confirmed these issues. The identity
verification finding was fixed in the separately authorized follow-up; the
other findings remain unverified or unresolved:

- **High — identity verification (authorization gate fixed):** the seven
  profile/organization verification routes previously used `requireSystemRole`,
  accepting any active global system role. They now allow only
  `super_admin` and `security_admin` through canonical platform-role checks.
  The focused HTTP role-matrix regression passed: both allowed roles received
  200 on the verification queue; `support_admin` received 403 on all seven
  routes; `moderator`, `financial_admin`, and `compliance_officer` received 403
  on the queue. Allowed document metadata/download behavior is not verified.
- **High — RMS financial scope:** 61 RMS endpoint templates use
  `financial_admin || hasSystemRole`, and `hasSystemRole` is not limited to
  financial roles. The focused run did not establish the response/data scope
  for support, moderator, compliance or security assignments.
- **High source risk — moving tax:** confirm-tax checks the legacy
  `user_roles` mirror directly for financial/super-admin rather than the
  canonical expiry-aware assignment logic. Phase 9C did not prove a live
  expired/revoked assignment exploit.
- **Medium — complaint consistency:** status is written outside the transaction
  used for history/outbox, and assignment lacks a corresponding explicit
  history/audit write. Phase 9C did not test failure injection or concurrency.
- **Medium — Admin mutation audit/cache consistency:** role/permission/
  assignment changes and audit writes are separate; cache invalidation
  failures are swallowed. Immediate revocation and durable audit behavior were
  not established by the blocked Admin HTTP tests.

No endpoint is promoted to `VERIFIED` based on a route declaration, mocked
test, test fixture that fails before the request, or passing service-only
checks. The original source-inventory counts remain unchanged.

## Authorized remediation follow-up

The user authorized the two highest-severity selected fixes; no other backend
findings were changed.

| Finding | Exact change | Regression evidence | Outcome and remaining limits |
|---|---|---|---|
| MFA verification did not persist session-bound proof | `auth.repository.ts` now selects `mfa_verified_at AS "mfaVerifiedAt"` and inserts the `mfaVerifiedAt` supplied by `createSessionForUser` when creating a managed session. | `auth.mfa.test.ts` — `persists session MFA proof and allows an authenticated session list request`: **1/1 passed** against the disposable PostgreSQL database and Redis; the DB proof was non-null and `GET /api/v1/auth/sessions` returned 200. | The selected defect is fixed. Existing MFA status/management requests still produce 500 in the wider focused suite; `replaceMfaRecoveryCodes` and recovery API inconsistencies remain. A downstream `/api/v1/auth/me` request also still returned 500 in the existing flow. |
| Identity-verification routes accepted unrelated system roles | Added `requireAnyPlatformRole`; all seven profile/organization verification routes now allow only `super_admin` and `security_admin`, as selected by the user. | `profile-capability.integration.test.ts` — `limits all verification endpoints to super_admin and security_admin`: **1/1 passed**. It checks allowed queue access, denies `support_admin` across all seven paths, and denies `moderator`, `financial_admin`, and `compliance_officer` on the queue. | Authorization boundary fix verified for tested roles. The full file produced **2 passed / 1 failed**; the independent failure is profile-role suspension not revoking the active role after an approval request returned 200. Allowed document/download responses remain unverified. |

Post-remediation server typecheck:
`NODE_OPTIONS=--max-old-space-size=4096 npm run typecheck` completed with
**48 diagnostics (exit 2)**. No clean-worktree baseline is available to
attribute every diagnostic; the changed authorization implementation files
were not among the reported diagnostics, while existing auth/MFA API
mismatches remain. This is not a passing typecheck.

## Phase 9C follow-up — MFA runtime and role revocation

The previous status above is historical and is superseded by a separately
authorized remediation. Tests ran against disposable PostgreSQL 16.16
database `phase9c` and loopback Redis on ports `55439` and `56386`, with
`TEST_DATABASE_ISOLATED=true`, `TEST_REDIS_ISOLATED=true`, and both database
URLs pointed at the disposable instance. The database had 177 migrations
applied; no production/shared services were used.

### Fixed defects and evidence

- MFA 500s were caused by role-context and recovery-status/replacement
  repository functions referenced by services but missing from
  `auth.repository.ts`. Those operations now exist; recovery-code replacement
  is transactional, and MFA proof is persisted with the managed session.
- Recovery-code verification passed a database row ID to a query matching
  against `code_hash`; consumption now matches user, MFA method, and row ID
  atomically. The complete `auth.mfa.test.ts` HTTP suite passed **30/30**,
  including valid/expired/invalid challenges, session proof, authenticated
  MFA status, recovery-code generation/rotation, and concurrent/replayed
  one-time code cases.
- Admin suspension's status parameter caused PostgreSQL SQLSTATE `42P08`
  (ambiguous `text` versus `character varying` inference). Explicit `varchar`
  casts fixed the request. The profile capability HTTP suite passed **4/4**,
  including persisted session revocation and an unaffected unrelated account.
- Canonical role lookup now excludes revoked and expired global assignments,
  and permission-cache hits compare cached roles with live active assignments.
  The profile suspension suite verifies stale legacy mirrors cannot restore
  access, independent active assignments remain, and suspension does not
  revoke an unrelated provisioned role.

### Remaining integration failures and limitations

The focused `task-1c-mfa-http-authorization.integration.test.ts` run produced
**4 passed / 2 failed**. The property-manager finance request expected 200 but
received 403. The Admin audit request returned 500 because
`getAuthorizationAuditEvents` selects `authorization_audit.action`, while
migration 035 defines `decision` and `permission_id` instead of `action`.
These results are recorded as unresolved behavior, not attributed to the
MFA/role-revocation fixes or treated as verified success.

`NODE_OPTIONS=--max-old-space-size=4096 npm run typecheck` now reports **34
diagnostics (exit 2)** versus **48** in the saved pre-remediation baseline.
A comparison by file, diagnostic code, and message found **no new diagnostic
signatures** and 14 fewer diagnostic occurrences. Existing errors still
include unrelated auth repository API mismatches, audit argument shapes,
Redis types, and RMS/landlord/tenant diagnostics. TypeScript remains failing.

RMS broad system-role authorization, moving-tax legacy `user_roles`
authorization, the property-manager 403, the audit schema/query mismatch, and
other unverified Admin endpoints remain separate unresolved work. The
remediation does not establish Admin release readiness.

Final safety checks confirmed exactly six staged entries, all the same R100
Mobile account-file renames. Four also have unstaged working-tree edits. The
final `git status --short` counts were 358 untracked, 60 deleted, 233
modified, two staged-rename-only, and four staged-rename-plus-unstaged-
modification entries. No staging, commits, deployments, or destructive Git
operations were performed during this follow-up.

The focused Prettier check reported style issues in all six changed backend
files and both updated reports. No whole-file formatting was applied because
the files contain unrelated dirty work. `git diff --check` and
`git diff --cached --check` passed after the report updates.
