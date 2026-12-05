# Get Keja authentication and authorization audit

**Assessment date:** 2026-11-29
**Scope:** Flutter mobile client, Express authentication modules, auth-related configuration, migrations, and the configured local development database.
**Mode:** Assessment only. No authentication code, policy, schema, credentials, sessions, or roles were changed.

## A. Executive verdict

**SIGNIFICANT AUTHENTICATION DEFECTS** for the stated requirements and release path.

Three reproduced or directly evidenced defects can prevent stable authentication or defeat the stated mandatory-MFA requirement:

1. With JWT keys omitted, the server creates an in-memory RSA key pair in every environment. A token issued in one production process fails verification in a fresh process. This was reproduced with `NODE_ENV=production` and no JWT keys.
2. MFA enrollment is expressly skippable. The server clears `mfa_enrollment_required`, then subsequent password sign-ins issue a complete session without a second factor. A checked-in integration test asserts that behavior. New company-issued driver accounts are also created with MFA enrollment disabled.
3. The Android release workflow does not supply `API_BASE_URL`, while the Flutter API provider throws when it is absent. The release build may finish, but the first authentication-provider construction in the app will fail.

Two additional production configuration defects are conditional on deployment values: missing email/SMS provider settings silently choose development transports that do not deliver in production, and the local Google authorization-code client ID is missing from the configured allowed audiences. Production environment values are not available in this checkout, so these are reported as configuration risks and not asserted as production incidents.

The local database migration ledger is in sync with all 171 migration files (no pending migrations or checksum drift). A sanitized aggregate found two local active global `house_seeker` assignments without matching `user_roles` display rows. Those rows’ identities were not inspected, and this local-only finding does not establish production drift.

## B. Authentication architecture map

```mermaid
flowchart LR
  UI[Flutter sign-in, registration, OTP, MFA, recovery screens]
  State[AuthNotifier / Riverpod auth state]
  Client[ApiClient / Dio AuthInterceptor]
  Secure[flutter_secure_storage]
  Routes[Express /api/v1/auth routes]
  Ctrl[Auth, session, MFA, account controllers]
  Login[auth.login.service: login, OTP, MFA handoff, Google login]
  Reg[auth.service: registration, verification, recovery, Google linking]
  Sessions[session.service / jwt.service]
  Repo[auth.repository: raw PostgreSQL queries]
  PG[(PostgreSQL: users, identities, roles, sessions, refresh tokens, OTP/MFA records)]
  Redis[(Redis: rate limits, resend cooldowns, MFA enrollment handoffs, Google OAuth state)]
  Google[Google OAuth / Google Sign-In]
  Mail[Email provider]
  SMS[SMS provider]

  UI --> State --> Client
  State --> Secure
  Client -->|Bearer access token; refresh body| Routes
  Routes --> Ctrl
  Ctrl --> Login
  Ctrl --> Reg
  Ctrl --> Sessions
  Login --> Repo
  Reg --> Repo
  Sessions --> Repo
  Repo --> PG
  Login --> Redis
  Reg --> Redis
  Sessions --> Redis
  Login --> Google
  Reg --> Google
  Login --> Mail
  Login --> SMS
  Reg --> Mail
  Reg --> SMS
```

Flutter entry points are consolidated in `AuthNotifier`, `ApiClient`, and `AuthTokenStorage`; auth state is initialized by restoring a session. The server mounts the same auth router at `/api/auth` and `/api/v1/auth`; Flutter uses `/api/v1/auth`. The server uses RS256 JWT access and refresh tokens plus PostgreSQL session/refresh-token records. Sessions are **not stored in Redis**. Redis is used for rate limiting, resend cooldowns, Google OAuth state, and short-lived MFA enrollment transactions.

