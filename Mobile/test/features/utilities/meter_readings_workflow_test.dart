// Task 14.7.3 — meter readings / consumption / anomalies widget tests.
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/utilities/data/datasources/utilities_remote_datasource.dart';
import 'package:get_keja_mobile/features/utilities/data/models/utility_models.dart';
import 'package:get_keja_mobile/features/utilities/presentation/pages/meter_readings_page.dart';
import 'package:get_keja_mobile/features/utilities/presentation/state/utilities_provider.dart';

class _Fake extends UtilitiesRemoteDataSource {
  _Fake() : super(Dio());
  int verifyCalls = 0;
  int submitCalls = 0;
  int resolveCalls = 0;
  List<MeterReading> readings = <MeterReading>[];
  List<ReadingAnomaly> anomalies = <ReadingAnomaly>[];

  @override
  Future<List<MeterReading>> listReadings({String? meterId, String? propertyId, String? status}) async => readings;
  @override
  Future<MeterConsumption> meterConsumption(String meterId) async => MeterConsumption(meterId: meterId, unitOfMeasure: 'm3', periods: <ConsumptionPeriod>[
        ConsumptionPeriod(readingId: 'r1', consumptionValue: '30.500', method: 'normal', classification: 'actual', needsReview: false),
      ]);
  @override
  Future<List<ReadingAnomaly>> listAnomalies({String? meterId, String? propertyId, String? reviewStatus}) async => anomalies;
  @override
  Future<MeterReading> verifyReading(String id) async {
    verifyCalls++;
    return readings.first;
  }
  @override
  Future<MeterReading> submitReading({required String meterId, required String readingValue, required String readingAt, String source = 'manual', String classification = 'actual', String? estimateReason, String? notes}) async {
    submitCalls++;
    return MeterReading(id: 'r2', meterId: meterId, readingValue: readingValue, readingUnit: 'm3', readingAt: readingAt, source: source, status: 'submitted', classification: classification);
  }
  @override
  Future<void> resolveAnomaly(String id, String reviewStatus, {String? reason}) async {
    resolveCalls++;
  }
}

Widget _app(_Fake fake) {
  return ProviderScope(
    overrides: [utilitiesRemoteDataSourceProvider.overrideWithValue(fake)],
    child: MaterialApp(
      locale: const Locale('en'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      home: const MeterReadingsPage(meterId: 'm1'),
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
  testWidgets('renders consumption, readings and anomalies', (tester) async {
    _size(tester);
    final fake = _Fake()
      ..readings = <MeterReading>[
        MeterReading(id: 'r1', meterId: 'm1', readingValue: '130.500', readingUnit: 'm3', readingAt: '2026-11-08', source: 'manual', status: 'submitted', classification: 'actual'),
      ]
      ..anomalies = <ReadingAnomaly>[
        ReadingAnomaly(id: 'a1', readingId: 'r1', flagType: 'consumption_spike', severity: 'medium', reason: 'over 3x', reviewStatus: 'open'),
      ];
    await tester.pumpWidget(_app(fake));
    await tester.pumpAndSettle();
    expect(find.text('30.500 m3 · normal'), findsOneWidget);
    expect(find.text('130.500 m3'), findsOneWidget);
    expect(find.text('consumption_spike'), findsOneWidget);
  });

  testWidgets('verify submits a verification', (tester) async {
    _size(tester);
    final fake = _Fake()
      ..readings = <MeterReading>[
        MeterReading(id: 'r1', meterId: 'm1', readingValue: '10.000', readingUnit: 'm3', readingAt: '2026-11-01', source: 'manual', status: 'submitted', classification: 'actual'),
      ];
    await tester.pumpWidget(_app(fake));
    await tester.pumpAndSettle();
    await tester.tap(find.byIcon(Icons.check));
    await tester.pump();
    expect(fake.verifyCalls, 1);
  });

  testWidgets('submit dialog adds a reading', (tester) async {
    _size(tester);
    final fake = _Fake();
    await tester.pumpWidget(_app(fake));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FloatingActionButton, 'Add Reading'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, '42.000');
    await tester.tap(find.widgetWithText(TextButton, 'Submit'));
    await tester.pumpAndSettle();
    expect(fake.submitCalls, 1);
  });
}