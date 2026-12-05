import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/widgets/dashboard_shell.dart';
import 'package:get_keja_mobile/core/storage/secure_storage.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/auth_state.dart';
import 'package:get_keja_mobile/features/messaging/presentation/state/messaging_state.dart';
import 'package:get_keja_mobile/features/notifications/presentation/state/notification_state.dart';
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
  Future<Map<String, String>> readAll() async => const {};

  @override
  Future<void> write(String key, String value) async {}

  @override
  Future<void> writeAll(Map<String, String> entries) async {}
}

class _TestAuthNotifier extends AuthNotifier {
  _TestAuthNotifier()
    : super(
        ApiClient(
          dio: Dio(BaseOptions(baseUrl: 'http://localhost')),
          tokenStorage: AuthTokenStorage(_MemoryStorage()),
        ),
        AuthTokenStorage(_MemoryStorage()),
      );

  AuthAction? lastAction;

  @override
  Future<void> handleAction(AuthAction action) async {
    lastAction = action;
    state = const AuthState.unauthenticated();
  }
}

void main() {
  testWidgets(
    'role menu builders all produce five items with Messages fourth',
    (tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final l10n = await AppLocalizations.delegate.load(const Locale('en'));
      final menus = [
        DashboardMenus.general(l10n),
        DashboardMenus.tenant(l10n),
        DashboardMenus.landlord(l10n),
        DashboardMenus.agent(l10n),
        DashboardMenus.caretaker(l10n),
        DashboardMenus.driver(l10n),
        DashboardMenus.provider(l10n, accountRole: 'moving_company'),
        DashboardMenus.provider(l10n, accountRole: 'laundry_provider'),
        DashboardMenus.provider(l10n, accountRole: 'service_provider'),
        DashboardMenus.centralManagement(l10n, const ['property.moderate']),
      ];

      for (final destinations in menus) {
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              messagingUnreadCountProvider.overrideWith((ref) async => 0),
              unreadCountProvider.overrideWith((ref) async => 0),
              authNotifierProvider.overrideWith((ref) => _TestAuthNotifier()),
            ],
            child: MaterialApp(
              localizationsDelegates: AppLocalizations.localizationsDelegates,
              supportedLocales: AppLocalizations.supportedLocales,
              home: DashboardShell(
                title: 'Dashboard',
                currentPath: destinations.first.path,
                destinations: destinations,
                body: const SizedBox.expand(),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.byTooltip(l10n.signOut), findsOneWidget);
        final bar = find.byKey(const ValueKey('dashboard-bottom-navigation'));
        final labels = tester
            .widgetList<Text>(
              find.descendant(of: bar, matching: find.byType(Text)),
            )
            .map((text) => text.data)
            .toList();
        expect(labels, hasLength(5));
        expect(labels[3], 'Messages');
        expect(tester.takeException(), isNull);
      }
    },
  );

  test(
    'central management navigation is permission-filtered, not role-based',
    () async {
    final l10n = await AppLocalizations.delegate.load(const Locale('en'));

    for (final role in ['moderator', 'platform_admin', 'super_admin']) {
      final menu = DashboardMenus.forRole(l10n, role);
      expect(
        menu.any((destination) => destination.path.startsWith('/management')),
        isFalse,
      );
    }

    final permittedMenu = DashboardMenus.centralManagement(l10n, const [
      'property.moderate',
    ]);
    expect(permittedMenu.first.path, '/management/moderation');
    expect(
      permittedMenu.where(
        (destination) => destination.path.startsWith('/management'),
      ),
      hasLength(1),
    );
    expect(
      DashboardMenus.centralManagement(
        l10n,
        const [],
      ).where((destination) => destination.path.startsWith('/management')),
      isEmpty,
    );
    },
  );

  testWidgets('mobile shell fixes five destinations with Messages fourth', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    late GoRouter router;
    final authNotifier = _TestAuthNotifier();
    router = GoRouter(
      initialLocation: '/landlord',
      routes: [
        for (final path in [
          '/landlord',
          '/messages',
          '/notifications',
          '/account',
          '/landlord/properties',
          '/landlord/leasing-dashboard',
          '/welcome',
        ])
          GoRoute(
            path: path,
            builder: (context, state) {
              final l10n = AppLocalizations.of(context)!;
              if (path == '/welcome') {
                return const Scaffold(body: Text('/welcome destination'));
              }
              return DashboardShell(
                title: path == '/messages'
                    ? l10n.messages
                    : l10n.landlordContext,
                currentPath: state.uri.path,
                destinations: DashboardMenus.landlord(l10n),
                body: Center(child: Text('Current: ${state.uri.path}')),
              );
            },
          ),
      ],
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          messagingUnreadCountProvider.overrideWith((ref) async => 2),
          unreadCountProvider.overrideWith((ref) async => 3),
          authNotifierProvider.overrideWith((ref) => authNotifier),
        ],
        child: MaterialApp.router(
          routerConfig: router,
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
        ),
      ),
    );
    await tester.pumpAndSettle();

    final bar = find.byKey(const ValueKey('dashboard-bottom-navigation'));
    expect(bar, findsOneWidget);
    expect(
      find.descendant(
        of: bar,
        matching: find.byWidgetPredicate(
          (widget) => widget is Semantics && widget.properties.button == true,
        ),
      ),
      findsNWidgets(5),
    );
    expect(find.text('Messages'), findsOneWidget);
    expect(find.text('Profile'), findsOneWidget);
    expect(find.byTooltip('Sign out'), findsOneWidget);
    expect(find.byTooltip('Messages'), findsNWidgets(2));
    expect(find.byTooltip('Notifications'), findsOneWidget);
    expect(find.text('2'), findsOneWidget);
    expect(find.text('3'), findsOneWidget);

    await tester.tap(find.text('Messages'));
    await tester.pumpAndSettle();
    expect(find.text('Current: /messages'), findsOneWidget);
    expect(
      find.byKey(const ValueKey('dashboard-bottom-navigation')),
      findsOneWidget,
    );

    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.text('Current: /landlord'), findsOneWidget);

    await tester.tap(find.byTooltip('Sign out'));
    await tester.pumpAndSettle();
    expect(find.text('/welcome destination'), findsOneWidget);
    expect(authNotifier.lastAction, const AuthAction.logout());

    router.dispose();
  });

  testWidgets('Swahili shell shows the localized Messages destination', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          messagingUnreadCountProvider.overrideWith((ref) async => 0),
          unreadCountProvider.overrideWith((ref) async => 0),
          authNotifierProvider.overrideWith((ref) => _TestAuthNotifier()),
        ],
        child: MaterialApp(
          locale: const Locale('sw'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Builder(
            builder: (context) {
              final l10n = AppLocalizations.of(context)!;
              return DashboardShell(
                title: l10n.home,
                currentPath: '/dashboard',
                destinations: DashboardMenus.general(l10n),
                body: const SizedBox.expand(),
              );
            },
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Ujumbe'), findsOneWidget);
  });
}