There are two service modules with overlapping auth concerns: `auth.login.service.ts` handles email/phone password and OTP login, Google login, and MFA handoff; `auth.service.ts` handles registration, verification, account recovery/password reset, and Google link/unlink. `auth.service.ts` also contains older password-login/phone-normalization code not called by the current login controller. This split is not itself a proven defect, but it raises the cost of keeping identity normalization and security behavior consistent.

## C. Configuration report

### Local development configuration inspected

Only presence/status was examined; no secret values are reproduced here.

| Setting | Local checkout observation | Assessment |
|---|---|---|
| `NODE_ENV` | `development` | Expected for the local `.env`; does not establish production settings. |
| `DATABASE_URL` | Present; loopback host | Local PostgreSQL was reachable. Credentials were not printed. |
| `REDIS_URL` | Absent; code defaults to loopback Redis | Redis responded to a read-only `PING`. |
| `COOKIE_SECRET`, `CSRF_SECRET` | Present | Values and lengths were not printed. |
| `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY` | Both absent | The local server therefore follows the generated-key branch. In production the same branch is allowed by the schema and code. |
| `EMAIL_PROVIDER`, `SMS_PROVIDER` | Both absent; each defaults to `development` | Expected for local development, but unsafe as a silent production default. |
| Google server client and allowed audience IDs | Configured, but `GOOGLE_CLIENT_ID` is not present in `GOOGLE_ALLOWED_CLIENT_IDS` | The local authorization-code callback can reject a Google ID token whose audience is the configured OAuth client. The two mobile OAuth audiences are present in the allowed list. IDs are intentionally omitted. |
| Android Firebase/OAuth config | `google-services.json` exists; package name matches Gradle application ID; Android and web OAuth client entries exist | Local package/project consistency is supported. Signing SHA matching could not be checked because `keytool` is unavailable. Release signing secret contents and Google Console configuration are not visible. |
| `API_BASE_URL` | Compile-time Dart define, no fallback | CI debug/test commands set it. The release workflow does not. |
| `CORS_ALLOWED_ORIGINS` | Defaults to `http://localhost:3000` in local development | Production origins are environment-injected and unverified. Cookie-authenticated unsafe requests use an origin allowlist check. |
| Email/SMS provider credentials | No production provider credentials were inspected or printed | Production transport readiness is unverified. |

`server/.env.example` documents JWT keys as optional, and `envSchema` does not require them in production. Likewise, email and SMS provider enums default to `development` for every `NODE_ENV`. `REFRESH_TOKEN_ROTATION_ENABLED` and `JWT_KEY_ROTATION_ENABLED` are defined but have no runtime references; refresh rotation is always performed, while key rotation has no implementation evident in the inspected auth code.

The release workflow configures Android signing but supplies neither `API_BASE_URL` nor `GOOGLE_SERVER_CLIENT_ID`. The latter can be obtained by the Android plugin from the present web OAuth client in `google-services.json`; the missing API base cannot. The application’s auth provider validates the API URL when constructed.

## D. Authentication flow assessment

