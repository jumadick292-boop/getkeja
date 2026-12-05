import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/marketplace_category_families.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/marketplace_request_access.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/marketplace/data/datasources/marketplace_remote_datasource.dart';
import 'package:get_keja_mobile/features/marketplace/data/repositories/marketplace_repository_impl.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/state/marketplace_state.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/pages/marketplace_browse_page.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/pages/marketplace_family_page.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/pages/marketplace_request_detail_page.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/pages/marketplace_request_form_page.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/pages/marketplace_requests_page.dart';

class _FakeMarketplaceRepository extends MarketplaceRepository {
  _FakeMarketplaceRepository({
    this.detailStatus = 'quoted',
    this.customerConfirmationStatus = 'confirmed',
    List<Map<String, dynamic>>? categoryItems,
    int categoryFailures = 0,
  }) : categories = categoryItems ?? _basicCategories,
       _categoryFailures = categoryFailures,
       super(MarketplaceRemoteDataSource(Dio()));

  final String detailStatus;
  final String customerConfirmationStatus;
  final List<Map<String, dynamic>> categories;
  int _categoryFailures;

  final List<Map<String, dynamic>> requests = <Map<String, dynamic>>[
    <String, dynamic>{
      'id': 'req-1',
      'title': 'Deep clean',
      'categoryName': 'Home cleaning',
      'status': 'quoted',
    },
  ];

  @override
  Future<List<Map<String, dynamic>>> getCategories({String? domain}) async {
    if (_categoryFailures > 0) {
      _categoryFailures--;
      throw StateError('test category fetch failure');
    }
    return categories;
  }

  @override
  Future<Map<String, dynamic>> listRequests({
    String? status,
    int limit = 20,
    int offset = 0,
  }) async => <String, dynamic>{'rows': requests, 'total': requests.length};

  @override
  Future<Map<String, dynamic>> getRequest(String requestId) async =>
      <String, dynamic>{
        'id': requestId,
        'status': detailStatus,
        'description': 'desc',
        'quotations': <dynamic>[],
        if (detailStatus == 'completed')
          'operationsJob': <String, dynamic>{
            'id': 'job-1',
            'workflow': 'cleaning',
            'status': 'completed',
            'customerConfirmationStatus': customerConfirmationStatus,
          },
      };
}

const List<Map<String, dynamic>> _basicCategories = [
  {
    'id': 'clean_home',
    'domain': 'cleaning',
    'name': 'Home cleaning',
    'description': 'Routine cleaning',
    'isActive': true,
  },
  {
    'id': 'plumbing_general',
    'domain': 'plumbing',
    'name': 'Plumbing',
    'description': 'Pipe repairs',
    'isActive': true,
  },
  {
    'id': 'landscaping_general',
    'domain': 'landscaping',
    'name': 'Landscaping',
    'description': 'Landscape work',
    'isActive': true,
  },
  {
    'id': 'gardening',
    'domain': 'landscaping',
    'name': 'Gardening',
    'description': 'Garden maintenance',
    'isActive': true,
  },
];

const Set<String> _seededCategoryIds = {
  'moving_household',
  'moving_apartment',
  'moving_office',
  'moving_commercial',
  'moving_local',
  'moving_long_distance',
  'moving_furniture',
  'moving_appliance',
  'moving_packing',
  'moving_loading',
  'clean_home',
  'clean_deep',
  'clean_office',
  'garbage_residential',
  'garbage_commercial',
  'garbage_estate',
  'garbage_scheduled',
  'garbage_one_time',
  'garbage_bulk',
  'garbage_recycling',
  'garbage_household',
  'garbage_bulky',
  'garbage_organic',
  'laundry_washing',
  'laundry_drying',
  'laundry_ironing',
  'laundry_dry_cleaning',
  'laundry_folding',
  'laundry_bedding',
  'laundry_household',
  'laundry_commercial',
  'laundry_pickup_delivery',
  'laundry_wash_fold',
  'laundry_dry_clean',
  'laundry_iron_only',
  'laundry_textile',
  'wifi_installation',
  'internet_installation',
  'solar_installation',
  'plumbing_general',
  'plumbing_emergency',
  'electrical_general',
  'electrical_wiring',
  'hvac_service',
  'carpentry',
  'appliance_repair',
  'handyman',
  'painting',
  'painting_decoration',
  'roofing',
  'flooring',
  'tiling',
  'tv_installation',
  'cctv_installation',
  'pest_control_general',
  'landscaping_general',
  'gardening',
};

