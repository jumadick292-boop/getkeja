// Task 16.3 — provider listing scope UI: scope selector visibility, mutual
// exclusivity, create payloads, edit prefill and publish rejection/retry.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';
import 'package:get_keja_mobile/features/property_management/data/models/property_model.dart';
import 'package:get_keja_mobile/features/property_management/domain/entities/property.dart';
import 'package:get_keja_mobile/features/property_management/domain/repositories/property_repository.dart';
import 'package:get_keja_mobile/features/property_management/presentation/pages/create_listing_page.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class _FakePropertyRepository implements PropertyRepository {
  _FakePropertyRepository({
    required this.properties,
    required this.units,
    required this.rooms,
    required this.beds,
  });

  final List<Property> properties;
  final List<PropertyUnit> units;
  final List<Map<String, dynamic>> rooms;
  final List<Map<String, dynamic>> beds;

  Map<String, dynamic>? lastCreatePayload;
  Map<String, dynamic>? lastUpdatePayload;
  bool failPublish = false;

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
  }) async {
    lastUpdatePayload = <String, dynamic>{
      'unitId': unitId,
      'studentRoomId': studentRoomId,
      'studentBedId': studentBedId,
      'clearUnit': clearUnit,
      'clearRoom': clearRoom,
      'clearBed': clearBed,
    };
    return PropertyListingModel(
      id: listingId,
      propertyId: 'p1',
      title: title ?? 'Updated',
      status: 'draft',
      studentRoomId: studentRoomId,
    );
  }

  @override
  Future<PropertyListing> setListingStatus({
    required String listingId,
    required String action,
    String? reason,
  }) async {
    if (action == 'publish' && failPublish) {
      throw const ServerException(
        message: 'The advertised room is no longer available',
        statusCode: 422,
      );
    }
    return PropertyListingModel(
      id: listingId,
      propertyId: 'p1',
      title: 'Published',
      status: 'published',
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) =>
      throw UnimplementedError(invocation.memberName.toString());
}

Property _property() => const Property(
      id: 'p1',
      title: 'Test Property',
      propertyType: 'residential',
      status: 'published',
      address: '1 Road',
      city: 'Nairobi',
      county: 'Nairobi',
      country: 'KE',
      marketCategory: 'student',
    );