| Flow | Assessment and evidence |
|---|---|
| Registration | Email and password registration normalizes email, validates password/name/terms/role, checks public role assignability, hashes with Argon2, and transactionally creates user, identity, `user_roles`, and global `role_assignments`. Phone registration uses Kenyan-number Zod normalization to `+254…`; verification is required. Google registration rejects an existing email identity and asks the user to sign in and explicitly link, avoiding linking solely by an unverified matching string. Source: `auth.schema.ts`, `auth.service.ts`. Database-level uniqueness also protects `(provider, identifier)`. |
| Email/password login | Flutter `POST /login/email` sends `{email,password}`; backend schema lowercases/validates email and login service normalizes again. Argon2 verification and generic invalid-credentials response are used. Login/identity and IP rate limits are mounted. MFA handoff depends on the user’s `mfa_*` fields; see AUTH-02. |
| Phone/password login | Flutter `POST /login/phone` sends `{phone,password}`. Backend transforms the accepted Kenyan local/254/+254 formats to E.164 before identity lookup. `loginWithPhone` uses the same normalization contract. No user records were edited or individually inspected. |
| OTP | Email/phone request and verify paths and field names match between Flutter and routes. OTP generation uses `crypto.randomInt`; OTP hashes are stored and the login verification repository locks, compares in constant time, increments attempts, expires/consumes codes, and binds each code to a login identity. Request resend cooldowns and rate limits use Redis. Dynamic OTP lifecycle tests were not run because the shared test setup flushes Redis. |
| MFA | Enrolled users with verified active methods receive a challenge; challenge expiry/attempt configuration exists, and successful verification creates a session only after completion. However, first-time enrollment can be skipped, and the driver-account creation path explicitly disables enrollment; see AUTH-02. The requirement “mandatory MFA” is therefore not met. |
| Google sign-in | Flutter obtains an ID token and sends `POST /login/google`; backend validates issuer, expiry, audience, authorized party, verified email, and subject, then requires an existing Google identity. Google account-code flow uses one-time Redis state and PKCE verifier. Existing email identities are not silently merged; explicit linking requires a verified Google token and an existing-user proof condition. Local auth-code audience configuration is inconsistent (AUTH-05). Google Console/SHA setup and real provider exchange could not be exercised. |
| Token issuance/refresh | Backend signs RS256 access/refresh JWTs with issuer, audience, type, `sid`, `jti`, and expiry. Refresh records are hashed in PostgreSQL, rotated transactionally, and replay of consumed tokens revokes the family/session. JWT key persistence is broken when keys are omitted (AUTH-01). `REFRESH_TOKEN_ROTATION_ENABLED` does not control the always-on rotation. |
| Session restoration | Flutter reads secure storage and requests `/me`; the interceptor refreshes on qualifying 401 responses and retries once. Backend validates JWT plus session hash, revoked/idle/absolute expiry, and account status. Flutter stores access and refresh tokens with `flutter_secure_storage`. Android keystore-backed storage is configured. Full restart/device behavior was not exercised. |
| Logout | Flutter sends the refresh token to `/logout`; controller validates it, revokes its session, and clears cookie state. `logout-all` requires a valid access token and revokes sessions and refresh tokens. Flutter clears stored tokens in `finally`. Static flow is consistent. |
| Password reset/recovery | Password reset token is random, hash-stored, one-time/expiry checked; repository updates password hashes and revokes database sessions and refresh tokens transactionally. Account recovery and device/session flows are present. Real delivery and recovery were not dynamically tested. |

## E. Role and authorization assessment

Backend authorization is not based solely on Flutter state. `requireAuth` validates the signed access token against the stored session hash and account status. Permission middleware resolves role assignments and permissions server-side. Public registration role IDs are allowlisted by Zod and checked against `is_publicly_assignable`. Active dashboard context selection is checked against active global `role_assignments`.

The response has two role representations: `findUserWithRolesById` populates `AuthUser.roles` from `user_roles`, while `resolveRoleContext` reads active global `role_assignments`. Migration 146 reconciles `user_roles` into global assignments; administrative role-removal code mirrors revocation back into `user_roles`. A read-only local aggregate found **0** `user_roles` entries without active global assignments and **2** active global `house_seeker` assignments without `user_roles` mirrors. Those two local rows can make dashboard role display/redirect differ from authorization context; their identities and origin were not inspected. This is a local data-consistency observation, not a claim about production.

Flutter routes from `AuthUser.roles` and optional `activeContext`. APIs still enforce server-side authorization, so a client route mismatch does not itself grant backend privileges. Role selection tests exist, but representative live protected endpoints were not exercised in this audit. Organization membership and scoped assignments remain a separate server authorization model; a full endpoint-by-endpoint authorization matrix was not run.

## F. Database assessment

