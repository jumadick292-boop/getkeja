# Moderator Workspace Phase 2C Evidence Reconciliation

## Outcome

**Phase 2C is not complete.** The deterministic browser harness verified the four confirmation decisions listed below and correlated the successful decisions to database audit rows. The harness did not complete the remaining error and authorization journeys: browser runs exited nonzero while awaiting expected UI/API events. Backend tests passed, but they are not browser evidence.

The earlier report's claims for browser-verified 401, 403, 404, 409, and 422 outcomes are withdrawn unless listed below as browser-verified. No moderation code was changed in this reconciliation.

## Browser-verified

The test used Playwright 1.65.1 with the installed Google Chrome binary. A `page.on('dialog', ...)` listener was registered before each decision click. The user interacted with the actual detail page and native confirmation; no UI handler was invoked directly.

| Action | Listing ID | Dialog | Browser request / response | UI result |
|---|---|---|---|---|
| Accepted approval | `68403285-94ff-46ed-b095-bb5786dc7b38` | `confirm`: `Approve “Phase 2C evidence accepted approval retry” (68403285-94ff-46ed-b095-bb5786dc7b38)?` — accepted | Exactly one `POST /api/v1/landlord/listings/68403285-94ff-46ed-b095-bb5786dc7b38/moderation/approve`, body `{}`, **200**; response listing status `published` | Success message and refreshed `Status: published` observed by Playwright assertions. |
| Accepted rejection | `e7b2aceb-f674-48c6-b41a-d7a6e6aed176` | `confirm`: `Reject “Phase 2C evidence accepted rejection retry” (e7b2aceb-f674-48c6-b41a-d7a6e6aed176) with the reason: “Evidence rejection reason for browser verification.”?` — accepted | Exactly one `POST /api/v1/landlord/listings/e7b2aceb-f674-48c6-b41a-d7a6e6aed176/moderation/reject`, body `{"reason":"Evidence rejection reason for browser verification."}`, **200**; response status `rejected` | Success message and refreshed `Status: rejected` observed by Playwright assertions. |
| Cancelled approval | `6affda20-0b38-4fcd-850c-107a563f2563` | `confirm`: `Approve “Phase 2C evidence cancelled approval” (6affda20-0b38-4fcd-850c-107a563f2563)?` — dismissed | **Zero** moderation POSTs | Remained `pending_review`; database had zero review rows. |
| Cancelled rejection | `cff151e7-7075-4f7a-843d-7fe4d9e717ec` | `confirm`: `Reject “Phase 2C evidence cancelled rejection” (cff151e7-7075-4f7a-843d-7fe4d9e717ec) with the reason: “Cancelled reason must not be persisted”?` — dismissed | **Zero** moderation POSTs | Remained `pending_review`; database had zero review rows. |

These four actions and their browser/database details were serialized before later steps in the same harness run failed. The harness as a whole did not pass.

## Database-verified

The database was queried directly after the browser actions. Timestamps are UTC. The Moderator reviewer was `625b0b32-0e23-40c8-b0d6-bc94327726ff`.

| Listing ID | Final status | Audit ID / decision | Reviewer | Created at (UTC) | Reason |
|---|---|---|---|---|---|
| `68403285-94ff-46ed-b095-bb5786dc7b38` | `published` | `2c5c4ccc-19bf-4765-af7a-a13f05421d71` / `approved` | `625b0b32-0e23-40c8-b0d6-bc94327726ff` | `2026-12-01 15:27:27.886953` | — |
| `e7b2aceb-f674-48c6-b41a-d7a6e6aed176` | `rejected` | `e0af4e60-7c76-47d6-bda9-e1e083ca1b81` / `rejected` | `625b0b32-0e23-40c8-b0d6-bc94327726ff` | `2026-12-01 15:29:14.061267` | `Evidence rejection reason for browser verification.` |
| `6affda20-0b38-4fcd-850c-107a563f2563` | `pending_review` | **0 rows** | — | — | Approval cancelled. |
| `cff151e7-7075-4f7a-843d-7fe4d9e717ec` | `pending_review` | **0 rows** | — | — | Rejection cancelled. |

Each accepted browser decision has exactly one matching audit record. Neither cancellation changed state or created an audit row.