List<Map<String, dynamic>> _fullCategoryFixture() => [
  for (final family in MarketplaceCategoryFamilies.all)
    for (final id in family.categoryIds)
      {
        'id': id,
        'domain': _domainForCategory(id),
        'name': _nameForCategory(id),
        'description': 'Description for ${id.replaceAll('_', ' ')}',
        'isActive': true,
      },
];

String _domainForCategory(String id) {
  if (id.startsWith('moving_')) return 'moving';
  if (id.startsWith('clean_')) return 'cleaning';
  if (id.startsWith('garbage_')) return 'garbage';
  if (id.startsWith('laundry_')) return 'laundry';
  if (id.startsWith('wifi_') || id.startsWith('internet_')) return 'networking';
  if (id.startsWith('solar_')) return 'solar';
  if (id.startsWith('plumbing_')) return 'plumbing';
  if (id.startsWith('electrical_')) return 'electrical';
  if (id == 'hvac_service') return 'hvac';
  if (id == 'carpentry') return 'carpentry';
  if (id == 'appliance_repair') return 'appliances';
  if (id == 'handyman') return 'general';
  if (id == 'painting' || id == 'painting_decoration') return 'painting';
  if (id == 'roofing') return 'roofing';
  if (id == 'flooring') return 'flooring';
  if (id == 'tiling') return 'tiling';
  if (id == 'tv_installation' || id == 'cctv_installation') {
    return 'technical_installation';
  }
  if (id == 'pest_control_general') return 'pest_control';
  if (id == 'landscaping_general' || id == 'gardening') return 'landscaping';
  throw StateError('No test domain configured for $id');
}

String _nameForCategory(String id) => switch (id) {
  'clean_home' => 'Home cleaning',
  'clean_deep' => 'Deep cleaning',
  'clean_office' => 'Office cleaning',
  'plumbing_general' => 'Plumbing',
  'plumbing_emergency' => 'Emergency plumbing',
  'wifi_installation' => 'Wi-Fi installation',
  'internet_installation' => 'Internet installation',
  'solar_installation' => 'Solar installation',
  'painting_decoration' => 'Painting & Decoration',
  'landscaping_general' => 'Landscaping',
  'gardening' => 'Gardening',
  _ =>
    id
        .split('_')
        .map(
          (part) => part.isEmpty
              ? part
              : '${part[0].toUpperCase()}${part.substring(1)}',
        )
        .join(' '),
};

Widget _app(
  Widget child, {
  String detailStatus = 'quoted',
  String customerConfirmationStatus = 'confirmed',
  List<Map<String, dynamic>>? categories,
  int categoryFailures = 0,
  double textScale = 1,
  List<String> roles = const ['house_seeker'],
}) {
  return ProviderScope(
    overrides: [
      marketplaceRepositoryProvider.overrideWithValue(
        _FakeMarketplaceRepository(
          detailStatus: detailStatus,
          customerConfirmationStatus: customerConfirmationStatus,
          categoryItems: categories,
          categoryFailures: categoryFailures,
        ),
      ),
      marketplaceUserRolesProvider.overrideWithValue(roles),
    ],
    child: MaterialApp(
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(
          context,
        ).copyWith(textScaler: TextScaler.linear(textScale)),
        child: child!,
      ),
      locale: const Locale('en'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      home: child,
    ),
  );
}

