// Task 14.9 — role-based routing resolution tests.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/app/router/app_router.dart';
import 'package:get_keja_mobile/features/authentication/domain/central_management_access.dart';
import 'package:get_keja_mobile/features/authentication/domain/role_context.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/auth_navigation.dart';
import 'package:get_keja_mobile/features/authentication/presentation/state/auth_state.dart';
import 'package:get_keja_mobile/features/moderation/presentation/state/moderation_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import '../../support/test_auth_notifier.dart';

void main() {
  group('homeRouteForRoles', () {
    test('house seeker -> house-seeker dashboard', () {
      expect(homeRouteForRoles(['house_seeker']), '/house-seeker');
    });
    test('tenant -> house-seeker dashboard', () {
      expect(homeRouteForRoles(['tenant']), '/house-seeker');
    });
    test('landlord -> landlord dashboard', () {
      expect(homeRouteForRoles(['landlord']), '/landlord');
    });
    test('property_manager -> landlord dashboard', () {
      expect(homeRouteForRoles(['property_manager']), '/landlord');
    });
    test('mover -> unified provider dashboard', () {
      expect(homeRouteForRoles(['moving_company']), '/provider/dashboard');
      expect(homeRouteForRoles(['individual_mover']), '/provider/dashboard');
    });
    test('laundry -> unified provider dashboard', () {
      expect(homeRouteForRoles(['laundry_provider']), '/provider/dashboard');
    });
    test('garbage -> unified provider dashboard', () {
      expect(homeRouteForRoles(['garbage_provider']), '/provider/dashboard');
    });
    test('other service provider -> unified provider dashboard', () {
      expect(homeRouteForRoles(['service_provider']), '/provider/dashboard');
    });
    test('agent -> agent dashboard', () {
      expect(homeRouteForRoles(['letting_agent']), '/agent');
    });
    test('caretaker -> caretaker dashboard', () {
      expect(homeRouteForRoles(['caretaker']), '/caretaker');
    });
    test('no roles -> generic dashboard', () {
      expect(homeRouteForRoles([]), '/dashboard');
    });
    test(
      'multi-role prefers landlord, then house-seeker, then provider, then agent, then caretaker',
      () {
        expect(homeRouteForRoles(['house_seeker', 'landlord']), '/landlord');
        expect(
          homeRouteForRoles(['service_provider', 'house_seeker']),
          '/house-seeker',
        );
        expect(
          homeRouteForRoles(['service_provider', 'tenant']),
          '/house-seeker',
        );
        expect(homeRouteForRoles(['caretaker', 'letting_agent']), '/agent');
      },
    );
    test('active context overrides preference when authorized', () {
      expect(
        homeRouteForRoles([
          'landlord',
          'house_seeker',
        ], activeContext: 'house_seeker'),
        '/house-seeker',
      );
    });
    test('stale active context is ignored', () {
      expect(
        homeRouteForRoles(['landlord'], activeContext: 'house_seeker'),
        '/landlord',
      );
    });
  });

  group('homeRouteForAccount', () {
    test(
      'service-provider intent enters onboarding without granting a role',
      () {
        expect(
          homeRouteForAccount(
            roles: ['house_seeker'],
            registrationType: 'service_provider',
          ),
          '/provider/onboarding',
        );
      },
    );
    test('house-seeker intent stays in the seeker experience', () {
      expect(
        homeRouteForAccount(
          roles: ['house_seeker'],
          registrationType: 'house_seeker',
        ),
        '/house-seeker',
      );
    });
    test('an existing authorized provider role selects its dashboard', () {
      expect(
        homeRouteForAccount(
          roles: ['house_seeker', 'laundry_provider'],
          registrationType: 'service_provider',
        ),
        '/house-seeker',
      );
      expect(
        homeRouteForAccount(
          roles: ['laundry_provider'],
          registrationType: 'service_provider',
        ),
        '/provider/dashboard',
      );
    });
  });

  group('central management permission routing', () {
    test(
      'moderation permission selects Central Management after session restore',
      () {
        expect(
          centralManagementHomeRoute(const ['property.moderate']),
          centralModerationRoute,
        );
      },
    );

    test('moderator role alone does not grant management navigation', () {
      expect(centralManagementHomeRoute(const []), isNull);
    });

    test('legacy platform_admin role has no implicit central access', () {
      expect(centralManagementHomeRoute(const []), isNull);
    });

    test(
      'super_admin reaches moderation only through its effective permission',
      () {
        expect(centralManagementHomeRoute(const []), isNull);
        expect(
          centralManagementHomeRoute(const ['property.moderate']),
          centralModerationRoute,
        );
      },
    );

    test(
      'effective-permission fixtures route only authorized management users',
      () {
        final fixtures = {
          'super_admin': (
            roles: const ['super_admin'],
            permissions: const ['property.moderate', 'admin.users.view'],
            expected: centralModerationRoute,
          ),
          'moderator': (
            roles: const ['moderator'],
            permissions: const ['property.moderate'],
            expected: centralModerationRoute,
          ),
          'legacy platform_admin': (
            roles: const ['platform_admin'],
            permissions: const <String>[],
            expected: null,
          ),
          'individual-permission staff': (
            roles: const ['finance_staff'],
            permissions: const ['finance.invoices.view'],
            expected: null,
          ),
          'staff without permissions': (
            roles: const ['staff'],
            permissions: const <String>[],
            expected: null,
          ),
        };

        for (final fixture in fixtures.entries) {
          expect(
            centralManagementHomeRoute(fixture.value.permissions),
            fixture.value.expected,
            reason: fixture.key,
          );
          expect(
            canAccessCentralManagementRoute(
              fixture.value.permissions,
              centralModerationRoute,
            ),
            fixture.value.permissions.contains('property.moderate'),
            reason: fixture.key,
          );
        }
      },
    );

    test('deep links require property.moderate at every route depth', () {
      const deepLink = '/management/moderation/listings/listing-123';
      expect(canAccessCentralManagementRoute(const [], deepLink), isFalse);
      expect(
        canAccessCentralManagementRoute(const ['property.moderate'], deepLink),
        isTrue,
      );
      expect(
        canAccessCentralManagementRoute(const [
          'property.view',
        ], '/management/moderation'),
        isFalse,
      );
    });

    test(
      'unknown management paths are denied even with moderation permission',
      () {
        expect(
          canAccessCentralManagementRoute(const [
            'property.moderate',
          ], '/management/finance'),
          isFalse,
        );
      },
    );

    testWidgets('restored moderation session navigates to Central Management', (
      tester,
    ) async {
      final restoredState = AuthState.authenticated(
        user: const AuthUser(
          id: 'moderator-test-user',
          firstName: 'Test',
          lastName: 'Moderator',
          roles: ['moderator'],
          permissions: ['property.moderate'],
        ),
        accessToken: 'test-access-token',
        refreshToken: 'test-refresh-token',
      );
      final router = GoRouter(
        initialLocation: '/splash',
        routes: [
          GoRoute(
            path: '/splash',
            builder: (context, state) => Scaffold(
              body: Builder(
                builder: (context) => TextButton(
                  onPressed: () => navigateForAuthState(context, restoredState),
                  child: const Text('Complete restoration'),
                ),
              ),
            ),
          ),
          GoRoute(
            path: centralModerationRoute,
            builder: (context, state) =>
                const Scaffold(body: Text('Central moderation')),
          ),
          GoRoute(
            path: '/dashboard',
            builder: (context, state) =>
                const Scaffold(body: Text('General dashboard')),
          ),
        ],
      );
      addTearDown(router.dispose);

      await tester.pumpWidget(MaterialApp.router(routerConfig: router));
      await tester.tap(find.text('Complete restoration'));
      await tester.pumpAndSettle();

      expect(find.text('Central moderation'), findsOneWidget);
    });

    testWidgets('real router protects deep links and redirects legacy links', (
      tester,
    ) async {
      final container = ProviderContainer(
        overrides: [
          authNotifierProvider.overrideWith(
            (ref) => AuthenticatedTestNotifier(
              roles: const ['moderator'],
              permissions: const ['property.moderate'],
            ),
          ),
          moderationRepositoryProvider.overrideWithValue(
            EmptyTestModerationRepository(),
          ),
        ],
      );
      addTearDown(container.dispose);
      final router = container.read(routerProvider);
      router.go('/moderator/listings/listing-123');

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

      expect(
        router.routeInformationProvider.value.uri.path,
        '/management/moderation/listings/listing-123',
      );
      expect(find.text('Listing review'), findsOneWidget);
    });

    testWidgets(
      'real router denies a direct moderation deep link without permission',
      (tester) async {
        final container = ProviderContainer(
          overrides: [
            authNotifierProvider.overrideWith(
              (ref) => AuthenticatedTestNotifier(
                roles: const ['platform_admin'],
                permissions: const [],
              ),
            ),
          ],
        );
        addTearDown(container.dispose);
        final router = container.read(routerProvider);
        router.go('/management/moderation/listings/listing-123');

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

        expect(router.routeInformationProvider.value.uri.path, '/dashboard');
        expect(find.text('Listing review'), findsNothing);
      },
    );
  });

  group('canAccessDashboardRoute', () {
    test('landlord role can access /landlord', () {
      expect(canAccessDashboardRoute(['landlord'], '/landlord'), true);
    });
    test('house seeker cannot access /landlord', () {
      expect(canAccessDashboardRoute(['house_seeker'], '/landlord'), false);
    });
    test('provider role can access /provider', () {
      expect(
        canAccessDashboardRoute(['laundry_provider'], '/provider/dashboard'),
        true,
      );
    });
    test('landlord cannot access /provider', () {
      expect(
        canAccessDashboardRoute(['landlord'], '/provider/dashboard'),
        false,
      );
    });
    test('agent can access /agent; caretaker cannot', () {
      expect(canAccessDashboardRoute(['letting_agent'], '/agent'), true);
      expect(canAccessDashboardRoute(['caretaker'], '/agent'), false);
    });
    test('caretaker can access /caretaker; agent cannot', () {
      expect(canAccessDashboardRoute(['caretaker'], '/caretaker'), true);
      expect(canAccessDashboardRoute(['letting_agent'], '/caretaker'), false);
    });
    test('unrelated route is allowed', () {
      expect(canAccessDashboardRoute(['house_seeker'], '/notifications'), true);
    });
  });

  group('dashboardForRole / contextHasDashboard', () {
    test('agent/caretaker map and have dashboards', () {
      expect(dashboardForRole('letting_agent'), DashboardContext.agent);
      expect(contextHasDashboard(DashboardContext.agent), true);
      expect(dashboardForRole('caretaker'), DashboardContext.caretaker);
      expect(contextHasDashboard(DashboardContext.caretaker), true);
    });
    test('organization has no dashboard yet', () {
      expect(contextHasDashboard(DashboardContext.organization), false);
    });
    test('landlord/house-seeker/provider have dashboards', () {
      expect(contextHasDashboard(DashboardContext.landlord), true);
      expect(contextHasDashboard(DashboardContext.houseSeeker), true);
      expect(contextHasDashboard(DashboardContext.provider), true);
    });
  });
}