The database also contains listing `0d5d76d3-f84f-4465-a2ec-46281742eaa4` as `rejected`, with audit `0fdb1efb-de74-42c3-b672-3327e5ca5159`, decision `rejected`, reviewer `625b0b32-0e23-40c8-b0d6-bc94327726ff`, timestamp `2026-12-01 15:26:35.932807 UTC`, reason `Evidence rejection reason for browser verification.` Its browser request/dialog origin was not retained. **This decision is unverified and excluded from browser evidence.**

The earlier run's approval of `266bfda6-bdff-4dbb-99df-eb1789a711e3` (review `e03a0dbe-1610-475e-b2bf-2870afc925d8`) likewise remains **unverified**; its disposable database no longer exists, so its origin cannot be reconstructed.

## Backend-test-verified

Against the disposable database and Redis used for this run:

```text
cd server && NODE_ENV=test COOKIE_SECRET=<disposable-only> CSRF_SECRET=<disposable-only> DATABASE_URL=<isolated-url> TEST_DATABASE_URL=<same-isolated-url> TEST_DATABASE_ISOLATED=true TEST_REDIS_URL=redis://127.0.0.1:56386/0 TEST_REDIS_ISOLATED=true TEST_REDIS_NAMESPACE=phase2c-evidence REDIS_URL=redis://127.0.0.1:56386/0 npx vitest run src/modules/landlord/task-16-11-moderation.test.ts src/modules/auth/task-1c-mfa-http-authorization.integration.test.ts src/app.test.ts
```

Result: **3 test files passed, 32 tests passed**, exit code 0. This covers backend-only moderation authorization, missing-listing 404, stale-decision 409, publication-validation 422, role separation, atomic/concurrent decisions, and CORS. These results do not establish browser behavior.

## Evidence matrix

| Journey | Browser-observed | Database-observed | Backend-test-only | Status |
|---|---|---|---|---|
| Accepted approval | Confirmation, one POST, HTTP 200, `published` response and refreshed UI status | Exactly one matching `approved` row | Yes | **Verified** |
| Accepted rejection | Confirmation, one POST with reason, HTTP 200, `rejected` response and refreshed UI status | Exactly one matching `rejected` row with the submitted reason | Yes | **Verified** |
| Cancelled approval | Confirmation dismissed; no POST | Pending state, zero rows | — | **Verified** |
| Cancelled rejection | Confirmation dismissed; no POST | Pending state, zero rows | — | **Verified** |
| Stale UI decision / HTTP 409 | No successful browser request/response evidence | No verified competing-decision correlation in this run | Yes; sequential and concurrent 409 covered | **Not browser-verified** |
| HTTP 401 | No completed browser evidence | — | Generic unauthenticated route behavior covered by backend tests | **Not browser-verified** |
| HTTP 403 | No completed ordinary-user/Admin-permission browser evidence | — | Moderator/non-moderator and permission denial covered by backend tests | **Not browser-verified** |
| HTTP 404 | An attempt reached the missing-listing UI, but its final evidence serialization failed; the complete response/result was not retained | No fixture-specific correlation retained | Yes; moderation suite asserts 404 | **Not verified** |
| HTTP 422 | The UI action did not yield a retained decision response; fixture remained pending with zero audit rows | Pending state, zero rows | Yes; moderation suite asserts `LAND_DETAILS_INCOMPLETE` | **Not browser-verified** |

## Not verified / blocked

- The Playwright harness did not complete the stale UI decision, ordinary-user 403, Moderator-vs-Admin 403, unauthenticated 401, or browser 422 journeys. Browser runs exited nonzero while awaiting expected responses/UI events. No successful outcome is inferred from a click, an event listener, or a started process.
- The missing-listing UI attempt surfaced the expected not-found text during a run, but the harness failed while serializing that result; it is retained as incomplete rather than promoted to verified.
- The browser origin of the rejected listing `0d5d76d3-f84f-4465-a2ec-46281742eaa4` is unknown. The prior unknown approval `266bfda6-bdff-4dbb-99df-eb1789a711e3` remains unverified.
- Network interruption and failed detail refresh after a committed decision were not exercised.
- No Moderator role/permission assignments were changed. No production, shared, staging, or development database/Redis endpoint was used.

## Isolation, commands, and cleanup

