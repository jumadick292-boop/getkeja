// Task 16.4 — localization completeness and locale switching for the property
// discovery, listing and inventory workflows.
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';
import 'package:get_keja_mobile/core/errors/localized_error.dart';

Map<String, dynamic> _readArb(String path) {
  final file = File(path);
  final json = jsonDecode(file.readAsStringSync()) as Map<String, dynamic>;
  return json;
}

String _arbPath(String locale) =>
    'lib/l10n/app_${locale == 'en' ? 'en' : 'sw'}.arb';

void main() {
  group('ARB translation completeness', () {
    test('English and Swahili expose the same keys', () {
      final en = _readArb(_arbPath('en'));
      final sw = _readArb(_arbPath('sw'));
      final enKeys = en.keys.where((k) => !k.startsWith('@')).toSet();
      final swKeys = sw.keys.where((k) => !k.startsWith('@')).toSet();

      final missingInSw = enKeys.difference(swKeys);
      final missingInEn = swKeys.difference(enKeys);

      expect(missingInSw, isEmpty,
          reason: 'Keys missing in Swahili: ${missingInSw.toList()}');
      expect(missingInEn, isEmpty,
          reason: 'Keys missing in English: ${missingInEn.toList()}');
    });

    test('required listing-scope and inventory keys are present in both',
        () {
      const required = <String>[
        'listingScope',
        'scopeProperty',
        'scopeUnit',
        'scopeRoom',
        'scopeBed',
        'newListing',
        'editListing',
        'listings',
        'createAsDraft',
        'publishListing',
        'saveChanges',
        'monthlyRentKes',
        'advertisedPricing',
        'propertyInventory',
        'noVacantUnits',
        'noAvailableRooms',
        'noAvailableBeds',
        'deletedInventoryWarning',
        'publishRejectedFallback',
      ];
      final en = _readArb(_arbPath('en'));
      final sw = _readArb(_arbPath('sw'));
      for (final key in required) {
        expect(en.containsKey(key), isTrue, reason: 'en missing $key');
        expect(sw.containsKey(key), isTrue, reason: 'sw missing $key');
        expect((en[key] as String).trim(), isNotEmpty);
        expect((sw[key] as String).trim(), isNotEmpty);
      }
    });
  });

  group('Locale rendering', () {
    Widget _host(Locale locale, Widget child) {
      return MaterialApp(
        locale: locale,
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: child,
      );
    }

    testWidgets('renders English listing-scope labels', (tester) async {
      await tester.pumpWidget(_host(
        const Locale('en'),
        Builder(
          builder: (context) {
            final l10n = AppLocalizations.of(context)!;
            return Column(children: [
              Text(l10n.listingScope),
              Text(l10n.scopeProperty),
              Text(l10n.scopeRoom),
              Text(l10n.publishListing),
            ]);
          },
        ),
      ));
      expect(find.text('Listing scope'), findsOneWidget);
      expect(find.text('Entire property'), findsOneWidget);
      expect(find.text('Student room'), findsOneWidget);
      expect(find.text('Publish listing'), findsOneWidget);
    });

    testWidgets('renders Swahili listing-scope labels', (tester) async {
      await tester.pumpWidget(_host(
        const Locale('sw'),
        Builder(
          builder: (context) {
            final l10n = AppLocalizations.of(context)!;
            return Column(children: [
              Text(l10n.listingScope),
              Text(l10n.scopeProperty),
              Text(l10n.scopeRoom),
              Text(l10n.publishListing),
            ]);
          },
        ),
      ));
      expect(find.text('Wigo wa tangazo'), findsOneWidget);
      expect(find.text('Jengo lote'), findsOneWidget);
      expect(find.text('Chumba cha mwanafunzi'), findsOneWidget);
      expect(find.text('Chapisha tangazo'), findsOneWidget);
    });

    testWidgets('falls back to English for an unsupported locale',
        (tester) async {
      await tester.pumpWidget(_host(
        const Locale('fr'),
        Builder(
          builder: (context) {
            final l10n = AppLocalizations.of(context)!;
            return Text(l10n.scopeBed);
          },
        ),
      ));
      // Unsupported locale resolves to a supported one (English fallback).
      expect(find.text('Student bed'), findsOneWidget);
    });

    testWidgets('maps backend error codes to localized messages',
        (tester) async {
      late AppLocalizations l10n;
      await tester.pumpWidget(_host(
        const Locale('en'),
        Builder(
          builder: (context) {
            l10n = AppLocalizations.of(context)!;
            return const SizedBox();
          },
        ),
      ));
      expect(
        localizedErrorMessage(l10n, const ValidationException('x', code: 'VALIDATION_ERROR')),
        l10n.errValidation,
      );
      expect(
        localizedErrorMessage(l10n, const ForbiddenException('x', code: 'FORBIDDEN')),
        l10n.errForbidden,
      );
      // Unknown code preserves the server message.
      expect(
        localizedErrorMessage(l10n, const ServerException(message: 'boom', code: 'X')),
        'boom',
      );
    });
  });
}