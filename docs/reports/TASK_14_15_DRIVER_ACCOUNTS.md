# Task 14.15 — Company-Issued Moving Driver Accounts

## A. Final verdict

**COMPLETE (backend + Flutter).**

A moving company can invite a driver by email; the driver receives a
temporary-password / acceptance email (via the existing transactional outbox),
logs in with the existing argon2/JWT auth, is forced to change the temporary
password, and lands on a dedicated driver portal. The driver account is a
first-class `users` row with the system `driver` role; operational access is
governed by the linked `moving_drivers` row, not by a provider profile. No new
auth, RBAC, org, email or outbox subsystem was introduced.

## B. What was reused (not rebuilt)

- **Identity/auth**: existing `users` table, argon2id hashing
  (`auth.service.ts`, `auth.login.service.ts`, `account.service.ts`,
  `recovery.ts`), JWT sessions, `sessions` table, `revokeAllUserSessions`.
- **Roles/RBAC**: existing `roles` + `user_roles` + `role_assignments`; only a
  single system role `driver` is added (migration `152`), not publicly
  assignable.
- **Email/outbox**: existing `notification.service` /
  `transactional-outbox.service` (`enqueueOutboxEventTransactional`,
  `classifyEventType`) + `notification.worker` (pg-boss) + deep links. The
  hand-rolled email transport (`auth/providers/email.ts`) is unchanged.
- **Provider context**: `provider.authorization.ts` `resolveProviderContext`.

## C. Schema

- Migration `152_moving_driver_accounts.sql` (applied, idempotent):
  - enum `moving_driver_account_status`
    (`uninvited → invited → pending_activation → active → suspended → revoked`).
  - `moving_drivers` account columns (`account_status`, `user_id`,
    `invited_at`, `invited_by`, `activated_at`, `revoked_at`, …) + unique
    indexes; backfill of pre-existing active drivers.
  - system role `driver`.
- `account_status` (operational lifecycle) is kept distinct from
  `users.account_status` (platform) and `verification_status`.

## D. Backend surface (`server/src/modules/moving/`)

- `moving.types.ts` / `moving.schemas.ts`: invite / accept / resend / revoke /
  status / change-password / `/driver/me` schemas.
- `moving.repository.ts`: driver account queries + `revokeAllUserSessions`.
- `moving.service.ts`: `inviteDriver` (argon2 temp password, outbox email),
  `acceptDriverInvitation`, `resendInvitation`, `revokeInvitation`,
  `setDriverAccountStatus`, `driverChangePassword`
  (pending_activation → active), `getDriverSelf` (`/driver/me`).
- `moving.controller.ts` / `moving.routes.ts`: provider invite/lifecycle routes
  + driver self routes (`/driver/me`, `/driver/change-password`,
  `/driver/accept-invitation`, `/driver/jobs*`).
- Invited new users are provisioned with `email_verified=TRUE`,
  `mfa_enrollment_required=FALSE`, and a verified `user_login_identities` row so
  first login succeeds; existing users are only sent an acceptance link (no
  password/role overwrite).

## E. Flutter (`Mobile/lib/features/moving/`)

- `data/datasources/moving_remote_datasource.dart`: driver self / jobs /
  progress / location / change-password / accept-invitation.
- `presentation/state/driver_portal_state.dart`: `driverSelfProvider`,
  `driverJobsProvider`, `driverJobDetailProvider`.
- Pages: `driver_dashboard_page.dart` (profile, account/verification status,
  first-login password gate, upcoming/active/completed jobs),
  `driver_job_detail_page.dart`, `driver_change_password_page.dart`,
  `driver_location_sharing_page.dart`.
- Routes in `app_router.dart`: `/driver`, `/driver/change-password`,
  `/driver/jobs/:jobId`.

## F. Verification

- Backend: `task-14-15-driver-accounts.test.ts` — 7 passing (invite → email →
  login → forced change → active; resend/revoke; suspended cannot manage).
- Flutter: `flutter test test/features/moving/` — 11 passing
  (`driver_portal_test.dart`, `provider_fleet_test.dart`, compliance, etc.).
- `flutter analyze lib/features/moving` — no errors (only pre-existing
  `material_ui` deprecation infos).
- Regression: moving suite 33 passing; auth `account.service` 12 passing.

## G. Notes / limitations

- Email delivery in `development` mode is a stub (existing behaviour); the
  outbox row + deep link are always persisted.
- No public driver self-registration: drivers are company-invited only.