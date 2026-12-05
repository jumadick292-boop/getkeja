# Google Maps setup (Task 16.9)

Get Keja uses `google_maps_flutter` (v2.19.0) for house-seeker discovery. The
map screen (`lib/features/house_seeker/presentation/pages/house_seeker_map_page.dart`)
is camera/bounds driven: it never requests the device location and shows no
"My location" button. Discovery uses listing coordinates only.

No API key is committed to this repository. Keys are injected per platform at
build time and are restricted in Google Cloud Console.

## 1. Create and restrict the key (Google Cloud Console)

1. Enable **Maps SDK for Android** and **Maps SDK for iOS** on the project.
2. Create an API key.
3. Restrict it:
   - **Android**: Android app restriction by package name
     `com.getkeja.mobile.a7c29f` + SHA-1 signing certificate (debug and release).
   - **iOS**: iOS app restriction by bundle identifier + (optional) API restriction
     to the Maps SDK.
4. Keep separate keys for dev / staging / production and rotate them; never
   commit any key.

## 2. Android configuration

The manifest already consumes a placeholder
(`AndroidManifest.xml`: `com.google.android.geo.API_KEY` = `${GOOGLE_MAPS_API_KEY}`),
populated by `android/app/build.gradle.kts` from `local.properties`.

Create `Mobile/android/local.properties` (git-ignored) and add:

```properties
GOOGLE_MAPS_API_KEY=your_android_restricted_key
# ... plus the Flutter-generated sdk.dir / flutter.sdk lines already present
```

Build:

```bash
cd Mobile
flutter build apk --debug      # or --release
```

If the key is missing the build still succeeds but the app shows a clear
"Google Maps is not configured" message instead of a broken map.

## 3. iOS configuration

`ios/Runner/Info.plist` references `$(GOOGLE_MAPS_API_KEY)` and `AppDelegate.swift`
calls `GMSServices.provideAPIKey` once (skipped when empty/placeholder).

Copy the example and fill the key (file is git-ignored):

```bash
cp ios/Flutter/Maps.xcconfig.example ios/Flutter/Maps.xcconfig
# edit ios/Flutter/Maps.xcconfig: GOOGLE_MAPS_API_KEY = your_ios_restricted_key
```

`Debug.xcconfig` / `Release.xcconfig` already `#include? "Maps.xcconfig"`.
Build/run on macOS with Xcode (see limitations).

## 4. Dart-side detection (optional)

For builds that should know at compile time whether a key was provided (used to
show the configuration error), pass:

```bash
flutter run --dart-define=GOOGLE_MAPS_API_KEY=...        # or
flutter run --dart-define-from-file=config/maps.json
```

`lib/core/config/maps_config.dart` reads `String.fromEnvironment('GOOGLE_MAPS_API_KEY')`.

## 5. Location & privacy

- The map does not request location permission; coordinates come from listings.
- `ACCESS_*_LOCATION` / `NSLocationWhenInUseUsageDescription` remain declared for
  other features (location sharing, nearby) that genuinely need them.
- No background/continuous tracking is introduced.

## 6. Verification checklist

- [ ] Android: `flutter build apk` succeeds; on a device/emulator with a real key,
      tiles + published-listing markers render; draft/pending/rejected absent.
- [ ] iOS (macOS): build + run; tiles + markers render.
- [ ] Map/list toggle preserves filters; search and map use identical filters.
- [ ] Camera idle triggers a single debounced bounding-box request.