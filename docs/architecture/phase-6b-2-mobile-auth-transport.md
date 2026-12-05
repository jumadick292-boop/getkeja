# Phase 6B.2 — Repair Authenticated Mobile API Transport

**Audit date:** 2026-12-02
**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`
**Branch / HEAD:** `main` / `ae828a56698f8d5bd168220d3e9de0a650d036b8`

## Result

**Phase 6B.2: PASS** — focused tests demonstrate stored-token headers, header omission without a token, successful refresh and new-token retry, session clearing on refresh failure, one-retry protection, and sanitized logs. The affected-file analyzer command returned exit code 1 for four existing info-level lints; these are detailed below and are outside the changed logic.

## Root cause and changes

The request interceptor read secure storage but sent the literal `******` placeholder. Its 401 retry path also sent that placeholder instead of the refreshed token. The request path preserved a caller-supplied stale Authorization header when storage had no token.

Changed files:

- `Mobile/lib/core/api/api_client.dart`
- `Mobile/test/core/api/api_client_test.dart`
- `docs/architecture/phase-6b-2-mobile-auth-transport.md` (this report)

No backend source, migrations, database, configuration, other application code, or tests were changed.

## Interceptor behavior

| Case | Before | After |
|---|---|---|
| Initial request with stored token | Read the token but sent `******`; could leave a caller-supplied header untouched. | Remove any existing Authorization header, then attach the exact non-empty stored value as `Bearer <access_token>`. |
| Missing/blank stored token | Could leave a stale caller-supplied header. | Remove Authorization and send no credential header. |
| Successful refresh | Read the stored refreshed token but retried using `******`. | Refresh through the existing refresh-token flow; persist access and rotated refresh tokens through `AuthTokenStorage`; retrieve the stored access token and retry with its Bearer header. |
| Failed refresh | Cleared tokens, but could fall through with ambiguous retry/error handling. | Clear stored tokens and surface the original failed request. A malformed refresh response without a non-empty access token is treated as revoked. |
| Unauthorized retry | Could not demonstrate a valid bounded retry path. | Mark the request retried; a subsequent 401 is not refreshed again. A retry error is surfaced. |

`LoggingInterceptor` continues to redact authorization/token headers. The regression test captures debug logs and confirms the stored test token never appears in them. `_retryDio` and `_refreshDio` are optional constructor dependencies for deterministic transport tests; normal app construction remains unchanged and defaults to the existing dedicated refresh Dio and retry transport.

## Regression coverage

`api_client_test.dart` now verifies:

- The exact stored token is sent in the Bearer format and not exposed in logs.
- Missing storage removes a stale request Authorization header and sends none.
- A 401 invokes refresh, persists refreshed access/refresh tokens, and retries with the new token, not the expired one.
- Refresh failure clears tokens, sends no retry, and surfaces the original `TOKEN_EXPIRED` response.
- A retry that remains unauthorized is attempted only once and does not trigger a second refresh.
- Existing API path-prefix behavior remains covered.

The auth-state unit test also ran. The live refresh-rotation journey was not run: its fixture calls `DELETE` and `UPDATE` against the disposable PostgreSQL test database, which would violate this task's no-database-modification constraint.

## Validation

| Command | Result |
|---|---|
| `cd Mobile && dart format lib/core/api/api_client.dart test/core/api/api_client_test.dart` | Exit 0; no further formatting changes. |
| `cd Mobile && flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 test/core/api/api_client_test.dart test/features/authentication/auth_state_test.dart` | Exit 0; all 9 tests passed. |
| `cd Mobile && flutter analyze lib/core/api/api_client.dart test/core/api/api_client_test.dart` | Exit 1; four info-level diagnostics, no errors or warnings. Two are existing `onError` parameter-name lint findings; two are existing null-aware-element lint findings in the upload form-data map. Those lines were unchanged from HEAD. |
| `git diff --check` and `git diff --cached --check` | Exit 0. |

The first focused-test invocation was made from the repository root and returned exit 1 because Flutter could not find `pubspec.yaml`; rerunning with `cd Mobile` passed. No live backend, emulator, migration, or database test was run.

The backend contract was inspected in `server/src/modules/auth/auth.middleware.ts`: it extracts the token after the `Bearer ` prefix and passes it to `sessionService.validateAccessToken`. That session validation and all backend MFA, account-state, revocation, and ownership checks remain unchanged; no backend files were modified.

## Git preservation check

Preflight confirmed repository root `/home/jamal/Desktop/collab/get-keja-repo`, branch `main`, and HEAD `ae828a56698f8d5bd168220d3e9de0a650d036b8`. The Phase 6B.1A baseline matched the preflight staged (6), unstaged (297), and untracked (932) path snapshots. The prior audit report and all unrelated worktree changes were preserved.

Final comparison against the Phase 6B.2 preflight:

- Staged paths: unchanged.
- Pre-existing unstaged paths: unchanged; only `Mobile/lib/core/api/api_client.dart` and `Mobile/test/core/api/api_client_test.dart` were added as modified paths.
- Pre-existing untracked paths: unchanged; only this report was added.
- No stage/unstage, commit, push, reset, clean, stash, revert, database, or migration action was performed.

## Decision

**Phase 6B.2: PASS** — the requested authenticated transport behavior and failure bounds are demonstrated by focused tests. The analyzer's four existing info-level findings remain documented and were not changed as unrelated work.
