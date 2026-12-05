// Task 16.6 — structured advertised pricing in the provider listing create/edit
// flow: opt-in controls, create payload (subject + amount + basis + frequency),
// edit prefill + update, explicit removal and partial-failure handling.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/property_management/data/models/property_model.dart';
import 'package:get_keja_mobile/features/property_management/domain/entities/property.dart';
import 'package:get_keja_mobile/features/property_management/domain/repositories/property_repository.dart';
import 'package:get_keja_mobile/features/property_management/presentation/pages/create_listing_page.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class _FakePropertyRepository implements PropertyRepository {
  _FakePropertyRepository({
    required this.properties,
    this.pricing = const [],
    this.failPricing = false,
  });

  final List<Property> properties;
  final List<PropertyUnit> units = const [];
  final List<Map<String, dynamic>> rooms = const [];
  final List<Map<String, dynamic>> beds = const [];
  final List<Map<String, dynamic>> pricing;
  final bool failPricing;

  Map<String, dynamic>? lastCreatePricing;
  Map<String, dynamic>? lastUpdatePricing;
  String? deletedPricingId;
  Map<String, dynamic>? lastCreatePayload;

  @override
  Future<List<Property>> getProperties({String? status, String? city}) async =>
      properties;

  @override
  Future<List<PropertyUnit>> getUnits({
    String? propertyId,
    String? status,
    String? unitType,
  }) async =>
      units;

  @override
  Future<Map<String, dynamic>> getStudentInventory(String propertyId) async =>
      <String, dynamic>{'rooms': rooms};

  @override
  Future<List<Map<String, dynamic>>> getStudentBeds({
    String? propertyId,
    String? roomId,
  }) async =>
      beds;

  @override
  Future<List<Map<String, dynamic>>> getPropertyPricing(String propertyId) async =>
      pricing;

  @override
  Future<Map<String, dynamic>> createPricing({
    required String propertyId,
    required String subjectType,
    String? subjectId,
    required String listingIntent,
    required num amount,
    String currency = 'KES',
    required String priceBasis,
    required String priceFrequency,
    bool negotiable = false,
    List<Map<String, dynamic>>? charges,
    Map<String, dynamic>? utilities,
    String? notes,
  }) async {
    if (failPricing) throw Exception('pricing failed');
    lastCreatePricing = <String, dynamic>{
      'propertyId': propertyId,
      'subjectType': subjectType,
      'subjectId': subjectId,
      'listingIntent': listingIntent,
      'amount': amount,
      'priceBasis': priceBasis,
      'priceFrequency': priceFrequency,
      'negotiable': negotiable,
    };
    return <String, dynamic>{'id': 'pr-new', ...lastCreatePricing!};
  }

  @override
  Future<Map<String, dynamic>> updatePricing(
    String pricingId, {
    num? amount,
    String? priceBasis,
    String? priceFrequency,
    bool? negotiable,
    List<Map<String, dynamic>>? charges,
    Map<String, dynamic>? utilities,
    String? status,
  }) async {
    lastUpdatePricing = <String, dynamic>{
      'id': pricingId,
      'amount': amount,
      'priceBasis': priceBasis,
      'priceFrequency': priceFrequency,
      'negotiable': negotiable,
      'status': status,
    };
    return <String, dynamic>{'id': pricingId, ...lastUpdatePricing!};
  }

  @override
  Future<void> deletePricing(String pricingId) async {
    deletedPricingId = pricingId;
  }

  @override
  Future<String?> resolveInventoryUnitId({
    required String propertyId,
    required String rmsUnitId,
  }) async =>
      'inv-1';

  @override
  Future<PropertyListing> createListing({
    required String propertyId,
    required String title,
    double? rentAmount,
    double? depositAmount,
    String? unitId,
    String? studentRoomId,
    String? studentBedId,
    String? description,
    DateTime? availableFrom,
    bool? furnished,
    String? petPolicy,
    bool? smokingAllowed,
  }) async {
    lastCreatePayload = <String, dynamic>{
      'propertyId': propertyId,
      'unitId': unitId,
      'studentRoomId': studentRoomId,
      'studentBedId': studentBedId,
    };
    return PropertyListingModel(
      id: 'new-listing',
      propertyId: propertyId,
      title: title,
      status: 'draft',
      unitId: unitId,
      studentRoomId: studentRoomId,
      studentBedId: studentBedId,
      rentAmount: rentAmount,
    );
  }

  @override
  Future<PropertyListing> updateListing({
    required String listingId,
    String? unitId,
    String? studentRoomId,
    String? studentBedId,
    String? title,
    String? description,
    double? rentAmount,
    double? depositAmount,
    DateTime? availableFrom,
    bool? furnished,
    String? petPolicy,
    bool? smokingAllowed,
    bool clearUnit = false,
    bool clearRoom = false,
    bool clearBed = false,
  }) async =>
      PropertyListingModel(
        id: listingId,
        propertyId: 'p1',
        title: title ?? 'Updated',
        status: 'draft',
      );

  @override
  dynamic noSuchMethod(Invocation invocation) =>
      throw UnimplementedError(invocation.memberName.toString());
}

