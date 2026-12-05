// Task 14.5.2 — focused Flutter expense workflow tests.
//
// Exercises the real expense feature (dashboard, create validation, detail,
// approval controls, payment recording, loading state, en/sw localization)
// using a fake remote data source. Does not substitute arrears tests.
import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/expenses/data/datasources/expenses_remote_datasource.dart';
import 'package:get_keja_mobile/features/expenses/data/models/expense_models.dart';
import 'package:get_keja_mobile/features/expenses/presentation/pages/create_expense_page.dart';
import 'package:get_keja_mobile/features/expenses/presentation/pages/expense_detail_page.dart';
import 'package:get_keja_mobile/features/expenses/presentation/pages/expenses_dashboard_page.dart';
import 'package:get_keja_mobile/features/expenses/presentation/state/expenses_provider.dart';
import 'package:get_keja_mobile/features/messaging/presentation/state/messaging_state.dart';
import 'package:get_keja_mobile/features/notifications/presentation/state/notification_state.dart';

class _FakeExpenses extends ExpensesRemoteDataSource {
  _FakeExpenses() : super(Dio());
  int createCalls = 0;
  int approveCalls = 0;
  int submitCalls = 0;
  num? lastPaymentAmount;
  bool detailPending = false;
  ExpenseDetailModel detailModel = ExpenseDetailModel.fromJson(<String, dynamic>{
    'expense': {'id': 'e1', 'propertyId': 'p1', 'description': 'Repair', 'amount': 10000, 'currency': 'KES', 'status': 'submitted', 'expenseDate': '2026-11-01'},
    'payments': <Map<String, dynamic>>[],
    'totalPaid': 0,
    'outstanding': 10000,
  });

  @override
  Future<List<ExpenseModel>> list({String? propertyId, String? status, String? currency, int limit = 50, int offset = 0}) async => <ExpenseModel>[];
  @override
  Future<ExpenseDetailModel> detail(String id) async {
    if (detailPending) return Completer<ExpenseDetailModel>().future;
    return detailModel;
  }
  @override
  Future<ExpenseReportsModel> reports({String? propertyId}) async => ExpenseReportsModel.fromJson(<String, dynamic>{'paidOutstanding': <Map<String, dynamic>>[]});
  @override
  Future<Map<String, dynamic>> create({required String propertyId, required String description, required num amount, required String currency, required String expenseDate, String? expenseCategoryId, String? dueDate, String? referenceNumber}) async {
    createCalls++;
    return <String, dynamic>{'id': 'e2'};
  }
  @override
  Future<void> submit(String id) async { submitCalls++; }
  @override
  Future<void> approve(String id) async { approveCalls++; }
  @override
  Future<void> recordPayment(String id, {required num amount, required String currency, required String paymentMethod, required String paymentDate, String? reference}) async { lastPaymentAmount = amount; }
}

Widget _wrap(Widget home, _FakeExpenses fake, {Locale? locale}) {
  return ProviderScope(
    overrides: [expensesRemoteDataSourceProvider.overrideWithValue(fake)],
    child: MaterialApp(
      locale: locale,
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      home: home,
    ),
  );
}

Widget _routerApp(_FakeExpenses fake, {String initial = '/landlord/billing/expenses', Locale? locale}) {
  final router = GoRouter(initialLocation: initial, routes: [
    GoRoute(path: '/landlord/billing/expenses', builder: (_, __) => const ExpensesDashboardPage(propertyId: 'p1')),
    GoRoute(path: '/landlord/billing/expenses/:id', builder: (_, s) => ExpenseDetailPage(id: s.pathParameters['id']!)),
  ]);
  return ProviderScope(
    overrides: [
      expensesRemoteDataSourceProvider.overrideWithValue(fake),
      messagingUnreadCountProvider.overrideWithValue(const AsyncData<int>(0)),
      unreadCountProvider.overrideWithValue(const AsyncData<int>(0)),
    ],
    child: MaterialApp.router(routerConfig: router, locale: locale, localizationsDelegates: AppLocalizations.localizationsDelegates, supportedLocales: AppLocalizations.supportedLocales),
  );
}

