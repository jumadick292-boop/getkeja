// Task 14.7.2 — providers/accounts/tariffs/meters/groups + unit override widget tests.
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/utilities/data/datasources/utilities_remote_datasource.dart';
import 'package:get_keja_mobile/features/utilities/data/models/utility_models.dart';
import 'package:get_keja_mobile/features/utilities/presentation/pages/providers_page.dart';
import 'package:get_keja_mobile/features/utilities/presentation/pages/accounts_page.dart';
import 'package:get_keja_mobile/features/utilities/presentation/pages/meters_page.dart';
import 'package:get_keja_mobile/features/utilities/presentation/pages/groups_page.dart';
import 'package:get_keja_mobile/features/utilities/presentation/pages/utility_config_form_page.dart';
import 'package:get_keja_mobile/features/utilities/presentation/pages/meter_readings_page.dart';
import 'package:get_keja_mobile/features/utilities/presentation/state/utilities_provider.dart';

class _Fake extends UtilitiesRemoteDataSource {
  _Fake() : super(Dio());
  int createProviderCalls = 0;
  int createMeterCalls = 0;
  int lifecycleCalls = 0;
  int createCalls = 0;
  int allocationPolicyCalls = 0;
  int billCalls = 0;
  String? lastAllocationMethod;
  String? lastCreatedUnitId;
  List<UtilityProvider> providers = <UtilityProvider>[];
  List<ProviderAccount> accounts = <ProviderAccount>[];
  List<UtilityMeter> meters = <UtilityMeter>[];
  List<UtilityMeterGroup> groups = <UtilityMeterGroup>[];

  @override
  Future<List<UtilityType>> listTypes() async => <UtilityType>[UtilityType(code: 'water', nameEn: 'Water', nameSw: 'Maji')];
  @override
  Future<List<UnitOption>> listUnits(String propertyId) async => <UnitOption>[UnitOption(id: 'u1', unitNumber: 'A1')];
  @override
  Future<List<UtilityProvider>> listProviders({String? utilityType, String? status}) async => providers;
  @override
  Future<UtilityProvider> createProvider({required String code, required String name, required String utilityType, String? contactPhone, String? serviceArea}) async {
    createProviderCalls++;
    return UtilityProvider(id: 'p1', code: code, name: name, utilityType: utilityType, status: 'active');
  }
  @override
  Future<void> setProviderStatus(String id, String status) async {}
  @override
  Future<List<ProviderAccount>> listAccounts({String? propertyId}) async => accounts;
  @override
  Future<String> revealAccount(String id) async => 'ACCT-9999';
  @override
  Future<List<UtilityMeter>> listMeters({String? propertyId}) async => meters;
  @override
  Future<UtilityMeter> meterLifecycle(String id, String action, {String? replacementMeterId}) async {
    lifecycleCalls++;
    return UtilityMeter(id: id, meterReference: 'r', meterNumber: 'n', utilityType: 'water', status: action == 'activate' ? 'active' : 'inactive', propertyId: 'p1');
  }
  @override
  Future<List<UtilityMeterGroup>> listGroups({String? propertyId}) async => groups;
  @override
  Future<List<MeterReading>> listReadings({String? meterId, String? propertyId, String? status}) async => <MeterReading>[
    MeterReading(id: 'r1', meterId: 'm1', readingValue: '10', readingUnit: 'm3', readingAt: '2026-11-08', source: 'manual', status: 'verified', classification: 'actual'),
  ];
  @override
  Future<MeterConsumption> meterConsumption(String meterId) async => MeterConsumption(meterId: meterId, unitOfMeasure: 'm3', periods: const <ConsumptionPeriod>[]);
  @override
  Future<List<ReadingAnomaly>> listAnomalies({String? meterId, String? propertyId, String? reviewStatus}) async => <ReadingAnomaly>[];
  @override
  Future<Map<String, dynamic>> billReading(String id) async {
    billCalls++;
    return <String, dynamic>{'status': 'posted', 'billingRunId': 'run1'};
  }
  @override
  Future<UtilityMeterGroup> setGroupAllocation(String groupId, {required String allocationMethod, String? vacantUnitPolicy, required bool tenancyDayProration}) async {
    allocationPolicyCalls++;
    lastAllocationMethod = allocationMethod;
    return UtilityMeterGroup(
      id: groupId,
      propertyId: 'p1',
      utilityType: 'water',
      name: 'Shared',
      status: 'active',
      allocationMethod: allocationMethod,
      vacantUnitPolicy: vacantUnitPolicy,
      tenancyDayProration: tenancyDayProration,
    );
  }
  @override
  Future<List<UtilityConfig>> listByProperty(String propertyId) async => <UtilityConfig>[];
  @override
  Future<UtilityConfig> create({required String propertyId, required String utilityType, String? unitId, required String responsibilityArrangement, required String effectiveStart, bool enabled = true, String? effectiveEnd, String? notes, bool? includedInRent, bool? separatelyCharged, bool? landlordPaysProvider, bool? tenantPaysProvider, bool? sharedAcrossUnits, String? vacantUnitPolicy, bool? tenancyDayProration, int? paymentTermsDays}) async {
    createCalls++;
    lastCreatedUnitId = unitId;
    return UtilityConfig(id: 'c', propertyId: propertyId, utilityType: utilityType, responsibilityArrangement: responsibilityArrangement, effectiveStart: effectiveStart, status: 'active');
  }
}