Widget _routerApp({required String initialLocation}) {
  final router = GoRouter(
    initialLocation: initialLocation,
    routes: [
      GoRoute(
        path: '/marketplace',
        builder: (context, state) => const MarketplaceBrowsePage(),
      ),
      GoRoute(
        path: '/marketplace/family/:familyId',
        builder: (context, state) =>
            MarketplaceFamilyPage(familyId: state.pathParameters['familyId']!),
      ),
      GoRoute(
        path: '/services/providers',
        builder: (context, state) {
          final extra = state.extra! as Map<String, dynamic>;
          return Scaffold(
            body: Text('${extra['categoryId']}|${extra['domain']}'),
          );
        },
      ),
      GoRoute(
        path: '/marketplace/request/new',
        builder: (context, state) {
          final extra = state.extra! as Map<String, dynamic>;
          return Scaffold(
            body: Text('${extra['categoryId']}|${extra['domain']}'),
          );
        },
      ),
    ],
  );
  return ProviderScope(
    overrides: [
      marketplaceRepositoryProvider.overrideWithValue(
        _FakeMarketplaceRepository(categoryItems: _fullCategoryFixture()),
      ),
      marketplaceUserRolesProvider.overrideWithValue(const ['house_seeker']),
    ],
    child: MaterialApp.router(
      locale: const Locale('en'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      routerConfig: router,
    ),
  );
}

void main() {
  test('request policy allows only personal House Seeker services', () {
    for (final id in [
      'moving_household',
      'clean_home',
      'laundry_washing',
      'wifi_installation',
      'internet_installation',
      'tv_installation',
    ]) {
      expect(MarketplaceRequestAccess.canSubmitAsHouseSeeker(id), isTrue);
    }
    for (final id in [
      'garbage_residential',
      'solar_installation',
      'plumbing_general',
      'painting',
      'cctv_installation',
      'pest_control_general',
      'landscaping_general',
    ]) {
      expect(MarketplaceRequestAccess.canSubmitAsHouseSeeker(id), isFalse);
    }
  });

  test('request policy respects roles and approval gaps', () async {
    final l10n = await AppLocalizations.delegate.load(const Locale('en'));

    expect(
      MarketplaceRequestAccess.restrictionMessage('clean_home', [
        'house_seeker',
      ], l10n),
      isNull,
    );
    expect(
      MarketplaceRequestAccess.restrictionMessage('clean_home', [
        'tenant',
      ], l10n),
      l10n.marketplaceTenantContextUnavailable,
    );
    expect(
      MarketplaceRequestAccess.restrictionMessage('solar_installation', [
        'tenant',
      ], l10n),
      l10n.marketplaceApprovalWorkflowUnavailable,
    );
    expect(
      MarketplaceRequestAccess.restrictionMessage('clean_home', [
        'landlord',
      ], l10n),
      l10n.marketplaceLandlordContextUnavailable,
    );
    expect(
      MarketplaceRequestAccess.restrictionMessage('clean_home', [
        'house_seeker',
        'tenant',
      ], l10n),
      isNull,
    );
  });

  test('all seeded categories are assigned to one service family', () {
    final assigned = MarketplaceCategoryFamilies.all
        .expand((family) => family.categoryIds)
        .toList();
    expect(MarketplaceCategoryFamilies.all, hasLength(11));
    expect(assigned, hasLength(57));
    expect(assigned.toSet(), hasLength(assigned.length));
    expect(assigned.toSet(), _seededCategoryIds);
    expect(
      MarketplaceCategoryFamilies.validateCategoryIds(_seededCategoryIds),
      isEmpty,
    );
    expect(
      MarketplaceCategoryFamilies.validateCategoryIds([
        ..._seededCategoryIds,
        'unknown_category',
      ]),
      contains('unassigned'),
    );
  });

  test(
    'personal moving, cleaning, and laundry categories remain requestable',
    () {
      for (final family in MarketplaceCategoryFamilies.all.where(
        (family) => const {'moving', 'cleaning', 'laundry'}.contains(family.id),
      )) {
        for (final categoryId in family.categoryIds) {
          if (const {
            'moving_office',
            'moving_commercial',
            'clean_office',
            'laundry_commercial',
          }.contains(categoryId)) {
            expect(
              MarketplaceRequestAccess.canSubmitAsHouseSeeker(categoryId),
              isFalse,
              reason: '$categoryId requires an authorized business context',
            );
            continue;
          }
          expect(
            MarketplaceRequestAccess.canSubmitAsHouseSeeker(categoryId),
            isTrue,
            reason: '$categoryId should retain its personal request policy',
          );
        }
      }
    },
  );

  testWidgets('browse shows all 11 service families', (tester) async {
    await tester.pumpWidget(_app(const MarketplaceBrowsePage()));
    await tester.pumpAndSettle();
    final l10n = AppLocalizations.of(
      tester.element(find.byType(MarketplaceBrowsePage)),
    )!;
    for (final family in MarketplaceCategoryFamilies.all) {
      await tester.scrollUntilVisible(
        find.text(MarketplaceCategoryFamilies.label(family, l10n)),
        240,
        scrollable: find.byType(Scrollable).last,
      );
      expect(
        find.text(MarketplaceCategoryFamilies.label(family, l10n)),
        findsOneWidget,
      );
    }
  });

  testWidgets('search matches descriptions and clears no-results state', (
    tester,
  ) async {
    await tester.pumpWidget(_app(const MarketplaceBrowsePage()));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'pipe repairs');
    await tester.pumpAndSettle();
    expect(find.text('Plumbing'), findsOneWidget);

    await tester.enterText(find.byType(TextField), 'no matching service');
    await tester.pumpAndSettle();
    expect(find.text('No services match your search.'), findsOneWidget);
    await tester.tap(find.widgetWithText(TextButton, 'Clear search'));
    await tester.pumpAndSettle();
    expect(find.text('No services match your search.'), findsNothing);
    expect(find.text('Moving'), findsOneWidget);
  });

  testWidgets('family search returns subcategory request result', (
    tester,
  ) async {
    await tester.pumpWidget(_app(const MarketplaceBrowsePage()));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'Home Repairs');
    await tester.pumpAndSettle();
    expect(find.text('Plumbing'), findsOneWidget);
    expect(
      find.descendant(
        of: find.byType(ListView),
        matching: find.text('Home Repairs'),
      ),
      findsOneWidget,
    );
  });

  testWidgets('family page lists only its mapped categories', (tester) async {
    await tester.pumpWidget(_routerApp(initialLocation: '/marketplace'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cleaning').first);
    await tester.pumpAndSettle();
    expect(find.text('Home cleaning'), findsOneWidget);
    expect(find.text('Deep cleaning'), findsOneWidget);
    expect(find.text('Plumbing'), findsNothing);
  });

  testWidgets('family subcategory opens discovery with exact ID and domain', (
    tester,
  ) async {
    await tester.pumpWidget(_routerApp(initialLocation: '/marketplace'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cleaning').first);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Home cleaning'));
    await tester.pumpAndSettle();
    expect(find.text('clean_home|cleaning'), findsOneWidget);
  });

  testWidgets('search subcategory opens discovery with exact ID and domain', (
    tester,
  ) async {
    await tester.pumpWidget(_routerApp(initialLocation: '/marketplace'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'Wi-Fi installation');
    await tester.pumpAndSettle();
    await tester.tap(find.text('Wi-Fi Installation & Configuration'));
    await tester.pumpAndSettle();
    expect(find.text('wifi_installation|networking'), findsOneWidget);
  });

  testWidgets('inactive categories are hidden from family selection', (
    tester,
  ) async {
    final categories = [
      ..._basicCategories,
      {
        'id': 'clean_deep',
        'domain': 'cleaning',
        'name': 'Deep cleaning',
        'description': 'Intensive cleaning',
        'isActive': false,
      },
    ];
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          marketplaceRepositoryProvider.overrideWithValue(
            _FakeMarketplaceRepository(categoryItems: categories),
          ),
          marketplaceUserRolesProvider.overrideWithValue(const [
            'house_seeker',
          ]),
        ],
        child: MaterialApp.router(
          locale: const Locale('en'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          routerConfig: GoRouter(
            initialLocation: '/marketplace/family/cleaning',
            routes: [
              GoRoute(
                path: '/marketplace/family/:familyId',
                builder: (context, state) => MarketplaceFamilyPage(
                  familyId: state.pathParameters['familyId']!,
                ),
              ),
            ],
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Home cleaning'), findsOneWidget);
    expect(find.text('Deep cleaning'), findsNothing);
  });

  testWidgets('tenant request form explains missing tenancy context', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        const MarketplaceRequestFormPage(
          categoryId: 'clean_home',
          categoryName: 'Home cleaning',
          domain: 'cleaning',
        ),
        roles: const ['tenant'],
      ),
    );
    expect(find.textContaining('active tenancy'), findsOneWidget);
    expect(find.byType(Form), findsNothing);
  });

  testWidgets('House Seeker fixed-install request explains approval gap', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        const MarketplaceRequestFormPage(
          categoryId: 'solar_installation',
          categoryName: 'Solar installation',
          domain: 'solar',
        ),
      ),
    );
    expect(find.textContaining('requires landlord approval'), findsOneWidget);
    expect(find.byType(Form), findsNothing);
  });

  testWidgets(
    'service request form fits phone and tablet with keyboard and enlarged text',
    (tester) async {
      const viewports = [
        Size(320, 568),
        Size(360, 800),
        Size(430, 932),
        Size(1024, 768),
      ];
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      addTearDown(tester.view.resetViewInsets);
      for (final viewport in viewports) {
        tester.view.physicalSize = viewport;
        tester.view.devicePixelRatio = 1;
        tester.view.viewInsets = viewport.width == 320
            ? const FakeViewPadding(bottom: 250)
            : const FakeViewPadding();
        for (final textScale in const [1.0, 1.5]) {
          await tester.pumpWidget(
            _app(
              const MarketplaceRequestFormPage(
                categoryId: 'clean_home',
                categoryName: 'Home cleaning',
                domain: 'cleaning',
              ),
              textScale: textScale,
            ),
          );
          await tester.pump();
          await tester.pump(const Duration(milliseconds: 250));
          expect(find.byType(TextFormField), findsWidgets);
          await tester.ensureVisible(find.byType(TextFormField).first);
          await tester.pump();
          expect(tester.takeException(), isNull);
          await tester.pumpWidget(const SizedBox.shrink());
          await tester.pump();
        }
      }
    },
  );

  testWidgets('error state retries without exposing exception details', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(const MarketplaceBrowsePage(), categoryFailures: 1),
    );
    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    await tester.pumpAndSettle();
    expect(
      find.text('We couldn\'t load services. Please try again.'),
      findsOneWidget,
    );
    expect(find.textContaining('test category fetch failure'), findsNothing);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Moving'), findsOneWidget);
  });

  testWidgets('empty catalogue state is customer friendly', (tester) async {
    await tester.pumpWidget(
      _app(const MarketplaceBrowsePage(), categories: const []),
    );
    await tester.pumpAndSettle();
    expect(find.text('No services are available right now.'), findsOneWidget);
  });

  testWidgets('family grid adapts to narrow screens and text scaling', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(_app(const MarketplaceBrowsePage()));
    await tester.pumpAndSettle();
    final grid = tester.widget<GridView>(find.byType(GridView));
    final delegate =
        grid.gridDelegate as SliverGridDelegateWithFixedCrossAxisCount;
    expect(delegate.crossAxisCount, 2);
    expect(tester.takeException(), isNull);

    await tester.pumpWidget(
      _app(const MarketplaceBrowsePage(), textScale: 1.7),
    );
    await tester.pumpAndSettle();
    final scaledGrid = tester.widget<GridView>(find.byType(GridView));
    final scaledDelegate =
        scaledGrid.gridDelegate as SliverGridDelegateWithFixedCrossAxisCount;
    expect(scaledDelegate.crossAxisCount, 1);
    expect(tester.takeException(), isNull);
  });

  testWidgets('requests list shows customer requests with status', (
    tester,
  ) async {
    await tester.pumpWidget(_app(const MarketplaceRequestsPage()));
    await tester.pumpAndSettle();
    expect(find.text('Deep clean'), findsOneWidget);
    expect(find.text('QUOTED'), findsOneWidget);
  });

  testWidgets('completed request detail offers a review shortcut', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        const MarketplaceRequestDetailPage(requestId: 'req-1'),
        detailStatus: 'completed',
      ),
    );
    await tester.pumpAndSettle();
    expect(
      find.widgetWithText(FilledButton, 'Review provider'),
      findsOneWidget,
    );
  });

  testWidgets('non-completed request detail hides the review shortcut', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        const MarketplaceRequestDetailPage(requestId: 'req-1'),
        detailStatus: 'quoted',
      ),
    );
    await tester.pumpAndSettle();
    expect(find.widgetWithText(FilledButton, 'Review provider'), findsNothing);
  });

  testWidgets('completed job requires customer confirmation before review', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        const MarketplaceRequestDetailPage(requestId: 'req-1'),
        detailStatus: 'completed',
        customerConfirmationStatus: 'pending',
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Review provider'), findsNothing);
  });
}
