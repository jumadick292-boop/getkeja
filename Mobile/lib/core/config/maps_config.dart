/// Task 16.9 — Google Maps key configuration (secure, environment-specific).
///
/// The key is injected at build time via `--dart-define=GOOGLE_MAPS_API_KEY=…`
/// (or `--dart-define-from-file`). It is NEVER hardcoded in source or committed.
/// Platform SDK keys are configured separately (Android `local.properties`,
/// iOS `Maps.xcconfig`); this Dart value is used only to detect whether the app
/// was built with a key so the map can show a clear configuration error instead
/// of a broken screen.
class MapsConfig {
  const MapsConfig._();

  static const String apiKey = String.fromEnvironment('GOOGLE_MAPS_API_KEY');

  /// True when a non-empty, non-placeholder key was provided at build time.
  static bool get isConfigured =>
      apiKey.isNotEmpty && !apiKey.contains(r'$(');
}