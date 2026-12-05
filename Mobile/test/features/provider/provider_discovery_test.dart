import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/features/provider/data/datasources/provider_remote_datasource.dart';
import 'package:get_keja_mobile/features/provider/presentation/pages/provider_discovery_page.dart';
import 'package:get_keja_mobile/features/provider/presentation/pages/provider_public_profile_page.dart';
import 'package:get_keja_mobile/features/provider/presentation/state/provider_state.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/state/marketplace_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class _FakeAdapter implements HttpClientAdapter {
  _FakeAdapter(
    this.payload, {
    this.hasMore = false,
    this.failuresRemaining = 0,
  });
  final List<Map<String, dynamic>> payload;
  final bool hasMore;
  int failuresRemaining;
  int calls = 0;
  String? lastPath;
  Map<String, dynamic>? lastQuery;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStreamFuture,
    Future<void>? cancelFuture,
  ) async {
    calls++;
    lastPath = options.path;
    lastQuery = options.queryParameters;
    if (failuresRemaining > 0) {
      failuresRemaining--;
      throw DioException(
        requestOptions: options,
        response: Response<dynamic>(
          requestOptions: options,
          statusCode: 500,
          data: <String, dynamic>{
            'message': 'Sensitive database connection details',
          },
        ),
      );
    }
    return ResponseBody.fromString(
      jsonEncode(<String, dynamic>{
        'success': true,
        'data': payload,
        'pagination': <String, dynamic>{'hasMore': hasMore},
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

Dio _dioWith(_FakeAdapter adapter) => Dio()
  ..httpClientAdapter = adapter
  ..options.baseUrl = 'https://api.test';

void main() {
  testWidgets('discovers providers for a county and renders results', (
    tester,
  ) async {
    final adapter = _FakeAdapter(<Map<String, dynamic>>[
      <String, dynamic>{
        'id': 'p1',
        'businessName': 'Swift Movers',
        'profileCategory': 'moving_service_provider',
        'county': 'Nairobi',
        'city': 'Nairobi',
        'distanceKm': 2.5,
      },
    ]);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          providerRemoteDataSourceProvider.overrideWithValue(
            ProviderRemoteDataSource(_dioWith(adapter)),
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const ProviderDiscoveryPage(),
        ),
      ),
    );

    expect(find.text('Service providers'), findsOneWidget);
    expect(find.text('Find providers'), findsOneWidget);

    await tester.enterText(find.byType(TextFormField).at(0), 'Nairobi');
    expect(
      tester
          .widget<TextFormField>(find.byType(TextFormField).at(0))
          .controller!
          .text,
      'Nairobi',
    );
    await tester.tap(find.widgetWithText(PrimaryButton, 'Find providers'));
    await tester.pumpAndSettle();

    expect(find.text('Providers'), findsOneWidget);
    expect(adapter.calls, 1);
    expect(adapter.lastPath?.endsWith('/api/v1/provider/discovery'), isTrue);
    expect(find.text('Swift Movers'), findsOneWidget);
    expect(find.textContaining('2.5 km away'), findsOneWidget);
    expect(find.textContaining('Availability to be confirmed'), findsOneWidget);
  });

  testWidgets('exact category and domain flow into provider discovery', (
    tester,
  ) async {
    final adapter = _FakeAdapter(<Map<String, dynamic>>[
      <String, dynamic>{
        'profileId': 'solar-1',
        'businessName': 'Sunrise Solar',
        'profileCategory': 'solar_service_provider',
        'offerings': <dynamic>[],
      },
    ]);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          providerRemoteDataSourceProvider.overrideWithValue(
            ProviderRemoteDataSource(_dioWith(adapter)),
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const ProviderDiscoveryPage(
            categoryId: 'solar_installation',
            domain: 'solar',
            categoryName: 'Solar installation',
          ),
        ),
      ),
    );

    await tester.enterText(find.byType(TextFormField).at(0), 'Nairobi');
    await tester.tap(find.widgetWithText(PrimaryButton, 'Find providers'));
    await tester.pumpAndSettle();

    expect(adapter.lastQuery?['categoryId'], 'solar_installation');
    expect(adapter.lastQuery?['domain'], 'solar');
    expect(adapter.lastQuery?['county'], 'Nairobi');
    expect(adapter.lastQuery?.containsKey('category'), isFalse);
    expect(find.text('Sunrise Solar'), findsOneWidget);
  });

  testWidgets('provider request action preserves exact category and domain', (
    tester,
  ) async {
    final adapter = _FakeAdapter(<Map<String, dynamic>>[
      <String, dynamic>{
        'profileId': 'solar-1',
        'businessName': 'Sunrise Solar',
        'profileCategory': 'solar_service_provider',
      },
    ]);
    final router = GoRouter(
      initialLocation: '/providers',
      routes: [
        GoRoute(
          path: '/providers',
          builder: (context, state) => const ProviderDiscoveryPage(
            categoryId: 'clean_home',
            domain: 'cleaning',
            categoryName: 'Home cleaning',
          ),
        ),
        GoRoute(
          path: '/marketplace/request/new',
          builder: (context, state) {
            final extra = state.extra! as Map<String, dynamic>;
            return Scaffold(
              body: Text(
                '${extra['categoryId']}|${extra['domain']}|${extra['categoryName']}|${extra['targetProviderProfileId']}',
              ),
            );
          },
        ),
      ],
    );
    addTearDown(router.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          marketplaceUserRolesProvider.overrideWithValue(const <String>[
            'house_seeker',
          ]),
          providerRemoteDataSourceProvider.overrideWithValue(
            ProviderRemoteDataSource(_dioWith(adapter)),
          ),
        ],
        child: MaterialApp.router(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          routerConfig: router,
        ),
      ),
    );

    await tester.enterText(find.byType(TextFormField).at(0), 'Nairobi');
    await tester.tap(find.widgetWithText(PrimaryButton, 'Find providers'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Request service'));
    await tester.tap(find.text('Request service'));
    await tester.pumpAndSettle();
    expect(
      find.text('clean_home|cleaning|Home cleaning|solar-1'),
      findsOneWidget,
    );
  });

  testWidgets(
    'hides unsupported requests and distinguishes organization verification',
    (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            marketplaceUserRolesProvider.overrideWithValue(const <String>[
              'house_seeker',
            ]),
          ],
          child: const MaterialApp(
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: ProviderPublicProfilePage(
              provider: <String, dynamic>{
                'profileId': 'provider-1',
                'organizationId': 'organization-1',
                'businessName': 'Solar Organization',
                'providerProfileVerified': true,
                'organizationVerified': false,
                'isVerified': true,
              },
              categoryName: 'Solar installation',
              categoryId: 'solar_installation',
              domain: 'solar',
            ),
          ),
        ),
      );

      expect(find.text('Request service'), findsNothing);
      expect(find.byIcon(Icons.lock_outline_rounded), findsOneWidget);
      expect(find.byIcon(Icons.verified_rounded), findsNothing);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            marketplaceUserRolesProvider.overrideWithValue(const <String>[
              'house_seeker',
            ]),
          ],
          child: const MaterialApp(
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: ProviderPublicProfilePage(
              provider: <String, dynamic>{
                'profileId': 'provider-1',
                'organizationId': 'organization-1',
                'businessName': 'Solar Organization',
                'providerProfileVerified': true,
                'organizationVerified': true,
                'isVerified': false,
              },
              categoryName: 'Solar installation',
              categoryId: 'solar_installation',
              domain: 'solar',
            ),
          ),
        ),
      );
      expect(find.byIcon(Icons.verified_rounded), findsOneWidget);
    },
  );

  testWidgets(
    'public profile renders published cover photo and video portfolio',
    (tester) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            marketplaceUserRolesProvider.overrideWithValue(const <String>[
              'house_seeker',
            ]),
          ],
          child: const MaterialApp(
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: ProviderPublicProfilePage(
              provider: <String, dynamic>{
                'profileId': 'provider-1',
                'businessName': 'Visual Provider',
                'providerProfileVerified': true,
                'coverImageUrl': 'https://example.test/cover.jpg',
                'profilePhotoUrl': 'https://example.test/profile.jpg',
                'portfolioPhotos': <Map<String, dynamic>>[
                  <String, dynamic>{
                    'url': 'https://example.test/work.jpg',
                    'caption': 'Completed kitchen project',
                  },
                ],
                'portfolioVideos': <Map<String, dynamic>>[
                  <String, dynamic>{
                    'url': 'https://example.test/work.mp4',
                    'thumbnailUrl': 'https://example.test/work.jpg',
                    'caption': 'Installation walkthrough',
                  },
                ],
              },
              categoryName: 'Solar installation',
              categoryId: 'solar_installation',
              domain: 'solar',
            ),
          ),
        ),
      );

      await tester.pump();
      expect(find.text('Portfolio'), findsOneWidget);
      expect(find.text('Completed kitchen project'), findsOneWidget);
    },
  );

  testWidgets('provider discovery loads the next API page', (tester) async {
    final adapter = _FakeAdapter(
      List<Map<String, dynamic>>.generate(
        20,
        (index) => <String, dynamic>{
          'profileId': 'provider-$index',
          'businessName': 'Provider $index',
          'profileCategory': 'cleaning_service_provider',
        },
      ),
      hasMore: true,
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          providerRemoteDataSourceProvider.overrideWithValue(
            ProviderRemoteDataSource(_dioWith(adapter)),
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const ProviderDiscoveryPage(
            categoryId: 'clean_home',
            domain: 'cleaning',
            categoryName: 'Home cleaning',
          ),
        ),
      ),
    );

    await tester.enterText(find.byType(TextFormField).at(0), 'Nairobi');
    await tester.tap(find.widgetWithText(PrimaryButton, 'Find providers'));
    await tester.pumpAndSettle();
    expect(adapter.calls, 1);
    expect(find.text('Load more providers'), findsOneWidget);

    await tester.ensureVisible(find.text('Load more providers'));
    await tester.tap(find.text('Load more providers'));
    await tester.pumpAndSettle();
    expect(adapter.calls, 2);
    expect(adapter.lastQuery?['offset'], 20);
  });

  testWidgets('provider discovery errors show generic retry without details', (
    tester,
  ) async {
    final adapter = _FakeAdapter(<Map<String, dynamic>>[
      <String, dynamic>{
        'profileId': 'provider-1',
        'businessName': 'Local Cleaner',
        'profileCategory': 'cleaning_service_provider',
      },
    ], failuresRemaining: 1);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          providerRemoteDataSourceProvider.overrideWithValue(
            ProviderRemoteDataSource(_dioWith(adapter)),
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const ProviderDiscoveryPage(
            categoryId: 'clean_home',
            domain: 'cleaning',
            categoryName: 'Home cleaning',
          ),
        ),
      ),
    );

    await tester.enterText(find.byType(TextFormField).at(0), 'Nairobi');
    await tester.tap(find.widgetWithText(PrimaryButton, 'Find providers'));
    await tester.pumpAndSettle();
    expect(adapter.calls, 1);
    expect(
      find.text('We could not load providers. Please try again.'),
      findsOneWidget,
    );
    expect(find.textContaining('Sensitive database'), findsNothing);

    await tester.ensureVisible(find.text('Retry'));
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(adapter.calls, 2);
    expect(find.text('Local Cleaner'), findsOneWidget);
  });

  testWidgets('empty provider results keep the exact-category request action', (
    tester,
  ) async {
    final adapter = _FakeAdapter(<Map<String, dynamic>>[]);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          providerRemoteDataSourceProvider.overrideWithValue(
            ProviderRemoteDataSource(_dioWith(adapter)),
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const ProviderDiscoveryPage(
            categoryId: 'solar_installation',
            domain: 'solar',
            categoryName: 'Solar installation',
          ),
        ),
      ),
    );

    await tester.enterText(find.byType(TextFormField).at(0), 'Nairobi');
    await tester.tap(find.widgetWithText(PrimaryButton, 'Find providers'));
    await tester.pumpAndSettle();
    expect(
      find.text(
        'No providers matched these filters. Try another location or search.',
      ),
      findsOneWidget,
    );
    expect(find.text('Request service'), findsOneWidget);
  });

  testWidgets(
    'Solar provider detail shows published capabilities and pricing',
    (tester) async {
      tester.view.physicalSize = const Size(1000, 1200);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final adapter = _FakeAdapter(<Map<String, dynamic>>[
        <String, dynamic>{
          'profileId': 'solar-1',
          'businessName': 'Sunrise Solar',
          'profileCategory': 'solar_service_provider',
          'county': 'Nairobi',
          'city': 'Nairobi',
          'offerings': <dynamic>[
            <String, dynamic>{
              'title': 'Residential Solar',
              'description': 'Supply and installation',
              'categoryName': 'Solar Installation & Maintenance',
              'categoryId': 'solar_installation',
              'capabilities': <dynamic>[
                <String, dynamic>{
                  'id': 'solar_new_install',
                  'name': 'New installation',
                  'detail': 'Residential and commercial systems',
                },
                <String, dynamic>{
                  'id': 'solar_battery',
                  'name': 'Battery service',
                  'detail': 'Battery backup systems',
                },
              ],
              'pricing': <String, dynamic>{
                'pricingModel': 'starting',
                'currency': 'KES',
                'baseAmount': '120000.00',
                'isIndicative': true,
              },
            },
          ],
        },
      ]);

      final router = GoRouter(
        initialLocation: '/providers',
        routes: [
          GoRoute(
            path: '/providers',
            builder: (context, state) => const ProviderDiscoveryPage(
              initialCategory: 'solar_service_provider',
            ),
          ),
          GoRoute(
            path: '/services/providers/profile',
            builder: (context, state) {
              final extra = state.extra! as Map<String, dynamic>;
              return ProviderPublicProfilePage(
                provider: extra['provider'] as Map<String, dynamic>,
                categoryName: extra['categoryName'] as String,
                categoryId: extra['categoryId'] as String?,
                domain: extra['domain'] as String?,
              );
            },
          ),
        ],
      );
      addTearDown(router.dispose);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            providerRemoteDataSourceProvider.overrideWithValue(
              ProviderRemoteDataSource(_dioWith(adapter)),
            ),
          ],
          child: MaterialApp.router(
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            routerConfig: router,
          ),
        ),
      );

      await tester.enterText(find.byType(TextFormField).at(0), 'Nairobi');
      await tester.tap(find.widgetWithText(PrimaryButton, 'Find providers'));
      await tester.pumpAndSettle();

      expect(find.text('Sunrise Solar'), findsOneWidget);
      await tester.ensureVisible(find.text('Sunrise Solar'));
      await tester.tap(find.text('Sunrise Solar'));
      await tester.pumpAndSettle();

      expect(find.text('Published services'), findsOneWidget);
      expect(find.textContaining('New installation'), findsOneWidget);
      expect(find.textContaining('Battery service'), findsOneWidget);
      expect(find.textContaining('starting'), findsOneWidget);
    },
  );

  testWidgets('requires a county or city before searching', (tester) async {
    final adapter = _FakeAdapter(<Map<String, dynamic>>[]);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          providerRemoteDataSourceProvider.overrideWithValue(
            ProviderRemoteDataSource(_dioWith(adapter)),
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const ProviderDiscoveryPage(),
        ),
      ),
    );

    await tester.tap(find.widgetWithText(PrimaryButton, 'Find providers'));
    await tester.pump();
    expect(adapter.calls, 0);
    expect(
      find.text('Enter a county or city to find providers.'),
      findsOneWidget,
    );
  });
}