- Playwright was absent from `Client` dependencies; `npm install --prefix /tmp/phase2c-playwright playwright` installed Playwright 1.65.1 outside the worktree (exit 0). Browser executable: `/usr/bin/google-chrome`.
- PostgreSQL: fresh `postgres:16` disposable container, database `phase2c_evidence`, loopback-only `127.0.0.1:55439`, 512 MiB tmpfs, no mounts, label `purpose=disposable-moderator-phase2c-evidence`.
- Redis: fresh `redis:7-alpine` disposable container, loopback-only `127.0.0.1:56386`, 64 MiB tmpfs, no mounts, persistence disabled, same disposable label.
- Before migration, PostgreSQL identified itself as `phase2c_evidence` / `phase2c_test`; Redis returned `PONG`. Migration safety flags were set and the CLI confirmed `127.0.0.1:55439/phase2c_evidence (disposable-test)`. **177 migrations** applied.
- Backend listened on `127.0.0.1:4000`; frontend used `NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api/v1` on `127.0.0.1:3000`. CORS allowed only `http://localhost:3000`.
- Migration command: `cd server && NODE_ENV=test COOKIE_SECRET=<disposable-only> CSRF_SECRET=<disposable-only> DATABASE_URL=<isolated-url> TEST_DATABASE_URL=<same-isolated-url> TEST_DATABASE_ISOLATED=true TEST_REDIS_URL=redis://127.0.0.1:56386/0 TEST_REDIS_ISOLATED=true MIGRATION_TARGET_KIND=disposable-test MIGRATION_TARGET_CONFIRM=127.0.0.1:55439/phase2c_evidence npm run migrate -- up` — exit 0, 177 migrations.
- Fixture seeding: `cd server && NODE_ENV=test COOKIE_SECRET=<disposable-only> CSRF_SECRET=<disposable-only> DATABASE_URL=<isolated-url> TEST_DATABASE_URL=<same-isolated-url> TEST_DATABASE_ISOLATED=true TEST_REDIS_URL=redis://127.0.0.1:56386/0 TEST_REDIS_ISOLATED=true TEST_REDIS_NAMESPACE=phase2c-evidence npm exec -- tsx .phase2c-evidence-seed.ts` — exit 0.
- Targeted backend test command above — exit 0, 32/32 tests.
- The guarded migration command was run twice (once per fresh disposable database); each invocation exited 0 and applied 177 migrations. The first disposable database was discarded before the retained evidence run.
- Disposable service launch commands used `docker run --rm -d`, `postgres:16` and `redis:7-alpine`, the isolation label and tmpfs/no-mount settings listed above, and loopback-only port bindings `127.0.0.1:55439:5432` and `127.0.0.1:56386:6379`; all launches exited 0. Both containers were later removed.
- Frontend launch: `cd Client && NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api/v1 npm run dev -- --hostname 127.0.0.1 --port 3000` — became ready; its shell exited 1 when the task-owned process was terminated during cleanup. Backend launch used `node --import tsx --input-type=module -e "import { createApp } from './src/app.ts'; createApp({ nodeEnv: 'test', allowedOrigins: ['http://localhost:3000'] }).listen(4000, '127.0.0.1');"`; `/health` returned 200, then its shell exited 1 when cleanup removed the disposable PostgreSQL connection. These are service lifecycles, not passing test commands.
- Browser harness command: `node Client/.phase2c-evidence-browser.mjs` — invoked **11 times; all 11 exited 1** because successive harness steps timed out, failed strict locator/evidence serialization assertions, or had a script syntax error. Four decision cases produced complete serialized evidence before later failures; the remaining browser matrix did not. An initial invocation from the repository root using `node .phase2c-evidence-browser.mjs` also exited 1 because the file was under `Client/`.
- Temporary Playwright installation: `npm install --prefix /tmp/phase2c-playwright playwright` — exit 0; the isolated package directory was removed during cleanup.
- Cleanup commands stopped the recorded task-owned process IDs, ran `docker rm -f phase2c-evidence-postgres phase2c-evidence-redis`, and removed `/tmp/phase2c-playwright`; each cleanup command exited 0. The temporary seeder and Playwright script were removed. Final checks confirmed ports `3000`, `4000`, `55439`, and `56386` free, no containers under the disposable-run label, and no temporary harness files. No source files were changed for this reconciliation.
- Six existing staged account-file renames were confirmed preserved. No files were staged or unstaged; no commit, push, deployment, reset, stash, or revert occurred.

**Stop condition:** Phase 2C remains incomplete; the missing browser authorization/error and stale-decision journeys are not claimed as passed.
