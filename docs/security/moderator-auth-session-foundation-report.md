# Moderator Authentication and Session Foundation (Phase 2A)

**Date:** 2026-12-01
**Scope:** Web authentication/session behavior, API token handling, MFA recovery-code wiring, Moderator logout controls, focused tests.
**Validation mode:** Mocked frontend tests and local build/type/lint checks. No production credentials, live backend requests, database changes, backend modifications, or actual session actions.

## Summary

The web auth foundation now restores a session before the Moderator route guard acts, using the backend's HttpOnly refresh cookie and then verifying identity/roles/permissions with `/api/v1/auth/me`. Access tokens remain in memory. The API client reads the current token through its registered getter and shares a single refresh operation between concurrent 401 responses; each original request retries at most once with the newly returned token.

TOTP and recovery codes are sent using the backend-defined fields. Both logout and logout-all are exposed in the Moderator sidebar; local state is cleared even when the network request fails. An auth epoch prevents an in-flight refresh from restoring state after logout.

The previous auth-test failures were caused by render cleanup not running between tests. Explicit React Testing Library cleanup fixes the leakage. Final frontend tests, TypeScript, lint and production build all pass.

## Files changed

- `Client/src/providers/auth-provider.tsx` — startup restoration, `/auth/me` verification, fresh token refs, epoch protection, MFA request fields, logout methods.
- `Client/src/lib/api/client.ts` — live token getter, shared refresh promise, one retry with refreshed token, auth registration cleanup.
- `Client/src/app/(auth)/login/page.tsx` — recovery-code input guidance.
- `Client/src/app/(portal)/moderator/layout.tsx` — visible logout and logout-all controls with post-action navigation.
- `Client/vitest.setup.ts` — explicit cleanup after each test.
- `Client/src/providers/auth-provider.test.tsx` — isolated auth/session/MFA/logout tests.
- `Client/src/lib/api/client.test.ts` — token getter, shared refresh, retry limits, 403 and refresh-endpoint behavior tests.
- `Client/src/app/(portal)/moderator/layout.test.tsx` — startup wait, unauthenticated/non-moderator denial, moderator access and logout navigation tests.
- `docs/security/moderator-auth-session-foundation-report.md` — this report.

`Client/src/app/layout.tsx` was already modified in the worktree before this task to wrap the app with `AuthProvider`; it was inspected and left unchanged. No staged account-file renames or unrelated worktree files were edited.

## Previous test failures and correction

The original `auth-provider.test.tsx` rendered three AuthProvider instances but did not unmount them between cases. The Vitest setup imported only jest-dom; with Vitest's default non-global setup, React Testing Library's automatic cleanup hook was not registered. Consequently:

1. The successful-verify test's `getByTestId("mod")` matched elements from both the successful and prior unauthenticated provider renders.
2. The invalid-verify test checked the first `user` element and observed `u1` left in the DOM by the successful-verify test.

`Client/vitest.setup.ts` now explicitly imports `afterEach` from Vitest and calls Testing Library `cleanup()`. Test mocks are restored and global fetch stubs removed between cases; test cases render independent providers. The shared refresh operation is awaited in relevant tests and provider auth callbacks unregister when their provider unmounts.

## Session restoration

### Backend contract inspected

- `POST /api/v1/auth/refresh` reads the `getkeja_refresh` HttpOnly cookie, rotates the refresh token, sets the renewed cookie, and returns the access token in the `x-access-token` response header. The web client sends `credentials: "include"` and does not read or store refresh credentials in JavaScript.
- `GET /api/v1/auth/me` accepts the access token in a Bearer header and returns the caller's user identity, roles and resolved permissions.

### Client behavior

- `AuthProvider` initializes with `loading: true`.
- Its startup effect registers the token getter/refresh callback and invokes a guarded startup refresh. A provider ref prevents repeated startup restoration; the API client also coalesces concurrent refresh calls.
- After refresh succeeds, the provider calls `/auth/me` with the returned access token. It establishes user/token state only after that endpoint returns a valid user and role list. The login/MFA success paths likewise load identity from `/auth/me` instead of trusting login-response role data.
- A failed, expired, revoked or invalid refresh/session ends startup unauthenticated. A failed `/auth/me` check does not establish a session.
- The Moderator layout waits while initialization is in progress, then redirects unauthenticated users to login or authenticated non-moderators to the forbidden page.
- There is no `localStorage`, `sessionStorage` or JavaScript access to `document.cookie` in the changed auth/session code.

The frontend tests mock these backend contracts; no live backend reload flow or cross-origin cookie behavior was exercised.

## API token synchronization and refresh concurrency

