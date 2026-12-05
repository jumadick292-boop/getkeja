import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/provider/domain/repositories/provider_repository.dart';
import 'package:get_keja_mobile/features/provider/presentation/pages/provider_onboarding_page.dart';
import 'package:get_keja_mobile/features/provider/presentation/state/provider_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

void main() {
  testWidgets('onboarding validates required name and category', (
    tester,
  ) async {
    final repository = _OnboardingRepository();
    await tester.pumpWidget(_app(repository));
    await tester.pumpAndSettle();

    expect(find.text('Individual'), findsOneWidget);
    expect(find.text('Business / organization'), findsOneWidget);
    expect(find.text('Moving company / mover'), findsOneWidget);
    await tester.ensureVisible(find.byType(TextFormField).first);
    await tester.enterText(find.byType(TextFormField).first, 'Test Provider');
    await tester.ensureVisible(find.byType(TextFormField).last);
    await tester.enterText(find.byType(TextFormField).last, '+254700000000');
    await tester.ensureVisible(find.text('Save selected categories'));
    await tester.tap(find.text('Save selected categories'));
    await tester.pumpAndSettle();
    expect(repository.createdProfiles, isEmpty);
    expect(find.text('Choose at least one category'), findsOneWidget);
  });

  testWidgets('one business account can save multiple backed categories', (
    tester,
  ) async {
    final repository = _OnboardingRepository();
    await tester.pumpWidget(_app(repository));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Business / organization'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Landlord / property owner'));
    await tester.tap(find.text('Landlord / property owner'));
    await tester.ensureVisible(find.text('Real estate agency'));
    await tester.tap(find.text('Real estate agency'));
    await tester.enterText(find.byType(TextFormField).at(0), 'Acme Homes');
    await tester.enterText(find.byType(TextFormField).at(1), '+254700000000');
    await tester.ensureVisible(find.text('Save selected categories'));
    await tester.tap(find.text('Save selected categories'));
    await tester.pumpAndSettle();

    expect(
      repository.createdProfiles.map((p) => p['profileCategory']),
      containsAll(['landlord', 'agency']),
    );
    expect(repository.createdOrganizations, 1);
    expect(
      repository.createdProfiles.every(
        (p) => p['organisationId'] == 'org-1',
      ),
      isTrue,
    );
    expect(
      find.text(
        'Draft profile saved. Complete the checklist and submit it for verification.',
      ),
      findsOneWidget,
    );
  });

  testWidgets('previous draft status is shown and the profile can be resumed', (
    tester,
  ) async {
    final repository = _OnboardingRepository()
      ..profiles.add({
        'id': 'profile-draft',
        'profileCategory': 'laundry_service_provider',
        'verificationStatus': 'draft',
      });
    await tester.pumpWidget(_app(repository));
    await tester.pumpAndSettle();

    expect(find.text('Laundry services'), findsWidgets);
    expect(find.text('Draft — finish setup'), findsOneWidget);
    expect(find.text('Resume setup'), findsOneWidget);
  });

  testWidgets(
    'Cleaning provider can be selected and saved as an individual draft',
    (tester) async {
      final repository = _OnboardingRepository();
      await tester.pumpWidget(_app(repository));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Cleaning services'));
      await tester.enterText(
        find.byType(TextFormField).at(0),
        'Bright Cleaning',
      );
      await tester.enterText(find.byType(TextFormField).at(2), '+254700000000');
      await tester.ensureVisible(find.text('Save selected categories'));
      await tester.tap(find.text('Save selected categories'));
      await tester.pumpAndSettle();

      expect(
        repository.createdProfiles.map((profile) => profile['profileCategory']),
        contains('cleaning_service_provider'),
      );
      expect(repository.createdProfiles.single['organisationId'], isNull);
    },
  );

  testWidgets(
    'Solar provider can be selected and saved as an individual draft',
    (tester) async {
      final repository = _OnboardingRepository();
      await tester.pumpWidget(_app(repository));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Solar'));
      await tester.enterText(find.byType(TextFormField).at(0), 'Bright Solar');
      await tester.enterText(find.byType(TextFormField).at(2), '+254700000001');
      await tester.ensureVisible(find.text('Save selected categories'));
      await tester.tap(find.text('Save selected categories'));
      await tester.pumpAndSettle();

      expect(
        repository.createdProfiles.map((profile) => profile['profileCategory']),
        contains('solar_service_provider'),
      );
      expect(repository.createdProfiles.single['organisationId'], isNull);
    },
  );

  testWidgets(
    'Finishing provider can be selected and saved as an individual draft',
    (tester) async {
      final repository = _OnboardingRepository();
      await tester.pumpWidget(_app(repository));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Finishing'));
      await tester.enterText(
        find.byType(TextFormField).at(0),
        'Bright Finishing',
      );
      await tester.enterText(find.byType(TextFormField).at(2), '+254700000002');
      await tester.ensureVisible(find.text('Save selected categories'));
      await tester.tap(find.text('Save selected categories'));
      await tester.pumpAndSettle();

      expect(
        repository.createdProfiles.map((profile) => profile['profileCategory']),
        contains('finishing_service_provider'),
      );
      expect(repository.createdProfiles.single['organisationId'], isNull);
    },
  );

  testWidgets('TV/CCTV technical provider can be selected and saved', (
    tester,
  ) async {
    final repository = _OnboardingRepository();
    await tester.pumpWidget(_app(repository));
    await tester.pumpAndSettle();

    await tester.tap(find.text('TV / CCTV'));
    await tester.enterText(
      find.byType(TextFormField).at(0),
      'Bright Technical',
    );
    await tester.enterText(find.byType(TextFormField).at(2), '+254700000003');
    await tester.ensureVisible(find.text('Save selected categories'));
    await tester.tap(find.text('Save selected categories'));
    await tester.pumpAndSettle();

    expect(
      repository.createdProfiles.map((profile) => profile['profileCategory']),
      contains('technical_installation_service_provider'),
    );
    expect(repository.createdProfiles.single['organisationId'], isNull);
  });

  testWidgets('Pest control provider can be selected and saved', (
    tester,
  ) async {
    final repository = _OnboardingRepository();
    await tester.pumpWidget(_app(repository));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Pest Control'));
    await tester.enterText(find.byType(TextFormField).at(0), 'Safe Pest');
    await tester.enterText(find.byType(TextFormField).at(2), '+254700000004');
    await tester.ensureVisible(find.text('Save selected categories'));
    await tester.tap(find.text('Save selected categories'));
    await tester.pumpAndSettle();

    expect(
      repository.createdProfiles.map((profile) => profile['profileCategory']),
      contains('pest_control_service_provider'),
    );
  });

  testWidgets('Pest control provider can be selected and saved', (
    tester,
  ) async {
    final repository = _OnboardingRepository();
    await tester.pumpWidget(_app(repository));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Pest Control'));
    await tester.enterText(find.byType(TextFormField).at(0), 'Safe Pest');
    await tester.enterText(find.byType(TextFormField).at(2), '+254700000004');
    await tester.ensureVisible(find.text('Save selected categories'));
    await tester.tap(find.text('Save selected categories'));
    await tester.pumpAndSettle();

    expect(
      repository.createdProfiles.map((profile) => profile['profileCategory']),
      contains('pest_control_service_provider'),
    );
    expect(repository.createdProfiles.single['organisationId'], isNull);
  });

  testWidgets('eligible catalogue failure is visible and retryable', (
    tester,
  ) async {
    final repository = _OnboardingRepository()..failEligibleCatalogue = true;
    await tester.pumpWidget(_app(repository));
    await tester.pumpAndSettle();
    expect(
      find.textContaining('Could not load eligible service catalogue:'),
      findsOneWidget,
    );

    repository.failEligibleCatalogue = false;
    await tester.ensureVisible(find.text('Retry'));
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(
      find.textContaining('Could not load eligible service catalogue:'),
      findsNothing,
    );
  });

  testWidgets('an existing provider type remains actionable', (tester) async {
    final repository = _OnboardingRepository()
      ..profiles.add({
        'id': 'profile-moving',
        'profileCategory': 'moving_service_provider',
        'verificationStatus': 'draft',
      });
    await tester.pumpWidget(_routerApp(repository));
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.text('Resume setup').first);
    await tester.tap(find.text('Resume setup').first);
    await tester.pumpAndSettle();

    expect(repository.loadedProfileIds, contains('profile-moving'));
    expect(find.byTooltip('Sign out'), findsOneWidget);
  });
}

