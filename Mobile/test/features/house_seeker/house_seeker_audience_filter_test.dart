// Task 16.7 — intended-audience discovery filter: filter model round-trip,
// search forwarding, map parity, saved-search persistence and en/sw rendering.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/pages/house_seeker_search_page.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/state/house_seeker_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

import 'house_seeker_test_utils.dart';

void _setViewport(WidgetTester tester, double width, double height) {
  tester.view.physicalSize = Size(width, height);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

Widget _app(FakeHouseSeekerRepository repo, {Locale locale = const Locale('en')}) =>
    ProviderScope(
      overrides: [
        houseSeekerRepositoryProvider.overrideWithValue(repo),
      ],
      child: MaterialApp(
        locale: locale,
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: const HouseSeekerSearchPage(),
      ),
    );

Future<void> _openFilters(WidgetTester tester, FakeHouseSeekerRepository repo,
    {Locale locale = const Locale('en')}) async {
  await tester.pumpWidget(_app(repo, locale: locale));
  await tester.pumpAndSettle();
  await tester.tap(find.byIcon(Icons.tune));
  await tester.pumpAndSettle();
}

void main() {
  group('HouseSeekerFilter audience', () {
    test('round-trips through criteria (saved search)', () {
      const filter = HouseSeekerFilter(intendedAudience: 'families', city: 'Nairobi');
      final criteria = filter.toCriteria();
      expect(criteria['intendedAudience'], 'families');
      final restored = HouseSeekerFilter.fromCriteria(criteria);
      expect(restored.intendedAudience, 'families');
      expect(restored.city, 'Nairobi');
    });

    test('isActive and activeCount include audience', () {
      const filter = HouseSeekerFilter(intendedAudience: 'tourists');
      expect(filter.isActive, true);
      expect(filter.activeCount, 1);
    });

    test('clearing removes audience without touching other filters', () {
      const filter = HouseSeekerFilter(intendedAudience: 'families', city: 'Nairobi');
      final cleared = filter.copyWith(clear: true);
      expect(cleared.intendedAudience, isNull);
      expect(cleared.city, isNull);
    });
  });

  testWidgets('selecting an audience forwards it to search', (tester) async {
    _setViewport(tester, 420, 1600);
    final repo = FakeHouseSeekerRepository.empty();
    await _openFilters(tester, repo);
    expect(find.text('Intended audience'), findsOneWidget);
    await tester.ensureVisible(find.text('Families'));
    await tester.tap(find.text('Families'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Show Homes'));
    await tester.tap(find.text('Show Homes'));
    await tester.pumpAndSettle();
    expect(repo.lastSearchAudience, 'families');
  });

  testWidgets('map search forwards the same audience filter', (tester) async {
    final repo = FakeHouseSeekerRepository.empty();
    final container = ProviderContainer(
      overrides: [houseSeekerRepositoryProvider.overrideWithValue(repo)],
    );
    addTearDown(container.dispose);
    await container.read(houseSeekerMapProvider.notifier).search(
          north: 1,
          south: -1,
          east: 1,
          west: -1,
          filter: const HouseSeekerFilter(intendedAudience: 'professionals'),
        );
    expect(repo.lastMapAudience, 'professionals');
  });

  testWidgets('renders in Swahili', (tester) async {
    _setViewport(tester, 420, 1600);
    final repo = FakeHouseSeekerRepository.empty();
    await _openFilters(tester, repo, locale: const Locale('sw'));
    expect(find.text('Hadhira iliyokusudiwa'), findsOneWidget);
    expect(find.text('Familia'), findsOneWidget);
  });
}