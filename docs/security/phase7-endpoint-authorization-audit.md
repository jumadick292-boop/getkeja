# Phase 7 endpoint authorization audit

## Scope and method

The static inventory contains 784 directly declared `/api/v1` registrations (the earlier 824 count included non-versioned aliases). This audit traces selected critical handlers into service and repository authorization paths and records the focused tests actually run. It does not claim that all 784 registrations have received endpoint-level review. Route declarations and router middleware are listed in [the inventory](phase7-api-route-inventory.md); account and capability semantics are in [the authorization model](phase7-account-and-authorization-model.md).

All protected routes below inherit `requireAuth` from their mounted router unless noted. Authenticated access alone is not treated as authorization.

## Traced route groups

| Method and route | Auth and authorization path | Ownership / organization / assignment / verification | Exposure and test evidence | Result |
| --- | --- | --- | --- | --- |
| `POST /api/v1/landlord/properties`; `GET/PATCH/DELETE /:propertyId` | Landlord router auth; create records creator ownership; reads use `canAccessProperty`; mutations use `assertListingManagementAccess` | Owner or active, effective property-manager/letting-agent assignment for management; caretaker and unit access do not qualify | Private; `task-16-3-listing-scope.test.ts` | PATCH/DELETE previously allowed basic property access. Fixed to management boundary; owner and caretaker checks pass. |
| `POST/PATCH/DELETE /api/v1/landlord/units` and property inventory, student-room/bed and short-stay availability mutations | Router auth; controller resolves parent property then checks listing-management access | Owner or active effective manager/letting-agent; cross-property references are validated for inventory/room resources | Private; listing scope suite plus regression coverage in progress | Fixed same privilege boundary discovered during audit. Read paths retain resource visibility checks. |
| `POST/GET/PATCH/DELETE /api/v1/landlord/listings` and status actions | Router auth; controller checks property and listing state; listing management helper for create/update/publish | Owner or active effective property manager/letting agent; referenced inventory must belong to property | Public discovery is status-filtered; management APIs private. `task-16-3-listing-scope.test.ts` exercises valid listing scopes, mismatched references and caretaker/cross-owner denial | Focused listing lifecycle coverage passes on isolated DB. |
| Rental application create/submit, applicant document, manager review and onboarding routes under `/api/v1/rental-applications` | Router auth; service loads application by ID and checks applicant or property-side authority before mutation/download | Applicant ownership; property-side access resolved through manager/agent and tenancy relationships; document access follows application | Private; `rental-application.test.ts` (44 tests) | Ownership, cross-user, caretaker and shared-document cases passed. |
| Messaging conversation read/send/read-state and attachment routes | Router auth; service checks context participant set and repository verifies active participant at operation time | Context resource authorization produces allowed participants; request body participant IDs do not independently grant access | Private; rental application messaging cases and provider communication suite | Focused participant and contextual messaging coverage passed; remaining standalone contexts not exhaustively audited. |
| Site-visit read and management routes under `/api/v1/landlord/site-visits` | Router auth; `canAccessSiteVisit` checks customer/creator, assigned host or property relationship; management actions also check management permission | Property/visit relationship and explicit visit-management capability; seeker/caretaker visibility does not imply management | Private; `site-visit.test.ts` (52 cases) | 51 passed in batch; one transactional outbox case failed once during fixture registration, then passed on isolated rerun. |
| Provider profile, verification and organization-scoped provider operations | Auth router; services resolve current approved profile, organization membership, and resource owner before action | Active membership and approved/active category profile; invitation acceptance does not itself confer operational access | Private except intentionally public approved-provider discovery; provider and identity suites (37 tests), profile/role suites (24 tests) | Draft, revoked membership, cross-provider and no-self-approval cases passed. |
| Organization membership, invitation and administration routes | Auth router; organization service checks active member or owner for requested operation | Organization ID is resolved against active membership/ownership; pending invitations are not operational membership | Private; provider identity tests cover membership/invitation boundaries | Focused cases passed; no exhaustive org route audit. |
| Moving company fleet, driver, job and quotation routes | Moving router auth; domain services check company profile, driver relationship, assignment and job state | Company-scoped profile and job assignment; driver authority is invitation/company-assigned; cross-company ID is rejected | Private, except published company discovery; 14.14–14.19 suites | Focused fleet, operations, compliance, marketplace and customer suites passed after isolated reruns; a first compliance run exposed and fixed an MFA test-fixture issue. |
| Authenticated profile and capability context routes | Auth router; current role/profile grants loaded from persisted role assignments and approved profiles | Context switch selects among backend-authorized contexts; it cannot create grants; refresh re-resolves grants | Private; `role-sync.test.ts` and profile integration tests (24 tests) | Switch, refresh, restoration and category-specific revocation tests passed. |