Property _property({String category = 'residential', String? intent}) =>
    Property(
      id: 'p1',
      title: 'Test Property',
      propertyType: category,
      status: 'published',
      address: '1 Road',
      city: 'Nairobi',
      county: 'Nairobi',
      country: 'KE',
      marketCategory: category,
      listingIntent: intent,
    );

Widget _wrap(Widget child, _FakePropertyRepository repo) {
  final router = GoRouter(
    initialLocation: '/listing',
    routes: <RouteBase>[
      GoRoute(
        path: '/',
        builder: (_, __) => const Scaffold(body: Text('home')),
        routes: <RouteBase>[
          GoRoute(
            path: 'listing',
            builder: (_, __) => child,
          ),
        ],
      ),
    ],
  );
  return ProviderScope(
    overrides: [
      propertyRepositoryProvider.overrideWithValue(repo),
    ],
    child: MaterialApp.router(
      locale: const Locale('en'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      routerConfig: router,
    ),
  );
}

Future<void> _selectProperty(WidgetTester tester) async {
  await tester.tap(find.byType(DropdownButtonFormField<String>).first);
  await tester.pumpAndSettle();
  await tester.tap(find.text('Test Property').last);
  await tester.pumpAndSettle();
}

Future<void> _enablePricing(WidgetTester tester) async {
  await tester.ensureVisible(find.text('Advertised price (optional)'));
  await tester.tap(find.text('Advertised price (optional)'));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('create persists a whole-property structured price', (tester) async {
    final repo = _FakePropertyRepository(properties: [_property()]);

    await tester.pumpWidget(_wrap(const CreateListingPage(), repo));
    await tester.pumpAndSettle();
    await _selectProperty(tester);
    await _enablePricing(tester);

    await tester.enterText(find.byType(TextField).at(0), 'Nice place');
    await tester.enterText(find.byType(TextField).at(1), '12000');
    // Pricing amount is the last text field once the section is expanded.
    await tester.enterText(find.byType(TextField).last, '15000');
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.text('Create as draft'));
    await tester.tap(find.text('Create as draft'));
    await tester.pumpAndSettle();

    expect(repo.lastCreatePricing, isNotNull);
    expect(repo.lastCreatePricing!['subjectType'], 'property');
    expect(repo.lastCreatePricing!['subjectId'], isNull);
    expect(repo.lastCreatePricing!['amount'], 15000);
    expect(repo.lastCreatePricing!['priceFrequency'], 'weekly');
    expect(find.text('Publish listing'), findsOneWidget);
  });

  testWidgets('does not configure pricing unless opted in', (tester) async {
    final repo = _FakePropertyRepository(properties: [_property()]);

    await tester.pumpWidget(_wrap(const CreateListingPage(), repo));
    await tester.pumpAndSettle();
    await _selectProperty(tester);

    await tester.enterText(find.byType(TextField).at(0), 'Nice place');
    await tester.enterText(find.byType(TextField).at(1), '12000');
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Create as draft'));
    await tester.tap(find.text('Create as draft'));
    await tester.pumpAndSettle();

    expect(repo.lastCreatePricing, isNull);
    expect(repo.lastCreatePayload, isNotNull);
  });

  testWidgets('sale intent defaults to a sale frequency', (tester) async {
    final repo = _FakePropertyRepository(
      properties: [_property(category: 'land', intent: 'sale')],
    );

    await tester.pumpWidget(_wrap(const CreateListingPage(), repo));
    await tester.pumpAndSettle();
    await _selectProperty(tester);
    await _enablePricing(tester);

    await tester.enterText(find.byType(TextField).at(0), 'Plot');
    await tester.enterText(find.byType(TextField).at(1), '12000000');
    await tester.enterText(find.byType(TextField).last, '12000000');
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Create as draft'));
    await tester.tap(find.text('Create as draft'));
    await tester.pumpAndSettle();

    expect(repo.lastCreatePricing!['listingIntent'], 'sale');
    expect(repo.lastCreatePricing!['priceFrequency'], 'sale');
  });

  testWidgets('edit prefills the existing price and updates it', (tester) async {
    final repo = _FakePropertyRepository(
      properties: [_property()],
      pricing: <Map<String, dynamic>>[
        <String, dynamic>{
          'id': 'pr1',
          'propertyId': 'p1',
          'subjectType': 'property',
          'subjectId': null,
          'listingIntent': 'rent',
          'amount': 15000,
          'currency': 'KES',
          'priceBasis': 'per_property',
          'priceFrequency': 'monthly',
          'negotiable': false,
          'status': 'active',
        },
      ],
    );
    final existing = PropertyListingModel(
      id: 'l1',
      propertyId: 'p1',
      title: 'Existing',
      status: 'draft',
      rentAmount: 15000,
    );

    await tester.pumpWidget(
      _wrap(CreateListingPage(existing: existing), repo),
    );
    await tester.pumpAndSettle();

    // Prefilled amount (rent + pricing amount) + opt-in enabled.
    expect(find.text('15000'), findsWidgets);
    expect(find.text('Remove advertised price'), findsOneWidget);

    await tester.enterText(find.byType(TextField).last, '18000');
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Save changes'));
    await tester.tap(find.text('Save changes'));
    await tester.pumpAndSettle();

    expect(repo.lastUpdatePricing, isNotNull);
    expect(repo.lastUpdatePricing!['id'], 'pr1');
    expect(repo.lastUpdatePricing!['amount'], 18000);
  });

  testWidgets('explicit removal deletes the existing price', (tester) async {
    final repo = _FakePropertyRepository(
      properties: [_property()],
      pricing: <Map<String, dynamic>>[
        <String, dynamic>{
          'id': 'pr1',
          'propertyId': 'p1',
          'subjectType': 'property',
          'subjectId': null,
          'listingIntent': 'rent',
          'amount': 15000,
          'currency': 'KES',
          'priceBasis': 'per_property',
          'priceFrequency': 'monthly',
          'negotiable': false,
          'status': 'active',
        },
      ],
    );
    final existing = PropertyListingModel(
      id: 'l1',
      propertyId: 'p1',
      title: 'Existing',
      status: 'draft',
      rentAmount: 15000,
    );

    await tester.pumpWidget(
      _wrap(CreateListingPage(existing: existing), repo),
    );
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.text('Remove advertised price'));
    await tester.tap(find.text('Remove advertised price'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Save changes'));
    await tester.tap(find.text('Save changes'));
    await tester.pumpAndSettle();

    expect(repo.deletedPricingId, 'pr1');
  });

  testWidgets('pricing failure keeps the draft and surfaces a note',
      (tester) async {
    final repo = _FakePropertyRepository(
      properties: [_property()],
      failPricing: true,
    );

    await tester.pumpWidget(_wrap(const CreateListingPage(), repo));
    await tester.pumpAndSettle();
    await _selectProperty(tester);
    await _enablePricing(tester);

    await tester.enterText(find.byType(TextField).at(0), 'Nice place');
    await tester.enterText(find.byType(TextField).at(1), '12000');
    await tester.enterText(find.byType(TextField).last, '15000');
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Create as draft'));
    await tester.tap(find.text('Create as draft'));
    await tester.pumpAndSettle();

    // Draft still created despite the pricing failure.
    expect(find.text('Publish listing'), findsOneWidget);
    expect(find.text('Could not save the advertised price.'), findsOneWidget);
  });
}