Auth-related migrations define users, login identities, Google identities, email/phone verification and OTP tables, password-reset tokens, user roles, organization membership, scoped role assignments, MFA methods/secrets/challenges/recovery codes, sessions, refresh tokens, devices, and security events. The inspected schema includes unique identity/provider constraints, foreign keys, one-time/expiry fields, and indexes. Registration writes user, identities, and role rows in a transaction. Refresh token consumption is transactionally locked and rotated.

Read-only local database results:

- `_migrations` contains 171 applied migration files; the repository contains 171 SQL migration files.
- No migration is pending; no applied checksum drift or removed migration was found.
- The latest applied migration is `rental_deposit_permissions` (migration 173; numbering is intentionally non-contiguous).
- Two active global `house_seeker` assignments lack matching `user_roles` mirrors; no individual account identifiers were selected.

No user credentials, identities, OTPs, MFA secrets, sessions, or refresh tokens were selected. Consequently, duplicate/orphan account identities, per-user role history, actual session/Redis consistency, and production migration state remain unverified.

## G. Flutter/backend contract matrix

| Flow | Flutter endpoint/payload | Backend contract | Response expected / observed in source | Result |
|---|---|---|---|---|
| Email login | `POST /login/email`, `{email,password}` | Same path via `/api/v1/auth`; `loginSchema` | `{success,message,data:{authenticationStatus,...}}`; complete mobile response includes `accessToken`,`refreshToken` | Match |
| Phone login | `POST /login/phone`, `{phone,password}` | Same; Zod accepts common Kenyan forms and transforms to `+254…` | Same login status/token envelope | Match |
| Email/phone OTP | `POST /login/{email,phone}/otp/{request,verify}`; verify `{email/phone,otp}` | Matching aliases, schemas and identity-normalized services | Same auth/MFA handoff envelope | Match |
| Registration | `POST /register/email`, `/register/phone`, `/register/phone-otp` | Same field names; validated role and `termsAccepted` | `verificationRequired`, channel, and user data | Match |
| Google mobile | `POST /login/google`, `{idToken}` | Same; verified Google audience/issuer/sub required | Standard auth/MFA envelope | Code contract matches; local allowed-audience configuration inconsistent for one web flow |
| MFA | `POST /mfa/verify`, `{challengeId,methodType,code}` | Schema accepts exactly one supported method/code | Complete response contains user/session and mobile tokens | Match |
| Refresh | `POST /refresh`, `{refreshToken}` | Same; rotates and returns `data.accessToken`,`data.refreshToken`,`expiresIn` | Flutter parses these fields and stores them | Match |
| Restore | `GET /me`, bearer token | Same; backend requires valid access token and active DB session | `data.user`; Flutter restores user plus stored token pair | Match; runtime not exercised |
| Logout | `POST /logout`, `{refreshToken}` | Same body accepted; verifies refresh token and revokes session | success envelope; Flutter clears local tokens | Match |

Backend errors use top-level `code`/`message`; Flutter maps 401/403/400/429 and network failures. No broad response-shape mismatch was found in the inspected primary flows. The contract match does not make the release usable without its required API base URL.

## H. Security findings

### AUTH-01 — Production JWT keys are ephemeral when key variables are absent

- **Severity:** High
- **Classification:** Configuration + token/session defect
- **Affected paths:** All password, phone, OTP, Google and MFA-completed session issuance; all authenticated API calls; all server instances/restarts.
- **Evidence:** `jwt.service.ts:18-34` imports the key pair only when both optional environment variables exist; otherwise it generates an in-memory RSA pair. `env.ts:179-181` makes both keys optional without a production refinement. `server/.env.example` documents them as optional.
- **Reproduction:** In two fresh Node processes with `NODE_ENV=production`, no JWT keys, and non-secret placeholder required env values, process A issued an access JWT and process B verified it. Result: `invalid after fresh process`.
- **Expected / actual:** Stable deployment keys should verify tokens across server restarts/replicas. Each process currently signs and verifies with its own generated key pair when variables are omitted.
- **Impact:** A restarted or horizontally scaled production server rejects valid users’ access and refresh tokens. The application can suffer login loops and mass session invalidation; different replicas can reject one another’s tokens.
- **Recommended correction:** Require a valid key pair for production and define an explicit persisted/rotated key strategy before production rollout. Do not apply in this assessment.