## Confirmed finding and remediation

Property-level basic access includes caretaker and unit-scoped relationships. That was insufficient for whole-property structural changes. The property `PATCH` and `DELETE` paths and related unit, physical-inventory, student accommodation, and short-stay write handlers now require `assertListingManagementAccess`: an active owner or an active, time-valid property-manager/letting-agent assignment. The helper still starts with the normal property access check and does not grant authority based on client-supplied roles. Listing-scope tests cover owner success and caretaker denial; the latest regression run is reported with the closure results.

## Provider onboarding and verification notes

The implemented categories are landlord, caretaker, real-estate agent, agency, property manager, moving, garbage collection, and laundry. Registration journey selection grants only baseline house-seeker access. Property-side categories activate their profile-sourced role only after administrative approval; moving, garbage, and laundry operational access resolves from their own approved/active profile; agency additionally requires compatible active organization ownership/admin membership. Moving drivers are invitation-created, not a selectable provider category. Draft profiles can resume, duplicate category/organization profiles are rejected, and suspending one profile removes only its profile-sourced grant. No complete category-wide document/renewal matrix was established by this endpoint audit; details remain implementation-specific, and missing workflows must not be assumed.

## Explicitly unaudited or unverified

- The remaining registrations in the 784-route inventory, including full endpoint-by-endpoint review of billing, payments, payouts, laundry/garbage order records, connected accounts and platform moderation.
- Phone/password, phone OTP, Google account linking, recovery-code renewal and a full matrix of every supported login method against provider-context refresh. These require dedicated auth-flow integration coverage.
- Public exposure policy for every search/list endpoint, including query filters without a resource ID.
- Every organization/company IDOR variant and every admin permission/action combination.
- A complete document, rejection, renewal and reapplication workflow for every provider category.
- Manual rollback procedure is not an automated or verified rollback; existing migration history is preserved and no destructive down migrations were added.

## Verification snapshot

- Focused landlord listing and structural property authorization: 19/19 passed.
- Moving fleet, operations, marketplace/customer and compliance lifecycle: 40/40 passed across focused suites after fixing the invited-driver MFA fixture.
- Migration runner: fresh isolated application applied all 175 migrations; repeat run reported no pending migrations; ledger status reported 175 applied, 0 pending, no checksum drift.
- Focused Flutter authentication and provider-onboarding tests: 37 passed with explicit `API_BASE_URL`.
- Backend typecheck and full Flutter analyzer results are summarized in the final closure report; the typecheck retains unrelated existing errors and Flutter analysis reports existing workspace issues.

## Additional finalization review

The earlier route inventory's 784 count is the number of direct route declarations under versioned `/api/v1` mounts. In `app.ts`, the profile router is mounted at both `/api/v1/profile` and `/api/profile`, and the profile router declares 40 methods. Thus `784 + 40 = 824` matches the earlier tally if it counted the non-versioned profile alias once. The auth router is also mounted at both `/api/v1/auth` and `/api/auth` (51 route declarations); therefore 824 is not a complete expanded count of every effective alias path. Keep 784 as the canonical direct versioned declaration count, and treat 824 as a mixed-scope earlier tally rather than a second canonical route count.

Additional route registrations traced through route file, controller, service and persistence boundaries: 120 declarations across payments (32), laundry (23), garbage (22), organizations (11), role administration (13), reviews (8), and complaints (11). The payment controller scopes tenant reads and initiation to the authenticated active tenancy, checks landlord dashboard rows by active ownership, and restricts unmatched-payment/reversal operations to explicit financial permissions. Payment callbacks are public provider webhooks and must be authenticated by provider verification inside the payment service. No provider payout request/approval/processing route is currently registered; `financial.approve_payouts` exists as a permission seed, but payout workflows are not implemented in these route modules.

