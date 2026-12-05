import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/storage/secure_storage.dart';
import 'package:get_keja_mobile/features/marketplace/data/datasources/marketplace_remote_datasource.dart';
import 'package:get_keja_mobile/features/marketplace/data/marketplace_request_idempotency_store.dart';
import 'package:get_keja_mobile/features/marketplace/data/repositories/marketplace_repository_impl.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/pages/marketplace_request_form_page.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/pages/marketplace_request_detail_page.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/pages/provider_marketplace_detail_page.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/state/marketplace_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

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
  Future<Map<String, String>> readAll() async => {};
  @override
  Future<void> write(String key, String value) async {}
  @override
  Future<void> writeAll(Map<String, String> entries) async {}
}

class _FlowMarketplaceRepository extends MarketplaceRepository {
  _FlowMarketplaceRepository() : super(MarketplaceRemoteDataSource(Dio()));

  Map<String, dynamic>? createdRequest;
  Map<String, dynamic> requestDetail = {
    'id': 'request-1',
    'domain': 'cleaning',
    'status': 'accepted',
    'description': 'Deep cleaning request',
    'quotations': <dynamic>[],
    'operationsJob': {
      'id': 'cleaning-job-1',
      'workflow': 'cleaning',
      'status': 'confirmed',
    },
  };
  Map<String, dynamic> providerDetail = {
    'id': 'request-1',
    'domain': 'cleaning',
    'status': 'accepted',
    'description': 'Deep cleaning request',
    'assignedProviderId': 'profile-1',
    'acceptedQuotationId': 'quotation-1',
    'details': <String, dynamic>{'cleaningType': 'deep'},
  };

  @override
  Future<Map<String, dynamic>> createRequest(Map<String, dynamic> body) async {
    createdRequest = body;
    return {'id': 'request-1'};
  }

  @override
  Future<Map<String, dynamic>> getRequest(String requestId) async =>
      requestDetail;

  @override
  Future<Map<String, dynamic>> providerRequest(String requestId) async =>
      providerDetail;

  @override
  Future<Map<String, dynamic>> createOperationsJob(String requestId) async {
    return {
      'id': 'cleaning-job-1',
      'workflow': 'cleaning',
      'status': 'confirmed',
    };
  }
}

ApiClient _locationApiClient() {
  final dio = Dio();
  dio.interceptors.add(
    InterceptorsWrapper(
      onRequest: (options, handler) => handler.resolve(
        Response(
          requestOptions: options,
          statusCode: 200,
          data: {
            'success': true,
            'data': [
              {
                'id': 'location-1',
                'location_type': 'personal_residential',
                'formatted_address': '10 Test Road',
                'county': 'Nairobi',
                'city': 'Nairobi',
                'latitude': -1.2,
                'longitude': 36.8,
              },
            ],
          },
        ),
      ),
    ),
  );
  return ApiClient(dio: dio, tokenStorage: AuthTokenStorage(_MemoryStorage()));
}

Widget _formApp(_FlowMarketplaceRepository repository) {
  final router = GoRouter(
    initialLocation: '/cleaning/request',
    routes: [
      GoRoute(
        path: '/cleaning/request',
        builder: (_, __) => const MarketplaceRequestFormPage(
          categoryId: 'clean_home',
          categoryName: 'Home cleaning',
          domain: 'cleaning',
        ),
      ),
      GoRoute(
        path: '/marketplace/requests/:requestId',
        builder: (_, state) => Scaffold(
          body: Text('Request ${state.pathParameters['requestId']}'),
        ),
      ),
    ],
  );
  return ProviderScope(
    overrides: [
      apiClientProvider.overrideWithValue(_locationApiClient()),
      marketplaceRepositoryProvider.overrideWithValue(repository),
      marketplaceUserRolesProvider.overrideWithValue(const ['house_seeker']),
      marketplaceUserIdProvider.overrideWithValue('test-house-seeker'),
      marketplaceRequestIdempotencyStoreProvider.overrideWithValue(
        MarketplaceRequestIdempotencyStore(_MemoryStorage()),
      ),
    ],
    child: MaterialApp.router(
      routerConfig: router,
      locale: const Locale('en'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
    ),
  );
}

Widget _detailApp(
  _FlowMarketplaceRepository repository, {
  required String path,
  required Widget page,
}) {
  final router = GoRouter(
    initialLocation: path,
    routes: [
      GoRoute(path: path, builder: (_, __) => page),
      GoRoute(
        path: '/cleaning-operations/jobs/:jobId',
        builder: (_, state) => Scaffold(
          body: Text('Customer Cleaning job ${state.pathParameters['jobId']}'),
        ),
      ),
      GoRoute(
        path: '/cleaning-operations/provider/jobs/:jobId',
        builder: (_, state) => Scaffold(
          body: Text('Provider Cleaning job ${state.pathParameters['jobId']}'),
        ),
      ),
    ],
  );
  return ProviderScope(
    overrides: [marketplaceRepositoryProvider.overrideWithValue(repository)],
    child: MaterialApp.router(routerConfig: router),
  );
}

Future<void> _enterField(
  WidgetTester tester,
  String label,
  String value,
) async {
  final field = label == 'Describe the job'
      ? find.byKey(const ValueKey<String>('request-description'))
      : find.byKey(ValueKey<String>('request-field-$label'));
  await tester.scrollUntilVisible(
    field,
    250,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.enterText(field, value);
}

void main() {
  testWidgets(
    'Cleaning request uses a saved location and submits supported details',
    (tester) async {
      final repository = _FlowMarketplaceRepository();
      await tester.pumpWidget(_formApp(repository));
      await tester.pumpAndSettle();

      expect(find.text('10 Test Road'), findsOneWidget);
      await _enterField(tester, 'Describe the job', 'Deep cleaning of my home');
      await _enterField(tester, 'Approximate size', '120 square metres');
      await _enterField(tester, 'Rooms (optional)', '3');
      await tester.scrollUntilVisible(
        find.text('Post request'),
        250,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(find.text('Post request'));
      await tester.pumpAndSettle();

      expect(repository.createdRequest?['savedLocationId'], 'location-1');
      expect(repository.createdRequest?['serviceAddress'], '10 Test Road');
      expect(repository.createdRequest?['serviceCounty'], 'Nairobi');
      final details =
          repository.createdRequest?['details'] as Map<String, dynamic>;
      expect(details['approximateSize'], '120 square metres');
      expect(details['rooms'], 3);
      expect(find.text('Request request-1'), findsOneWidget);
    },
  );

  testWidgets('accepted customer request links to its operations job', (
    tester,
  ) async {
    final repository = _FlowMarketplaceRepository();
    await tester.pumpWidget(
      _detailApp(
        repository,
        path: '/marketplace/requests/request-1',
        page: const MarketplaceRequestDetailPage(requestId: 'request-1'),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Service status: confirmed'));
    await tester.pumpAndSettle();
    expect(find.text('Customer Cleaning job cleaning-job-1'), findsOneWidget);
  });

  testWidgets('assigned provider opens the category operations job', (
    tester,
  ) async {
    final repository = _FlowMarketplaceRepository();
    await tester.pumpWidget(
      _detailApp(
        repository,
        path: '/provider/marketplace/requests/request-1',
        page: const ProviderMarketplaceDetailPage(requestId: 'request-1'),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('deep'), findsOneWidget);
    await tester.tap(find.text('Create service job'));
    await tester.pumpAndSettle();

    expect(find.text('Provider Cleaning job cleaning-job-1'), findsOneWidget);
  });
}
