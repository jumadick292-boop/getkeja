// Task 16.1 — category-dependent filter visibility in the search filter sheet.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/pages/house_seeker_search_page.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/state/house_seeker_state.dart';

import 'house_seeker_test_utils.dart';

void _setViewport(WidgetTester tester, double width, double height) {
  tester.view.physicalSize = Size(width, height);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

Widget _app() => ProviderScope(
      overrides: [
        houseSeekerRepositoryProvider
            .overrideWithValue(FakeHouseSeekerRepository.empty()),
      ],
      child: houseSeekerApp(child: const HouseSeekerSearchPage()),
    );

Future<void> _openFilters(WidgetTester tester) async {
  await tester.pumpWidget(_app());
  await tester.pumpAndSettle();
  await tester.tap(find.byIcon(Icons.tune));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('commercial category reveals floor-area filter', (tester) async {
    _setViewport(tester, 420, 1600);
    await _openFilters(tester);
    expect(find.text('Category'), findsOneWidget);
    expect(find.text('Floor area (sqm)'), findsNothing);
    await tester.tap(find.text('commercial'));
    await tester.pumpAndSettle();
    expect(find.text('Floor area (sqm)'), findsOneWidget);
  });

  testWidgets('student category reveals price basis and beds', (tester) async {
    _setViewport(tester, 420, 1600);
    await _openFilters(tester);
    await tester.tap(find.text('student'));
    await tester.pumpAndSettle();
    expect(find.text('Minimum available beds'), findsOneWidget);
    expect(find.text('Price basis'), findsOneWidget);
  });

  testWidgets('short_stay category reveals guest capacity', (tester) async {
    _setViewport(tester, 420, 1600);
    await _openFilters(tester);
    await tester.tap(find.text('short_stay').last);
    await tester.pumpAndSettle();
    expect(find.text('Guest capacity'), findsOneWidget);
  });

  testWidgets('land category shows no category-specific extra filters',
      (tester) async {
    _setViewport(tester, 420, 1600);
    await _openFilters(tester);
    await tester.tap(find.text('land'));
    await tester.pumpAndSettle();
    expect(find.text('Floor area (sqm)'), findsNothing);
    expect(find.text('Guest capacity'), findsNothing);
    expect(find.text('Minimum available beds'), findsNothing);
  });
}