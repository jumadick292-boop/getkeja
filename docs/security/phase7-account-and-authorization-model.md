# Phase 7 account and authorization model

## Registration lifecycle

`users.id` remains the single identity and security principal. New registration
stores `users.registration_type` as `house_seeker` or `service_provider`. The
field records the user's initial journey, not a permission. Existing accounts
remain `NULL` and keep their existing role assignments and relationships.

Both registration types receive only the baseline `house_seeker` role. The
registration request cannot assign landlord, agent, driver, or service-provider
permissions. Older clients that still send a `role` are mapped to the initial
journey and do not receive that role. MFA and sessions remain attached to the
same user identity.

## Capability and authorization matrix

| Account or relationship | Capability source | Authorization boundary |
| --- | --- | --- |
| House seeker | Existing `house_seeker` role and permissions | Customer endpoints apply owner and resource checks |
| Initial service provider | `registration_type` only | Routes to onboarding; this value does not grant operational access |
| Provider category | `specialized_profiles.profile_category` | Draft creation is onboarding only; verification/approval and category service checks gate operations |
| Organization owner/admin/member | `organisations`, active `organisation_members`, scoped `role_assignments` | Organization membership and resource scope are checked by each operation |
| Company driver | Existing invitation-created driver/account relationship | No public driver registration or self-assignment; company/job authorization remains authoritative |
| Global/scoped role | `role_assignments` (with `user_roles` display mirror) | Backend permissions and scope checks; Flutter role/context switching does not grant access |

Global administrative and platform permission checks resolve only grants from
global role assignments. Permissions attached to organization- or
resource-scoped roles remain usable through the corresponding scoped
authorization checks; they are excluded from the global permission aggregate
and cannot authorize platform administration or global finance endpoints. The
user-permission cache namespace is versioned to discard values computed under
the previous aggregation behavior. MFA-backed HTTP regression coverage verifies
that an organization owner cannot use an organization-scoped admin grant at a
global admin roles endpoint or global ledger endpoint.

Administrative approval of landlord, caretaker, real-estate agent, agency, or
property-manager profiles creates a profile-sourced global role assignment for
the corresponding existing role. The grant is linked to that profile in
`role_assignments.specialized_profile_id`. Suspending or rejecting the profile
revokes only that source grant and removes the `user_roles` mirror only when no
other active global assignment still provides the same role. A separately
provisioned/admin-granted role therefore survives profile suspension. Approval
does not grant generic service-provider roles: moving, garbage, and laundry
operations continue to resolve access from approved/active provider profiles;
drivers remain invitation and assignment based.

An existing house seeker can start provider-category onboarding on the same
account. Multiple specialized profiles may belong to that user; duplicate
category/organization combinations remain rejected. Agency profiles still
require an active owner/admin membership in a compatible organization. Draft
profiles do not activate provider operations. Provider-specific services must
continue to check approved profile state, organization membership, assignments,
and resource ownership.

Flutter onboarding exposes all current `profile_category` provider choices:
landlord, caretaker, real-estate agent, agency, property manager, moving,
garbage collection, and laundry. `house_seeker` and `tenant` are not provider
categories. Moving-company drivers remain invitation-created records and are
not category choices.

## Migration

Migration `176_account_registration_type.sql` adds a nullable `VARCHAR(24)` and
a CHECK constraint allowing only `house_seeker` and `service_provider` when
non-null. It performs no backfill, so existing users are not reclassified. It
adds no index. The repository migration runner has no down-migration mechanism;
rolling back this migration manually would require dropping the constraint and
column, which discards registration-journey data after deployment. The migration
is safe to rerun because it uses `ADD COLUMN IF NOT EXISTS` and checks the named
constraint before adding it.

Migration `177_profile_sourced_role_assignments.sql` adds a nullable profile
source reference and a partial unique index for one active role grant per
specialized profile. It does not backfill or change existing role assignments.
The source column is nullable to preserve all pre-existing assignments.

## Limits of this audit

This matrix describes the account registration and provider onboarding boundary;
it is not a claim that every `/api/v1` endpoint or every organization/company
IDOR boundary has been exhaustively audited or tested. Authorization remains
distributed across the domain services and must be covered by their focused
positive and denial tests.

The static list of all directly declared `/api/v1` route registrations and
their router-level middleware is in
[`phase7-api-route-inventory.md`](phase7-api-route-inventory.md). The inventory
marks route-specific ownership, organization, assignment, verification, and
public exposure review as incomplete where no focused review was performed.

## Phase 7 Task 2A — Authentication Implementation Inventory (inspection only)

### Backend routes (server/src/modules/auth/auth.routes.ts)
- Phone/password: POST /login/phone (loginWithPhone)
- Email/password: POST /login, POST /login/email (loginWithEmail)
- Email OTP: POST /login/email/otp/request|verify (+ aliases email-otp)
- Phone OTP: POST /login/phone/otp/request|verify (+ aliases phone-otp)
- Google sign-in: GET /google, GET /google/callback, POST /login/google
- Google link/unlink: POST /google/link (requireAuth), DELETE /google/unlink (requireAuth)
- MFA: /mfa/verify, /mfa/challenge, /mfa/challenge/verify, enrollment & management routes
- Recovery: /account/recovery/request|phone|verify
- Sessions: session.routes.ts (createSessionRouter)
- Account/capabilities: account.routes.ts

