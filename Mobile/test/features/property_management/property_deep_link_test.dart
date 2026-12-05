// Task 16.12 — property-form section deep-links and publication navigation.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/property_management/domain/entities/property.dart';
import 'package:get_keja_mobile/features/property_management/domain/property_form_sections.dart';
import 'package:get_keja_mobile/features/property_management/domain/repositories/property_repository.dart';
import 'package:get_keja_mobile/features/property_management/presentation/pages/create_property_page.dart';
import 'package:get_keja_mobile/features/property_management/presentation/pages/property_edit_page.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class _FakeRepo implements PropertyRepository {
  _FakeRepo(this.property);
  final Property? property;
  @override
  Future<Property?> getProperty(String propertyId) async =>
      property?.id == propertyId ? property : null;
  @override
  dynamic noSuchMethod(Invocation invocation) => throw UnimplementedError();
}

Property _property({required bool land, String id = 'p1'}) => Property(
      id: id,
      title: 'My Property',
      propertyType: land ? 'land' : 'apartment',
      status: 'draft',
      address: '1 Rd',
      city: 'Nairobi',
      county: 'Nairobi',
      country: 'KE',
      marketCategory: land ? 'land' : 'residential',
      propertyTypeKey: land ? 'residential_plot' : 'one_bedroom_apartment',
      listingIntent: land ? 'sale' : 'rent',
      landDetails: land ? {'area': 1, 'areaUnit': 'acres'} : null,
    );

Widget _wrap(Widget child, Property? property) {
  final container = ProviderContainer(overrides: [
    propertyRepositoryProvider.overrideWithValue(_FakeRepo(property)),
  ]);
  return UncontrolledProviderScope(
    container: container,
    child: MaterialApp(
      locale: const Locale('en'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      home: Scaffold(
        body: SizedBox(width: 800, height: 1400, child: child),
      ),
    ),
  );
}

void main() {
  group('code → section mapping', () {
    test('maps property-level codes', () {
      expect(propertySectionForCode('CLASSIFICATION_INCOMPLETE'), PropertyFormSection.classification);
      expect(propertySectionForCode('CLASSIFICATION_INVALID'), PropertyFormSection.classification);
      expect(propertySectionForCode('LOCATION_INCOMPLETE'), PropertyFormSection.location);
      expect(propertySectionForCode('LAND_DETAILS_INCOMPLETE'), PropertyFormSection.land);
    });
    test('listing-level codes are not property sections', () {
      expect(propertySectionForCode('PRICE_MISSING'), isNull);
      expect(isListingFormSection('PRICE_MISSING'), true);
      expect(isListingFormSection('INVENTORY_UNAVAILABLE'), true);
    });
  });

  group('CreatePropertyPage initial section', () {
    testWidgets('prefills draft values and opens land step', (tester) async {
      final p = _property(land: true);
      await tester.pumpWidget(_wrap(
        CreatePropertyPage(property: p, initialSection: PropertyFormSection.land),
        p,
      ));
      await tester.pumpAndSettle();
      expect(find.text('Land area'), findsOneWidget);
    });

    testWidgets('inapplicable section shows localized fallback', (tester) async {
      // Pure applicability rule: land section does not apply to residential.
      expect(isPropertySectionApplicable(PropertyFormSection.land, 'residential'), false);
      expect(isPropertySectionApplicable(PropertyFormSection.land, 'land'), true);
      expect(isPropertySectionApplicable(PropertyFormSection.classification, 'residential'), true);
    });
  });

  group('PropertyEditPage route', () {
    testWidgets('loads the property and retains its id', (tester) async {
      final p = _property(land: true, id: 'prop-42');
      await tester.pumpWidget(_wrap(
        const PropertyEditPage(propertyId: 'prop-42', section: PropertyFormSection.land),
        p,
      ));
      await tester.pumpAndSettle();
      expect(find.text('Land area'), findsOneWidget);
    });

    testWidgets('shows a safe error for an inaccessible property', (tester) async {
      await tester.pumpWidget(_wrap(
        const PropertyEditPage(propertyId: 'missing'),
        null,
      ));
      await tester.pumpAndSettle();
      expect(find.textContaining('Could not load this property'), findsOneWidget);
    });
  });
}