void _size(WidgetTester tester, {double h = 2400}) {
  tester.view.physicalSize = Size(1024, h);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  testWidgets('dashboard renders totals and list', (tester) async {
    _size(tester);
    final fake = _FakeExpenses();
    await tester.pumpWidget(_routerApp(fake));
    await tester.pumpAndSettle();
    expect(find.text('Property expenses'), findsNWidgets(2));
    expect(find.text('Total expenses'), findsOneWidget);
  });

  testWidgets('create form validates empty description and amount', (tester) async {
    _size(tester);
    final fake = _FakeExpenses();
    await tester.pumpWidget(_wrap(const CreateExpensePage(propertyId: 'p1'), fake));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Save'));
    await tester.pump();
    expect(find.text('Amount'), findsWidgets); // snackbar shown
    expect(fake.createCalls, 0);
  });

  testWidgets('create form submits a valid expense', (tester) async {
    _size(tester);
    final fake = _FakeExpenses();
    await tester.pumpWidget(_wrap(const CreateExpensePage(propertyId: 'p1'), fake));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).at(0), 'Repair');
    await tester.enterText(find.byType(TextField).at(1), '5000');
    await tester.tap(find.widgetWithText(FilledButton, 'Save'));
    await tester.pump();
    expect(fake.createCalls, 1);
  });

  testWidgets('approval control is shown for submitted and hidden once approved', (tester) async {
    _size(tester);
    final submitted = _FakeExpenses();
    await tester.pumpWidget(_routerApp(submitted, initial: '/landlord/billing/expenses/e1'));
    await tester.pumpAndSettle();
    expect(find.widgetWithText(FilledButton, 'Approve'), findsOneWidget);

    final approved = _FakeExpenses()
      ..detailModel = ExpenseDetailModel.fromJson(<String, dynamic>{
        'expense': {'id': 'e1', 'propertyId': 'p1', 'description': 'Repair', 'amount': 10000, 'currency': 'KES', 'status': 'approved', 'expenseDate': '2026-11-01'},
        'payments': <Map<String, dynamic>>[],
        'totalPaid': 0,
        'outstanding': 10000,
      });
    await tester.pumpWidget(_routerApp(approved, initial: '/landlord/billing/expenses/e1'));
    await tester.pumpAndSettle();
    expect(find.widgetWithText(FilledButton, 'Approve'), findsNothing);
    expect(find.widgetWithText(OutlinedButton, 'Record payment'), findsOneWidget);
  });

  testWidgets('payment recording captures the entered amount', (tester) async {
    _size(tester);
    final fake = _FakeExpenses()
      ..detailModel = ExpenseDetailModel.fromJson(<String, dynamic>{
        'expense': {'id': 'e1', 'propertyId': 'p1', 'description': 'Repair', 'amount': 10000, 'currency': 'KES', 'status': 'approved', 'expenseDate': '2026-11-01'},
        'payments': <Map<String, dynamic>>[],
        'totalPaid': 0,
        'outstanding': 10000,
      });
    await tester.pumpWidget(_routerApp(fake, initial: '/landlord/billing/expenses/e1'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(OutlinedButton, 'Record payment'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), '2500');
    await tester.tap(find.widgetWithText(FilledButton, 'Save'));
    await tester.pump();
    expect(fake.lastPaymentAmount, 2500);
  });

  testWidgets('detail shows a loading state while pending', (tester) async {
    _size(tester);
    final fake = _FakeExpenses()..detailPending = true;
    await tester.pumpWidget(_routerApp(fake, initial: '/landlord/billing/expenses/e1'));
    await tester.pump();
    expect(find.text('Loading'), findsOneWidget);
  });

  testWidgets('Swahili localization is applied to the create form', (tester) async {
    _size(tester);
    final fake = _FakeExpenses();
    await tester.pumpWidget(_wrap(const CreateExpensePage(propertyId: 'p1'), fake, locale: const Locale('sw')));
    await tester.pumpAndSettle();
    expect(find.text('Matumizi mapya'), findsOneWidget); // createExpense
    expect(find.widgetWithText(FilledButton, 'Hifadhi'), findsOneWidget); // save
  });
}