### AUTH-02 — Required MFA can be bypassed, and driver provisioning bypasses enrollment

- **Severity:** High
- **Classification:** Backend implementation / MFA policy enforcement
- **Affected paths:** New email/password, phone/password, OTP and Google accounts that reach enrollment; newly provisioned driver credentials.
- **Evidence:** Migration 024 defaults users without MFA to `mfa_enrollment_required=TRUE`. But `/mfa/enrollment/skip` is exposed (`auth.routes.ts:137-142`); `skipUserMfaEnrollment` sets the flag false (`auth.repository.ts:2032-2039`), and login then treats no-MFA users as requiring neither challenge nor enrollment (`auth.login.service.ts:119-124`, `193-210`). The Flutter enrollment screen exposes a skip action. The checked-in `auth.mfa.test.ts:176-200` explicitly expects skip to issue access/refresh tokens and make future MFA optional. Separately, `moving.service.ts:1175-1177` provisions new driver users with `mfa_enrollment_required=FALSE`.
- **Reproduction:** Source and existing test establish the path: primary login returns an enrollment token; `POST /mfa/enrollment/skip` with that token returns a complete authenticated session without a second factor. That integration test was not executed here because its global setup flushes Redis.
- **Expected / actual:** With mandatory MFA, no protected session should issue until a factor is verified. Current behavior grants a session after skip, and driver accounts skip enrollment entirely.
- **Impact:** A stolen password or phone/OTP/Google primary credential can become a full session without the required second factor; drivers are weaker by default. This affects every role using the general skip path, not just drivers.
- **Recommended correction:** Confirm whether “mandatory MFA” is unconditional or role-scoped, then remove or policy-gate skip and enroll provisioned drivers before allowing protected access. Adjust tests to assert the approved policy. No policy was changed.

### AUTH-03 — Android release workflow omits the required API base URL

- **Severity:** High (release-blocking configuration)
- **Classification:** Flutter build/deployment integration
- **Affected paths:** Signed Android release APK/AAB produced by `.github/workflows/release.yml`.
- **Evidence:** `ApiConfig.baseUrl` throws if `API_BASE_URL` is empty (`Mobile/lib/core/config/api_config.dart:3-29`). `apiClientProvider` validates it (`Mobile/lib/core/api/api_client.dart:469-472`), and `authNotifierProvider` depends on that provider (`auth_state.dart:1174-1180`). The release workflow runs both Flutter release build commands without a Dart define (`.github/workflows/release.yml:110-114`). Mobile CI’s debug/test commands do include a define, which masks the release-path gap.
- **Reproduction:** Source-level configuration trace; release artifact was not built in this assessment. At app startup, the router/auth notifier constructs `apiClientProvider`, which throws when `API_BASE_URL` is absent.
- **Impact:** The supplied release pipeline can publish an APK/AAB that cannot initialize its authentication API client.
- **Recommended correction:** Inject a production HTTPS `API_BASE_URL` into both release build commands through a deployment variable or secret. Do not add a default endpoint to the app.

### AUTH-04 — Production can silently select non-delivering email/SMS providers

