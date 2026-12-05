import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/moving/data/datasources/moving_remote_datasource.dart';
import 'package:get_keja_mobile/features/moving/presentation/pages/moving_marketplace_search_page.dart';
import 'package:get_keja_mobile/features/moving/presentation/pages/provider_marketplace_page.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter({
    required this.search,
    required this.rules,
    this.routes = const <Map<String, dynamic>>[],
  });
  final List<Map<String, dynamic>> search;
  final List<Map<String, dynamic>> rules;
  final List<Map<String, dynamic>> routes;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStreamFuture,
    Future<void>? cancelFuture,
  ) async {
    Object data;
    if (options.path.endsWith('/marketplace/search')) {
      data = search;
    } else if (options.path.endsWith('/company/pricing-rules')) {
      data = options.method == 'GET' ? rules : <String, dynamic>{'id': 'r1'};
    } else if (options.path.endsWith('/company/coverage-routes')) {
      data = routes;
    } else if (options.path.endsWith('/company/profile/publish')) {
      data = <String, dynamic>{'publication_status': 'published'};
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

Dio _dio(_Adapter a) => Dio()
  ..httpClientAdapter = a
  ..options.baseUrl = 'https://api.test';

void main() {
  testWidgets('customer search lists published moving companies', (
    tester,
  ) async {
    final dio = _dio(
      _Adapter(
        search: <Map<String, dynamic>>[
          <String, dynamic>{
            'profile_id': 'p1',
            'display_name': 'Acme Movers',
            'rating_avg': '4.50',
            'is_verified': true,
            'description': 'We move homes',
          },
        ],
        rules: <Map<String, dynamic>>[],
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
          home: const MovingMarketplaceSearchPage(),
        ),
      ),
    );
    await tester.enterText(find.byType(TextField).first, 'Nairobi');
    await tester.tap(find.widgetWithText(FilledButton, 'Search'));
    await tester.pumpAndSettle();
    expect(find.text('Acme Movers'), findsOneWidget);
    expect(find.textContaining('Verified'), findsOneWidget);
  });

  testWidgets('provider marketplace lists pricing rules and coverage routes', (
    tester,
  ) async {
    final dio = _dio(
      _Adapter(
        search: <Map<String, dynamic>>[],
        rules: <Map<String, dynamic>>[
          <String, dynamic>{
            'id': 'r1',
            'rule_type': 'fixed',
            'base_amount': '15000',
            'currency': 'KES',
            'is_active': true,
          },
        ],
        routes: <Map<String, dynamic>>[
          <String, dynamic>{
            'id': 'rt1',
            'origin_county': 'Nairobi',
            'destination_county': 'Mombasa',
            'route_kind': 'inter_county',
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
        child: const MaterialApp(
          home: ProviderMarketplacePage(profileId: 'p1'),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Pricing rules'), findsOneWidget);
    expect(find.text('fixed'), findsOneWidget);
    expect(find.text('Nairobi → Mombasa'), findsOneWidget);
  });
}
