# Get Keja Platform Admin Security Verification

## Executive result

The canonical policy is enforced in the backend: only an active, global, non-revoked, non-expired `super_admin` role assignment grants full Platform Administrator authority. `platform_admin` is retired from authorization; `financial_admin` retains only its explicit finance/RMS and wallet-read permissions. Moderator and other specialized roles do not become full administrators through `roles.is_system`.

The authorization and role-management regression suites passed on dedicated disposable PostgreSQL and Redis containers. Migration 210 was applied and inspected on the disposable PostgreSQL database only. The full server TypeScript check remains blocked by heap exhaustion; a bounded project-configured check found no diagnostics in the changed files, but did report eight diagnostics in transitive, pre-existing files. This is not a production deployment approval.

## Canonical authorization flow

1. Login, MFA verification, token validation, and session restoration continue through the existing authentication and session services. Admin requests still pass the normal authenticated-session middleware; this work did not weaken MFA or add a parallel session mechanism.
2. `/auth/me` resolves active global roles from `role_assignments`. The query requires `scope = 'global'`, `revoked_at IS NULL`, and no expired `expires_at`.
3. Backend `hasPlatformAdminAccess` checks only for the `super_admin` global role. The permission resolver grants that role the platform permissions. It skips legacy `platform_admin`, and filters the admin/platform permission categories from `moderator`, `support_admin`, `security_admin`, and `compliance_officer`.
4. Permission-cache keys were versioned for the canonical policy. Cache hits compare the cached global roles with the current active global assignments, so expiry or revocation cannot preserve stale Platform Admin access. Role-permission changes invalidate affected users' caches.
5. The existing Client auth provider derives `isAdmin` from `user.globalRoles.includes('super_admin')`; the existing `/admin` workspace and navigation remain in use. Frontend hiding is supplemental only; backend routes enforce the same policy.

Organization- and resource-scoped assignments, expired assignments, and revoked assignments do not satisfy the global Platform Admin check. Existing owner, landlord, property-manager, tenant, and organization membership/resource checks remain in place for scoped operations.

## Role and access matrix

| Identity / assignment | Full Platform Admin | Expected narrower access |
|---|---:|---|
| Active global `super_admin` | Allow | All permissions resolved by the platform |
| Organization-scoped `super_admin` only | Deny | No global admin; scoped assignment cannot become global |
| Resource-scoped `super_admin` only | Deny | No global admin |
| Expired or revoked global `super_admin` | Deny | No global admin |
| `platform_admin` only | Deny | Legacy identity retained; no full-admin permission mappings |
| `financial_admin` only | Deny | Explicit finance/RMS capabilities and wallet read-only permissions only |
| `moderator` only | Deny | Limited moderation/operational permissions |
| `support_admin`, `security_admin`, `compliance_officer` only | Deny | No full Admin access solely from system-role status |
| Ordinary customer or service provider | Deny | Existing customer/provider permissions |
| `financial_admin` plus unrelated system role | Deny | Combined assignments do not imply Platform Admin |

The HTTP regression matrix exercises the listed denials and allows a valid global `super_admin`. Finance and wallet permissions remain permission-specific; `financial_admin` is not promoted to the central Admin workspace.

## Role assignment, revocation, and audit protections

- Role creation, permission assignment/removal, permission-map replacement, role assignment, and role revocation are behind the existing Admin permission routes. System-role permission-map edits require the canonical Platform Administrator.
- Role assignment and revocation now persist the mutation, the legacy `user_roles` mirror update, and the existing `authorization_audit` event in one database transaction. An audit failure rolls back the privilege mutation.
- The final-active-Platform-Administrator guard serializes global `super_admin` assignment/revocation changes and account suspension/deactivation checks. It prevents removal or deactivation of the final active administrator.
- Cache invalidation follows role assignment/revocation and role-permission changes. A failed or delayed cache invalidation cannot turn an inactive global assignment into active authority because active assignments are rechecked.
- MFA-authenticated integration coverage grants and then revokes `super_admin`; the target's existing access token and refresh flow no longer retain Admin authority after revocation.

