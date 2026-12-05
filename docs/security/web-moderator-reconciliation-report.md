# Web Moderator Reconciliation Report

## Actual Repository State
- Client is a Next.js 16 App Router app with a single auth provider, an API client, a login page, and a moderator route group (dashboard, reports, listings, history, profile).
- No server-side route protection or middleware; guards are client-only `useEffect` redirects.
- Tests: only `button.test.tsx` (2 passing). No auth/moderator tests.
- Build succeeds; lint fails (6 errors, 2 warnings).

## Files and Symbols Inspected
- `Client/src/providers/auth-provider.tsx` — `AuthProvider`, `useAuth`, `login`, `logout`, `refresh`, `refreshPromise`, `isModerator`.
- `Client/src/lib/api/client.ts` — `apiFetch`, `ApiResult`.
- `Client/src/app/(auth)/login/page.tsx` — `LoginPage`, MFA challenge state.
- `Client/src/app/(portal)/moderator/layout.tsx` — `ModeratorLayout`.
- `Client/src/app/(portal)/moderator/{dashboard,reports,listings,history,profile}/page.tsx`.
- `Client/src/app/layout.tsx` — root layout wrapping `AuthProvider`.
- `Client/src/app/forbidden/page.tsx`.
- Backend `server/src/modules/landlord/landlord.routes.ts` moderation routes (verified paths).
- Reports: `docs/security/web-moderator-workspace-investigation.md`, `docs/security/web-moderator-workspace-implementation-report.md`.

## Reconciliation Table
| Claim | Status |
| AuthProvider | IMPLEMENTED BUT NOT VERIFIED |
| Authentication API client | IMPLEMENTED BUT NOT VERIFIED |
| Login page | PARTIALLY IMPLEMENTED (MFA verify call not wired to set session/token) |
| Token storage | IMPLEMENTED (in-memory access token) |
| Refresh-token handling | PARTIALLY IMPLEMENTED (concurrency lock uses stale closure; `refresh` unused warning) |
| MFA handling | PARTIALLY IMPLEMENTED (challenge UI exists but verify does not establish authenticated session; `user` not set after MFA verify) |
| Moderator layout/sidebar | IMPLEMENTED BUT NOT VERIFIED |
| Moderator dashboard | IMPLEMENTED (real pending count via queue total) |
| Reports queue | IMPLEMENTED BUT NOT VERIFIED |
| Listing review | IMPLEMENTED BUT NOT VERIFIED |
| Approval/rejection actions | IMPLEMENTED BUT NOT VERIFIED |
| Moderation history | IMPLEMENTED BUT NOT VERIFIED |
| Moderator profile | IMPLEMENTED BUT NOT VERIFIED |
| Route guards | CLIENT-ONLY (NOT SERVER-SIDE) |
| Server-side authz | NOT IMPLEMENTED (no middleware/BFF) |
| Tests (moderator/auth) | NOT IMPLEMENTED |

## Confirmed Working Functionality
- Login posts to `/auth/login/email` with `x-client-platform: web`; reads `x-access-token` header; stores token in memory.
- Refresh token remains in HttpOnly cookie (`credentials: "include"`); refresh endpoint called.
- Dashboard fetches real pending count from moderation queue.
- All five moderation endpoints integrated with correct paths; 401/403/409/422 surfaced via `ApiResult`.
- Moderator-only layout redirects unauthenticated/non-moderator users client-side.

## Missing or Incomplete Functionality
- MFA verify does not set access token/user; after verify, session is not established, so moderator pages redirect to login.
- Refresh concurrency lock has stale-closure bug (`refreshPromise` dependency); `refresh` never called anywhere (no auto-refresh on 401).
- No server-side route protection; moderator pages are statically prerendered.
- No tests for auth/moderator flows.
- Lint errors (`any` types, unused vars).

## Security Findings
- No server-side authorization; client guard is bypassable by direct navigation/API calls (backend still enforces, but UI exposure remains).
- MFA-unverified users cannot reach moderator pages only if login does not set user on MFA-required; however MFA verify path does not establish session, so MFA-complete users are blocked too (functional regression).
- Access token in memory (safe from XSS storage) but attached manually; no auto-attach in `apiFetch` unless passed.
- Refresh token in HttpOnly cookie confirmed by contract usage.
- Refresh concurrency not safely implemented; untested.
- Moderator endpoints protected by backend (moderator role); admin APIs inaccessible to moderators per backend (not verified in UI).
- No verification that MFA-unverified tokens cannot reach moderator endpoints.

## Tests and Build Results
- `npm run test`: 1 file, 2 tests passed.
- `npm run build`: success (11 static pages).
- `npm run lint`: 6 errors, 2 warnings.

## Exact Recommended Next Implementation Task
Implement a secure session adapter: wire MFA verify to set access token and user; add auto-refresh on 401 with a correct concurrency lock; add Next.js middleware for server-side route protection; replace `any` types; add focused auth/moderator tests.
