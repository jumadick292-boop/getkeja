# Moderator Listing Integrity — Phase 2B-1

## Result

The backend moderation paths serialize each listing decision and commit its state transition and audit record together. The focused database-backed suite passed twice against a dedicated, local, disposable PostgreSQL and Redis environment. Phase 2B-1 is **verified by the focused suite**; repository-wide typechecking remains blocked by unrelated existing diagnostics.

## Verified root causes

- Approval checked `pending_review` in the controller before entering `publishListingAtomic`. That repository function locked the listing but did not re-check its status under the lock, and its update matched only the listing ID.
- Rejection used the general-purpose, unguarded `setListingStatus` update.
- Both individual and bulk endpoints inserted moderation history after the state update using a separate pool query. An audit insertion failure could therefore leave an unreviewed state transition, and concurrent decisions could overwrite one another and create contradictory reviews.
- The append-only audit trigger and schema constraints already existed and were sufficient; no migration was needed.

## Files changed

- `server/src/modules/landlord/landlord.repository.ts` — added `decideListingModeration`, which locks and checks the listing, validates approval through the transaction client, conditionally updates only `pending_review`, inserts the review on that same client, and returns only after commit. Missing listings remain distinguishable from stale-state conflicts. A focused test run exposed PostgreSQL error `42P08` because an untyped `$3` parameter appeared in both an enum assignment and a `CASE` expression; the status parameter and `CASE` comparison now explicitly cast to `listing_status`.
- `server/src/modules/landlord/landlord.controller.ts` — routed individual and bulk approval/rejection through the atomic repository operation. Existing authorization, reason validation, response forms, structured publication-validation errors, and post-approval search alert behavior remain in place.
- `server/src/db/tx.ts` — logs rollback failures, preserves the original transaction error, and releases a connection with a rollback error so the pool discards a potentially unusable connection.
- `server/src/modules/landlord/task-16-11-moderation.test.ts` — added missing-listing, sequential rejection conflict, three concurrent-decision, and audit-insert rollback cases. The file now contains 18 moderation tests.
- `docs/security/moderator-listing-integrity-phase-2b-1-report.md` — this report.

No frontend, route, permission, migration, or audit-trigger files were changed.

## Transaction and concurrency behavior

Both approval and rejection now:

1. Check out one client through the shared transaction helper.
2. `SELECT` the listing `FOR UPDATE`; return not-found if absent and conflict if its locked status is not `pending_review`.
3. For approval, run the existing publication validator using that same client. Its structured 422 error is preserved.
4. Update with a `WHERE id = $1 AND status = 'pending_review'` predicate and verify a row was returned.
5. Insert the corresponding audit record with that same client.
6. Commit only after the audit insert succeeds.

The row lock serializes competing decisions. A waiting request re-reads the committed status after acquiring the lock and returns the existing 409 conflict rather than making a second decision. The conditional update is an additional state-transition guard. Bulk decisions now use the same operation independently per listing, preserving per-item outcomes.

Any validation, transition, or audit error causes rollback. The rollback regression uses a valid but nonexistent reviewer UUID to trigger the database foreign-key constraint after the rejection update is attempted; it checks that the listing remains pending, no review is committed, and the pool can execute another query. The database-enforced immutable audit trigger was not weakened or changed.

## Regression coverage added

- Missing listing returns 404.
- An approved listing cannot subsequently be approved or rejected.
- A rejected listing cannot subsequently be approved or rejected.
- Two simultaneous approvals, two simultaneous rejections, and simultaneous approval/rejection each yield exactly one 200 and one 409, with final state matching the sole audit decision.
- Audit insertion failure rolls back the state transition and leaves the pool usable.
- Existing tests continue to cover rejection-reason validation, publication validation and structured 422 responses, authorization denial, and audit immutability.

Concurrent tests hold a listing row lock, start both HTTP decisions, and wait until both database requests are observably queued on the moderation lock before releasing it. They do not use arbitrary sleeps to create the race.

## Test-database isolation and execution

The existing application PostgreSQL container was not used: it is mapped to development port 5433 and has persistent storage. Instead, two new test-only Docker containers were created with `--rm`, dedicated names and labels, loopback-only ports, and tmpfs storage:

- PostgreSQL 16: `127.0.0.1:55439`, database `phase2b1_verification`, role `moderation_test`; host authentication was trust-only inside this disposable container. It had no mounted volumes.
- Redis 7: `127.0.0.1:56386`, database 0; persistence was disabled and `/data` was tmpfs. It had no mounted volumes.