## Migration 210

Migration [`210_canonical_super_admin.sql`](../../server/src/db/migrations/210_canonical_super_admin.sql) was applied only to the loopback-bound disposable PostgreSQL container `copilot-getkeja-auth-pg` on port 55432. The migration runner reported 207 applied migrations, zero pending migrations, and no drift. A legacy display-name collision was tested inside a transaction and rolled back.

Review and observed state:

- The migration retains role identities, user identities, assignments, and audit history. It does not delete legacy role records or historical assignments.
- It removes `platform_admin` permission mappings and admin/platform mappings from moderator, support, security, and compliance roles.
- It renames `platform_admin` to a legacy display name, handles a name collision with a unique suffix, and sets it non-publicly assignable.
- It names `super_admin` “Platform Administrator.”
- It leaves narrow `financial_admin` grants intact; the inspected disposable DB showed eight finance grants and two wallet-admin read grants, with no admin/platform grants.
- The migration is repeatable for the reviewed changes and uses the existing forward-only migration runner. No production/shared database was contacted.

## Endpoint and workspace coverage

The existing central Admin workspace is the only full administrator workspace. Backend API coverage in the current repository includes:

- `/api/v1/auth/admin/**` plus the compatibility `/api/auth/admin/**` mount: user status/listing, roles, permissions, role assignments, and authorization audit. These routes require the appropriate `admin.*` permission.
- `/api/v1/admin/finance/**`: finance overview, transactions, invoices, receipts, reconciliation views, deposits, audit, and integrations. These routes require explicit `finance.*` permissions.
- `/api/v1/rental-admin/**`: rental overview and read-only property, listing, application, and tenancy views guarded by `rental.operations.view`.
- `/api/v1/wallets/admin/**`: wallet account and transaction reads guarded by `wallet.admin.view` or `wallet.admin.transactions.view`. No wallet balance or ledger mutation capability was added.
- RMS service APIs outside the Admin URL namespace: reconciliation, receipt correction/void, expenses, arrears, statements, and utility operations retain explicit financial-role checks and existing property/organization/resource checks. The RMS review found no remaining `hasSystemRole()` authorization caller.
- Marketplace customer/provider flows remain scoped to their existing actors. Failed operations-handoff recovery is permission guarded; a complete marketplace administration module is not present.

The current rental-admin and finance Admin modules are read-oriented; their existence does not imply missing write workflows. A full marketplace operations workspace, additional platform-configuration controls, and other not-yet-built Admin modules remain product gaps and were not implemented in this security pass.

## Verification run

Database-backed tests used only the dedicated, no-volume PostgreSQL and Redis containers `copilot-getkeja-auth-pg` (127.0.0.1:55432) and `copilot-getkeja-auth-redis` (127.0.0.1:56380). Isolation checks remained enabled; ports 5432, 5433, and 6379 were not used.

| Check | Result |
|---|---|
| Admin, verification, marketplace, finance, rental, and complaints suites | 6 files, 45 tests passed |
| RMS authorization/regression suites | 6 files, 71 tests passed |
| Platform Admin authorization unit suite | 1 file, 4 tests passed |
| Account-service suite, including final-admin status guard | 1 file, 15 tests passed |
| Admin auth-provider and workspace frontend suites | 2 files, 23 tests passed |
| Focused frontend ESLint | Passed |
| Latest `task-1d-admin-alias.integration.test.ts` run using `vitest.config.ts` | 1 file, 2 tests passed; includes access matrix, role grant/revoke, session revocation, and failed-audit rollback |
| Migration 210 on disposable PostgreSQL | 207 applied, 0 pending, no drift; role state inspected |
| `git diff --check` | Passed for tracked changes after report creation; the untracked report was separately checked for trailing whitespace and final newline |

An earlier combined auth/role-sync/MFA/account/wallet run had one account-service mock failure (65 of 66 tests passed). The mock was corrected; the account-service suite then passed 15 of 15. One initial attempt selected the restricted auth-only Vitest config, which does not include `task-1d-admin-alias.integration.test.ts`; the target suite was rerun with the repository's general guarded Vitest config and passed.