- `registerAuth` retains both the live token getter and refresh callback and returns an unregister function that cannot clear a newer registration.
- The provider's getter reads `accessTokenRef.current`, updated synchronously whenever a session is established or cleared. It does not depend on a potentially stale React render closure.
- `refreshAuthSession()` shares one in-flight refresh promise. All concurrent 401 handlers await the same result.
- `apiFetch` uses the latest getter value for a request unless an explicit token is supplied. After refresh, it retries the original request once with the token returned by that refresh operation.
- 403 responses do not refresh. `/auth/refresh` is excluded from automatic refresh, preventing recursive refresh. A failed refresh does not retry the original request.
- Provider auth epochs and a disabled-auth flag prevent delayed refresh results from restoring a session after logout, logout-all, or an invalidated auth transition. Failed refresh clears current user/token state.

## MFA verification

The backend `verifyMfaSchema` supports `totpCode`, `recoveryCode`, and `code`, with `methodType` values including `totp` and `recovery_codes`.

- TOTP selection sends `{ challengeId, methodType: "totp", totpCode }`.
- Recovery-code selection sends `{ challengeId, methodType: "recovery_codes", recoveryCode }`; the code is no longer sent as an ordinary `code` field.
- Other supported one-time-code methods use the backend `code` field with their selected method.
- Failed or already-used recovery-code responses leave the provider unauthenticated and display the backend error in the login UI.
- Successful MFA requires an access-token response header and a successful `/auth/me` verification before authenticated state is set.
- MFA enrollment remains outside this implementation.

These are frontend contract tests with mocked responses; invalid/used codes were not submitted to a real backend.

## Logout, logout-all and authorization

- `POST /api/v1/auth/logout` is wired to the visible **Log out** control. Provider state is cleared before the request and remains cleared on network failure; the layout navigates to `/login`.
- The existing backend supports authenticated `POST /api/v1/auth/logout-all`. Its controller calls `logoutAllSessions`, clears the refresh cookie and returns success. The session service revokes all user sessions and associated refresh tokens. The visible **Log out all devices** control calls this endpoint and clears local state even if the request fails.
- Both controls use the current access token. They do not attempt refresh after local logout has begun.
- Route protection remains client-side only. No fake Next middleware or claim of server-side page authorization was added. Backend authorization remains authoritative for moderator APIs; the backend moderation routes enforce `property.moderate`. Client roles/permissions are used for navigation only and come from `/auth/me`.
- A failed logout-all network request still clears this browser's local state, but cannot guarantee remote revocation when the server did not receive/process the request. The UI navigates to login regardless.

## Automated coverage

Coverage added or expanded:

- Provider/session tests: Strict Mode startup calls refresh once; valid restoration loads `/auth/me`; expired/revoked refresh remains unauthenticated; MFA-required login does not authenticate; login roles are not trusted over `/auth/me`; TOTP/recovery-code request fields; failed MFA; failed post-expiry refresh clears state; logout network failure; logout-all endpoint; stale refresh after logout.
- API client tests: current token getter; concurrent 401 requests share refresh and retry with fresh token; failed refresh does not retry; 403 and refresh endpoint do not refresh; original request retries no more than once.
- Moderator layout tests: no redirect before initialization completes; non-moderator denial; restored moderator access; visible logout sends request and navigates to login.
- Global RTL cleanup prevents prior DOM/provider instances leaking between tests.

All tests use mocked `fetch`; no test performs an actual moderation decision or uses production data.

## Exact validation results

Commands were run from `Client/`:

| Command | Result |
|---|---|
| `npx vitest run src/providers/auth-provider.test.tsx` | **11 passed / 11 total**; run independently twice, both runs passed |
| `npx vitest run` | **4 test files passed; 21 tests passed / 21 total** |
| `npx tsc --noEmit` | **Passed**, exit code 0 |
| `npm run lint` | **Passed**, exit code 0; no warnings |
| `npm run build` | **Passed**, exit code 0; Next.js compiled, ran TypeScript and generated 11 static pages including `/login` and all five moderator routes |

No backend test suite was run. Backend endpoint behavior was source-inspected only. There was no live API, browser E2E, production credential, database, staging, commit, push or deployment activity.

## Remaining limitations

1. Moderator page access is not server-side protected. Backend API authorization remains the security boundary; actual server-side page protection would need a supported server-verifiable session contract.
2. Startup restoration depends on the existing HttpOnly cookie being sent with credentialed requests and the deployed CORS/origin configuration being correct. That cross-origin deployment behavior was not tested here.
3. There was no real backend or browser reload test; mocked tests establish frontend behavior against the inspected contract, not a deployed end-to-end session.
4. Logout-all locally logs this browser out even on request failure; remote session revocation is only guaranteed when the backend successfully receives and processes the request.
5. No broader moderator workflow changes were made: report management, listing-review UX, dashboard, history and profile remain as previously audited.

## Worktree preservation

The six pre-existing staged account-file renames remain staged and unchanged. No files were staged, unstaged, committed, pushed or deployed. Unrelated dirty and untracked work was preserved.
