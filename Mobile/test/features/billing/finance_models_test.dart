// Tests for finance models (Task 14.2).
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/billing/data/models/finance_models.dart';

void main() {
  group('AllocationModel', () {
    test('fromJson parses fields and defaults', () {
      final a = AllocationModel.fromJson(<String, dynamic>{
        'id': 'alloc_1',
        'paymentTransactionId': 'pay_1',
        'invoiceId': 'inv_1',
        'amountAllocated': 5000,
        'currency': 'KES',
        'status': 'active',
        'invoiceNumber': 'INV-001',
      });
      expect(a.id, 'alloc_1');
      expect(a.amountAllocated, 5000);
      expect(a.isActive, isTrue);
      expect(a.invoiceNumber, 'INV-001');
    });

    test('reversed allocation is not active', () {
      final a = AllocationModel.fromJson(<String, dynamic>{
        'id': 'alloc_2',
        'paymentTransactionId': 'pay_1',
        'invoiceId': 'inv_1',
        'amountAllocated': 100,
        'status': 'reversed',
      });
      expect(a.isActive, isFalse);
      expect(a.currency, 'KES');
    });
  });

  group('InvoiceSummaryModel', () {
    test('fromJson parses balance fields', () {
      final s = InvoiceSummaryModel.fromJson(<String, dynamic>{
        'invoiceId': 'inv_1',
        'invoiceNumber': 'INV-001',
        'status': 'partially_paid',
        'currency': 'KES',
        'total': 15000,
        'allocated': 5000,
        'derivedOutstanding': 10000,
        'balanced': true,
      });
      expect(s.derivedOutstanding, 10000);
      expect(s.balanced, isTrue);
    });
  });

  group('UnappliedFundModel', () {
    test('fromJson handles null tenant', () {
      final u = UnappliedFundModel.fromJson(<String, dynamic>{
        'tenantId': null,
        'currency': 'KES',
        'amount': 250,
      });
      expect(u.tenantId, isNull);
      expect(u.amount, 250);
    });
  });

  group('AllocationResultModel', () {
    test('fromJson parses created flag', () {
      final r = AllocationResultModel.fromJson(<String, dynamic>{
        'allocationId': 'alloc_9',
        'created': false,
        'allocated': 5000,
      });
      expect(r.created, isFalse);
      expect(r.allocationId, 'alloc_9');
    });
  });
}