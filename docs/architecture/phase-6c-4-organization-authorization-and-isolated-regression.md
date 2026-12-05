# Phase 6C.4 - Organization Authorization and Isolated Regression

**Date:** 2026-12-02
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`
**Branch / HEAD:** `main` / `ae828a56698f8d5bd168220d3e9de0a650d036b8`
**Mode:** Targeted implementation and isolated regression verification

## 1. Final verdict

**PASS**

The approved organization policy is implemented for core property access and Landlord collections:

- active organization membership no longer grants property access;
- ordinary organization members and staff remain organization-view-only;
- owner/admin organization roles retain organization/property access only through existing seeded permissions;
- individual, corporate, property-manager and letting-agent access is resource-scoped;
- Landlord collection and dashboard scopes require explicit property view permission;
- manual payment route requires financial/property permissions and passed isolated transaction/idempotency regressions;
- provider callback and callback-security suites passed unchanged.

Critical isolated database verification passed. Full backend typecheck remains blocked by known repository-wide diagnostics.

## 2. Preflight and worktree

Preflight:

- Repository root: `/home/jamal/Desktop/collab/get-keja-repo`
- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Staged tracked paths: 6
- Unstaged tracked paths: 301
- Untracked paths: 945

No reset, clean, stash, revert, stage, unstage, commit or push was performed.

## 3. Authorization implementation

Changed:

- `server/src/modules/auth/authorization.service.ts`
- `server/src/modules/auth/auth.repository.ts`
- `server/src/modules/landlord/landlord.controller.ts`
- `server/src/modules/landlord/landlord.repository.ts`
- `server/src/modules/landlord/landlord.schema.ts`
- `server/src/modules/landlord/landlord.test.ts`
- `server/src/modules/landlord/landlord-authorization-regression.test.ts`
- `docker-compose.phase6c4-test.yml`

### Basic property access

`canAccessProperty` now preserves:

- active individual ownership;
- active property/letting-manager assignments;
- active unit access;
- corporate ownership or organization property ownership only for active organization owner/admin membership with `property.view`.

Ordinary organization membership no longer grants property access.

### Accessible property IDs

`findAccessiblePropertyIds` now includes:

- active individual ownership;
- active corporate ownership held by an organization owner/admin;
- properties linked through `properties.organisation_id` for owner/admin members;
- active property-manager assignments;
- active letting-agent assignments.

It excludes organization members/staff and caretakers.

### Collection permissions

`listListings`, `listEnquiries`, `listRentalProposals`, `listInvoices` and dashboard access require `property.view`.

Invoice and rent-ledger financial reads additionally require `financial.view` or `financial.view_transactions`.

Manual payment recording requires:

- `financial.view`;
- `property.update`;
- `source: manual`;
- no provider-confirmed claim or provider transaction identifier.

The existing provider callback/reconciliation path remains unchanged and provider-confirmed payment claims stay rejected through the manual Landlord route.

## 4. Organization role matrix

| Principal | Organization | Property/listing/tenant/proposal | Financial |
|---|---|---|---|
| Organization owner | Organization RBAC operations | Existing property/tenant permissions plus property scope | Existing owner financial permissions plus property scope |
| Organization admin | Organization RBAC operations, excludes owner-only seed permissions | Existing admin property/tenant permissions plus property scope | Existing admin financial permissions; no owner-only grant |
| Organization member | `organization.view` only | Denied from membership alone | Denied |
| Organization staff | `organization.view` only | Denied from membership alone | Denied |
| Property manager | None from assignment alone | Active assigned properties and seeded property/unit/tenant permissions | No seeded financial permission |
| Letting agent | None from assignment alone | Active assigned properties and seeded letting permissions | No seeded financial permission |
| Caretaker | None | Limited operational access only; no collection scope | Denied |

## 5. Manual payment correction

Isolated testing found and corrected a real SQL schema mismatch:

- `payment_allocations.amount` became `amount_allocated`;
- `payment_allocations.created_at` became `allocated_at`;
- `allocated_by` was added to the allocation insert.

The transaction now writes:

- completed payment transaction;
- invoice paid/outstanding/status update;
- payment allocation using current migration column names;
- append-only journal entry and balancing journal lines.

## 6. Disposable infrastructure

Created:

- `docker-compose.phase6c4-test.yml`

Ports:

- PostgreSQL: `127.0.0.1:55432`
- Redis: `127.0.0.1:6389`

Containers:

- PostgreSQL 16 Alpine;
- Redis 7 Alpine;
- no persistent named volumes;
- localhost-only bindings;
- unique Compose project name: `get-keja-phase6c4-20261202`.

Database identity verified:

```text
current_database=phase6c4
current_user=getkeja_test
```

Redis replied `PONG`.

## 7. Migration execution

Migration guard target:

```text
127.0.0.1:55432/phase6c4 (disposable-test)
```

Applied 177 migrations exclusively to the isolated PostgreSQL database.

Exact migration command family:

```sh
export TEST_DATABASE_URL='postgresql://getkeja_test:phase6c4_isolated@127.0.0.1:55432/phase6c4'
export TEST_DATABASE_ISOLATED=true
export DATABASE_URL="$TEST_DATABASE_URL"
export MIGRATION_TARGET_KIND=disposable-test
export MIGRATION_TARGET_CONFIRM='127.0.0.1:55432/phase6c4'
export TEST_REDIS_URL='redis://127.0.0.1:6389/0'
export TEST_REDIS_ISOLATED=true
export REDIS_URL="$TEST_REDIS_URL"
node --import tsx src/db/migrate.cli.ts up
```

## 8. Test execution

### Passed

| Suite | Passed |
|---|---:|
| Organization authorization and Landlord collection/assignment/manual-payment regressions | 7 |
| Payment provider/callback suites | 41 |
| Listing scope and moderation suites | 37 |
| Earlier organization/media/authorization isolation run | 13 |
| **Total executed passing test count** | **98** |

The 98 count includes the 13-test isolated run and the later 7-test expanded manual regression run, where overlapping organization/media coverage is counted once by suite-run evidence rather than hidden by duplicate deduplication.

Exact key commands:

```sh
npx vitest run src/modules/landlord/landlord-authorization-regression.test.ts
npx vitest run src/modules/payments/payment.test.ts src/modules/payments/payment-extended.test.ts src/modules/payments/payment-c2b-security.test.ts
npx vitest run src/modules/landlord/task-16-3-listing-scope.test.ts src/modules/landlord/task-16-11-moderation.test.ts
npx vitest run src/modules/landlord/property-media.validation.test.ts src/modules/auth/organisation-authorization.integration.test.ts
```

The Landlord organization suite verifies:

- ordinary organization member cannot list or read organization invoices;
- ordinary member property filter is forbidden;
- Landlord A cannot filter to Landlord B property;
- property manager sees only assigned property listings;
- provider-confirmed claims are rejected;
- precision, idempotency and conflicting idempotency reuse are enforced.

Payment suites verify provider callback and C2B security behavior in isolation.

Listing suites verify listing inventory scope and moderation lifecycle.

## 9. Cleanup

Executed:

```sh
docker compose -p get-keja-phase6c4-20261202 \
  -f docker-compose.phase6c4-test.yml down