- **Severity:** High (authentication availability)
- **Classification:** Environment configuration / OTP and recovery delivery
- **Affected paths:** Email/phone verification, passwordless OTP login, MFA delivery, password reset and recovery notifications.
- **Evidence:** `env.ts:23,41` default `EMAIL_PROVIDER` and `SMS_PROVIDER` to `development` independent of `NODE_ENV`. Provider factories also select `development` when env values are absent. The development sender logs codes only when `NODE_ENV=development`; in production it returns without logging or sending (`development-code-logger.ts:9-17`).
- **Reproduction:** With `NODE_ENV=production` and provider variables unset, both provider factories returned `development`; calling email and SMS login OTP methods resolved without a delivery transport.
- **Expected / actual:** Production should fail startup or fail a health/config check when delivery is not configured. Current default reports successful request behavior while no OTP reaches the user.
- **Impact:** Users cannot verify accounts or complete OTP/MFA/recovery flows; the failure may look like incorrect authentication rather than deployment configuration.
- **Recommended correction:** Require an explicit non-development provider in production and validate its required credentials at startup. Production values are not available, so whether this is live remains unverified.

### AUTH-05 — Local Google authorization-code client is absent from its accepted audiences

- **Severity:** Medium
- **Classification:** Third-party OAuth configuration / integration
- **Affected paths:** Server-side `/google` authorization-code redirect and callback in the local `.env` configuration.
- **Evidence:** The callback exchanges a code using `GOOGLE_CLIENT_ID`, then passes the returned ID token to `loginWithGoogle`. `verifyIdToken` accepts only `GOOGLE_ALLOWED_CLIENT_IDS` when that list is configured (`providers/google.ts:111-129`; configuration assembly at `auth.login.service.ts:64-71`). A sanitized comparison of local config found that `GOOGLE_CLIENT_ID` is not in the allowlist. The Android JSON’s web client and Android client IDs are in the allowlist, and the package ID matches the Gradle ID.
- **Reproduction:** Config comparison; no real Google credential was exchanged. A callback ID token with `aud` equal to the configured `GOOGLE_CLIENT_ID` will fail the allowlist check.
- **Expected / actual:** The server OAuth client used to obtain an ID token must be an allowed audience. The local server callback client does not meet that condition.
- **Impact:** Google sign-in through the server redirect flow rejects tokens as invalid; Flutter mobile Google sign-in may still work because its configured Android/web audiences are in the allowlist.
- **Recommended correction:** Align the configured callback client with the allowed audience set and verify redirect URI/package/SHA configuration in Google Console. No IDs or secrets are reproduced here; no configuration was changed.

### AUTH-06 — MFA recovery codes use `Math.random`

- **Severity:** Medium
- **Classification:** Security / cryptographic randomness
- **Affected path:** Recovery-code generation.
- **Evidence:** `server/src/modules/auth/crypto.ts:57-63` chooses each recovery-code character with `Math.random`; codes are then SHA-256 hashed for storage. The normal OTP paths use `crypto.randomInt`, so this is inconsistent.
- **Impact:** Recovery credentials are intended as high-entropy one-time factors. A non-cryptographic PRNG does not provide the security guarantee required for recovery-code generation and may weaken resistance to prediction.
- **Recommended correction:** Generate recovery-code bytes with Node’s cryptographic random API and map them without biased modulo reduction. No code was changed.

### AUTH-07 — Local account-role display registry has two missing mirrors

- **Severity:** Low / Informational (local data; production status unknown)
- **Classification:** Database/role consistency
- **Affected path:** Flutter role list and dashboard routing for the two local rows.
- **Evidence:** Read-only aggregate of the local database found zero `user_roles` rows lacking an active global assignment, and two active global `house_seeker` assignments without a matching `user_roles` row. `AuthUser.roles` comes from `user_roles` (`auth.repository.ts:127-143`); role contexts come from active `role_assignments` (`role-context.service.ts:70-87`).
- **Reproduction:** Read-only aggregate only; account identifiers were deliberately not selected.
- **Impact:** Those local account responses may omit a role that exists in authorization state and fall back to the generic dashboard. Backend permissions still use the assignment registry. The source of these local rows and any production occurrence are unknown.
- **Recommended correction:** Inspect sanitized provenance and repair through the role administration/reconciliation path if confirmed as real accounts. Do not bulk-edit roles based on this local aggregate alone.