Laundry and garbage controllers pass the authenticated user and optional organization context to domain services. Services load the current approved provider context, resolve the order/agreement, and check customer ownership or provider-profile/organization access before returning or mutating domain records. Organization IDs supplied in query parameters are checked through provider-context resolution; customer operations use customer-owned records. The focused domain suites cover quotation-to-order/job creation, cross-customer and cross-provider denials, lifecycle transitions, staff assignment and customer confirmation.

### Confirmed organization authorization defect

Organization service methods previously combined `isOrganizationMember(user, requestedOrganization)` with global `hasPermission(user, permission)`. The latter aggregates permissions from every active organization-scoped role, so a member with management rights in organization A could satisfy the permission check while targeting organization B. Invitation creation also accepted any member and allowed that member to choose owner/admin invitation roles. Role changes compared the assignment role ID to the membership display role string, leaving old scoped grants active after a role change.

Organization management now requires an active membership and permission sourced from a role assignment scoped to the requested organization. Member/invitation management no longer treats ordinary membership as authorization. Inviting or promoting an owner requires `organization.assign_roles`; role changes revoke the mapped prior role assignment. New MFA-backed integration tests cover pending invitation access denial, ordinary member denial, cross-organization manipulation, owner positive invitation, and suspended membership denial. Organization route declarations remain private behind `requireAuth` and the service performs the authorization checks.

### Results for added groups

- Focused payment, laundry and garbage integration run: 51 passed across the five passing files. Provider platform: 6/6 passed after converting its helper to real MFA sessions.
- Provider platform authorization and moderation suite: 6 passed, including non-provider denial to complaint admin queue and review/moderation checks.
- Organization authorization integration: 2 passed after applying the organization-scoped permission fix.
- Google account linking: 2 passed, including MFA step-up and duplicate subject ownership denial.
- Backend typecheck still reports 16 unrelated errors in landlord, RMS statements and tenant code; no diagnostics point to files changed in this finalization task.

Unreviewed financial gaps remain: payouts are not implemented, and the broader RMS finance/billing routers, report and statement calculations, payment provider webhook verification matrix, organization ownership transfer (no route is registered), and every admin API action have not all been exhaustively endpoint-tested. The audit therefore remains partial.

An audit finding is not considered verified solely because a route has `requireAuth` or appears in the static inventory.

## Task 1C: MFA-backed HTTP closure evidence

Task 1C adds real HTTP coverage using `createMfaAuthenticatedAccount` in
`server/src/test-fixtures/mfa-authenticated-account.ts`. Each account is
registered through the application, verifies its contact, enrolls a TOTP
secret, logs in with its password, obtains the server-issued MFA challenge,
and completes `/mfa/verify`. The helper checks the persisted session's
`mfa_verified_at` before returning its bearer token. Requests below traverse
the real Express routers and authentication/authorization middleware.

