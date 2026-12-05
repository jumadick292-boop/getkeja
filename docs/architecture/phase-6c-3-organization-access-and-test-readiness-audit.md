# Phase 6C.3 - Organization Access Contract and Isolated Test Readiness Audit

**Date:** 2026-12-02
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`
**Branch / HEAD:** `main` / `ae828a56698f8d5bd168220d3e9de0a650d036b8`
**Mode:** Read-only audit. No implementation changes.

## 1. Final verdict

**PRODUCT DECISION REQUIRED**

The repository establishes a basic organization-role contract, and a disposable PostgreSQL/Redis test setup is feasible. However, an unresolved policy decision remains:

- active organization membership alone grants property read access in `canAccessProperty`;
- `findAccessiblePropertyIds` applies that same active-membership rule to Landlord collections and dashboard queries;
- ordinary `organization_member` users have only `organization.view` under seeded RBAC, but Landlord collection SQL does not require an organization or property financial permission.

The product owner must decide whether ordinary organization members may read organization-property listings, enquiries, proposals and invoices. Suspended and removed members are excluded from the active membership path, and required-permission checks require active membership plus the role permission.

Isolated test infrastructure exists only at the guard and migration-safety level. No dedicated test Compose file or CI service configuration is present.

## 2. Preflight

- Repository root: `/home/jamal/Desktop/collab/get-keja-repo`
- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Preflight staged tracked paths: 6
- Preflight unstaged tracked paths: 301
- Preflight untracked paths: 944

No reset, clean, stash, revert, stage, unstage, commit or push was performed. No services, migrations or database tests were started.

## 3. Organization data model

The organization contract is established in:

- `server/src/db/migrations/012_create_organisation_members_table.sql`
- `server/src/db/migrations/039_create_properties_table.sql`
- `server/src/db/migrations/040_create_property_ownerships_table.sql`
- `server/src/db/migrations/041_create_property_assignments_table.sql`
- `server/src/db/migrations/037_seed_permissions.sql`
- `server/src/db/migrations/038_seed_role_permissions.sql`

Organization membership states are `active`, `invited`, `suspended` and `removed`.

Properties may reference:

- an individual owner through `property_ownerships.user_id`;
- a corporate/trust owner through `property_ownerships.organisation_id`;
- an organization through `properties.organisation_id`;
- individual or organization assignments through `property_assignments`.

## 4. Membership lifecycle

Organization creation adds the creator as an active owner and creates an `organization_owner` organization role assignment.

Invitation acceptance:

- creates or updates an active organization membership;
- maps owner/admin/member/staff to organization role assignments;
- records an authorization audit event.

Member update:

- supports owner, admin, member and staff roles;
- supports active, suspended and removed status;
- revokes organization role assignments when the status is `removed`;
- revokes old role assignments and creates new assignments on role change.

Suspension:

- changes membership status to suspended;
- `getUserOrganisationMemberships` excludes suspended members from active membership;
- organization authorization checks require an active membership;
- a retained organization role assignment alone does not satisfy the active-membership gate.

Removal:

- changes membership to removed;
- revokes organization-scoped role assignments;
- the organization owner role cannot be removed if the user is the last owner.

## 5. Property access contract

`canAccessProperty` has two paths:

1. Without `requiredPermission`, access is allowed for:
   - active individual ownership;
   - any active property assignment;
   - active unit access assignment;
   - active organization membership on `property.organisation_id`.
2. With `requiredPermission`, the resolved role and organization membership are checked, then resource scope and active membership are enforced.

The implementation therefore proves that active organization membership alone grants basic property access. It does not prove that every organization role has the same Landlord operations.

`findAccessiblePropertyIds` mirrors the broad basic-access contract:

- active ownership;
- active `property_manager` or `letting_agent` assignment;
- active organization membership.

It does not include ordinary organization role as a filter. This is an implementation-level data scope, not a permission-level authorization decision.

## 6. Organization role and operation matrix

| Principal | Membership/role evidence | Organization operations | Property/tenant operations | Financial operations |
|---|---|---|---|---|
| Organization owner | `organization_owner`, active member | Full organization operations seeded except platform-only permissions | Property, unit, tenant and tenancy categories are seeded broadly | `financial.view`, `financial.view_transactions`, refunds, payout approval and export where seeded category permissions apply |
| Organization admin | `organization_admin`, active member | Organization management; excludes assign-owner-role and manage-settings permissions | Property, unit, tenant and tenancy categories broadly seeded | Most organization financial permissions except the owner-only organization permissions explicitly excluded |
| Organization member | `organization_member`, active member | `organization.view` only | No direct Landlord permission in seeded role permissions | No direct seeded financial permission |
| Organization staff | Maps to `organization_member` | `organization.view` only | No direct Landlord permission in seeded role permissions | No direct seeded financial permission |
| Property manager | Active `property_manager` assignment; not membership-dependent | No organization membership permission | `property.view/update`, unit view/update/availability, tenancy/tenant view/update | No property-financial management permission in seeded role |
| Letting agent | Active `letting_agent` assignment; not membership-dependent | No organization membership permission | Property/unit/tenancy/tenant create/view/update according to seeded role | No property-financial management permission in seeded role |
| Caretaker | Active `caretaker` assignment | None established | Property/unit/tenancy view plus limited unit update/availability | No financial permissions |
| Landlord | Global `landlord` role plus ownership/access | None established | Property/unit/tenant/tenancy management and documents/financial view according to seeded role | Financial view and view-transactions |

The matrix is derived only from seeded permissions and source checks. It does not establish a product decision for ordinary organization members reading organization-property collection records.

## 7. Financial permission findings

Manual Landlord payment recording now requires:

- `property.update`;
- invoice ownership/property access;
- a positive, cent-precision, non-overpayment amount;
- `source: manual`.

Organization owner/admin roles receive property and financial RBAC categories, but `findAccessiblePropertyIds` also includes ordinary active members. Collection reads for invoices do not require `financial.view` or `financial.view_transactions`; they only apply property scope.

Provider payment callbacks use a separate trusted provider path and are not controlled by this organization membership matrix.

## 8. Product policy decision required

The product owner must answer:

1. Should ordinary organization members see only organization details and not property/listing/enquiry/proposal/invoice records?
2. Should active organization administrators and owners have all property read/write and financial operations?
3. Should organization staff receive any tenant or financial visibility?
4. Should organization membership grant broad collection reads while RBAC controls writes?
5. Does property-level `property_manager` or `letting_agent` assignment add access outside organization membership?

Until decided, the conservative policy is not to grant ordinary member collection access. Implementation should reuse an explicit role/property permission contract rather than relying only on active organization membership.

## 9. Isolated test environment readiness

### Existing safety infrastructure

The repository has strong test guards:

- `server/vitest.config.ts` resolves isolated PostgreSQL and Redis targets before test startup.
- `server/src/test-setup.ts` resets only the configured test pool and creates a namespaced Redis cleanup namespace.
- `server/src/test-infrastructure-safety.ts` refuses missing isolation flags and unsafe PostgreSQL/Redis hosts or default ports.
- `server/src/db/pool-isolation.test.ts` verifies test pool reset guards.
- `server/src/test-redis-isolation.ts` permits namespace cleanup only and rejects flush-style destructive commands.
- `server/src/db/migration-target-safety.ts` refuses shared database names and requires explicit disposable-test migration confirmation.

### Existing Docker setup

`docker-compose.yml` provides PostgreSQL and Redis for the normal development/full-stack environment:

- PostgreSQL defaults to port 5433 and database `getkeja`;
- Redis defaults to port 6379;
- named volumes use `db-data` and `redis-data`.

Those defaults are explicitly refused as isolated test targets. No dedicated test Compose file or test-only Docker service is present.

### Existing CI setup

`.github/workflows/backend-ci.yml` sets up Node and runs typecheck, tests and build, but does not provide PostgreSQL/Redis services or `TEST_DATABASE_URL`, `TEST_REDIS_URL` or isolation flags.

## 10. Exact proposed commands - no execution

Use a unique run ID and host ports outside the guarded defaults.

```sh
RUN_ID="$(date +%s)"
PG_PORT=55432
REDIS_PORT=6389
PG_DB="phase6c_${RUN_ID}"

