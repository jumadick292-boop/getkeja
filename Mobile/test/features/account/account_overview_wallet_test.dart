import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/account/presentation/pages/account_overview_page.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/auth_state.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/storage/secure_storage.dart';
import 'package:get_keja_mobile/features/profile/presentation/widgets/profile_photo_avatar.dart';
import 'package:get_keja_mobile/app/theme/app_theme.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class _MemoryStorage implements SecureStorageService {
  final Map<String, String> _values = {};
  @override Future<void> delete(String key) async => _values.remove(key);
  @override Future<void> deleteAll() async => _values.clear();
  @override Future<bool> containsKey(String key) async => _values.containsKey(key);
  @override Future<String?> read(String key) async => _values[key];
  @override Future<Map<String, String>> readAll() async => Map.of(_values);
  @override Future<void> write(String key, String value) async => _values[key] = value;
  @override Future<void> writeAll(Map<String, String> entries) async =>
      _values.addAll(entries);
}

class _AccountAuthNotifier extends AuthNotifier {
  _AccountAuthNotifier()
    : super(
        ApiClient(tokenStorage: AuthTokenStorage(_MemoryStorage())),
        AuthTokenStorage(_MemoryStorage()),
      ) {
    state = AuthState.authenticated(
      user: AuthUser(
        id: 'account-test',
        email: 'person@example.com',
        firstName: 'Test',
        lastName: 'User',
        emailVerified: true,
        phoneVerified: true,
        mfaEnabled: true,
      ),
      accessToken: 'access',
      refreshToken: 'refresh',
    );
  }
  @override Future<void> restoreSession() async {}
}

void main() {
  testWidgets('account overview exposes wallet quick access and grouped sections',
      (tester) async {
    final router = GoRouter(
      routes: [
        GoRoute(
          path: '/',
          builder: (context, state) => const AccountOverviewPage(),
        ),
        GoRoute(
          path: '/wallet',
          builder: (context, state) => const Scaffold(
            body: Text('Wallet destination'),
          ),
        ),
        GoRoute(
          path: '/account/roles',
          builder: (context, state) => const Scaffold(
            body: Text('Roles destination'),
          ),
        ),
        GoRoute(
          path: '/account/security/mfa',
          builder: (context, state) => const Scaffold(
            body: Text('Security destination'),
          ),
        ),
        GoRoute(
          path: '/account/preferences/notifications',
          builder: (context, state) => const Scaffold(
            body: Text('Notifications destination'),
          ),
        ),
      ],
    );
    addTearDown(router.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authNotifierProvider.overrideWith((ref) => _AccountAuthNotifier()),
          profilePhotoUrlProvider.overrideWith((ref) async => null),
        ],
        child: MaterialApp.router(
          routerConfig: router,
          theme: AppTheme.light(),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Quick access'), findsOneWidget);
    expect(find.text('My Wallet'), findsWidgets);
    expect(find.text('My Roles'), findsOneWidget);
    expect(find.text('Security'), findsWidgets);
    expect(find.text('Notifications'), findsWidgets);
  });
}
