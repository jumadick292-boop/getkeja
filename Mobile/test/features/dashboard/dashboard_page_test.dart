import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/storage/secure_storage.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/auth_state.dart';
import 'package:get_keja_mobile/features/dashboard/presentation/pages/dashboard_page.dart';
import 'package:get_keja_mobile/features/messaging/presentation/state/messaging_state.dart';
import 'package:get_keja_mobile/features/notifications/presentation/state/notification_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

void main() {
  testWidgets('dashboard fits a narrow mobile viewport without overflow', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 720);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      _app(_RecordingAuthNotifier(), textScaleFactor: 1.3),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.text('What do you need?'), findsOneWidget);
    expect(
      find.byKey(const ValueKey('dashboard-bottom-navigation')),
      findsOneWidget,
    );
    expect(find.text('Messages'), findsOneWidget);
    expect(find.text('Profile'), findsOneWidget);
  });

  testWidgets('generic landing is localized and does not invent a location', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(_RecordingAuthNotifier(), locale: const Locale('sw')),
    );
    await tester.pumpAndSettle();

    expect(find.text('Unahitaji nini?'), findsOneWidget);
    expect(find.text('Tafuta nyumba yako inayofuata'), findsOneWidget);
    expect(find.text('Nairobi, Kenya'), findsNothing);
    expect(find.text('Karibu GetKeja'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Kwa wamiliki wa nyumba'),
      300,
      scrollable: find
          .descendant(
            of: find.byKey(const ValueKey('generic-dashboard-content')),
            matching: find.byType(Scrollable),
          )
          .first,
    );
    expect(find.text('Kwa wamiliki wa nyumba'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Kwa watoa huduma'),
      300,
      scrollable: find
          .descendant(
            of: find.byKey(const ValueKey('generic-dashboard-content')),
            matching: find.byType(Scrollable),
          )
          .first,
    );
    expect(find.text('Kwa watoa huduma'), findsOneWidget);
  });

  testWidgets('profile destination opens profile and account settings', (
    tester,
  ) async {
    final notifier = _RecordingAuthNotifier();
    await tester.pumpWidget(_app(notifier));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Profile'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('View profile'));
    await tester.pumpAndSettle();
    expect(find.text('Profile destination'), findsOneWidget);

    GoRouter.of(tester.element(find.text('Profile destination'))).pop();
    await tester.pumpAndSettle();
    await tester.tap(find.text('Settings'));
    await tester.pumpAndSettle();
    expect(find.text('Account settings destination'), findsOneWidget);
  });

  testWidgets('profile tab signs out and returns to welcome', (tester) async {
    final notifier = _RecordingAuthNotifier();
    await tester.pumpWidget(_app(notifier));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Profile'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Sign out'));
    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();

    expect(notifier.lastAction, const AuthAction.logout());
    expect(find.text('Welcome destination'), findsOneWidget);
  });
}

Widget _app(
  _RecordingAuthNotifier notifier, {
  double textScaleFactor = 1,
  Locale locale = const Locale('en'),
}) {
  final router = GoRouter(
    initialLocation: '/dashboard',
    routes: [
      GoRoute(
        path: '/dashboard',
        builder: (context, state) => const DashboardPage(),
      ),
      GoRoute(
        path: '/profile',
        builder: (context, state) =>
            const Scaffold(body: Text('Profile destination')),
      ),
      GoRoute(
        path: '/account',
        builder: (context, state) => const _AccountDestination(),
      ),
      GoRoute(
        path: '/account/settings',
        builder: (context, state) =>
            const Scaffold(body: Text('Account settings destination')),
      ),
      GoRoute(
        path: '/messages',
        builder: (context, state) =>
            const Scaffold(body: Text('Messages destination')),
      ),
      GoRoute(
        path: '/notifications',
        builder: (context, state) =>
            const Scaffold(body: Text('Notifications destination')),
      ),
      GoRoute(
        path: '/house-seeker',
        builder: (context, state) =>
            const Scaffold(body: Text('Explore destination')),
      ),
      GoRoute(
        path: '/house-seeker/saved',
        builder: (context, state) =>
            const Scaffold(body: Text('Saved destination')),
      ),
      GoRoute(
        path: '/welcome',
        builder: (context, state) =>
            const Scaffold(body: Text('Welcome destination')),
      ),
    ],
  );

  return ProviderScope(
    overrides: [
      authNotifierProvider.overrideWith((ref) => notifier),
      messagingUnreadCountProvider.overrideWith((ref) async => 0),
      unreadCountProvider.overrideWith((ref) async => 0),
    ],
    child: MaterialApp.router(
      routerConfig: router,
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      locale: locale,
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(
          context,
        ).copyWith(textScaler: TextScaler.linear(textScaleFactor)),
        child: child!,
      ),
    ),
  );
}

class _AccountDestination extends ConsumerWidget {
  const _AccountDestination();

  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    body: Column(
      children: [
        TextButton(
          onPressed: () => context.push('/profile'),
          child: const Text('View profile'),
        ),
        TextButton(
          onPressed: () => context.push('/account/settings'),
          child: const Text('Settings'),
        ),
        TextButton(
          onPressed: () async {
            await ref
                .read(authNotifierProvider.notifier)
                .handleAction(const AuthAction.logout());
            if (context.mounted) context.go('/welcome');
          },
          child: const Text('Sign out'),
        ),
      ],
    ),
  );
}

class _RecordingAuthNotifier extends AuthNotifier {
  _RecordingAuthNotifier()
    : super(
        ApiClient(tokenStorage: AuthTokenStorage(_MemoryStorage())),
        AuthTokenStorage(_MemoryStorage()),
      );

  AuthAction? lastAction;

  @override
  Future<void> handleAction(AuthAction action) async {
    lastAction = action;
    state = const AuthState.unauthenticated();
  }
}

class _MemoryStorage implements SecureStorageService {
  final Map<String, String> _values = {};

  @override
  Future<void> delete(String key) async => _values.remove(key);

  @override
  Future<void> deleteAll() async => _values.clear();

  @override
  Future<bool> containsKey(String key) async => _values.containsKey(key);

  @override
  Future<String?> read(String key) async => _values[key];

  @override
  Future<Map<String, String>> readAll() async => Map.of(_values);

  @override
  Future<void> write(String key, String value) async => _values[key] = value;

  @override
  Future<void> writeAll(Map<String, String> entries) async {
    _values.addAll(entries);
  }
}
