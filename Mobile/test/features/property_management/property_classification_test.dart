// Task 15.1 — property classification selector widget + logic tests.
import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/property_management/data/datasources/property_remote_datasource.dart';
import 'package:get_keja_mobile/features/property_management/data/repositories/property_repository_impl.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/classification_state.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';
import 'package:get_keja_mobile/features/property_management/presentation/widgets/property_classification_selector.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class _Adapter implements HttpClientAdapter {
  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<List<int>>? requestStreamFuture, Future<void>? cancelFuture) async {
    final data = <String, dynamic>{
      'listingIntents': [
        {'key': 'rent', 'label': 'Rent'},
        {'key': 'sale', 'label': 'Sale'},
        {'key': 'short_stay', 'label': 'Short stay'},
      ],
      'marketCategories': [
        {'key': 'residential', 'label': 'Residential', 'description': 'Homes and apartments.'},
        {'key': 'commercial', 'label': 'Commercial', 'description': 'Offices and shops.'},
        {'key': 'student', 'label': 'Student accommodation', 'description': 'Hostels and bed spaces.'},
      ],
      'propertyTypes': [
        {'key': 'bedsitter', 'label': 'Bedsitter', 'category': 'residential'},
        {'key': 'one_bedroom_apartment', 'label': 'One-bedroom apartment', 'category': 'residential'},
        {'key': 'office', 'label': 'Office', 'category': 'commercial'},
        {'key': 'student_bed_space', 'label': 'Student bed space', 'category': 'student'},
      ],
      'audiences': [
        {'key': 'general', 'label': 'General'},
        {'key': 'students', 'label': 'Students'},
      ],
    };
    return ResponseBody.fromString(
      jsonEncode(data),
      200,
      headers: {Headers.contentTypeHeader: ['application/json']},
    );
  }

  @override
  void close({bool force = false}) {}
}

Dio _dio(_Adapter a) => Dio()
  ..httpClientAdapter = a
  ..options.baseUrl = 'https://api.test';

Widget _wrap(Widget child, _Adapter a) {
  final repo = PropertyRepositoryImpl(PropertyRemoteDataSource(_dio(a)));
  return ProviderScope(
    overrides: [propertyRepositoryProvider.overrideWithValue(repo)],
    child: MaterialApp(
      locale: const Locale('en'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      home: Scaffold(body: child),
    ),
  );
}

void main() {
  test('classification data parses categories, types, intents, audiences', () async {
    final container = ProviderContainer(overrides: [
      propertyRepositoryProvider.overrideWithValue(
        PropertyRepositoryImpl(PropertyRemoteDataSource(_dio(_Adapter()))),
      ),
    ]);
    addTearDown(container.dispose);
    final data = await container.read(classificationProvider.future);
    expect(data.categories.length, 3);
    expect(data.types.length, 4);
    expect(data.intents.length, 3);
    expect(data.audiences.length, 2);
  });

  test('typesForCategory filters correctly', () async {
    final container = ProviderContainer(overrides: [
      propertyRepositoryProvider.overrideWithValue(
        PropertyRepositoryImpl(PropertyRemoteDataSource(_dio(_Adapter()))),
      ),
    ]);
    addTearDown(container.dispose);
    final data = await container.read(classificationProvider.future);
    final residential = data.typesForCategory('residential');
    expect(residential.length, 2);
    expect(residential.every((t) => t.category == 'residential'), true);
    final student = data.typesForCategory('student');
    expect(student.length, 1);
    expect(student.first.key, 'student_bed_space');
  });

  testWidgets('renders classification header and dropdowns', (tester) async {
    await tester.pumpWidget(_wrap(
      PropertyClassificationSelector(value: const PropertyClassification(), onChanged: (_) {}),
      _Adapter(),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Classification'), findsOneWidget);
    expect(find.byType(DropdownButtonFormField<String>), findsNWidgets(4));
  });

  testWidgets('type dropdown disabled until category selected', (tester) async {
    await tester.pumpWidget(_wrap(
      PropertyClassificationSelector(value: const PropertyClassification(), onChanged: (_) {}),
      _Adapter(),
    ));
    await tester.pumpAndSettle();
    final dropdowns = tester.widgetList<DropdownButtonFormField<String>>(
      find.byType(DropdownButtonFormField<String>),
    ).toList();
    // Index 2 is property type; disabled when no category.
    expect(dropdowns[2].onChanged, isNull);
  });

  testWidgets('audience field shown for every category (Task 16.7)', (tester) async {
    await tester.pumpWidget(_wrap(
      PropertyClassificationSelector(
        value: const PropertyClassification(marketCategory: 'residential'),
        onChanged: (_) {},
      ),
      _Adapter(),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Intended audience'), findsOneWidget);
    expect(find.textContaining('suited to'), findsOneWidget);

    await tester.pumpWidget(_wrap(
      PropertyClassificationSelector(
        value: const PropertyClassification(marketCategory: 'student'),
        onChanged: (_) {},
      ),
      _Adapter(),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Intended audience'), findsOneWidget);
  });

  testWidgets('incompatible audience is flagged, not silently replaced',
      (tester) async {
    // 'tourists' is not compatible with the student category.
    await tester.pumpWidget(_wrap(
      PropertyClassificationSelector(
        value: const PropertyClassification(
          marketCategory: 'student',
          intendedAudience: 'tourists',
        ),
        onChanged: (_) {},
      ),
      _Adapter(),
    ));
    await tester.pumpAndSettle();
    expect(find.textContaining('does not suit'), findsOneWidget);
  });

  test('PropertyClassification.isValid requires intent+category+type', () {
    expect(const PropertyClassification().isValid, false);
    expect(
      const PropertyClassification(listingIntent: 'rent', marketCategory: 'residential', propertyTypeKey: 'bedsitter').isValid,
      true,
    );
  });
}