docker run --rm --detach \
  --name "getkeja-phase6c-pg-${RUN_ID}" \
  -e POSTGRES_USER=getkeja \
  -e POSTGRES_PASSWORD=isolated-test-only \
  -e POSTGRES_DB="${PG_DB}" \
  -p "${PG_PORT}:5432" \
  postgres:16-alpine

docker run --rm --detach \
  --name "getkeja-phase6c-redis-${RUN_ID}" \
  -p "${REDIS_PORT}:6379" \
  redis:7-alpine
```

Wait for readiness:

```sh
docker exec "getkeja-phase6c-pg-${RUN_ID}" pg_isready -U getkeja -d "${PG_DB}"
docker exec "getkeja-phase6c-redis-${RUN_ID}" redis-cli ping
```

Set the exact isolated targets:

```sh
export TEST_DATABASE_URL="postgresql://getkeja:isolated-test-only@127.0.0.1:${PG_PORT}/${PG_DB}"
export TEST_DATABASE_ISOLATED=true
export DATABASE_URL="${TEST_DATABASE_URL}"
export MIGRATION_TARGET_KIND=disposable-test
export MIGRATION_TARGET_CONFIRM="127.0.0.1:${PG_PORT}/${PG_DB}"

export TEST_REDIS_URL="redis://127.0.0.1:${REDIS_PORT}/0"
export TEST_REDIS_ISOLATED=true
export REDIS_URL="${TEST_REDIS_URL}"
```

Apply migrations only after the target guards have verified the URL and database name:

```sh
cd server
npm run migrate up
npx vitest run src/modules/landlord/landlord.test.ts \
  src/modules/landlord/task-16-3-listing-scope.test.ts \
  src/modules/landlord/task-16-11-moderation.test.ts \
  src/modules/payments/payment.test.ts \
  src/modules/payments/payment-extended.test.ts \
  src/modules/auth/organisation-authorization.integration.test.ts
