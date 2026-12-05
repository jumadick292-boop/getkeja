// Widget tests for property expenses (Task 14.5).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/expenses/data/models/expense_models.dart';
import 'package:get_keja_mobile/features/expenses/presentation/pages/expenses_dashboard_page.dart';
import 'package:get_keja_mobile/features/expenses/presentation/pages/expense_detail_page.dart';
import 'package:get_keja_mobile/features/expenses/presentation/state/expenses_provider.dart';
import 'package:get_keja_mobile/features/messaging/presentation/state/messaging_state.dart';
import 'package:get_keja_mobile/features/notifications/presentation/state/notification_state.dart';

final _expense = ExpenseModel.fromJson(<String, dynamic>{
  'id': 'e1',
  'propertyId': 'p1',
  'description': 'Repair',
  'amount': 10000,
  'currency': 'KES',
  'status': 'approved',
  'expenseDate': '2026-11-01',
});

final _detail = ExpenseDetailModel.fromJson(<String, dynamic>{
  'expense': {
    'id': 'e1',
    'propertyId': 'p1',
    'description': 'Repair',
    'amount': 10000,
    'currency': 'KES',
    'status': 'partially_paid',
    'expenseDate': '2026-11-01',
  },
  'payments': [
    {
      'id': 'pay1',
      'amount': 4000,
      'currency': 'KES',
      'paymentMethod': 'cash',
      'paymentDate': '2026-11-02',
      'status': 'completed',
    },
  ],
  'totalPaid': 4000,
  'outstanding': 6000,
});

final _reports = ExpenseReportsModel.fromJson(<String, dynamic>{
  'paidOutstanding': [
    {'currency': 'KES', 'total': 10000, 'paid': 4000, 'outstanding': 6000},
  ],
});

Widget _app({
  String initial = '/landlord/billing/expenses',
  bool empty = false,
  bool error = false,
  double textScale = 1,
}) {
  final router = GoRouter(
    initialLocation: initial,
    routes: [
      GoRoute(
        path: '/landlord/billing/expenses',
        builder: (_, __) => const ExpensesDashboardPage(propertyId: 'p1'),
      ),
      GoRoute(
        path: '/landlord/billing/expenses/:id',
        builder: (_, s) => ExpenseDetailPage(id: s.pathParameters['id']!),
      ),
    ],
  );
  return ProviderScope(
    overrides: [
      messagingUnreadCountProvider.overrideWithValue(const AsyncData<int>(0)),
      unreadCountProvider.overrideWithValue(const AsyncData<int>(0)),
      expensesListProvider.overrideWith(
        (ref, arg) => empty
            ? Future<List<ExpenseModel>>.value(<ExpenseModel>[])
            : error
            ? Future<List<ExpenseModel>>.error(StateError('boom'))
            : Future<List<ExpenseModel>>.value(<ExpenseModel>[_expense]),
      ),
      expenseReportsProvider.overrideWith((ref, arg) async => _reports),
      expenseDetailProvider.overrideWith((ref, arg) async => _detail),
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
  testWidgets('expenses dashboard fits phone, tablet and enlarged text', (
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
      await tester.pumpWidget(_app(textScale: 1.5));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
    }
  });

  testWidgets('dashboard shows totals and expense list', (tester) async {
    tester.view.physicalSize = const Size(1024, 2000);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(_app());
    await tester.pumpAndSettle();

    expect(find.text('Property expenses'), findsNWidgets(2));
    expect(find.text('Total expenses'), findsOneWidget);
    expect(find.text('Repair'), findsOneWidget);
    expect(find.textContaining('Approved'), findsOneWidget);
  });

  testWidgets('dashboard shows empty state', (tester) async {
    tester.view.physicalSize = const Size(1024, 2000);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(_app(empty: true));
    await tester.pumpAndSettle();
    expect(find.text('No expenses yet.'), findsOneWidget);
  });

  testWidgets('dashboard shows error state', (tester) async {
    tester.view.physicalSize = const Size(1024, 2000);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(_app(error: true));
    await tester.pumpAndSettle();
    expect(find.textContaining('Failed to load expenses'), findsWidgets);
  });

  testWidgets('detail shows status, totals and payment history', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1024, 2400);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(_app(initial: '/landlord/billing/expenses/e1'));
    await tester.pumpAndSettle();

    expect(find.text('Repair'), findsOneWidget);
    expect(find.textContaining('Partially paid'), findsOneWidget);
    expect(find.text('Payment history'), findsOneWidget);
    expect(find.text('4000.00 KES'), findsOneWidget);
    expect(
      find.widgetWithText(OutlinedButton, 'Record payment'),
      findsOneWidget,
    );
  });
}