| Effective route group | Authorization and test evidence | Result |
| --- | --- | --- |
| `GET /api/v1/rms/finance/unapplied`; `POST /api/v1/rms/finance/allocate-auto`; `POST /api/v1/rms/finance/allocate` | MFA-backed owner, active manager, expired manager, unrelated owner, different-property owner, tenant, financial admin, and organization owner. Positive owner/manager reads and owner allocations; no-scope, cross-property, expired-assignment, cross-tenant, and unauthorized allocation denials. Denied allocation state is checked for no mutation. | Verified for the tested cases. |
| `GET /api/v1/rms/billing/invoices/:invoiceId`; `GET /api/v1/rms/finance/invoices/:invoiceId/summary`; `GET /api/v1/rms/finance/transactions/:paymentId` | Owner and tenant positive reads where allowed; unrelated user denied. | Verified for the tested cases. |
| `GET /api/v1/rms/finance/ledger`; `GET /api/v1/rms/finance/ledger/:entryId/lines` | Financial administrator positive; ordinary owner and organization-scoped owner denied. | Verified for the tested cases. |
| `PATCH /api/v1/auth/admin/users/:userId/status` | Platform administrator suspends and reinstates; ordinary actor denied. Persisted security events checked. A previously valid target session is rejected after suspension. | Verified for the tested cases. |
| `GET /api/v1/auth/admin/roles`; `POST /api/v1/auth/admin/roles`; `POST /api/v1/auth/admin/permissions`; `POST/DELETE /api/v1/auth/admin/users/:userId/roles/:assignmentId`; `POST/DELETE /api/v1/auth/admin/roles/:roleId/permissions/:permissionId`; `GET /api/v1/auth/admin/audit` | Platform admin positive controls; ordinary, moderator, and financial roles denied where applicable. Persisted role/permission state and durable mutation audit records checked; filtered audit API reads stored events. | Verified for the tested cases. The `/api/auth` aliases of admin routes were not independently exercised. |
| `GET /api/v1/landlord/moderation/queue`; listing review/moderation actions | Moderator positive, ordinary user denied. Listing moderation suite uses completed MFA sessions and checks persisted moderation history; denied mutations leave no review record. | Verified for tested actions. |
| `GET /api/v1/complaints/admin/queue`; complaint actions | Platform admin positive; ordinary and moderator denied for platform queue. Provider/admin actions check persisted complaint history. | Verified for tested actions. |
| Organization invitation and role lifecycle routes | Distinct organizations, owner/member actors, cross-organization invitation denial, ordinary member denial, role downgrade/revocation, and global admin denial for organization-scoped grants. | Verified for tested cases. Organization and finance route matrices are not exhaustive. |
| `GET /api/v1/auth/mfa/status` + `GET /api/auth/mfa/status`; `GET /api/v1/profile/profile/personal` + `GET /api/profile/profile/personal` | Both aliases accept the same valid MFA session and return equivalent responses; both reject missing authentication. Place autocomplete alternates across `/api/v1/profile/places/autocomplete` and `/api/profile/places/autocomplete`; requests 1–30 reach validation and request 31 is rate-limited. A controlled login test confirms the IP limit is shared across auth aliases. | Verified for the tested alias behavior and configured limits. |

The combined disposable-service runs cover the Task 1C HTTP suite, organization
authorization integration, Task 1D reconciliation/receipts, arrears, expenses,
statements and utilities route gaps, admin aliases, complaint authorization,
and related focused regressions. Payout and ownership-transfer workflows are
not implemented, and the expanded API inventory has not received exhaustive
endpoint-level evidence; the wider Phase 7 route audit stays PARTIAL.

## Task 1D: RMS and auth admin alias closure

Task 1D enumerated 100 RMS route declarations: reconciliation/receipts (15),
arrears (18), expenses (16), statements (8), and utilities (43). The auth admin
router has 13 routes at each of `/api/v1/auth` and `/api/auth`. The exact
previously identified method gaps are now covered by MFA-backed HTTP requests
against the actual Express app and disposable PostgreSQL/Redis services. See
[the Task 1D closure report](phase7-task1d-rms-admin-alias-report.md) and the
[effective route inventory](phase7-effective-route-inventory.csv) for each
route's evidence.

The new evidence includes administrator-controlled batch and exception reads
and actions, scoped receipt listing, arrears collections and tenancy/property
summaries, expense cancellation/rejection and supplier/schedule routes,
statement transaction/reconciliation reads, and the remaining utility registry
and reading actions. The admin alias suite exercises successful mutations on
both mounts plus denials for ordinary actors. Role deletion is super-admin
only and is tested as such.

Two defects found by these checks were fixed. Admin role deletion no longer
queries role assignments with an empty UUID before denying a non-super-admin.
Schedule status changes now return the post-commit row rather than stale data.

The focused combined regression passed **12 files / 96 tests** with disposable
database and Redis URLs. Migration runner repeat and ledger status reported
176 applied, 0 pending, no drift. Backend typecheck retains the previously
recorded 16 errors in landlord tests, statement test typing, and tenant
repository; none were introduced by Task 1D closure. The six staged account
file renames were preserved, and no commit or deployment was made.

Task 1D's enumerated route gaps are closed. This does not make the full Phase 7
audit complete: unrelated registrations in the 1,151-path expanded inventory
remain unaudited, and payout and ownership-transfer workflows are unsupported.