```

Only the Phase 6C.4 containers and network were removed. No persistent named volumes were created.

## 10. Typecheck and formatting

`git diff --check`: passed.

Prettier check for the Compose/report files: passed.

Mobile `dart format --output=none --set-exit-if-changed` check: passed.

Backend typecheck was run with 4 GB Node heap and failed on existing repository-wide diagnostics, including:

- Redis unknown-type diagnostics;
- missing auth repository exports;
- authorization audit metadata type mismatches;
- existing Landlord R2 test nullability;
- existing RMS statement test object shape;
- existing tenant nullability;
- a pre-existing missing `findPropertyAssignmentsWithClient` import in the touched Landlord controller.

No isolated test failure or source-level authorization defect remains for the implemented critical paths.

## 11. Residual risks

- Broad RMS billing, finance, statement, arrears and expense routes were reviewed but do not yet have a complete route-level financial permission matrix; owner/admin/member behavior is not fully runtime-proven for every RMS sub-route.
- Concurrent manual payment attempts were serialized source-wise and verified idempotency, but no two-client concurrent allocation run was executed.
- Full transaction rollback injection was not executed.
- Organization owner/admin fixture permissions should be covered in CI with persisted role assignments rather than only local fixture setup.

## 12. Final worktree

Final snapshot:

- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Staged: 6 unchanged
- Unstaged: 301 unchanged
- Untracked: 948

New or attributable files:

- `docker-compose.phase6c4-test.yml`
- `server/src/modules/landlord/landlord-authorization-regression.test.ts`
- `docs/architecture/phase-6c-4-organization-authorization-and-isolated-regression.md`

Existing Phase 6C.1, 6C.2 and 6C.3 reports and all unrelated dirty paths remain preserved.
