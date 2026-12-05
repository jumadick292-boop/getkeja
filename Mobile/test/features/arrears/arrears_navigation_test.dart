// Widget/navigation tests for arrears & debt management (Task 14.4 / 14.4.1).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/arrears/data/models/arrears_models.dart';
import 'package:get_keja_mobile/features/arrears/presentation/pages/arrears_dashboard_page.dart';
import 'package:get_keja_mobile/features/arrears/presentation/pages/my_arrears_page.dart';
import 'package:get_keja_mobile/features/arrears/presentation/pages/arrears_invoice_detail_page.dart';
import 'package:get_keja_mobile/features/arrears/presentation/state/arrears_provider.dart';
import 'package:get_keja_mobile/features/messaging/presentation/state/messaging_state.dart';
import 'package:get_keja_mobile/features/notifications/presentation/state/notification_state.dart';

final _summary = ArrearsSummaryModel.fromJson(<String, dynamic>{
  'totalOutstanding': 6000,
  'byCurrency': [
    {'currency': 'KES', 'totalOutstanding': 6000, 'count': 1},
  ],
  'byAgeing': [
    {
      'category': '31_60',
      'label': '31-60 days',
      'currency': 'KES',
      'amount': 6000,
      'count': 1,
    },
  ],
  'partiallyPaid': 1,
  'disputed': 0,
  'affectedTenants': 1,
  'affectedProperties': 1,
});

final _invoice = ArrearsInvoiceModel.fromJson(<String, dynamic>{
  'id': 'inv1',
  'invoiceNumber': 'INV-1',
  'propertyId': 'p1',
  'status': 'partially_paid',
  'currency': 'KES',
  'dueDate': '2026-10-01',
  'totalAmount': 10000,
  'amountOutstanding': 6000,
  'daysOverdue': 40,
  'category': '31_60',
});

final _detail = ArrearsInvoiceDetailModel.fromJson(<String, dynamic>{
  'invoice': {
    'id': 'inv1',
    'invoiceNumber': 'INV-1',
    'propertyId': 'p1',
    'status': 'partially_paid',
    'currency': 'KES',
    'dueDate': '2026-10-01',
    'totalAmount': 10000,
    'amountOutstanding': 6000,
    'daysOverdue': 40,
    'category': '31_60',
  },
  'promises': [
    {
      'id': 'pr1',
      'amount': 5000,
      'currency': 'KES',
      'expectedDate': '2026-12-31',
      'status': 'proposed',
      'fulfilment': 'partially_fulfilled',
      'fulfilledAmount': 2000,
    },
  ],
  'disputes': [
    {
      'id': 'd1',
      'reasonCategory': 'incorrect_amount',
      'status': 'submitted',
      'explanation': 'Charged twice',
    },
  ],
  'allocations': [
    {'invoiceId': 'inv1', 'invoiceNumber': 'INV-1', 'amountAllocated': 4000},
  ],
});

final _reminders = <ArrearsReminderModel>[
  ArrearsReminderModel.fromJson(<String, dynamic>{
    'id': 'rm1',
    'milestone': 'overdue_30',
    'status': 'sent',
  }),
];

Widget _app({
  String initial = '/arrears',
  List<ArrearsInvoiceModel> invoices = const <ArrearsInvoiceModel>[],
  bool summaryError = false,
  double textScale = 1,
}) {
  final router = GoRouter(
    initialLocation: initial,
    routes: [
      GoRoute(
        path: '/arrears',
        builder: (_, __) => const ArrearsDashboardPage(),
      ),
      GoRoute(path: '/my-arrears', builder: (_, __) => const MyArrearsPage()),
      GoRoute(
        path: '/arrears/invoices/:invoiceId',
        builder: (_, state) => ArrearsInvoiceDetailPage(
          invoiceId: state.pathParameters['invoiceId']!,
        ),
      ),
    ],
  );
  return ProviderScope(
    overrides: [
      messagingUnreadCountProvider.overrideWithValue(const AsyncData<int>(0)),
      unreadCountProvider.overrideWithValue(const AsyncData<int>(0)),
      arrearsSummaryProvider.overrideWith(
        (ref, arg) => summaryError
            ? Future<ArrearsSummaryModel>.error(StateError('boom'))
            : Future<ArrearsSummaryModel>.value(_summary),
      ),
      myArrearsProvider.overrideWith((ref) async => _summary),
      arrearsInvoicesProvider.overrideWith(
        (ref, arg) async =>
            invoices.isEmpty ? <ArrearsInvoiceModel>[_invoice] : invoices,
      ),
      arrearsDetailProvider.overrideWith((ref, arg) async => _detail),
      arrearsRemindersProvider.overrideWith((ref, arg) async => _reminders),
    ],
    child: MaterialApp.router(
      routerConfig: router,
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(
          context,
        ).copyWith(textScaler: TextScaler.linear(textScale)),
        child: child!,
      ),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
    ),
  );
}

void main() {
  testWidgets('arrears dashboard fits phone, tablet and enlarged text', (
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
      await tester.pumpWidget(_app(initial: '/arrears', textScale: 1.5));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
    }
  });

  testWidgets('arrears dashboard shows total outstanding and ageing', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1024, 2000);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(_app(initial: '/arrears'));
    await tester.pumpAndSettle();

    expect(find.text('Arrears dashboard'), findsNWidgets(2));
    expect(find.text('Total outstanding'), findsOneWidget);
    expect(find.text('6000.00 KES'), findsWidgets);
    expect(find.text('31-60 days'), findsOneWidget);
  });

  testWidgets('dashboard shows an error state when the summary fails', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1024, 2000);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(_app(initial: '/arrears', summaryError: true));
    await tester.pumpAndSettle();

    expect(find.textContaining('Failed to load arrears'), findsOneWidget);
  });

  testWidgets('my-arrears shows empty state when there are no invoices', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1024, 2000);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    // Override invoices to an empty list via a dedicated provider scope.
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          myArrearsProvider.overrideWith((ref) async => _summary),
          arrearsInvoicesProvider.overrideWith(
            (ref, arg) async => <ArrearsInvoiceModel>[],
          ),
        ],
        child: MaterialApp.router(
          routerConfig: GoRouter(
            initialLocation: '/my-arrears',
            routes: [
              GoRoute(
                path: '/my-arrears',
                builder: (_, __) => const MyArrearsPage(),
              ),
            ],
          ),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('No outstanding invoices.'), findsOneWidget);
  });

  testWidgets(
    'tenant invoice detail shows promise controls, dispute, history and reminders',
    (tester) async {
      tester.view.physicalSize = const Size(1024, 2400);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(_app(initial: '/my-arrears'));
      await tester.pumpAndSettle();

      expect(find.text('INV-1'), findsOneWidget);
      await tester.tap(find.text('INV-1'));
      await tester.pumpAndSettle();

      expect(find.text('Outstanding 6000.00 KES · 31_60'), findsOneWidget);
      expect(find.text('5000.00 KES · partially_fulfilled'), findsOneWidget);
      expect(find.text('incorrect_amount'), findsOneWidget);
      // Payment history + reminder history sections render.
      expect(find.text('Payment history'), findsOneWidget);
      expect(find.text('4000.00'), findsOneWidget);
      expect(find.text('Reminder history'), findsOneWidget);
      expect(find.text('overdue_30'), findsOneWidget);
      // Promise accept + dispute withdraw controls are present.
      expect(find.byTooltip('Accept'), findsOneWidget);
      expect(find.widgetWithText(TextButton, 'Withdraw'), findsOneWidget);
    },
  );
}