### Implementation files
- Auth service: auth.service.ts, auth.login.service.ts
- MFA: mfa/mfa.controller.ts, mfa/*.ts, mfa-policy.ts
- Recovery: recovery.ts, recovery.controller.ts, mfa/recovery.ts
- Session: session.service.ts, session.controller.ts, session.routes.ts
- JWT: jwt.service.ts
- Google provider: providers/google.ts
- Phone normalization: phone-number.ts
- Repository: auth.repository.ts
- Account service: account.service.ts

### Flutter
- Auth screens under Mobile/lib/features/authentication; MFA pages under features/mfa; account sections under features/account.

### Compatibility matrix (Task 2A, evidence-based status)
| Method | Status |
|---|---|
| Phone/password | Implemented, not verified |
| Phone OTP | Implemented, not verified |
| Email/password | Implemented, not verified |
| Email OTP | Implemented, not verified |
| Google sign-in | Implemented, not verified |
| Google account linking | Implemented, not verified |
| Recovery-code authentication | Implemented, not verified |

### OOM/timeout causes
- Backend tsc typecheck OOM (node heap) in prior run; heavy project size. Use NODE_OPTIONS=--max-old-space-size=4096 and targeted files.
- Broad test suites memory-intensive; split by config/file.

### Staged renames
Six account-file renames remain staged and untouched.

---

## Phase 7 Task 2A — Authentication Inventory (Inspection Only)

### 1. Backend route inventory
Routes are registered in `server/src/modules/auth/auth.routes.ts`, `session.routes.ts`, `account.routes.ts`.

Phone/password: `/login/phone` → `loginWithPhone` (auth.controller) → auth.login.service → auth.repository → users/sessions.
Phone OTP: `/login/phone/otp/request`, `/login/phone/otp/verify` (aliases phone-otp) → requestPhoneLoginOtp/verifyPhoneLoginOtp.
Email/password: `/login`, `/login/email` → `loginWithEmail`.
Email OTP: `/login/email/otp/request`, `/login/email/otp/verify` (aliases email-otp).
Google sign-in: `/login/google`, `/google`, `/google/callback` → googleAuth/googleCallback/googleAuthLogin; linking `/google/link`, `/google/unlink`.
MFA: `/mfa/verify`, `/mfa/challenge`, `/mfa/challenge/request-code`, `/mfa/challenge/verify`, enrollment endpoints, method management, recovery-codes regenerate.
Recovery: `/account/recovery/request`, `/account/recovery/phone`, `/account/recovery/verify`.
Sessions: `/refresh`, `/sessions`, `/sessions/current`, `/sessions/:id` (DELETE), `/logout`, `/logout-all`.
Password change: `/account/password/change` (requires fresh MFA).
MFA reset/account suspension: `/account/pause`, `/account` DELETE, `/admin/users/:id/status`, status endpoints. Session invalidation via `session.service` and logout-all.

### 2. Flutter inventory
Auth state: `Mobile/lib/features/authentication/presentation/state/auth_state.dart`, `auth_navigation.dart`, `google_sign_in_policy.dart`. Screens: sign_in_page, mfa_challenge/enrollment, recovery, connected accounts, login methods, MFA management, sessions/devices. Session persistence via shared prefs/token storage (search auth_state). Localization: `app_en.arb`/`app_sw.arb`.

### 3. Tests
Backend: `auth.test.ts`, `auth.mfa.test.ts`, `auth.schema.test.ts`, `jwt.service.test.ts`, `crypto.recovery.test.ts`, `mfa-policy.test.ts`, `task-1c-mfa-http-authorization.integration.test.ts`, `task-1d-admin-alias.integration.test.ts`, `organisation-authorization.integration.test.ts`, `profile-capability.integration.test.ts`. Flutter: `mfa_enrollment_page_test.dart`, `recovery_code_validator_test.dart`, `google_sign_in_policy_test.dart`, `role_routing_test.dart`.

### 4. Compatibility matrix
| Method | Status |
| Phone/password | Implemented, not verified (tests interrupted) |
| Phone OTP | Implemented, not verified |
| Email/password | Implemented, not verified |
| Email OTP | Implemented, not verified |
| Google sign-in | Implemented, not verified |
| Google linking | Implemented, not verified |
| Recovery-code auth | Implemented, not verified |

### 5. OOM/timeout strategy
Use targeted suites: `vitest.auth-isolated.config.ts`, `vitest.jwt.config.ts`, serial workers, avoid full workspace. Reuse interrupted results; classify infra vs app failures in prior logs.

### 6. Six staged renames
Confirmed untouched (git status shows 6 staged renames; no changes made).

### Task 2B–2G plan
2B: verify phone/email password + OTP routes via isolated HTTP tests.
2C: Google sign-in/linking.
2D: MFA enrollment/challenge/recovery codes.
2E: session/refresh/logout.
2F: Flutter flow verification.
2G: recovery/legacy compatibility.

No Phase 8 work performed.
