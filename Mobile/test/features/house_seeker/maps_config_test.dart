// Task 16.9 — Google Maps secure config + marker logic + missing-key behavior.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/config/maps_config.dart';
import 'package:get_keja_mobile/features/house_seeker/domain/entities/house_seeker_models.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/pages/house_seeker_map_page.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

ListingCardModel _card(String id, {double? lat, double? lng}) =>
    ListingCardModel.fromJson(<String, dynamic>{
      'id': id,
      'listingId': id,
      'propertyId': 'p1',
      'title': 'Listing $id',
      'status': 'published',
      if (lat != null) 'latitude': lat,
      if (lng != null) 'longitude': lng,
    });

void main() {
  group('MapsConfig', () {
    test('is not configured without a build-time key', () {
      // Tests run without --dart-define=GOOGLE_MAPS_API_KEY.
      expect(MapsConfig.isConfigured, isFalse);
    });
  });

  group('buildMapMarkers', () {
    test('creates one stable marker per listing with coordinates', () {
      final markers = buildMapMarkers(
        <ListingCardModel>[
          _card('a', lat: -1.29, lng: 36.82),
          _card('b', lat: -1.3, lng: 36.83),
        ],
        (_) {},
      );
      expect(markers.length, 2);
      expect(
        markers.map((m) => m.markerId.value).toSet(),
        <String>{'a', 'b'},
      );
    });

    test('skips listings without coordinates (never fabricated)', () {
      final markers = buildMapMarkers(
        <ListingCardModel>[
          _card('a', lat: -1.29, lng: 36.82),
          _card('b'),
        ],
        (_) {},
      );
      expect(markers.length, 1);
      expect(markers.first.markerId.value, 'a');
    });

    test('deduplicates by listing id (no duplicate markers)', () {
      final markers = buildMapMarkers(
        <ListingCardModel>[
          _card('a', lat: -1.29, lng: 36.82),
          _card('a', lat: -1.29, lng: 36.82),
        ],
        (_) {},
      );
      expect(markers.length, 1);
    });

    test('marker tap reports the selected listing id', () {
      String? selected;
      final markers = buildMapMarkers(
        <ListingCardModel>[_card('a', lat: -1.29, lng: 36.82)],
        (id) => selected = id,
      );
      markers.first.onTap!();
      expect(selected, 'a');
    });
  });

  testWidgets('shows a configuration error when the key is missing',
      (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        locale: const Locale('en'),
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: const HouseSeekerMapPage(),
      ),
    );
    await tester.pump();
    expect(find.textContaining('Google Maps is not configured'), findsOneWidget);
  });
}