### AUTH-08 — Auth test setup targets shared Redis and contains a test database credential literal

- **Severity:** Medium (test safety) / Low (credential exposure, scope unverified)
- **Classification:** Test infrastructure and secret hygiene
- **Affected component:** `server/src/test-setup.ts`.
- **Evidence:** The test setup constructs a Redis client to `localhost:6379` and calls `flushall()` before each test (`test-setup.ts:71-74`). The same tracked setup contains a literal PostgreSQL connection string for a loopback test database (`test-setup.ts:8`); its password is omitted from this report.
- **Impact:** Running any configured Vitest suite against a developer’s shared default Redis can erase all keys on that Redis instance, including active local sessions/rate-limit state. A committed database credential can be reused accidentally if it is not unique to disposable local testing.
- **Recommended correction:** Point integration tests at isolated disposable Redis/PostgreSQL instances and inject test credentials outside source control. Rotate the database credential if it is shared beyond the disposable test database. No tests that execute `flushall()` were run and no Redis keys were deleted.

### Lower-priority configuration note — declared key-rotation flags are inert

`JWT_KEY_ROTATION_ENABLED` and `REFRESH_TOKEN_ROTATION_ENABLED` appear in `env.ts` but have no runtime references. Refresh-token rotation occurs unconditionally; JWT key rotation is not implemented in the inspected auth module. Treat these variables as misleading configuration until the behavior is documented or implemented.

## I. Reproduction and automated testing

| Scenario / check | Result |
|---|---|
| JWT remains verifiable after process restart with production mode and absent keys | **Failed, reproduced:** token from process A rejected by fresh process B. |
| Production provider defaults deliver email/SMS OTP when provider variables are absent | **Failed, reproduced:** both select `development` and return without transport. |
| MFA enrollment skip | Existing checked-in integration test explicitly expects full session and later optional MFA; not executed in this audit because its global setup flushes shared Redis. |
| Schema/config unit coverage | **16 passed:** `auth.schema.test.ts` and `config/env.test.ts`, run with a temporary Vitest config that omitted global setup; temporary file removed. |
| PostgreSQL migrations | **171/171 applied, 0 pending, 0 checksum drift** in the local database, checked read-only. |
| Redis availability | Read-only `PING` returned `PONG`. No keys were read, flushed, or deleted. |
| Full registration/login/OTP/MFA/Google/session/logout scenarios | Not run: no controlled auth test-account matrix; repository-wide test setup performs Redis `FLUSHALL`; Google provider calls require external identity configuration. |
| Device restart and protected-role endpoint tests | Not run; no authenticated mobile device/test-account session was used. |
| Production deployment environment | Unverified; production secrets/configuration are not accessible from the repository checkout. |

## J. Root-cause ranking

1. **Ephemeral production JWT signing keys (AUTH-01):** direct code fallback plus cross-process reproduction; breaks token validity across restarts/replicas.
2. **Mandatory MFA unenforced (AUTH-02):** skip endpoint intentionally turns the requirement off; driver creation also opts out.
3. **Release pipeline lacks API URL (AUTH-03):** release commands omit the compile-time value required by app startup.
4. **Email/SMS provider defaults are non-delivering in production (AUTH-04):** conditional on deployment omission, directly reproduced with safe local inputs.
5. **Google callback audience mismatch (AUTH-05):** present in inspected local `.env`; callback flow is expected to reject that audience.
6. **Recovery-code PRNG (AUTH-06):** security-quality defect in recovery factor generation.
7. **Role display/authorization mirror mismatch (AUTH-07):** two local rows; production occurrence and provenance unknown.
8. **Unsafe shared test Redis and static test DB credential (AUTH-08):** test-only risk, not an observed production incident.

## K. Recommended remediation plan (not applied)

### 1. Critical security fixes

