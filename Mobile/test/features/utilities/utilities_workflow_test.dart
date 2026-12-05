// Task 14.7.1 — utilities configuration widget & navigation tests.
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/utilities/data/datasources/utilities_remote_datasource.dart';
import 'package:get_keja_mobile/features/utilities/data/models/utility_models.dart';
import 'package:get_keja_mobile/features/utilities/presentation/pages/utilities_dashboard_page.dart';
import 'package:get_keja_mobile/features/utilities/presentation/pages/utility_config_form_page.dart';
import 'package:get_keja_mobile/features/utilities/presentation/state/utilities_provider.dart';

class _FakeUtilities extends UtilitiesRemoteDataSource {
  _FakeUtilities() : super(Dio());
  int createCalls = 0;
  int updateCalls = 0;
  int deactivateCalls = 0;
  String? lastCreatedType;
  List<UtilityConfig> configs = <UtilityConfig>[];
  final List<UtilityType> types = <UtilityType>[
    UtilityType(code: 'water', nameEn: 'Water', nameSw: 'Maji'),
    UtilityType(code: 'electricity', nameEn: 'Electricity', nameSw: 'Umeme'),
  ];

  @override
  Future<List<UtilityType>> listTypes() async => types;
  @override
  Future<List<UtilityConfig>> listByProperty(String propertyId) async => configs;
  @override
  Future<UtilityConfig> detail(String id) async => configs.isNotEmpty
      ? configs.first
      : UtilityConfig(id: id, propertyId: 'p1', utilityType: 'water', responsibilityArrangement: 'landlord_included', effectiveStart: '2026-11-01', status: 'active');
  @override
  Future<UtilityConfig> create({
    required String propertyId,
    required String utilityType,
    required String responsibilityArrangement,
    required String effectiveStart,
    String? unitId,
    bool enabled = true,
    String? effectiveEnd,
    String? notes,
    bool? includedInRent,
    bool? separatelyCharged,
    bool? landlordPaysProvider,
    bool? tenantPaysProvider,
    bool? sharedAcrossUnits,
    String? vacantUnitPolicy,
    bool? tenancyDayProration,
    int? paymentTermsDays,
  }) async {
    createCalls++;
    lastCreatedType = utilityType;
    return UtilityConfig(id: 'new', propertyId: propertyId, utilityType: utilityType, responsibilityArrangement: responsibilityArrangement, effectiveStart: effectiveStart, status: 'active');
  }
  @override
  Future<UtilityConfig> update(String id, {
    bool? enabled,
    String? responsibilityArrangement,
    String? effectiveStart,
    String? effectiveEnd,
    String? notes,
    bool? includedInRent,
    bool? separatelyCharged,
    bool? landlordPaysProvider,
    bool? tenantPaysProvider,
    bool? sharedAcrossUnits,
    String? vacantUnitPolicy,
    bool? tenancyDayProration,
    int? paymentTermsDays,
  }) async {
    updateCalls++;
    return configs.isNotEmpty ? configs.first : UtilityConfig(id: id, propertyId: 'p1', utilityType: 'water', responsibilityArrangement: responsibilityArrangement ?? 'landlord_included', effectiveStart: effectiveStart ?? '2026-11-01', status: 'active');
  }
  @override
  Future<void> deactivate(String id) async { deactivateCalls++; }
}

Widget _routerApp(_FakeUtilities fake, {String initial = '/landlord/utilities', Locale? locale}) {
  final router = GoRouter(initialLocation: initial, routes: [
    GoRoute(path: '/landlord/utilities', builder: (_, __) => const UtilitiesDashboardPage(propertyId: 'p1')),
    GoRoute(path: '/landlord/utilities/new', builder: (_, __) => const UtilityConfigFormPage(propertyId: 'p1')),
    GoRoute(path: '/landlord/utilities/:id/edit', builder: (_, s) => UtilityConfigFormPage(propertyId: 'p1', configId: s.pathParameters['id'])),
  ]);
  return ProviderScope(
    overrides: [utilitiesRemoteDataSourceProvider.overrideWithValue(fake)],
    child: MaterialApp.router(routerConfig: router, locale: locale, localizationsDelegates: AppLocalizations.localizationsDelegates, supportedLocales: AppLocalizations.supportedLocales),
  );
}

