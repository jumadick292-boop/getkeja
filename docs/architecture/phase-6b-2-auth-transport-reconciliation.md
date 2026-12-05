# Phase 6B.2 — Authentication Transport Forensic Reconciliation

**Repository:** `/home/jamal/Desktop/collab/get-keja-repo`  
**Mode:** Reconcile and narrowly repair Mobile authentication transport; no backend or portal/search implementation.

## Result

**Phase 6B.2: PASS for the tested Mobile transport behavior.** Focused fake-adapter tests now demonstrate stored Bearer authentication, missing/blank token omission, refresh and rotated-token persistence, retry bounds, concurrent refresh handling, failed-refresh session clearing, and recursive log redaction.

**Runtime limitation:** no live backend, emulator, or database-backed auth journey was run. The tests prove the Dio/interceptor behavior with controlled adapters; they do not prove an authenticated request against a running deployment.

## 1. Preflight and preservation

- Repository root: `/home/jamal/Desktop/collab/get-keja-repo`
- Branch: `main`
- HEAD: `ae828a56698f8d5bd168220d3e9de0a650d036b8`
- Preflight: 6 staged entries, 299 unstaged entries, 934 untracked paths; 1,235 porcelain entries.
- `Mobile/lib/core/api/api_client.dart` and `Mobile/test/core/api/api_client_test.dart` were already modified before this reconciliation. The earlier Phase 6B.2 report and Phase 6B.3 audit report were already untracked and were preserved.
- Snapshots: `/tmp/phase-6b-2-reconcile-preflight-{status,porcelain,staged,unstaged,untracked}.txt`.

No staged changes were altered. No staging, unstaging, commit, push, reset, clean, stash, or revert action was performed.

## 2. Previous report compared with source

The previous [Phase 6B.2 transport report](./phase-6b-2-mobile-auth-transport.md) described the Bearer-token path as repaired and reported the exact stored token on initial requests and retries. At this reconciliation’s preflight, direct source checks confirmed that both interceptor assignments already used `Bearer` plus the stored access token; the tests likewise asserted those exact values. The `******` visible in earlier tool-rendered source/test excerpts was display redaction, not a literal assignment in the file. The previous report’s “literal placeholder” root-cause description was therefore inaccurate for the source that was actually present at this preflight.

The rest of the prior transport behavior was substantially supported by source and its tests: refresh used the stored refresh token, stored returned credentials, bounded retries, and cleared credentials after refresh failure. Two gaps were not covered by the prior evidence:

1. Logging tests checked an authenticated request header but not nested token fields in the refresh response. `LoggingInterceptor._sanitizeBody()` redacted only one map level, so the refresh response’s nested access and refresh tokens appeared in debug logs.
2. The shared `_refreshFuture` coalesced requests whose 401s overlapped an active refresh, but a delayed request using the old access token could receive its 401 after that future was cleared and start another refresh unnecessarily.

## 3. Changes in this reconciliation

### [api_client.dart](../../Mobile/lib/core/api/api_client.dart)

- Preserved the existing `AuthTokenStorage`, refresh endpoint, and refresh-token rotation mechanism.
- On an expired-token response, compare the token on the failed request with the current stored access token. If storage already contains a different non-empty token, retry with it rather than starting another refresh. This handles late 401 responses after a concurrent refresh has completed.
- Keep using the existing shared in-flight refresh future when the failed request still carries the current token. The retry remains marked as retried; a subsequent 401 does not start another refresh and clears stored credentials.
- Make debug body sanitization recursive through nested maps and iterables. Sensitive keys containing `token`, `password`, `secret`, `code`, or `otp` remain redacted at every level.
- The initial and retry `Bearer` assignments were already correct at preflight and were not changed during this reconciliation.

### [api_client_test.dart](../../Mobile/test/core/api/api_client_test.dart)

Added/strengthened controlled-adapter regressions for:

- Exact stored-token Bearer attachment and omission of absent, whitespace-only, and stale request authorization.
- Refresh request using the stored refresh token; rotated access and refresh token persistence; retry with the refreshed token.
- No exposure of old/new access or refresh token values in logs, including nested refresh response data.
- One refresh for concurrent expired requests and reuse of the stored fresh token for a delayed stale-token 401.
- Refresh failure clearing credentials and surfacing the original request failure; unauthorized retry does not refresh or retry indefinitely.

### [phase-6b-2-auth-transport-reconciliation.md](./phase-6b-2-auth-transport-reconciliation.md)

This evidence report is the only newly added path in the worktree.