- Close the MFA bypass according to the product’s mandatory-MFA policy; include provisioned drivers and all primary-authentication paths. Files: `server/src/modules/auth/auth.routes.ts`, `auth.login.service.ts`, `auth.repository.ts`, `moving/moving.service.ts`, `Mobile/lib/features/mfa/presentation/pages/mfa_enrollment_page.dart`, and `auth.mfa.test.ts`.
- Replace recovery-code generation with cryptographic randomness. File: `server/src/modules/auth/crypto.ts`.
- Verify all protected route groups use server-side permission/ownership checks; prioritize an endpoint-by-endpoint audit with authorized and unauthorized controlled accounts.

### 2. Authentication configuration fixes

- Require persistent `JWT_PRIVATE_KEY` and `JWT_PUBLIC_KEY` in production; define a controlled rotation/key-ID plan before enabling `JWT_KEY_ROTATION_ENABLED`. Files: `server/src/config/env.ts`, `jwt.service.ts`, `.env.example`, deployment secret configuration.
- Fail closed on missing production email/SMS providers and required credentials. Files: `server/src/config/env.ts`, provider factories, deployment environment.
- Align `GOOGLE_CLIENT_ID`, `GOOGLE_ALLOWED_CLIENT_IDS`, Android/web OAuth client IDs, package ID, signing fingerprints, and callback URI. Validate production release signing SHA in Google/Firebase Console without sharing client secrets.
- Supply production HTTPS `API_BASE_URL` to both APK and AAB release build commands. File: `.github/workflows/release.yml`.
- Confirm `TRUST_PROXY`, CORS origins, Redis isolation/TLS, and production `NODE_ENV` against the actual deployment topology.

### 3. Backend defects

- Enforce MFA completion at session creation and on every applicable account class, rather than relying on client navigation.
- Keep login, registration, and phone-normalization rules in one authoritative implementation; retire unused legacy login paths only after call-site verification.
- Remove or implement the inert rotation flags so operators are not led to believe key rotation is active.

### 4. Database defects

- Investigate the two local `house_seeker` role mirror discrepancies by sanitized provenance; do not infer production impact or bulk-correct from aggregate counts.
- Keep migration ledger/checksum verification as a deployment gate; local schema is currently synchronized.
- Review account-link and role-assignment consistency with privacy-safe aggregate queries in production before any repair.

### 5. Flutter integration defects

- Ensure release builds always receive the required API URL and add a release-configuration check to the release workflow before artifact publication.
- Add a controlled startup test for session restore with valid, expired, revoked, and incomplete local token pairs; verify cleanup and protected-route redirection.
- Validate Google login on a signed Android release using the exact configured signing certificate and test Google account.

### 6. Role and authorization fixes

- Continue using `role_assignments` as the server authorization source and ensure every global role mutation keeps `user_roles` display data synchronized transactionally.
- Add aggregate reconciliation monitoring for missing/mismatched role mirrors and verify role switch requests cannot change API authorization.
- Test representative organization/resource-scoped endpoints with distinct least-privilege accounts.

### 7. Regression testing

- Run integration suites only against disposable PostgreSQL and Redis instances; remove the global `FLUSHALL` behavior from any setup that could touch a shared default Redis.
- Add tests for process restart/multi-instance JWT verification, missing production provider configuration, MFA skip rejection, driver MFA requirement, Google callback audience allowlisting, and release `API_BASE_URL` presence.
- Exercise the requested end-to-end matrix with controlled test accounts and safe Google/email/SMS test transports. Keep production accounts, credentials, roles, and sessions untouched.

## Assessment boundaries

This report is evidence-based but not a production penetration test. No production deployment secrets, Google Console project settings, release signing key, authenticated production accounts, or remote Redis/session state were accessed. No password, OTP, JWT, database password, OAuth secret, MFA seed, or personal account identifier is included. The assessment made no code, schema, credential, role, session, or Redis changes. Remediation should be reviewed and approved before implementation.