void _size(WidgetTester tester, {double h = 2400}) {
  tester.view.physicalSize = Size(1024, h);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  testWidgets('overview shows empty state', (tester) async {
    _size(tester);
    final fake = _FakeUtilities();
    await tester.pumpWidget(_routerApp(fake));
    await tester.pumpAndSettle();
    expect(find.text('Property utilities'), findsWidgets);
    expect(find.text('No utilities configured yet.'), findsOneWidget);
  });

  testWidgets('overview lists a configured utility', (tester) async {
    _size(tester);
    final fake = _FakeUtilities()
      ..configs = <UtilityConfig>[
        UtilityConfig(id: 'c1', propertyId: 'p1', utilityType: 'water', responsibilityArrangement: 'landlord_included', effectiveStart: '2026-11-01', status: 'active'),
      ];
    await tester.pumpWidget(_routerApp(fake));
    await tester.pumpAndSettle();
    expect(find.text('Water · Active'), findsOneWidget);
    expect(find.text('Landlord pays — included in rent'), findsOneWidget);
  });

  testWidgets('add workflow creates a configuration', (tester) async {
    _size(tester);
    final fake = _FakeUtilities();
    await tester.pumpWidget(_routerApp(fake));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FloatingActionButton, 'Add utility'));
    await tester.pumpAndSettle();
    // Select utility type.
    await tester.tap(find.byType(DropdownButtonFormField<String>).first);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Water').last);
    await tester.pumpAndSettle();
    // Enter effective start.
    await tester.enterText(find.byType(TextField).first, '2026-11-01');
    await tester.tap(find.widgetWithText(FilledButton, 'Save'));
    await tester.pump();
    expect(fake.createCalls, 1);
    expect(fake.lastCreatedType, 'water');
  });

  testWidgets('add workflow validates missing effective start', (tester) async {
    _size(tester);
    final fake = _FakeUtilities();
    await tester.pumpWidget(_routerApp(fake, initial: '/landlord/utilities/new'));
    await tester.pumpAndSettle();
    await tester.tap(find.byType(DropdownButtonFormField<String>).first);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Water').last);
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Save'));
    await tester.pump();
    expect(fake.createCalls, 0);
  });

  testWidgets('edit workflow updates an existing configuration', (tester) async {
    _size(tester);
    final fake = _FakeUtilities()
      ..configs = <UtilityConfig>[
        UtilityConfig(id: 'c1', propertyId: 'p1', utilityType: 'water', responsibilityArrangement: 'landlord_included', effectiveStart: '2026-11-01', status: 'active'),
      ];
    await tester.pumpWidget(_routerApp(fake));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Water · Active'));
    await tester.pumpAndSettle();
    expect(find.widgetWithText(FilledButton, 'Save'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'Save'));
    await tester.pump();
    expect(fake.updateCalls, 1);
  });

  testWidgets('deactivation requires confirmation and calls deactivate', (tester) async {
    _size(tester);
    final fake = _FakeUtilities()
      ..configs = <UtilityConfig>[
        UtilityConfig(id: 'c1', propertyId: 'p1', utilityType: 'water', responsibilityArrangement: 'landlord_included', effectiveStart: '2026-11-01', status: 'active'),
      ];
    await tester.pumpWidget(_routerApp(fake));
    await tester.pumpAndSettle();
    await tester.tap(find.byIcon(Icons.delete_outline));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Deactivate'));
    await tester.pump();
    expect(fake.deactivateCalls, 1);
  });

  testWidgets('Swahili localization is applied', (tester) async {
    _size(tester);
    final fake = _FakeUtilities();
    await tester.pumpWidget(_routerApp(fake, locale: const Locale('sw')));
    await tester.pumpAndSettle();
    expect(find.text('Huduma za milki'), findsWidgets);
    expect(find.widgetWithText(FloatingActionButton, 'Ongeza huduma'), findsOneWidget);
  });
}