# GetKeja Mobile

## UI theme

The mobile app uses Flutter Material 3 with shared GetKeja colors, typography
scale, form controls, buttons, cards, and navigation styling from `AppTheme`.
The Inter variable font is bundled from Google Fonts under its SIL Open Font
License; see `assets/fonts/OFL.txt`. Screens should use the theme's text styles
and component defaults instead of defining independent styles.

## API configuration

Every mobile build must set `API_BASE_URL` to the actual backend address. The
app does not fall back to emulator or localhost ports, so a missing setting
fails clearly instead of sending requests to a guessed endpoint. For a
physical Android device connected over USB, forward the backend's host port
and use the device's loopback address. The commands below use port `4000`,
which is the current local backend configuration; replace it if
`SERVER_PORT` (Docker Compose) or `PORT` (direct server process) is different:

```sh
adb reverse tcp:4000 tcp:4000
flutter run -d <device-id> --dart-define=API_BASE_URL=http://127.0.0.1:4000
```

For an Android emulator, use the emulator host alias:

```sh
flutter run -d <emulator-id> --dart-define=API_BASE_URL=http://10.0.2.2:4000
```

For a physical device on Wi-Fi, use the development machine's LAN address and
the backend's configured host port. Make sure the backend listens on the
network interface. Debug Android builds allow cleartext HTTP for development;
release builds retain the stricter network security policy and require HTTPS.

```sh
flutter run -d <device-id> --dart-define=API_BASE_URL=http://<computer-lan-ip>:4000
```

Set `API_BASE_URL` to the deployed HTTPS API when building a release. Release
builds reject non-HTTPS API URLs.

### GitHub Android releases

Configure the repository Actions variable `PRODUCTION_API_BASE_URL` under
**Settings → Secrets and variables → Actions → Variables**. Set it to the
production backend URL (for example, `https://api.example.com`; the example
hostname is illustrative and must be replaced). Do not append `/api/v1`:
the app builds those API routes itself. Do not place
credentials, tokens, query parameters, or fragments in this URL. It is a
non-secret deployment setting, so use a GitHub Actions variable rather than
embedding a value in the workflow.

The Android release workflow maps that variable to `API_BASE_URL` and runs
`node tool/android_release_build.mjs` before uploading or attaching artifacts.
That single build entry point validates the endpoint, then supplies the identical
`--dart-define=API_BASE_URL=...` value to both `flutter build apk --release` and
`flutter build appbundle --release`. Missing values, malformed URLs, HTTP,
loopback/local hosts, development/staging/test/demo hosts, and placeholder URLs
stop the job before either build starts. The endpoint is compiled into the
Flutter app via `String.fromEnvironment('API_BASE_URL')`.

For local development, continue to pass an explicit local URL to `flutter run`
as shown above. Debug/test commands and local development configuration do not
read `PRODUCTION_API_BASE_URL`; the production validation is limited to the
release workflow's build entry point. If a release stops with a configuration
error, check that the Actions variable exists, is spelled exactly
`PRODUCTION_API_BASE_URL`, and contains the production HTTPS API URL without
credentials or placeholder text. After changing repository variables, rerun
the release workflow.

The workflow also requires the Actions secrets `ANDROID_KEYSTORE_BASE64`,
`ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_PASSWORD`, and `ANDROID_KEY_ALIAS`,
all from the same upload keystore used for local signing.

Local release builds also require `android/key.properties` and the matching
keystore; both are ignored by Git. Keep a secure backup of the keystore and its
passwords. Losing them prevents signing updates with that key. For an
unpublished app, provide a production HTTPS backend URL when building:

```sh
flutter build apk --release --no-pub \
  --dart-define=API_BASE_URL=https://<production-api-host>
```

Do not use the local port `4000` for a release build: release builds require
HTTPS. Port `4000` is the current local backend port for development, as
configured by Docker Compose and the server.

## Authentication

The auth client calls `/api/v1/auth`. It sends access tokens as bearer
credentials and rotates refresh tokens through the refresh endpoint. Both
tokens are stored using platform secure storage. The client models the
`mfa_required`, `mfa_enrollment_required`, and verification-required responses;
it never treats successful primary authentication as a completed sign-in.
Enrollment requests use a restricted temporary MFA transaction token, not an
application access token. The profile tab provides the existing sign-in and
create-account entry points.

