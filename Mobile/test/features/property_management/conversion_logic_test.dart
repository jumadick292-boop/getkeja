// Task 15.8 — property-to-RMS conversion logic tests.
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/conversion_logic.dart';

void main() {
  group('canManageApplications (Phase F)', () {
    test('owner may manage', () {
      expect(canManageApplications(assignmentTypes: <String>{}, isOwner: true), isTrue);
    });

    test('property_manager may manage', () {
      expect(
        canManageApplications(assignmentTypes: <String>{'property_manager'}),
        isTrue,
      );
    });

    test('letting_agent may manage', () {
      expect(
        canManageApplications(assignmentTypes: <String>{'letting_agent'}),
        isTrue,
      );
    });

    test('caretaker may NOT manage', () {
      expect(
        canManageApplications(assignmentTypes: <String>{'caretaker'}),
        isFalse,
      );
    });

    test('unrelated user may NOT manage', () {
      expect(canManageApplications(assignmentTypes: <String>{}), isFalse);
    });

    test('caretaker plus unrelated still may NOT manage', () {
      expect(
        canManageApplications(assignmentTypes: <String>{'caretaker', 'maintenance'}),
        isFalse,
      );
    });
  });

  group('contractualRent (Phase H)', () {
    test('uses approved rent over proposed and advertised', () {
      expect(
        contractualRent(approvedRent: 40000, proposedRent: 45000, advertisedRent: 50000),
        40000,
      );
    });

    test('falls back to proposed rent, never advertised', () {
      expect(
        contractualRent(proposedRent: 45000, advertisedRent: 50000),
        45000,
      );
    });

    test('never invents rent from advertised price alone', () {
      expect(contractualRent(advertisedRent: 50000), isNull);
    });

    test('null when nothing approved or proposed', () {
      expect(contractualRent(), isNull);
    });
  });

  group('conversion invariants (Phase D/E)', () {
    test('deposit is never paid at conversion', () {
      expect(depositPaidAtConversion(), isFalse);
    });

    test('new tenancy is active in RMS', () {
      expect(initialTenancyStatus(), 'active');
    });

    test('retry is recognised as idempotent', () {
      expect(isIdempotentRetry(alreadyOnboarded: true), isTrue);
      expect(isIdempotentRetry(alreadyOnboarded: false), isFalse);
    });
  });
}