Widget _wrap(Widget child, _FakePropertyRepository repo) {
  return ProviderScope(
    overrides: [
      propertyRepositoryProvider.overrideWithValue(repo),
    ],
    child: MaterialApp(
      locale: const Locale('en'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      home: child,
    ),
  );
}

Future<void> _selectProperty(WidgetTester tester) async {
  await tester.tap(find.byType(DropdownButtonFormField<String>).first);
  await tester.pumpAndSettle();
  await tester.tap(find.text('Test Property').last);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('shows only scopes valid for the property inventory',
      (tester) async {
    final repo = _FakePropertyRepository(
      properties: [_property()],
      units: [
        const PropertyUnit(
          id: 'u1',
          propertyId: 'p1',
          unitNumber: '1',
          unitType: 'apartment',
          status: 'vacant',
        ),
      ],
      rooms: <Map<String, dynamic>>[
        <String, dynamic>{
          'id': 'r1',
          'propertyId': 'p1',
          'roomNumber': 'A1',
          'status': 'available',
        },
      ],
      beds: <Map<String, dynamic>>[
        <String, dynamic>{
          'id': 'b1',
          'roomId': 'r1',
          'propertyId': 'p1',
          'label': 'Bed 1',
          'status': 'available',
        },
      ],
    );

    await tester.pumpWidget(_wrap(const CreateListingPage(), repo));
    await tester.pumpAndSettle();
    await _selectProperty(tester);

    expect(find.text('Entire property'), findsOneWidget);
    expect(find.text('Individual unit'), findsOneWidget);
    expect(find.text('Student room'), findsOneWidget);
    expect(find.text('Student bed'), findsOneWidget);
  });

  testWidgets('shows only the whole-property scope when inventory is empty',
      (tester) async {
    final repo = _FakePropertyRepository(
      properties: [_property()],
      units: const [],
      rooms: const [],
      beds: const [],
    );

    await tester.pumpWidget(_wrap(const CreateListingPage(), repo));
    await tester.pumpAndSettle();
    await _selectProperty(tester);

    expect(find.text('Entire property'), findsOneWidget);
    expect(find.text('Individual unit'), findsNothing);
    expect(find.text('Student room'), findsNothing);
    expect(find.text('Student bed'), findsNothing);
  });

  testWidgets('selecting a scope clears conflicting selections',
      (tester) async {
    final repo = _FakePropertyRepository(
      properties: [_property()],
      units: [
        const PropertyUnit(
          id: 'u1',
          propertyId: 'p1',
          unitNumber: '1',
          unitType: 'apartment',
          status: 'vacant',
        ),
      ],
      rooms: <Map<String, dynamic>>[
        <String, dynamic>{
          'id': 'r1',
          'propertyId': 'p1',
          'roomNumber': 'A1',
          'status': 'available',
        },
      ],
      beds: <Map<String, dynamic>>[
        <String, dynamic>{
          'id': 'b1',
          'roomId': 'r1',
          'propertyId': 'p1',
          'label': 'Bed 1',
          'status': 'available',
        },
      ],
    );

    await tester.pumpWidget(_wrap(const CreateListingPage(), repo));
    await tester.pumpAndSettle();
    await _selectProperty(tester);

    // Room scope shows a Room dropdown, not Unit/Bed.
    await tester.tap(find.text('Student room'));
    await tester.pumpAndSettle();
    expect(find.widgetWithText(DropdownButtonFormField<String>, 'Room'),
        findsOneWidget);
    expect(
        find.widgetWithText(DropdownButtonFormField<String>, 'Unit'),
        findsNothing);

    // Switching to bed scope removes the Room dropdown.
    await tester.tap(find.text('Student bed'));
    await tester.pumpAndSettle();
    expect(find.widgetWithText(DropdownButtonFormField<String>, 'Bed'),
        findsOneWidget);
    expect(
        find.widgetWithText(DropdownButtonFormField<String>, 'Room'),
        findsNothing);
  });

  testWidgets('creates a whole-property draft with no inventory reference',
      (tester) async {
    final repo = _FakePropertyRepository(
      properties: [_property()],
      units: const [],
      rooms: const [],
      beds: const [],
    );

    await tester.pumpWidget(_wrap(const CreateListingPage(), repo));
    await tester.pumpAndSettle();
    await _selectProperty(tester);

    await tester.enterText(find.byType(TextField).at(0), 'Nice place');
    await tester.enterText(find.byType(TextField).at(1), '12000');
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.text('Create as draft'));
    await tester.tap(find.text('Create as draft'));
    await tester.pumpAndSettle();

    expect(repo.lastCreatePayload, isNotNull);
    expect(repo.lastCreatePayload!['unitId'], isNull);
    expect(repo.lastCreatePayload!['studentRoomId'], isNull);
    expect(repo.lastCreatePayload!['studentBedId'], isNull);
    // Draft created → publish action offered (not auto-published).
    expect(find.text('Publish listing'), findsOneWidget);
  });

  testWidgets('publish rejection keeps the draft and allows retry',
      (tester) async {
    final repo = _FakePropertyRepository(
      properties: [_property()],
      units: const [],
      rooms: const [],
      beds: const [],
    )..failPublish = true;

    await tester.pumpWidget(_wrap(const CreateListingPage(), repo));
    await tester.pumpAndSettle();
    await _selectProperty(tester);

    await tester.enterText(find.byType(TextField).at(0), 'Nice place');
    await tester.enterText(find.byType(TextField).at(1), '12000');
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Create as draft'));
    await tester.tap(find.text('Create as draft'));
    await tester.pumpAndSettle();

    final container = ProviderScope.containerOf(
      tester.element(find.byType(CreateListingPage)),
    );
    final created = container
        .read(listingsProvider)
        .firstWhere((l) => l.propertyId == 'p1');
    await container
        .read(propertyNotifierProvider.notifier)
        .publishListing(listingId: created.id);
    await tester.pumpAndSettle();

    // Rejection surfaced, draft preserved, publish still available to retry.
    expect(find.textContaining('no longer available'), findsOneWidget);
    expect(find.text('Publish listing'), findsOneWidget);
  });

  testWidgets('edit mode prefills the persisted room scope', (tester) async {
    final repo = _FakePropertyRepository(
      properties: [_property()],
      units: const [],
      rooms: <Map<String, dynamic>>[
        <String, dynamic>{
          'id': 'r1',
          'propertyId': 'p1',
          'roomNumber': 'A1',
          'status': 'available',
        },
      ],
      beds: const [],
    );

    final existing = PropertyListingModel(
      id: 'l1',
      propertyId: 'p1',
      title: 'Existing room listing',
      status: 'draft',
      studentRoomId: 'r1',
      rentAmount: 4500,
    );

    await tester.pumpWidget(
      _wrap(CreateListingPage(existing: existing), repo),
    );
    await tester.pumpAndSettle();

    // Scope prefilled to room, title prefilled, room dropdown present.
    expect(find.widgetWithText(ChoiceChip, 'Student room'), findsOneWidget);
    expect(find.text('Existing room listing'), findsOneWidget);
    expect(find.widgetWithText(DropdownButtonFormField<String>, 'Room'),
        findsOneWidget);
  });
}