# Phase 7 Finalization Task 1B — Remaining Endpoint Audit

**Verdict: PARTIAL.** This closure corrected confirmed finance and complaint authorization gaps and expanded the route inventory. Critical endpoint groups still lack the required valid MFA-backed cross-user/cross-organization HTTP tests, so Phase 7 endpoint closure is not complete.

## RMS finance and billing

Inspected 124 registered route declarations across billing (13), finance (11), reconciliation and receipts (15), arrears (18), expenses (16), statements (8), and utilities (43), plus their services/repositories. These cover billing schedules/invoices; allocation, ledger and transaction views; reconciliation batches/matches/exceptions and receipts; arrears/promises/disputes/reminders; expenses; statements; and utility configuration/meters/readings. Billing and property financial paths apply owner or active manager checks; invoice reads also allow tenancy participants. Organization-level access is mediated through property ownership/assignments, not a separate organization-wide RMS billing ledger. No provider-billing or payout endpoint was found in these RMS modules; that remains a product gap, not a secured feature.

Confirmed finance issues and changes:

- `GET /api/v1/rms/finance/unapplied` could omit `propertyId` and return global balances. It now requires a managed property, and the allocated-funds aggregate applies the same property filter.
- `POST /api/v1/rms/finance/allocate-auto` did not authorize its payment ID and could process invoices across properties. It now requires management of the payment's property and limits invoices to that property and tenant.
- Manual allocation authorized the destination invoice but not the source payment. It now requires access to both the payment's property and the invoice property.
- `GET /api/v1/rms/finance/ledger` and `/ledger/:entryId/lines` returned global journal data to any authenticated user. They now require a global `financial_admin`, `platform_admin`, or `super_admin` role. Organization-scoped financial grants do not expose the global journal.
- Finance property-assignment checks now read the repository's actual camel-cased fields and honor effective dates.

The finance integration suite passed 11/11 in the final combined run. It includes owner positive paths and service-level denials for unrelated users, unscoped balances and global ledger access. Its fixtures do not complete MFA and do not provide the requested cross-organization HTTP/session evidence; therefore those results do not satisfy the MFA-backed requirement.

## Administrative and moderation routes

Reviewed account admin routes (`admin.users.view`, `admin.users.suspend`), role/permission/audit routes (`admin.roles.manage`, with `admin.audit.view` checked by the audit controller), listing moderation (`property.moderate`), provider review moderation (`review.moderate`), and complaint queue/actions (`complaint.manage`). Account status changes prevent self-change, protect super-admin accounts, write a critical security event, and revoke sessions for restrictive statuses. Listing moderation retains the dedicated moderator grant. Provider approval/rejection endpoints were not found in the inspected mounted provider routes; organization moderation and organization ownership transfer endpoints were also not found.

Confirmed complaint authorization defect: the complaint admin check accepted any user with any system role, including moderator, support, financial, and compliance roles. It now accepts only platform-admin or super-admin global roles. A focused mocked authorization test verifies moderator denial and platform-admin success (2/2). It is not an MFA-backed route test.

Administrative audit coverage remains incomplete: account-status security events and complaint histories are present; role assignment/removal and every moderation action have not been exhaustively verified for durable audit-event coverage. Ordinary user/provider/organization-owner/non-admin moderator route tests were not completed in this closure.

## Alias-expanded route inventory

The expanded CSV is [phase7-effective-route-inventory.csv](phase7-effective-route-inventory.csv). It lists declaration source/path, effective path, method, mount, alias status, visible middleware, and review status.

- 784 directly registered `/api/v1` routes from the existing inventory.
- 40 legacy `/api/profile` effective paths added for the 40 `/api/v1/profile` declarations.
- Auth has 155 direct declarations when its nested account, session, resource, organization, admin, and notification routers are included. `app.ts` mounts the same auth router at `/api/v1/auth` and `/api/auth`, yielding 310 effective auth paths.
- Total: 1,134 effective API paths, plus `/health` and `/ready` (1,136 inventory rows); 195 paths are legacy aliases.

Auth alias middleware is shared because both mounts use the same router instance. Profile aliases call the same router factory with the same source middleware. This middleware comparison is static; live alias consistency with valid MFA-backed sessions and rate-limit behavior remains untested. The previous 784-route inventory marks all its direct rows as not independently verified; the new auth rows also say endpoint authorization was not uniformly reviewed. Matching route counts are not treated as proof of authorization coverage.

## Ownership transfer and feature gaps

No ownership-transfer route or service was found. The ownership status enum includes `transferred`, but that alone is not a transfer workflow. No transfer authorization, recipient acceptance, transactional role handoff, or cross-organization transfer test exists. Provider approval/rejection and provider billing/payout workflows were not identified in the registered routes inspected; these are product gaps.

## Verification evidence

All database-dependent tests used only fresh disposable services:

- PostgreSQL: `127.0.0.1:55435/phase7_task1b`, container `get-keja-task1b-postgres`.
- Redis: `redis://127.0.0.1:56382/0`, container `get-keja-task1b-redis`.
- Developer PostgreSQL ports 5432/5433 and Redis 6379 were left untouched. No `FLUSHALL` was used; the project setup ran `FLUSHDB` only on the explicitly designated disposable Redis DB 0.
- The established migration runner applied 175 migrations to the disposable database. A second run returned `No pending migrations`; `_migrations` contained 175 entries and included `enforce_session_mfa_verification`.

Commands:

```sh
TEST_DATABASE_URL='postgresql://task1b:task1b_disposable_only@127.0.0.1:55435/phase7_task1b' TEST_DATABASE_ISOLATED=true TEST_REDIS_URL='redis://127.0.0.1:56382/0' TEST_REDIS_ISOLATED=true npm test -- --run src/modules/rms/finance/finance.test.ts
TEST_DATABASE_URL='postgresql://task1b:task1b_disposable_only@127.0.0.1:55435/phase7_task1b' TEST_DATABASE_ISOLATED=true TEST_REDIS_URL='redis://127.0.0.1:56382/0' TEST_REDIS_ISOLATED=true npm test -- --run --maxWorkers=1 src/modules/rms/finance/finance.test.ts src/modules/complaints/complaints.authorization.test.ts
NODE_OPTIONS='--max-old-space-size=4096' npm run typecheck
```

Results: finance suite 11/11; final combined batch 13/13; migration apply 175 and idempotent rerun passed. Backend type checking completed with 16 errors, all in pre-existing unrelated diagnostics: nine in `landlord-r2-integration.test.ts`, five in RMS statement tests, and two in `tenant.repository.ts`. No diagnostic referenced files changed for this closure.

## Changed files

- `server/src/modules/rms/finance/finance.service.ts`
- `server/src/modules/rms/finance/ledger.repository.ts`
- `server/src/modules/rms/finance/finance.test.ts`
- `server/src/modules/complaints/complaints.service.ts`
- `server/src/modules/complaints/complaints.authorization.test.ts`
- `docs/security/phase7-effective-route-inventory.csv`
- This report

## Remaining blockers to COMPLETE

Critical remaining evidence includes valid MFA-backed cross-user and cross-organization tests for all finance/billing endpoints; route-level admin denial/positive tests for suspension, provider moderation, listing moderation, complaint actions and role administration; live alias middleware/rate-limit consistency; and complete administrative audit-log verification. Keep the final verdict **PARTIAL** until these are tested. No Phase 8 work was started.
