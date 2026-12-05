// Widget/navigation tests for reconciliation + receipts (Task 14.3).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/reconciliation/data/models/reconciliation_models.dart';
import 'package:get_keja_mobile/features/reconciliation/presentation/pages/reconciliation_admin_page.dart';
import 'package:get_keja_mobile/features/reconciliation/presentation/pages/receipts_list_page.dart';
import 'package:get_keja_mobile/features/reconciliation/presentation/pages/receipt_detail_page.dart';
import 'package:get_keja_mobile/features/reconciliation/presentation/state/reconciliation_provider.dart';

final _batch = ReconciliationBatchModel.fromJson(<String, dynamic>{
  'id': 'b1',
  'provider': 'mpesa',
  'status': 'completed',
  'totalRecords': 3,
  'matchedRecords': 2,
  'unmatchedRecords': 1,
  'exceptionRecords': 1,
});

final _exception = ReconciliationExceptionModel.fromJson(<String, dynamic>{
  'id': 'e1',
  'type': 'amount_mismatch',
  'severity': 'high',
  'status': 'open',
  'reason': 'Provider amount differs',
});

final _receipt = ReceiptModel.fromJson(<String, dynamic>{
  'id': 'r1',
  'receiptNumber': 'RCP-1',
  'amount': 5000,
  'currency': 'KES',
  'status': 'issued',
  'amountAllocated': 3000,
  'unapplied': 2000,
  'allocations': [
    {'invoiceId': 'inv1', 'invoiceNumber': 'INV-1', 'amountAllocated': 3000},
  ],
});

Widget _app({String initial = '/receipts'}) {
  final router = GoRouter(
    initialLocation: initial,
    routes: [
      GoRoute(path: '/reconciliation', builder: (_, __) => const ReconciliationAdminPage()),
      GoRoute(path: '/receipts', builder: (_, __) => const ReceiptsListPage()),
      GoRoute(
        path: '/receipts/:receiptId',
        builder: (_, state) => ReceiptDetailPage(receiptId: state.pathParameters['receiptId']!),
      ),
    ],
  );
  return ProviderScope(
    overrides: [
      reconciliationBatchesProvider.overrideWith((ref) async => <ReconciliationBatchModel>[_batch]),
      reconciliationExceptionsProvider.overrideWith((ref) async => <ReconciliationExceptionModel>[_exception]),
      receiptsProvider.overrideWith((ref, arg) async => <ReceiptModel>[_receipt]),
      receiptDetailProvider.overrideWith((ref, arg) async => _receipt),
    ],
    child: MaterialApp.router(
      routerConfig: router,
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
    ),
  );
}

void main() {
  testWidgets('reconciliation admin overview lists batches and exceptions', (tester) async {
    tester.view.physicalSize = const Size(1024, 2000);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(_app(initial: '/reconciliation'));
    await tester.pumpAndSettle();

    expect(find.text('Batches'), findsOneWidget);
    expect(find.text('mpesa · completed'), findsOneWidget);
    expect(find.text('Exceptions'), findsOneWidget);
    expect(find.text('amount_mismatch'), findsOneWidget);
  });

  testWidgets('tenant receipts list opens receipt detail with allocation breakdown', (tester) async {
    tester.view.physicalSize = const Size(1024, 2000);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(_app(initial: '/receipts'));
    await tester.pumpAndSettle();

    expect(find.text('RCP-1'), findsOneWidget);
    await tester.tap(find.text('RCP-1'));
    await tester.pumpAndSettle();

    expect(find.text('Received'), findsOneWidget);
    expect(find.text('5000.00 KES'), findsOneWidget);
    expect(find.text('Allocated'), findsOneWidget);
    expect(find.text('Unapplied'), findsOneWidget);
    expect(find.text('INV-1'), findsOneWidget);
  });
}