Widget _app(_OnboardingRepository repository) => ProviderScope(
  overrides: [providerRepositoryProvider.overrideWith((ref) => repository)],
  child: MaterialApp(
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    supportedLocales: AppLocalizations.supportedLocales,
    home: const ProviderOnboardingPage(),
  ),
);

Widget _routerApp(_OnboardingRepository repository) {
  final router = GoRouter(
    initialLocation: '/provider/onboarding',
    routes: [
      GoRoute(
        path: '/provider/onboarding',
        builder: (context, state) => ProviderOnboardingPage(
          profileId: state.uri.queryParameters['profileId'],
        ),
      ),
    ],
  );
  return ProviderScope(
    overrides: [providerRepositoryProvider.overrideWith((ref) => repository)],
    child: MaterialApp.router(
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      routerConfig: router,
    ),
  );
}

class _OnboardingRepository implements ProviderRepository {
  final List<Map<String, dynamic>> profiles = [];
  final List<Map<String, dynamic>> createdProfiles = [];
  final List<String> loadedProfileIds = [];
  int createdOrganizations = 0;
  bool failEligibleCatalogue = false;

  @override
  Future<List<Map<String, dynamic>>> listProfiles() async => List.of(profiles);

  @override
  Future<List<Map<String, dynamic>>> listOrganizations() async => const [];

  @override
  Future<Map<String, dynamic>> getEligibleCatalogue({
    String? organizationId,
  }) async {
    if (failEligibleCatalogue) throw StateError('catalogue unavailable');
    return const <String, dynamic>{
      'categories': <Map<String, dynamic>>[],
      'capabilities': <Map<String, dynamic>>[],
    };
  }

  @override
  Future<Map<String, dynamic>> createProfile(Map<String, dynamic> body) async {
    final profile = {
      'id': 'profile-${createdProfiles.length + 1}',
      ...body,
      'verificationStatus': 'draft',
    };
    createdProfiles.add(profile);
    profiles.add(profile);
    return profile;
  }

  @override
  Future<Map<String, dynamic>> createOrganization(
    Map<String, dynamic> body,
  ) async => {'id': 'org-${++createdOrganizations}', ...body};

  @override
  Future<Map<String, dynamic>> getProfile(String profileId) async {
    loadedProfileIds.add(profileId);
    return profiles.firstWhere((profile) => profile['id'] == profileId);
  }

  @override
  Future<Map<String, dynamic>> updateProfile(
    String profileId,
    Map<String, dynamic> body,
  ) async => {'id': profileId, ...body};

  @override
  Future<Map<String, dynamic>> submitProfile(String profileId) async => {
    'id': profileId,
    'verificationStatus': 'submitted',
  };

  @override
  noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
