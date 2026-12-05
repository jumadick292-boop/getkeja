# Google OAuth configuration

Get Keja has two Google authentication routes. The Flutter app obtains a Google
**ID token** and posts it to `/api/v1/auth/login/google` or
`/api/v1/auth/register/google`; account linking posts an ID token to the
authenticated `/api/v1/auth/google/link` route. The web/browser route uses an
OAuth **authorization code**, one-time state and PKCE, exchanges the code on the
server, then verifies the returned ID token. An access token is not accepted as
proof of identity. The server uses `google-auth-library` to verify Google's
signature, expiry and configured audience, then validates issuer and required
claims. Authentication still proceeds through the mandatory MFA challenge or
enrollment handoff.

## Google Cloud project setup

Use the Google Cloud project associated with the app's `google-services.json`
for Android Firebase integration, or a deliberately coordinated project whose
OAuth clients are explicitly trusted by the backend.

Create these OAuth clients:

1. **Android client:** package/application ID
   `com.getkeja.mobile.a7c29f`. Register SHA-1 and SHA-256 for every signing
   certificate used by a build: local debug, release/upload, and the Google Play
   App Signing certificate when Play distributes the app. Get fingerprints
   from the keystore or Play Console; do not guess them. Re-download the
   project's `google-services.json` after changing Firebase Android app or OAuth
   client configuration.
2. **Web application client:** backend/browser OAuth client. Its public client
   ID is the Flutter `serverClientId` when a Dart define is needed and the
   backend's `GOOGLE_CLIENT_ID`. Its client secret is server-only. Android's
   Google Services Gradle plugin can supply the web client ID from a type-3
   OAuth entry in `google-services.json`.
3. **iOS client**, if iOS Google sign-in is shipped: register the actual iOS
   bundle ID and configure the app's URL scheme per the Flutter plugin's iOS
   setup. The backend must trust only the intended token audience.

The checked-in Android configuration identifies package
`com.getkeja.mobile.a7c29f` and contains Android and Web OAuth client entries.
This verifies structural configuration only; it does not prove that the
fingerprints, consent screen, client status, or provider credentials are correct
for a production signing key. This checkout does not provide signing
fingerprints, Google Cloud access, or production OAuth secrets.
Release builds require `Mobile/android/key.properties` with non-empty
`storeFile`, `storePassword`, `keyAlias`, and `keyPassword` values, and the
keystore path must resolve to an existing file. Release Gradle tasks fail before
packaging if any requirement is missing; debug builds continue to use the debug
key. Keep the properties file and keystore out of source control. Use the actual
release signing key for production and register that certificate (and the Play
App Signing certificate for Play distribution); a debug-signed release is not
production OAuth verification evidence. See
`Mobile/android/key.properties.example` for the property names.
There are also root-level `Mobile/google-services*.json` copies for the older
package `com.getkeja.get_keja_mobile`; those files lack OAuth client entries and
are not the file consumed by the Android Gradle app module. Do not copy one over
`Mobile/android/app/google-services.json` unless restoring a separately
configured legacy build variant.

On the OAuth consent screen, set the app name, support email, developer contact,
and publishing status. Request only `openid`, `email`, and `profile` scopes used
by the implementation. While the consent screen is in testing, add the intended
test accounts. If the app is external and moves to production, complete Google's
verification requirements for the requested scopes and configure the app's
authorized domains. Add only domains owned and verified by the operator.

For browser OAuth, register the exact value of `GOOGLE_REDIRECT_URI` as an
authorized redirect URI on the Web OAuth client. It must match scheme, host,
path, and trailing slash exactly. Production must use HTTPS. The app's web domain
and the API callback domain are distinct: authorize each only where the Google
Console form requests it. Native ID-token sign-in does not use this redirect URI.

## Backend environment

| Variable | Meaning | Secret? |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | Web OAuth client ID used for server code exchange and default token audience | No |
| `GOOGLE_CLIENT_SECRET` | Web OAuth client secret used only by the backend callback | **Yes** |
| `GOOGLE_REDIRECT_URI` | Exact server callback registered on the Web client | No |
| `GOOGLE_ALLOWED_CLIENT_IDS` | Optional comma-separated additional token audiences that this API explicitly trusts | No |

Set all first three values in the backend's deployment secret/configuration
store. In production, startup rejects missing Google values and non-HTTPS,
malformed callback URLs. Keep the secret out of source control, Flutter
`--dart-define`, Android resources, Firebase files, logs, and client builds.
The allowed client list should contain only clients whose issued ID tokens are
intended for this backend. Do not add an arbitrary Android package client ID;
the Android token's audience should be the Web/server client when configured as
above.

For local development, use a separate OAuth project/client and a local callback
such as `http://localhost:4000/api/v1/auth/google/callback`. Do not reuse
production secrets. Test environments may omit provider credentials when tests
use a controlled verifier mock; such tests do not demonstrate live Google
authentication.

## Flutter and Android

The Gradle Google Services plugin reads `Mobile/android/app/google-services.json`.
For Android, `google_sign_in` 7 can read the Web client from that file when a
type-3 Web OAuth entry is present; `GOOGLE_SERVER_CLIENT_ID` is an optional Dart
override and must be the public Web client ID. If the JSON is not used, supply
that ID through the existing build define. The checked-in Android string
`google_client_id` is a legacy manifest value and is not a client secret.
Never put a secret in that file or in Flutter code.

The same Firebase project association does not itself configure backend token
trust: the API's audience allowlist must still match the audience actually
issued to the app. Reconcile any alternate `google-services*.json` files with
the intended application ID before using them in a build variant.

## Safe verification and troubleshooting

1. In the Google Console, confirm package/bundle IDs and all build signing
   fingerprints, then verify that the Web client has a type-3 entry in the
   Android Firebase configuration.
2. Confirm the callback is an exact authorized redirect URI and that production
   environment values are present without printing the secret.
3. Run backend provider tests and isolated authentication tests with a controlled
   verifier. For a provider-backed check, use a designated Google test account
   and non-production environment after credentials and signing fingerprints
   have been provisioned.
4. On device, verify account-picker cancellation, Play Services availability,
   ID-token delivery, MFA enrollment/verification, and account-linking prompts.
   Google sign-in can report a configuration issue as cancellation when package
   or signing fingerprints are wrong; compare the exact installed build's
   signing certificate and package ID.

Common failures include `DEVELOPER_ERROR` or a client configuration error from
a package/fingerprint/client mismatch, `serverClientId must be provided` when
the Web client entry is absent, `redirect_uri_mismatch` when callback strings
differ, and API `Invalid credentials` when ID-token signature, expiry, issuer,
or audience verification fails. Never work around these errors by trusting
client-submitted email or disabling MFA.
