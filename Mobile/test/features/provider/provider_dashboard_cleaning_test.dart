import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/provider/domain/entities/provider_dashboard.dart';
import 'package:get_keja_mobile/features/provider/domain/repositories/provider_repository.dart';
import 'package:get_keja_mobile/features/provider/presentation/pages/provider_dashboard_page.dart';
import 'package:get_keja_mobile/features/provider/presentation/state/provider_state.dart';

class _DashboardRepository implements ProviderRepository {
  _DashboardRepository({
    required this.profiles,
    this.failDashboard = false,
    this.serviceTitle = 'Home cleaning',
  });

  final List<Map<String, dynamic>> profiles;
  final bool failDashboard;
  final String serviceTitle;

  @override
  Future<ProviderDashboard> getDashboard({String? organizationId}) async {
    if (failDashboard) throw StateError('dashboard unavailable');
    return ProviderDashboard.fromJson({
      'metrics': {
        'newEligibleRequests': 2,
        'pendingQuotations': 1,
        'acceptedQuotations': 3,
        'scheduledToday': 1,
        'upcomingJobs': 4,
        'activeJobs': 2,
        'completedJobs': 5,
        'cancelledJobs': 0,
        'awaitingConfirmation': 1,
        'overdueOrInterrupted': 0,
        'unresolvedComplaints': 0,
      },
    });
  }

  @override
  Future<List<Map<String, dynamic>>> listProfiles() async => profiles;

  @override
  Future<List<Map<String, dynamic>>> listOfferings({
    String? organizationId,
    String? domain,
    String? status,
  }) async => [
    {
      'title': serviceTitle,
      'domain': 'cleaning',
      'categoryName': serviceTitle,
      'status': 'active',
    },
  ];

  @override
  noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<void> _scrollUntilBuilt(WidgetTester tester, Finder finder) async {
  final scrollable = find.byType(Scrollable).first;
  for (var attempt = 0; finder.evaluate().isEmpty && attempt < 12; attempt++) {
    await tester.drag(scrollable, const Offset(0, -350));
    await tester.pumpAndSettle();
  }
  expect(finder, findsOneWidget);
  await tester.ensureVisible(finder);
}

Widget _app(_DashboardRepository repository, {double textScale = 1}) {
  final router = GoRouter(
    initialLocation: '/provider/dashboard',
    routes: [
      GoRoute(
        path: '/provider/dashboard',
        builder: (context, __) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: TextScaler.linear(textScale)),
          child: const ProviderDashboardPage(),
        ),
      ),
      for (final path in const [
        '/provider/onboarding',
        '/provider/services',
        '/provider/marketplace',
        '/provider/locations',
        '/scheduling/calendar',
        '/cleaning-operations/provider/jobs',
      ])
        GoRoute(
          path: path,
          builder: (_, state) =>
              Scaffold(body: Text('${state.path} destination')),
        ),
    ],
  );
  return ProviderScope(
    overrides: [providerRepositoryProvider.overrideWithValue(repository)],
    child: MaterialApp.router(routerConfig: router),
  );
}

void main() {
  testWidgets(
    'approved Cleaning dashboard links to operations without financial figures',
    (tester) async {
      await tester.pumpWidget(
        _app(
          _DashboardRepository(
            profiles: [
              {
                'id': 'cleaning-profile',
                'profileCategory': 'cleaning_service_provider',
                'verificationStatus': 'approved',
              },
            ],
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('2'), findsWidgets);
      await _scrollUntilBuilt(tester, find.text('Home cleaning'));
      expect(find.text('Home cleaning'), findsOneWidget);
      expect(find.text('KES'), findsNothing);
      await _scrollUntilBuilt(
        tester,
        find.text('Cleaning / Landscaping operations'),
      );
      await tester.tap(find.text('Cleaning / Landscaping operations'));
      await tester.pumpAndSettle();
      expect(
        find.text('/cleaning-operations/provider/jobs destination'),
        findsOneWidget,
      );
    },
  );

  testWidgets(
    'unapproved Cleaning profile does not expose operations navigation',
    (tester) async {
      await tester.pumpWidget(
        _app(
          _DashboardRepository(
            profiles: [
              {
                'id': 'draft-cleaning-profile',
                'profileCategory': 'cleaning_service_provider',
                'verificationStatus': 'draft',
              },
            ],
          ),
        ),
      );
      await tester.pumpAndSettle();

      await _scrollUntilBuilt(
        tester,
        find.text('Cleaning / Landscaping operations'),
      );
      final tile = tester.widget<ListTile>(
        find.widgetWithText(ListTile, 'Cleaning / Landscaping operations'),
      );
      expect(tile.onTap, isNull);
    },
  );

  testWidgets(
    'provider dashboard fits phone, tablet and enlarged-text viewports',
    (tester) async {
      const viewports = [
        Size(320, 568),
        Size(360, 800),
        Size(430, 932),
        Size(1024, 768),
      ];
      const longServiceTitle =
          'Deep home cleaning, upholstery care and full-property sanitation';

      for (final viewport in viewports) {
        tester.view.physicalSize = viewport;
        tester.view.devicePixelRatio = 1;
        await tester.pumpWidget(
          _app(
            _DashboardRepository(
              profiles: [
                {
                  'id': 'cleaning-profile',
                  'profileCategory': 'cleaning_service_provider',
                  'verificationStatus': 'approved',
                },
              ],
              serviceTitle: longServiceTitle,
            ),
            textScale: 1.4,
          ),
        );
        await tester.pumpAndSettle();
        await _scrollUntilBuilt(tester, find.text(longServiceTitle));
        expect(tester.takeException(), isNull);
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pump();
      }

      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
    },
  );

  testWidgets('provider dashboard reports API errors', (tester) async {
    await tester.pumpWidget(
      _app(_DashboardRepository(profiles: const [], failDashboard: true)),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('dashboard unavailable'), findsOneWidget);
  });
}
