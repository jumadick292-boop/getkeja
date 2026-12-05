import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/moving/data/datasources/moving_remote_datasource.dart';
import 'package:get_keja_mobile/features/moving/data/repositories/moving_repository_impl.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';
import 'package:get_keja_mobile/features/moving/presentation/widgets/moving_job_tracking_view.dart';

class _FakeAdapter implements HttpClientAdapter {
  _FakeAdapter(this.data);
  final Map<String, dynamic> data;
  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<List<int>>? requestStreamFuture, Future<void>? cancelFuture) async {
    return ResponseBody.fromString(
      jsonEncode(<String, dynamic>{'success': true, 'data': data}),
      200,
      headers: <String, List<String>>{Headers.contentTypeHeader: <String>['application/json']},
    );
  }
  @override
  void close({bool force = false}) {}
}

Dio _dio(Map<String, dynamic> data) => Dio()
  ..httpClientAdapter = _FakeAdapter(data)
  ..options.baseUrl = 'https://api.test';

Widget _wrap(Widget child, Map<String, dynamic> data) {
  return ProviderScope(
    overrides: [
      movingRepositoryProvider.overrideWithValue(
        MovingRepository(MovingRemoteDataSource(_dio(data))),
      ),
    ],
    child: MaterialApp(home: child),
  );
}

void main() {
  testWidgets('shows unavailable when tracking is not active', (tester) async {
    await tester.pumpWidget(_wrap(
      const MovingJobTrackingView(jobId: 'j1', providerSide: false),
      <String, dynamic>{'trackingActive': false, 'location': null, 'stale': true, 'assignment': null},
    ));
    await tester.pumpAndSettle();
    expect(find.text('Live tracking is unavailable'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('shows waiting state when active but no location yet', (tester) async {
    await tester.pumpWidget(_wrap(
      const MovingJobTrackingView(jobId: 'j1', providerSide: false),
      <String, dynamic>{'trackingActive': true, 'location': null, 'stale': true, 'assignment': null},
    ));
    await tester.pumpAndSettle();
    expect(find.text('Waiting for the driver location'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('renders coordinates and stale flag when location is old', (tester) async {
    await tester.pumpWidget(_wrap(
      const MovingJobTrackingView(jobId: 'j1', providerSide: true),
      <String, dynamic>{
        'trackingActive': true,
        'stale': true,
        'assignment': {'driverName': 'Sam'},
        'location': {'latitude': -1.2921, 'longitude': 36.8219, 'recordedAt': '2026-01-01T00:00:00Z'},
      },
    ));
    await tester.pumpAndSettle();
    expect(find.textContaining('-1.29210, 36.82190'), findsOneWidget);
    expect(find.textContaining('stale'), findsWidgets);
    await tester.pumpWidget(const SizedBox.shrink());
  });
}