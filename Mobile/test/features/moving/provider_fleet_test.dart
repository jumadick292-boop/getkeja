import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/moving/data/datasources/moving_remote_datasource.dart';
import 'package:get_keja_mobile/features/moving/data/repositories/moving_repository_impl.dart';
import 'package:get_keja_mobile/features/moving/presentation/pages/provider_fleet_page.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';

class _FleetAdapter implements HttpClientAdapter {
  _FleetAdapter({this.drivers});
  final List<Map<String, dynamic>>? drivers;

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<List<int>>? requestStreamFuture, Future<void>? cancelFuture) async {
    final isVehicles = options.path.contains('/vehicles');
    final data = isVehicles
        ? <Map<String, dynamic>>[
            {'id': 'v1', 'registrationNumber': 'KDA 123A', 'vehicleType': '7-ton lorry', 'status': 'available', 'isActive': true},
          ]
        : (drivers ?? <Map<String, dynamic>>[
            {'id': 'd1', 'fullName': 'John Driver', 'status': 'available', 'verificationStatus': 'approved'},
          ]);
    return ResponseBody.fromString(
      jsonEncode(<String, dynamic>{'success': true, 'data': data}),
      200,
      headers: <String, List<String>>{Headers.contentTypeHeader: <String>['application/json']},
    );
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  testWidgets('fleet page lists vehicles and drivers', (tester) async {
    final dio = Dio()
      ..httpClientAdapter = _FleetAdapter()
      ..options.baseUrl = 'https://api.test';
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          movingRepositoryProvider.overrideWithValue(MovingRepository(MovingRemoteDataSource(dio))),
        ],
        child: const MaterialApp(home: ProviderFleetPage(profileId: 'p1')),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('KDA 123A'), findsOneWidget);
    expect(find.text('John Driver'), findsOneWidget);
  });

  testWidgets('fleet page exposes driver lifecycle controls', (tester) async {
    final dio = Dio()
      ..httpClientAdapter = _FleetAdapter(drivers: <Map<String, dynamic>>[
        <String, dynamic>{'id': 'd1', 'fullName': 'Active Driver', 'driverCode': 'DRV-1', 'accountStatus': 'active', 'verificationStatus': 'approved', 'email': 'a@example.com'},
      ])
      ..options.baseUrl = 'https://api.test';
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          movingRepositoryProvider.overrideWithValue(MovingRepository(MovingRemoteDataSource(dio))),
        ],
        child: const MaterialApp(home: ProviderFleetPage(profileId: 'p1')),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Active Driver'), findsOneWidget);
    expect(find.textContaining('Account: active'), findsOneWidget);
    // Open the per-driver action menu.
    await tester.tap(find.byIcon(Icons.more_vert));
    await tester.pumpAndSettle();
    expect(find.text('Suspend driver'), findsOneWidget);
    expect(find.text('Set verification'), findsOneWidget);
  });
}