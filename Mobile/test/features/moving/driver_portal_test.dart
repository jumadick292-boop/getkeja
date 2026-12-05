import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/moving/data/datasources/moving_remote_datasource.dart';
import 'package:get_keja_mobile/features/moving/presentation/pages/driver_dashboard_page.dart';
import 'package:get_keja_mobile/features/moving/presentation/pages/driver_job_detail_page.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class _DriverAdapter implements HttpClientAdapter {
  _DriverAdapter({required this.self, required this.jobs, this.detail});

  final Map<String, dynamic> self;
  final List<Map<String, dynamic>> jobs;
  final Map<String, dynamic>? detail;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStreamFuture,
    Future<void>? cancelFuture,
  ) async {
    Object data;
    if (options.path.endsWith('/driver/me')) {
      data = self;
    } else if (options.path.endsWith('/driver/jobs')) {
      data = jobs;
    } else if (options.path.contains('/driver/jobs/')) {
      data =
          detail ??
          <String, dynamic>{'id': 'j1', 'status': 'heading_to_pickup'};
    } else {
      data = <String, dynamic>{};
    }
    return ResponseBody.fromString(
      jsonEncode(<String, dynamic>{'success': true, 'data': data}),
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>['application/json'],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

Dio _dio(_DriverAdapter adapter) => Dio()
  ..httpClientAdapter = adapter
  ..options.baseUrl = 'https://api.test';

void main() {
  testWidgets(
    'driver dashboard shows profile, password gate and assigned jobs',
    (tester) async {
      final dio = _dio(
        _DriverAdapter(
          self: <String, dynamic>{
            'driver': <String, dynamic>{
              'id': 'd1',
              'fullName': 'Jane Driver',
              'driverCode': 'DRV-ABC123',
              'accountStatus': 'pending_activation',
              'mustChangePassword': true,
            },
            'companyName': 'Acme Movers',
            'tempPasswordExpired': false,
          },
          jobs: <Map<String, dynamic>>[
            <String, dynamic>{
              'id': 'j1',
              'status': 'heading_to_pickup',
              'origin': <String, dynamic>{'address': 'A'},
              'destination': <String, dynamic>{'address': 'B'},
            },
          ],
        ),
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            movingRemoteDataSourceProvider.overrideWithValue(
              MovingRemoteDataSource(dio),
            ),
          ],
          child: MaterialApp(
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: const DriverDashboardPage(),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Jane Driver'), findsOneWidget);
      expect(find.text('Driver ID: DRV-ABC123'), findsOneWidget);
      expect(find.text('Company: Acme Movers'), findsOneWidget);
      expect(find.text('Change your password'), findsOneWidget);
      expect(find.text('Heading to pickup'), findsOneWidget);
    },
  );

  testWidgets('driver job detail renders status and transitions', (
    tester,
  ) async {
    final dio = _dio(
      _DriverAdapter(
        self: <String, dynamic>{
          'driver': <String, dynamic>{
            'id': 'd1',
            'fullName': 'J',
            'driverCode': 'DRV-1',
            'accountStatus': 'active',
            'mustChangePassword': false,
          },
          'companyName': 'C',
          'tempPasswordExpired': false,
        },
        jobs: <Map<String, dynamic>>[],
        detail: <String, dynamic>{'id': 'j1', 'status': 'in_progress'},
      ),
    );
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          movingRemoteDataSourceProvider.overrideWithValue(
            MovingRemoteDataSource(dio),
          ),
        ],
        child: const MaterialApp(home: DriverJobDetailPage(jobId: 'j1')),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Status: in progress'), findsOneWidget);
    expect(
      find.widgetWithText(FilledButton, 'en route to destination'),
      findsOneWidget,
    );
    expect(find.text('Share live location'), findsOneWidget);
  });
}
