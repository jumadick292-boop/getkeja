// Task 14.10 — agent & caretaker dashboard widget tests.
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/operations/data/operations_remote_datasource.dart';
import 'package:get_keja_mobile/features/operations/presentation/pages/agent_dashboard_page.dart';
import 'package:get_keja_mobile/features/operations/presentation/pages/caretaker_dashboard_page.dart';

class _Fake extends OperationsRemoteDataSource {
  _Fake() : super(Dio());
  @override
  Future<Map<String, dynamic>> agentDashboard() async => <String, dynamic>{
        'authorizedProperties': 2,
        'listingsPublished': 1,
        'enquiriesNew': 3,
        'viewingsPending': 1,
        'applicationsAwaiting': 2,
      };
  @override
  Future<List<Map<String, dynamic>>> agentListings() async => <Map<String, dynamic>>[
        <String, dynamic>{'title': 'Listing A', 'status': 'published'},
      ];
  @override
  Future<List<Map<String, dynamic>>> agentEnquiries() async => <Map<String, dynamic>>[];
  @override
  Future<List<Map<String, dynamic>>> agentViewings() async => <Map<String, dynamic>>[];
  @override
  Future<List<Map<String, dynamic>>> agentApplications() async => <Map<String, dynamic>>[];

  @override
  Future<Map<String, dynamic>> caretakerDashboard() async => <String, dynamic>{
        'assignedProperties': 1,
        'openMaintenance': 2,
        'completedMaintenance': 5,
        'meterReadingsPending': 1,
      };
  @override
  Future<List<Map<String, dynamic>>> caretakerProperties() async => <Map<String, dynamic>>[
        <String, dynamic>{'title': 'Court A'},
      ];
  @override
  Future<List<Map<String, dynamic>>> caretakerMaintenance() async => <Map<String, dynamic>>[];
  @override
  Future<List<Map<String, dynamic>>> caretakerReadings() async => <Map<String, dynamic>>[];
}

Widget _app(Widget home, _Fake fake) {
  return ProviderScope(
    overrides: [operationsRemoteDataSourceProvider.overrideWithValue(fake)],
    child: MaterialApp(
      locale: const Locale('en'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      home: home,
    ),
  );
}

void _size(WidgetTester t, {double h = 2400}) {
  t.view.physicalSize = Size(1024, h);
  t.view.devicePixelRatio = 1.0;
  addTearDown(t.view.resetPhysicalSize);
  addTearDown(t.view.resetDevicePixelRatio);
}

void main() {
  testWidgets('agent dashboard renders summary and listings', (tester) async {
    _size(tester);
    await tester.pumpWidget(_app(const AgentDashboardPage(), _Fake()));
    await tester.pumpAndSettle();
    expect(find.text('Listing A'), findsOneWidget);
    expect(find.text('Authorized Listings'), findsWidgets);
  });

  testWidgets('caretaker dashboard renders summary and properties', (tester) async {
    _size(tester);
    await tester.pumpWidget(_app(const CaretakerDashboardPage(), _Fake()));
    await tester.pumpAndSettle();
    expect(find.text('Court A'), findsOneWidget);
    expect(find.text('Assigned Properties'), findsWidgets);
  });
}