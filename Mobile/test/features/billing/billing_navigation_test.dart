// Widget/navigation tests for billing + finance screens (Task 14.2.1).
//
// Exercises the REAL pages (not model serialization): the landlord billing
// dashboard links into the finance overview, and the finance overview opens the
// per-invoice ledger detail with summary + allocations. Providers are overridden
// with in-memory fakes so no network/Dio is required.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/billing/data/models/billing_models.dart';
import 'package:get_keja_mobile/features/billing/data/models/finance_models.dart';
import 'package:get_keja_mobile/features/billing/presentation/pages/landlord_billing_dashboard_page.dart';
import 'package:get_keja_mobile/features/billing/presentation/pages/landlord_finance_page.dart';
import 'package:get_keja_mobile/features/billing/presentation/pages/invoice_ledger_detail_page.dart';
import 'package:get_keja_mobile/features/billing/presentation/state/billing_provider.dart';
import 'package:get_keja_mobile/features/billing/presentation/state/finance_provider.dart';
import 'package:get_keja_mobile/features/property_management/domain/entities/property.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';

class _FakePropertyNotifier extends PropertyNotifier {
  @override
  PropertyState build() => const PropertyState(
    properties: <Property>[
      Property(
        id: 'p1',
        title: 'Test property',
        propertyType: 'apartment',
        status: 'active',
        address: 'Test address',
        city: 'Nairobi',
        county: 'Nairobi',
        country: 'KE',
      ),
    ],
  );

  @override
  Future<void> loadProperties({String? status, String? city}) async {}
}

final _schedule = BillingScheduleModel.fromJson(<String, dynamic>{
  'id': 'sched_1',
  'propertyId': 'p1',
  'unitId': 'u1',
  'tenancyId': 'ten_1',
  'tenantId': 'user_1',
  'rentAmount': 3100,
  'currency': 'KES',
  'billingFrequency': 'monthly',
  'billingDay': 1,
  'firstBillingDate': '2026-01-01',
  'nextBillingDate': '2026-02-01',
  'status': 'active',
});

final _invoice = BillingInvoiceModel.fromJson(<String, dynamic>{
  'id': 'inv_1',
  'invoiceNumber': 'INV-001',
  'status': 'issued',
  'totalAmount': 3100,
  'currency': 'KES',
  'billingPeriodStart': '2026-01-01',
  'billingPeriodEnd': '2026-01-31',
  'dueDate': '2026-02-01',
  'amountOutstanding': 3100,
});

final _unapplied = UnappliedFundModel.fromJson(<String, dynamic>{
  'tenantId': null,
  'currency': 'KES',
  'amount': 250,
});

final _summary = InvoiceSummaryModel.fromJson(<String, dynamic>{
  'invoiceId': 'inv_1',
  'invoiceNumber': 'INV-001',
  'status': 'partially_paid',
  'currency': 'KES',
  'total': 3100,
  'allocated': 1000,
  'derivedOutstanding': 2100,
  'balanced': true,
});

final _allocation = AllocationModel.fromJson(<String, dynamic>{
  'id': 'alloc_1',
  'paymentTransactionId': 'pay_1',
  'invoiceId': 'inv_1',
  'amountAllocated': 1000,
  'currency': 'KES',
  'status': 'active',
  'invoiceNumber': 'INV-001',
});

Widget _app({String initial = '/landlord/billing'}) {
  final router = GoRouter(
    initialLocation: initial,
    routes: [
      GoRoute(
        path: '/landlord/billing',
        builder: (_, __) => const LandlordBillingDashboardPage(),
      ),
      GoRoute(
        path: '/landlord/billing/finance',
        builder: (_, __) => const LandlordFinancePage(),
      ),
      GoRoute(
        path: '/landlord/billing/invoices/:invoiceId',
        builder: (_, state) => InvoiceLedgerDetailPage(
          invoiceId: state.pathParameters['invoiceId']!,
        ),
      ),
      GoRoute(
        path: '/landlord/billing/schedules',
        builder: (_, __) => const Scaffold(body: Text('schedules destination')),
      ),
      GoRoute(
        path: '/landlord/billing/invoices',
        builder: (_, __) => const Scaffold(body: Text('invoices destination')),
      ),
      GoRoute(
        path: '/landlord/billing/schedules/new',
        builder: (_, __) =>
            const Scaffold(body: Text('new schedule destination')),
      ),
    ],
  );
  return ProviderScope(
    overrides: [
      propertyNotifierProvider.overrideWith(_FakePropertyNotifier.new),
      billingSchedulesProvider.overrideWith(
        (ref) async => <BillingScheduleModel>[_schedule],
      ),
      landlordInvoicesProvider.overrideWith(
        (ref, arg) async => <BillingInvoiceModel>[_invoice],
      ),
      unappliedFundsProvider.overrideWith(
        (ref, arg) async => <UnappliedFundModel>[_unapplied],
      ),
      invoiceSummaryProvider.overrideWith((ref, arg) async => _summary),
      invoiceAllocationsProvider.overrideWith(
        (ref, arg) async => <AllocationModel>[_allocation],
      ),
    ],
    child: MaterialApp.router(
      routerConfig: router,
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
    ),
  );
}

void main() {
  testWidgets('billing dashboard navigates into the finance overview', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1024, 2000);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(_app());
    await tester.pumpAndSettle();

    // Dashboard renders its billing sections.
    expect(find.text('Invoices'), findsWidgets);

    // Tap the Finance tile → finance overview.
    final financeTile = find.text('Finance');
    await tester.ensureVisible(financeTile);
    await tester.pumpAndSettle();
    await tester.tap(financeTile);
    await tester.pumpAndSettle();

    expect(find.text('Unapplied funds'), findsOneWidget);
    expect(find.textContaining('250.00'), findsOneWidget);
    expect(find.text('INV-001'), findsOneWidget);
  });

  testWidgets('finance overview opens invoice ledger detail with allocations', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1024, 2000);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(_app(initial: '/landlord/billing/finance'));
    await tester.pumpAndSettle();

    // Tap the invoice row → ledger detail.
    await tester.tap(find.text('INV-001'));
    await tester.pumpAndSettle();

    expect(find.text('Outstanding'), findsOneWidget);
    expect(find.text('2100.00 KES'), findsOneWidget);
    expect(find.text('Allocations'), findsOneWidget);
    expect(find.text('1000.00 KES'), findsWidgets);
    expect(find.widgetWithText(TextButton, 'Reverse'), findsOneWidget);
  });
}
