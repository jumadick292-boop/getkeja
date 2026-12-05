import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/app/router/app_router.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/storage/secure_storage.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/auth_state.dart';
import 'package:get_keja_mobile/features/moving/data/datasources/moving_remote_datasource.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:go_router/go_router.dart';

class _MemoryStorage implements SecureStorageService {
  @override
  Future<void> delete(String key) async {}
  @override
  Future<void> deleteAll() async {}
  @override
  Future<bool> containsKey(String key) async => false;
  @override
  Future<String?> read(String key) async => null;
  @override
  Future<Map<String, String>> readAll() async => <String, String>{};
  @override
  Future<void> write(String key, String value) async {}
  @override
  Future<void> writeAll(Map<String, String> entries) async {}
}

class _AuthenticatedNotifier extends AuthNotifier {
  _AuthenticatedNotifier()
    : super(
        ApiClient(
          dio: Dio(BaseOptions(baseUrl: 'https://api.test')),
          tokenStorage: AuthTokenStorage(_MemoryStorage()),
        ),
        AuthTokenStorage(_MemoryStorage()),
      ) {
    state = const AuthState.authenticated(
      user: AuthUser(
        id: 'provider-1',
        firstName: 'Test',
        lastName: 'Provider',
        roles: <String>['service_provider'],
      ),
      accessToken: 'test-access-token',
      refreshToken: 'test-refresh-token',
    );
  }

  @override
  Future<void> restoreSession() async {}
}

class _MarketplaceAdapter implements HttpClientAdapter {
  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStreamFuture,
    Future<void>? cancelFuture,
  ) async {
    return ResponseBody.fromString(
      jsonEncode(<String, dynamic>{
        'success': true,
        'data': <dynamic>[],
        'pagination': <String, dynamic>{'total': 0},
      }),
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>['application/json'],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  test('marketplace paths and route names are distinct', () {
    final container = ProviderContainer(
      overrides: [
        authNotifierProvider.overrideWith((ref) => _AuthenticatedNotifier()),
      ],
    );
    addTearDown(container.dispose);
    final router = container.read(routerProvider);
    addTearDown(router.dispose);

    final routes = router.configuration.routes.whereType<GoRoute>();
    final inboxRoute = routes.singleWhere(
      (route) => route.name == 'provider-marketplace-inbox',
    );
    final movingRoute = routes.singleWhere(
      (route) => route.name == 'provider-moving-marketplace',
    );

    expect(inboxRoute.path, '/provider/marketplace');
    expect(movingRoute.path, '/provider/moving/marketplace');
    expect(inboxRoute.path, isNot(movingRoute.path));
    expect(
      router.namedLocation(
        'provider-moving-marketplace',
        queryParameters: <String, String>{'profileId': 'profile-1'},
      ),
      '/provider/moving/marketplace?profileId=profile-1',
    );
  });

  testWidgets(
    'unified inbox and Moving marketplace resolve separately and back returns to inbox',
    (tester) async {
      tester.view.physicalSize = const Size(800, 1600);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final adapter = _MarketplaceAdapter();
      final dio = Dio()..httpClientAdapter = adapter;
      final tokenStorage = AuthTokenStorage(_MemoryStorage());
      final container = ProviderContainer(
        overrides: [
          authNotifierProvider.overrideWith((ref) => _AuthenticatedNotifier()),
          apiClientProvider.overrideWithValue(
            ApiClient(dio: dio, tokenStorage: tokenStorage),
          ),
          movingRemoteDataSourceProvider.overrideWithValue(
            MovingRemoteDataSource(dio),
          ),
        ],
      );
      final router = container.read(routerProvider);
      addTearDown(container.dispose);
      addTearDown(router.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp.router(
            routerConfig: router,
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
          ),
        ),
      );
      await tester.pumpAndSettle();
      router.go('/provider/marketplace');
      await tester.pumpAndSettle();
      expect(find.text('Service requests'), findsOneWidget);

      router.pushNamed(
        'provider-moving-marketplace',
        queryParameters: <String, String>{'profileId': 'profile-1'},
      );
      await tester.pumpAndSettle();
      expect(find.text('Pricing rules'), findsOneWidget);
      expect(find.text('Coverage routes'), findsOneWidget);

      router.pop();
      await tester.pumpAndSettle();
      expect(find.text('Service requests'), findsOneWidget);
    },
  );
}