Password reset email delivery is not configured on the server yet. Development
and test servers return a reset token for the app's reset form; production
requires an email provider before users can receive reset instructions.

## Rental deposits

Approved tenancy terms create a deposit obligation. Tenants can initiate
provider-backed payments; the obligation balance, deposit-liability journal
entry, and receipt update only after the backend confirms the payment through
the provider callback/status verification path.

The configured M-Pesa and Pesapal collection integrations do not establish a
segregated trust account or escrow arrangement. A recorded deposit balance is
an accounting liability, not evidence that GetKeja physically holds the funds.
Property managers can propose evidence-backed deductions; tenants can approve
or dispute them, and disputed deductions require finance review. Deposit
settlement is blocked until tenancy termination, a move-out inspection, rent
clearance, and deduction resolution are recorded. The M-Pesa and Pesapal
integrations support collections only; they do not expose a verified deposit
refund operation. Settlements therefore use a manual workflow: a property
manager records the external settlement evidence, then a finance-authorized
reviewer confirms it. Confirmation is recorded as manual, not as a
provider-confirmed refund. The journal tracks deposit liabilities and a
deduction-clearing liability; it does not determine legal custody or establish
escrow. A real custody arrangement, supported payout partner, and reconciliation
with bank/provider statements remain external operational requirements.

The existing tenant lifecycle request flow does not itself transition a tenancy
to `terminated`; an authorized existing process must record that status before
settlement eligibility can pass. The inspection model has no completion status,
so eligibility can verify only that an inspection record exists, not that an
inspection has been approved or completed.

## Google sign-in

Configure Android and iOS OAuth clients for the app's package/bundle IDs and
provide the Google **web/server client ID** to the Flutter build:

```sh
flutter run \
  --dart-define=GOOGLE_SERVER_CLIENT_ID=your-web-client-id.apps.googleusercontent.com
```

Configure the corresponding allowed client ID on the server using its
`GOOGLE_CLIENT_ID`/`GOOGLE_ALLOWED_CLIENT_IDS` settings. The mobile app only
needs the public client ID; never put a Google client secret in the app.

## Profile location maps

Enable the Google Maps picker at build time with
`--dart-define=GOOGLE_MAPS_ENABLED=true`. Create a mobile Maps SDK key restricted
to Android package `com.getkeja.mobile.a7c29f` and its signing certificate,
and iOS bundle ID `com.getkeja.getKejaMobile`. Enable Maps SDK for Android and
Maps SDK for iOS in the Google Cloud project. Put the Android key in the
ignored `android/local.properties` as `GOOGLE_MAPS_API_KEY=...`; copy
`ios/Flutter/Maps.xcconfig.example` to the ignored `ios/Flutter/Maps.xcconfig`
and set the property there. Use separate restricted keys per platform.

Place autocomplete uses the backend. Configure `GOOGLE_MAPS_SERVER_API_KEY`
in the server environment with a key restricted to Places API (New). Do not
reuse the mobile key or commit any key. Without a server key, users can still
pin a map location, enter coordinates, or save a text address. Google Cloud
project credentials are required to create the restricted keys; this checkout
does not contain them.

## Nearby property search and directions

The authenticated mobile search uses `GET /api/v1/listings/nearby` against
published properties with vacant units. Radius and map-bounds searches use
stored coordinates; text searches also include properties without coordinates.
It supports radius searches,
visible map bounds, and text matching for listing names and localities. Returned
map coordinates are rounded to about 100 metres and the full street address is
not returned by this discovery endpoint. There is no PostGIS dependency; the
database uses coordinate bounding filters and a Haversine distance calculation.

Route previews are provided by the authenticated
`POST /api/v1/listings/directions` endpoint. Configure `GOOGLE_ROUTES_API_KEY`
on the server, restricted to Routes API, to enable it. The app can also hand a
property destination to an installed navigation app; it does not claim to run
turn-by-turn navigation itself. The map canvas requires the restricted Android
or iOS Maps SDK key described above. Text and list search remain available
without Maps credentials.

Future service modules can use the authenticated
`GET /api/v1/location-sharing/providers` endpoint to find approved moving,
laundry, and waste-service profiles whose active radius areas cover a point.
It returns provider business details, matching area, and approximate distance;
it does not return tenant or property-owner records.
