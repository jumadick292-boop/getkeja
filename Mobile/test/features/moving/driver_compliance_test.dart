import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/moving/data/datasources/moving_remote_datasource.dart';
import 'package:get_keja_mobile/features/moving/presentation/pages/driver_compliance_page.dart';
import 'package:get_keja_mobile/features/moving/presentation/pages/provider_driver_compliance_page.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';

class _ComplianceAdapter implements HttpClientAdapter {
  _ComplianceAdapter({required this.compliance, required this.documents, required this.readiness});

  final Map<String, dynamic> compliance;
  final List<Map<String, dynamic>> documents;
  final Map<String, dynamic> readiness;

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<List<int>>? requestStreamFuture, Future<void>? cancelFuture) async {
    Object data;
    if (options.path.endsWith('/driver/compliance')) {
      data = compliance;
    } else if (options.path.endsWith('/documents') && options.path.contains('/provider/drivers/')) {
      data = documents;
    } else if (options.path.endsWith('/readiness')) {
      data = readiness;
    } else if (options.path.endsWith('/driver/availability')) {
      data = <String, dynamic>{'availability': 'available'};
    } else {
      data = <String, dynamic>{};
    }
    return ResponseBody.fromString(
      jsonEncode(<String, dynamic>{'success': true, 'data': data}),
      200,
      headers: <String, List<String>>{Headers.contentTypeHeader: <String>['application/json']},
    );
  }

  @override
  void close({bool force = false}) {}
}

Dio _dio(_ComplianceAdapter adapter) => Dio()
  ..httpClientAdapter = adapter
  ..options.baseUrl = 'https://api.test';

void main() {
  testWidgets('driver compliance page shows readiness, documents and availability', (tester) async {
    final dio = _dio(_ComplianceAdapter(
      compliance: <String, dynamic>{
        'driver': <String, dynamic>{'id': 'd1', 'availability': 'available'},
        'documents': <Map<String, dynamic>>[
          <String, dynamic>{'id': 'doc1', 'documentType': 'driving_licence', 'status': 'approved'},
          <String, dynamic>{'id': 'doc2', 'documentType': 'national_id', 'status': 'rejected', 'rejectionReason': 'blurry'},
        ],
        'requirements': <Map<String, dynamic>>[
          <String, dynamic>{'documentType': 'driving_licence', 'isMandatory': true},
        ],
        'readiness': <String, dynamic>{'eligible': false, 'reasons': <String>['national_id rejected']},
      },
      documents: <Map<String, dynamic>>[],
      readiness: <String, dynamic>{'eligible': false, 'reasons': <String>[]},
    ));
    await tester.pumpWidget(
      ProviderScope(
        overrides: [movingRemoteDataSourceProvider.overrideWithValue(MovingRemoteDataSource(dio))],
        child: const MaterialApp(home: DriverCompliancePage()),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Not ready for assignment'), findsOneWidget);
    expect(find.text('national_id rejected'), findsOneWidget);
    expect(find.text('driving licence'), findsWidgets);
    expect(find.text('national id'), findsOneWidget);
    expect(find.textContaining('blurry'), findsOneWidget);
    expect(find.widgetWithText(ChoiceChip, 'Available'), findsOneWidget);
  });

  testWidgets('company compliance page lists documents and review controls', (tester) async {
    final dio = _dio(_ComplianceAdapter(
      compliance: <String, dynamic>{},
      documents: <Map<String, dynamic>>[
        <String, dynamic>{'id': 'doc1', 'documentType': 'driving_licence', 'status': 'under_review'},
      ],
      readiness: <String, dynamic>{'eligible': true, 'reasons': <String>[]},
    ));
    await tester.pumpWidget(
      ProviderScope(
        overrides: [movingRemoteDataSourceProvider.overrideWithValue(MovingRemoteDataSource(dio))],
        child: const MaterialApp(home: ProviderDriverCompliancePage(driverId: 'd1')),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Ready for assignment'), findsOneWidget);
    expect(find.text('driving licence'), findsOneWidget);
    expect(find.byTooltip('Approve'), findsOneWidget);
    expect(find.byTooltip('Reject'), findsOneWidget);
  });
}