These are dedicated local services, not the application/developer services on ports 5433/6379 or other shared databases. The repository’s database and Redis guards accepted the explicit values with `TEST_DATABASE_ISOLATED=true` and `TEST_REDIS_ISOLATED=true`. The migration CLI additionally confirmed `127.0.0.1:55439/phase2b1_verification` as a disposable-test target and verified the connected database identity.

Setup command:

```sh
cd server &&
NODE_ENV=test \
DATABASE_URL=postgres://moderation_test@127.0.0.1:55439/phase2b1_verification \
TEST_DATABASE_URL=postgres://moderation_test@127.0.0.1:55439/phase2b1_verification \
TEST_DATABASE_ISOLATED=true \
REDIS_URL=redis://127.0.0.1:56386/0 \
TEST_REDIS_URL=redis://127.0.0.1:56386/0 \
TEST_REDIS_ISOLATED=true \
MIGRATION_TARGET_KIND=disposable-test \
MIGRATION_TARGET_CONFIRM=127.0.0.1:55439/phase2b1_verification \
node --import tsx src/db/migrate.cli.ts up
```

Result: **177 migrations applied** to the disposable database. A direct read-only verification confirmed database identity, 177 migration ledger entries, and the audit trigger `trg_listing_moderation_immutable` enabled (`O`).

Focused test command:

```sh
cd server &&
NODE_ENV=test \
DATABASE_URL=postgres://moderation_test@127.0.0.1:55439/phase2b1_verification \
TEST_DATABASE_URL=postgres://moderation_test@127.0.0.1:55439/phase2b1_verification \
TEST_DATABASE_ISOLATED=true \
REDIS_URL=redis://127.0.0.1:56386/0 \
TEST_REDIS_URL=redis://127.0.0.1:56386/0 \
TEST_REDIS_ISOLATED=true \
npx vitest run src/modules/landlord/task-16-11-moderation.test.ts
```

Results after fixing the enum-parameter typing defect:

- Standard focused run: **1 test file passed; 18 tests passed; exit code 0** (9.48 seconds).
- Verbose focused run: **1 test file passed; 18 tests passed; exit code 0** (12.93 seconds).
- Coverage includes simultaneous approval/approval, rejection/rejection, and approval/rejection; each concurrency case produced exactly one 200 and one 409, and the final state matched its single audit record. The audit-insert failure test confirmed rollback left the listing pending, no review committed, and the database connection usable.
- The other passing cases covered queue authorization/pagination/status filtering; detail and cross-provider access; missing listings; successful approval/rejection and audit history; sequential stale decisions; required rejection reason; provider self-approval denial; publication 422 validation; and audit immutability.
- The initial focused run before the enum cast fix had 9 failures. Its primary cause was PostgreSQL error `42P08` in the transition query. The immutable-history test also failed in that run because the preceding rejection had returned 500 and therefore had not inserted a review. All 18 passed after the scoped fix.

## Validation results

- `git diff --check -- server/src/db/tx.ts server/src/modules/landlord/landlord.controller.ts server/src/modules/landlord/landlord.repository.ts` — passed.
- `cd server && npm run typecheck` — did not complete; Node exhausted its default heap.
- `cd server && NODE_OPTIONS=--max-old-space-size=4096 npm run typecheck` — rerun after implementation changes; failed with the same 18 existing diagnostics in unrelated files: `src/db/redis.ts` lines 90 and 159; `src/modules/landlord/landlord-r2-integration.test.ts` lines 914, 920, 925, 934, 942, 952, 965, and 971; `src/modules/rms/statements/statements.integrity.test.ts` lines 176–177; `src/modules/rms/statements/statements.test.ts` lines 228–230; and `src/modules/tenant/tenant.repository.ts` lines 451–452. No diagnostics were reported in the changed moderation files, including the test file.

## Preservation and remaining limitations

- No frontend or mobile files were changed by this phase.
- The six pre-existing staged account-file renames remained staged; no other staged entries were present. No files were staged, unstaged, committed, pushed, or deployed.
- Unrelated dirty-worktree changes were preserved.
- The focused integrity behavior is verified against the disposable local database. Repository-wide typecheck remains blocked by the unrelated diagnostics above; those files were not changed.
- The disposable PostgreSQL/Redis containers and their temporary storage were removed after verification.