```

Cleanup after verification:

```sh
docker rm -f "getkeja-phase6c-pg-${RUN_ID}" "getkeja-phase6c-redis-${RUN_ID}"
unset TEST_DATABASE_URL TEST_DATABASE_ISOLATED DATABASE_URL MIGRATION_TARGET_KIND MIGRATION_TARGET_CONFIRM
unset TEST_REDIS_URL TEST_REDIS_ISOLATED REDIS_URL
```

These containers use no persistent named volumes. A separate Docker network is unnecessary for host-bound test URLs.

## 11. Test coverage plan

### Existing reusable tests

- `landlord.test.ts`: property/listing/visit/dashboard/tenant/invoice/payment/media coverage.
- `task-16-3-listing-scope.test.ts`: cross-property and unit/room/bed listing scope.
- `task-16-11-moderation.test.ts`: moderation lifecycle.
- `organisation-authorization.integration.test.ts`: invitation, suspension, role changes and organization access.
- `role-sync.test.ts`: global/resource-scoped role behavior.
- `payment.test.ts`, `payment-extended.test.ts`, `payment-c2b-security.test.ts`: provider and payment behavior.
- `rental-application.test.ts`: manager-scope application behavior.

### Missing or incomplete tests

| Area | Required regression |
|---|---|
| Two-landlord collections | Listing, enquiry, proposal and invoice isolation with no filter and cross-property filter |
| Property manager | Assigned-property-only collection and write access; inactive/expired/revoked assignment denial |
| Letting agent | Assigned-property-only access and lifecycle authorization |
| Organization | Owner/admin/member/staff read/write/financial matrix; corporate ownership; suspended/removed member |
| Dashboard | Two-landlord aggregation; cross-property filter rejection; empty-property zero metrics |
| Listing deletion | Owner, manager, letting agent, caretaker/unit access, other landlord, published/pending lifecycle |
| Manual payment | Source required, overpayment, precision, currency, tenant mismatch, idempotency conflict |
| Payment concurrency | Same invoice two requests must not overallocate |
| Rollback | Allocation, invoice and journal failure leaves no partial balance records |
| Provider callback | Successful and failed callback, provider query mismatch, duplicate callback, provider transaction idempotency |

## 12. Minimum remaining implementation if policy is decided

No source implementation is recommended in this audit. Once product policy is decided, the next test phase will need:

- explicit collection role permissions for ordinary organization users;
- organization versus resource assignment tests;
- two-landlord fixture factories;
- isolated PostgreSQL/Redis CI configuration;
- payment concurrency fixtures;
- a test migration bootstrap step;
- cleanup after each suite.

## 13. Worktree snapshot

Preflight and expected post-audit snapshot:

- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Preflight staged: 6
- Preflight unstaged: 301
- Preflight untracked: 944
- New report: `docs/architecture/phase-6c-3-organization-access-and-test-readiness-audit.md`
- Expected final untracked: 945

No source or report existed in the staged or unstaged snapshots at preflight; this audit makes only the requested report path. Existing worktree changes remain untouched.
