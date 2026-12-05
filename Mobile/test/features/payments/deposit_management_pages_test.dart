import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/payments/domain/entities/payment_models.dart';
import 'package:get_keja_mobile/features/payments/presentation/pages/deposit_management_pages.dart';
import 'package:get_keja_mobile/features/payments/presentation/state/deposit_management_provider.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

const _filters = (propertyId: null, tenancyId: null, status: null);

final _deposit = DepositModel.fromJson({
  'id': 'deposit_12345678',
  'expectedAmount': '50000.00',
  'receivedAmount': '50000.00',
  'outstandingAmount': '0.00',
  'recordedBalance': '45000.00',
  'currency': 'KES',
  'status': 'received',
  'propertyId': 'property_1',
  'propertyTitle': 'Kenya Heights',
  'tenancyId': 'tenancy_1',
  'tenantName': 'Amina Tenant',
  'createdAt': '2026-12-01T10:00:00Z',
  'updatedAt': '2026-12-01T10:00:00Z',
  'payments': [
    {
      'id': 'payment_1',
      'amount': '50000.00',
      'currency': 'KES',
      'status': 'completed',
      'createdAt': '2026-12-01T10:00:00Z',
      'provider': 'mpesa',
      'providerTransactionId': 'mpesa-transaction-1',
      'receiptNumber': 'RCP-001',
      'receiptReference': 'receipt-reference-1',
      'receiptDate': '2026-12-01T10:00:00Z',
    },
  ],
  'deductions': [
    {
      'id': 'deduction_1',
      'amount': '5000.00',
      'currency': 'KES',
      'reason': 'Repair',
      'description': 'Repair evidence description',
      'status': 'proposed',
      'createdAt': '2026-12-02T10:00:00Z',
      'evidenceReference': 'photo-reference-1',
    },
  ],
  'transactions': [
    {
      'id': 'transaction_1',
      'depositId': 'deposit_12345678',
      'transactionType': 'received',
      'amount': '50000.00',
      'currency': 'KES',
      'transactionDate': '2026-12-01T10:00:00Z',
      'reason': 'Initial deposit',
      'evidenceReference': 'receipt-reference-1',
      'createdAt': '2026-12-01T10:00:00Z',
    },
  ],
  'workflowEvents': [
    {
      'id': 'event_1',
      'entityType': 'deposit',
      'entityId': 'deposit_12345678',
      'eventType': 'eligibility_checked',
      'actorUserId': 'manager_1',
      'createdAt': '2026-12-03T10:00:00Z',
    },
  ],
});

Widget _app(Widget home, {double textScale = 1}) {
  return MaterialApp(
    builder: (context, child) => MediaQuery(
      data: MediaQuery.of(
        context,
      ).copyWith(textScaler: TextScaler.linear(textScale)),
      child: child!,
    ),
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    supportedLocales: AppLocalizations.supportedLocales,
    home: home,
  );
}

void main() {
  testWidgets('deposit dashboard fits phone, tablet and enlarged text', (
    tester,
  ) async {
    const viewports = [
      Size(320, 568),
      Size(360, 800),
      Size(430, 932),
      Size(1024, 768),
    ];
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    for (final viewport in viewports) {
      tester.view.physicalSize = viewport;
      tester.view.devicePixelRatio = 1;
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            managedDepositsProvider(
              _filters,
            ).overrideWith((ref) async => [_deposit]),
          ],
          child: _app(const DepositManagementDashboardPage(), textScale: 1.5),
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
    }
  });

  testWidgets('manager dashboard shows scoped deposit balances', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          managedDepositsProvider(
            _filters,
          ).overrideWith((ref) async => [_deposit]),
        ],
        child: _app(const DepositManagementDashboardPage()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Amina Tenant'), findsOneWidget);
    expect(find.text('Kenya Heights'), findsOneWidget);
    expect(find.text('Contractual amount'), findsOneWidget);
    expect(find.text('Confirmed received'), findsOneWidget);
    expect(find.text('Remaining amount'), findsOneWidget);
    expect(find.text('Recorded balance'), findsOneWidget);
    expect(find.text('KES 45000.00'), findsOneWidget);
  });

  testWidgets('tenant detail shows payment, evidence and audit history', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          depositDetailProvider(
            'deposit_12345678',
          ).overrideWith((ref) async => _deposit),
          depositEligibilityProvider('deposit_12345678').overrideWith(
            (ref) async => const DepositEligibilityModel(
              eligible: false,
              reason: 'Move-out inspection is not recorded.',
              createdAt: '2026-12-03T10:00:00Z',
            ),
          ),
        ],
        child: _app(
          const DepositManagementDetailPage(
            depositId: 'deposit_12345678',
            isManager: false,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.textContaining('RCP-001'), findsOneWidget);
    expect(find.textContaining('Initial deposit'), findsOneWidget);
    expect(find.text('photo-reference-1'), findsOneWidget);
    expect(find.text('Propose deduction'), findsNothing);
    await tester.scrollUntilVisible(
      find.text('Move-out inspection is not recorded.'),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Move-out inspection is not recorded.'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Settlement eligibility checked'),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Settlement eligibility checked'), findsOneWidget);
  });
}