## TypeScript verification

- Full `cd server && npm run typecheck` exited with code 134 after exhausting available heap. Retrying with `NODE_OPTIONS=--max-old-space-size=3072` also exited with code 134; it was not repeatedly rerun.
- A bounded TypeScript API check used the server `tsconfig.json`, a 2 GB heap limit, and the changed auth/RMS source and test files as roots. It reported **zero diagnostics in those changed files** and eight transitive diagnostics:
  - `src/db/redis.ts`: TS2345 at lines 90 and 159.
  - `src/modules/auth/auth.service.ts`: TS2551 at line 833 (`invalidatePasswordResetToken`).
  - `src/modules/auth/recovery.ts`: TS2551 at lines 135 and 163 (`invalidatePasswordResetToken`).
  - `src/modules/auth/resource.controller.ts`: TS2551 at line 377 (`findPropertyDocumentsByUnit`).
  - `src/modules/tenant/tenant.repository.ts`: TS18048 at lines 451–452.
- The affected auth/recovery/resource call sites and the tenant/Redis files were already dirty before this pass and are outside the changed targets. The missing repository methods are absent from both the current repository and `HEAD`; this pass did not remove or add them. These existing diagnostics remain blockers to a clean full-project typecheck.

## Files changed in this verification pass

- [`auth.repository.ts`](../../server/src/modules/auth/auth.repository.ts)
- [`authorization.service.ts`](../../server/src/modules/auth/authorization.service.ts)
- [`admin.controller.ts`](../../server/src/modules/auth/admin.controller.ts)
- [`account.service.ts`](../../server/src/modules/auth/account.service.ts)
- [`account.service.test.ts`](../../server/src/modules/auth/account.service.test.ts)
- [`task-1d-admin-alias.integration.test.ts`](../../server/src/modules/auth/task-1d-admin-alias.integration.test.ts)
- [`210_canonical_super_admin.sql`](../../server/src/db/migrations/210_canonical_super_admin.sql)
- [`expenses.security.test.ts`](../../server/src/modules/rms/expenses/expenses.security.test.ts)
- [`reconciliation.test.ts`](../../server/src/modules/rms/reconciliation/reconciliation.test.ts)
- [`statements.test.ts`](../../server/src/modules/rms/statements/statements.test.ts)
- [`utilities.test.ts`](../../server/src/modules/rms/utilities/utilities.test.ts)
- [`utilities.registry.test.ts`](../../server/src/modules/rms/utilities/utilities.registry.test.ts)
- This report.

No separate Admin application, wallet ledger mutation, or unrelated Admin module was added.

## Deployment prerequisites and remaining risks

1. Resolve the eight transitive TypeScript diagnostics and obtain a successful full server typecheck.
2. Before any production migration, identify the intended global Platform Administrator, confirm their MFA enrollment and recovery path, and have an approved deployment/rollback window. Production was not touched during this verification.
3. Keep the migration 210 change under normal production review and backup procedures; disposable-database success does not replace production rollout controls.
4. Implement and separately verify the missing Admin product modules before representing the workspace as covering all marketplace, configuration, or operational workflows.

**Disposition:** the canonical authorization model, tested role boundary, migration behavior, and relevant regression suites are verified on disposable infrastructure. Production deployment readiness is **not established** while the full TypeScript check is failing and the production rollout prerequisites remain outstanding.

## Repository preservation

No reset, clean, stash, revert, stage, unstage, commit, push, or shared/production database operation was performed.

| Snapshot | Branch | HEAD | Staged paths | Unstaged paths | Untracked paths |
|---|---|---|---:|---:|---:|
| Before verification edits | `main` | `ae828a56698f8d5bd168220d3e9de0a650d036b8` | 6 | 401 | 1,085 |
| Final, including this report | `main` | `ae828a56698f8d5bd168220d3e9de0a650d036b8` | 6 | 401 | 1,086 |