Widget _app(_Fake fake, String initial, {Locale? locale}) {
  final router = GoRouter(initialLocation: initial, routes: [
    GoRoute(path: '/providers', builder: (_, __) => const ProvidersPage()),
    GoRoute(path: '/accounts', builder: (_, __) => const AccountsPage(propertyId: 'p1')),
    GoRoute(path: '/meters', builder: (_, __) => const MetersPage(propertyId: 'p1')),
    GoRoute(path: '/groups', builder: (_, __) => const GroupsPage(propertyId: 'p1')),
    GoRoute(path: '/readings', builder: (_, __) => const MeterReadingsPage(meterId: 'm1')),
    GoRoute(path: '/config/new', builder: (_, __) => const UtilityConfigFormPage(propertyId: 'p1')),
  ]);
  return ProviderScope(overrides: [utilitiesRemoteDataSourceProvider.overrideWithValue(fake)], child: MaterialApp.router(routerConfig: router, locale: locale, localizationsDelegates: AppLocalizations.localizationsDelegates, supportedLocales: AppLocalizations.supportedLocales));
}

void _size(WidgetTester t, {double h = 2400}) {
  t.view.physicalSize = Size(1024, h);
  t.view.devicePixelRatio = 1.0;
  addTearDown(t.view.resetPhysicalSize);
  addTearDown(t.view.resetDevicePixelRatio);
}

void main() {
  testWidgets('providers list + add', (tester) async {
    _size(tester);
    final fake = _Fake()..providers = <UtilityProvider>[UtilityProvider(id: 'p1', code: 'c', name: 'Water Co', utilityType: 'water', status: 'active')];
    await tester.pumpWidget(_app(fake, '/providers'));
    await tester.pumpAndSettle();
    expect(find.text('Water Co (active)'), findsOneWidget);
    await tester.tap(find.widgetWithText(FloatingActionButton, 'Add provider'));
    await tester.pumpAndSettle();
    expect(fake.createProviderCalls, 0);
  });

  testWidgets('accounts show masked reference and reveal', (tester) async {
    _size(tester);
    final fake = _Fake()..accounts = <ProviderAccount>[ProviderAccount(id: 'a1', providerId: 'p1', propertyId: 'p1', utilityType: 'water', masked: '****9999', status: 'active')];
    await tester.pumpWidget(_app(fake, '/accounts'));
    await tester.pumpAndSettle();
    expect(find.text('****9999 · active'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.visibility_outlined));
    await tester.pumpAndSettle();
    expect(find.text('ACCT-9999'), findsOneWidget);
  });

  testWidgets('meters lifecycle activate', (tester) async {
    _size(tester);
    final fake = _Fake()..meters = <UtilityMeter>[UtilityMeter(id: 'm1', meterReference: 'MR1', meterNumber: 'M1', utilityType: 'water', status: 'draft', propertyId: 'p1')];
    await tester.pumpWidget(_app(fake, '/meters'));
    await tester.pumpAndSettle();
    expect(find.text('M1 · draft'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.play_arrow));
    await tester.pump();
    expect(fake.lifecycleCalls, 1);
  });

  testWidgets('groups list renders', (tester) async {
    _size(tester);
    final fake = _Fake()..groups = <UtilityMeterGroup>[UtilityMeterGroup(id: 'g1', propertyId: 'p1', utilityType: 'water', name: 'Shared', status: 'active')];
    await tester.pumpWidget(_app(fake, '/groups'));
    await tester.pumpAndSettle();
    expect(find.text('Shared · active'), findsOneWidget);
  });

  testWidgets('manager can configure shared-meter allocation policy', (tester) async {
    _size(tester);
    final fake = _Fake()..groups = <UtilityMeterGroup>[
      UtilityMeterGroup(id: 'g1', propertyId: 'p1', utilityType: 'water', name: 'Shared', status: 'active'),
    ];
    await tester.pumpWidget(_app(fake, '/groups'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Shared · active'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Equal share').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Registered occupants'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Save'));
    await tester.pumpAndSettle();
    expect(fake.allocationPolicyCalls, 1);
    expect(fake.lastAllocationMethod, 'occupants');
  });

  testWidgets('manager can bill a verified actual reading', (tester) async {
    _size(tester);
    final fake = _Fake();
    await tester.pumpWidget(_app(fake, '/readings'));
    await tester.pumpAndSettle();
    await tester.tap(find.byIcon(Icons.receipt_long_outlined));
    await tester.pumpAndSettle();
    expect(fake.billCalls, 1);
    expect(find.text('Utility charge posted to tenant invoice.'), findsOneWidget);
  });

  testWidgets('config form creates a unit override', (tester) async {
    _size(tester);
    final fake = _Fake();
    await tester.pumpWidget(ProviderScope(
      overrides: [utilitiesRemoteDataSourceProvider.overrideWithValue(fake)],
      child: MaterialApp(
        locale: const Locale('en'),
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: const UtilityConfigFormPage(propertyId: 'p1'),
      ),
    ));
    await tester.pumpAndSettle();
    // Select utility type (0), then unit override (1).
    await tester.tap(find.byType(DropdownButtonFormField<String>).at(0));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Water').last);
    await tester.pumpAndSettle();
    await tester.tap(find.byType(DropdownButtonFormField<String>).at(1));
    await tester.pumpAndSettle();
    await tester.tap(find.text('A1').last);
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, '2026-11-01');
    await tester.tap(find.widgetWithText(FilledButton, 'Save'));
    await tester.pump();
    expect(fake.createCalls, 1);
    expect(fake.lastCreatedUnitId, 'u1');
  });
}