## 4. Token lifecycle and authorization contract

`AuthTokenStorage` uses the existing `SecureStorageService` abstraction and the configured secure storage keys. On each request, `AuthInterceptor` reads the current access token, removes any existing Authorization header, and attaches `Bearer <stored access token>` only when that value is non-empty after trimming. This prevents caller-supplied or stale request headers from surviving when storage has no valid token.

For supported 401 codes (`TOKEN_EXPIRED`, `TOKEN_REVOKED`, `UNAUTHORIZED`), eligible requests use the stored refresh token through the existing `/refresh` flow. Returned credentials are persisted through `AuthTokenStorage.saveTokens`; the retry reads/uses the current stored access token. Overlapping failures share `_refreshFuture`; delayed old-token failures reuse the newly stored access token. Requests already marked retried are not refreshed again. Failed refresh clears stored credentials and returns the original request failure.

The backend contract remains unchanged. `server/src/modules/auth/auth.middleware.ts` accepts an Authorization header beginning with `Bearer `, extracts its token, and validates it through the existing session service. No backend auth, MFA, revocation, account-state, or ownership code was modified.

## 5. Validation

### Final focused tests

Command:

```sh
cd Mobile && flutter test --dart-define=API_BASE_URL=http://127.0.0.1:4000 test/core/api/api_client_test.dart test/features/authentication/auth_state_test.dart
```

**Exit code: 0.** All 12 tests passed: 10 API-client/request-interceptor tests and 2 auth-state tests. The API tests use fake Dio adapters; no live auth server was exercised.

### Final analyzer

Command:

```sh
cd Mobile && flutter analyze --no-fatal-infos lib/core/api/api_client.dart test/core/api/api_client_test.dart
```

**Exit code: 0.** Four info-level diagnostics were reported, with no warning or error:

| File | Line | Severity | Message |
|---|---:|---|---|
| `lib/core/api/api_client.dart` | 88 | info | `avoid_renaming_method_parameters`: parameter `error` does not match overridden parameter name `err`. |
| `lib/core/api/api_client.dart` | 293 | info | `avoid_renaming_method_parameters`: parameter `error` does not match overridden parameter name `err`. |
| `lib/core/api/api_client.dart` | 414 | info | `use_null_aware_elements`: use `?` instead of the null check for the `profileId` map entry. |
| `lib/core/api/api_client.dart` | 415 | info | `use_null_aware_elements`: use `?` instead of the null check for the `organizationId` map entry. |

These are pre-existing code patterns, not introduced by this reconciliation; the affected method signatures and upload map conditions are present in `HEAD`.

For comparison, the standard command without `--no-fatal-infos`:

```sh
cd Mobile && flutter analyze lib/core/api/api_client.dart test/core/api/api_client_test.dart
```

returned **exit code 1** because the same four info diagnostics are fatal under the default analyzer invocation. There were no analyzer errors or warnings.

Other checks:

- `cd Mobile && dart format lib/core/api/api_client.dart test/core/api/api_client_test.dart` — exit 0; final run formatted 0 files.
- `git diff --check` — exit 0; no output.

An intermediate test run failed while adding the recursive log assertion: it exposed nested refresh-response tokens in the debug log. The sanitizer was corrected and the final focused suite passed. A first version of the new test wiring also had a compile-time `add`/`addAll` mistake; it was corrected before the final test run.

### Not run

- Live backend, device/emulator, and database-backed auth refresh journey: not run. Existing live auth fixtures mutate a database, so they were not run in this task.
- Migrations or database operations: not run.

## 6. Worktree comparison

Final comparison against the preflight snapshots:

- Staged path snapshot: unchanged, 6 entries.
- Unstaged path snapshot: unchanged, 299 entries. The intended Mobile API-client and test files were already modified at preflight and remain the only auth source/test paths changed here.
- Untracked snapshot: 934 preflight paths; final has 935. The only additional untracked path is this reconciliation report.
- Porcelain entries: 1,235 at preflight; 1,236 at final, solely from the new report.
- Phase 6B.2 and Phase 6B.3 prior reports and all unrelated staged, unstaged, deleted, and untracked work remain preserved.

No search, saved-search, backend, migration, configuration, or other portal code was changed.

## Decision

**Phase 6B.2: PASS** — focused controlled-adapter tests demonstrate the requested transport behavior, refresh-failure cleanup, bounded retries, concurrent refresh handling, and token-safe logging. Live authenticated runtime behavior remains unverified and is not claimed.
