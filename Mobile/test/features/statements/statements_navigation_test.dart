// Task 14.6 — landlord statements Flutter workflow/navigation tests.
import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/statements/data/datasources/statements_remote_datasource.dart';
import 'package:get_keja_mobile/features/statements/data/models/statement_models.dart';
import 'package:get_keja_mobile/features/statements/presentation/pages/statements_dashboard_page.dart';
import 'package:get_keja_mobile/features/statements/presentation/pages/statement_period_page.dart';
import 'package:get_keja_mobile/features/statements/presentation/pages/statement_detail_page.dart';
import 'package:get_keja_mobile/features/statements/presentation/pages/statement_transactions_page.dart';
import 'package:get_keja_mobile/features/statements/presentation/pages/statement_history_page.dart';
import 'package:get_keja_mobile/features/statements/presentation/state/statements_provider.dart';
import 'package:get_keja_mobile/features/messaging/presentation/state/messaging_state.dart';
import 'package:get_keja_mobile/features/notifications/presentation/state/notification_state.dart';

class _FakeStatements extends StatementsRemoteDataSource {
  _FakeStatements() : super(Dio());
  bool dashboardPending = false;
  int generateCalls = 0;
  String? lastDownload;
  StatementDashboard dashboardModel = StatementDashboard.fromJson(
    <String, dynamic>{
      'totals': <Map<String, dynamic>>[
        <String, dynamic>{
          'currency': 'KES',
          'rentInvoiced': 10000,
          'rentReceived': 6000,
          'outstandingRent': 4000,
          'expensesRecognized': 3000,
          'supplierPayments': 1000,
          'outstandingPayables': 2000,
          'unapplied': 0,
        },
      ],
      'arrears': <Map<String, dynamic>>[],
      'byProperty': <Map<String, dynamic>>[
        <String, dynamic>{
          'propertyId': 'p1',
          'propertyName': 'Court A',
          'byCurrency': <Map<String, dynamic>>[
            <String, dynamic>{
              'currency': 'KES',
              'invoiced': 10000,
              'expensesRecognized': 3000,
            },
          ],
        },
      ],
      'topExpenseCategories': <Map<String, dynamic>>[
        <String, dynamic>{'category': 'other', 'amount': 3000},
      ],
      'reconciliation': 'balanced',
    },
  );

  @override
  Future<StatementDashboard> dashboard({String? propertyId}) async {
    if (dashboardPending) return Completer<StatementDashboard>().future;
    return dashboardModel;
  }

  @override
  Future<StatementSnapshot> preview({
    required String scope,
    String? propertyId,
    required String preset,
    Map<String, String>? custom,
  }) async => StatementSnapshot.fromJson(<String, dynamic>{
    'reference': 'FS-PREVIEW',
    'scope': scope,
    'propertyName': 'Court A',
    'period': <String, dynamic>{
      'start': '2026-11-01',
      'endExclusive': '2026-12-01',
    },
    'generatedAt': '2026-11-27T00:00:00Z',
    'status': 'preview',
    'version': 0,
    'currencies': <Map<String, dynamic>>[
      <String, dynamic>{
        'currency': 'KES',
        'opening': <String, dynamic>{
          'receivables': 0,
          'payables': 0,
          'cash': 0,
          'unapplied': 0,
        },
        'period': <String, dynamic>{
          'rentInvoiced': 10000,
          'rentReceived': 6000,
          'expensesRecognized': 3000,
          'supplierPayments': 1000,
        },
        'closing': <String, dynamic>{
          'receivables': 4000,
          'payables': 2000,
          'cash': 5000,
          'unapplied': 0,
        },
      },
    ],
    'arrears': <Map<String, dynamic>>[],
    'reconciliation': <String, dynamic>{
      'status': 'balanced',
      'checks': <Map<String, dynamic>>[],
      'openExceptions': 0,
    },
    'transactions': <Map<String, dynamic>>[],
  });
  @override
  Future<Map<String, dynamic>> generate({
    required String scope,
    String? propertyId,
    required String preset,
    Map<String, String>? custom,
    String? correctionReason,
  }) async {
    generateCalls++;
    return <String, dynamic>{
      'id': 's1',
      'reference': 'FS-1',
      'version': 1,
      'status': 'issued',
      'reconciliation': 'balanced',
    };
  }

  @override
  Future<List<StatementSummary>> history({
    String? propertyId,
    int limit = 50,
    int offset = 0,
  }) async => <StatementSummary>[];
  @override
  Future<StatementDetail> detail(String id) async =>
      StatementDetail.fromJson(<String, dynamic>{
        'id': id,
        'reference': 'FS-1',
        'status': 'issued',
        'version': 1,
        'reconciliationStatus': 'balanced',
        'snapshot': <String, dynamic>{
          'reference': 'FS-1',
          'scope': 'property',
          'propertyName': 'Court A',
          'period': <String, dynamic>{
            'start': '2026-11-01',
            'endExclusive': '2026-12-01',
          },
          'generatedAt': '2026-11-27T00:00:00Z',
          'status': 'issued',
          'version': 1,
          'currencies': <Map<String, dynamic>>[
            <String, dynamic>{
              'currency': 'KES',
              'opening': <String, dynamic>{
                'receivables': 0,
                'payables': 0,
                'cash': 0,
                'unapplied': 0,
              },
              'period': <String, dynamic>{
                'rentInvoiced': 10000,
                'rentReceived': 6000,
                'expensesRecognized': 3000,
                'supplierPayments': 1000,
              },
              'closing': <String, dynamic>{
                'receivables': 4000,
                'payables': 2000,
                'cash': 5000,
                'unapplied': 0,
              },
            },
          ],
          'arrears': <Map<String, dynamic>>[],
          'reconciliation': <String, dynamic>{
            'status': 'balanced',
            'checks': <Map<String, dynamic>>[
              <String, dynamic>{
                'name': 'cash-movement',
                'currency': 'KES',
                'status': 'balanced',
                'difference': 0,
              },
            ],
            'openExceptions': 0,
          },
          'transactions': <Map<String, dynamic>>[],
        },
      });
  @override
  Future<List<StatementTransactionModel>> transactions(
    String id, {
    String? type,
    int limit = 100,
    int offset = 0,
  }) async => <StatementTransactionModel>[
    StatementTransactionModel.fromJson(<String, dynamic>{
      'date': '2026-11-15',
      'description': 'Invoice INV-1',
      'category': 'income',
      'debit': 10000,
      'credit': 0,
      'currency': 'KES',
      'sourceType': 'invoice',
      'sourceId': 'i1',
    }),
  ];
  @override
  Future<Map<String, dynamic>> reconciliation(String id) async =>
      <String, dynamic>{
        'status': 'balanced',
        'checks': <dynamic>[],
        'openExceptions': 0,
      };
  @override
  Future<List<int>> download(String id, String format) async {
    lastDownload = format;
    return <int>[1, 2, 3];
  }
}

Widget _routerApp(
  _FakeStatements fake, {
  String initial = '/landlord/financials',
  Locale? locale,
  double textScale = 1,
}) {
  final router = GoRouter(
    initialLocation: initial,
    routes: [
      GoRoute(
        path: '/landlord/financials',
        builder: (_, __) => const StatementsDashboardPage(),
      ),
      GoRoute(
        path: '/landlord/financials/period',
        builder: (_, __) => const StatementPeriodPage(),
      ),
      GoRoute(
        path: '/landlord/financials/history',
        builder: (_, __) => const StatementHistoryPage(),
      ),
      GoRoute(
        path: '/landlord/financials/:id/transactions',
        builder: (_, s) =>
            StatementTransactionsPage(id: s.pathParameters['id']!),
      ),
      GoRoute(
        path: '/landlord/financials/:id',
        builder: (_, s) => StatementDetailPage(id: s.pathParameters['id']!),
      ),
    ],
  );
  return ProviderScope(
    overrides: [
      statementsRemoteDataSourceProvider.overrideWithValue(fake),
      messagingUnreadCountProvider.overrideWithValue(const AsyncData<int>(0)),
      unreadCountProvider.overrideWithValue(const AsyncData<int>(0)),
    ],
    child: MaterialApp.router(
      routerConfig: router,
      locale: locale,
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

void _size(WidgetTester tester, {double h = 2400}) {
  tester.view.physicalSize = Size(1024, h);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  testWidgets('financial dashboard fits phone, tablet and enlarged text', (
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
      await tester.pumpWidget(_routerApp(_FakeStatements(), textScale: 1.5));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
    }
  });

  testWidgets('dashboard renders totals and property summary', (tester) async {
    _size(tester);
    final fake = _FakeStatements();
    await tester.pumpWidget(_routerApp(fake));
    await tester.pumpAndSettle();
    expect(find.text('Financial overview'), findsNWidgets(2));
    expect(find.text('Rent invoiced'), findsOneWidget);
    expect(find.text('Court A'), findsOneWidget);
  });

  testWidgets('dashboard shows loading state', (tester) async {
    _size(tester);
    final fake = _FakeStatements()..dashboardPending = true;
    await tester.pumpWidget(_routerApp(fake));
    await tester.pump();
    expect(find.text('Loading'), findsOneWidget);
  });

  testWidgets('history shows empty state', (tester) async {
    _size(tester);
    final fake = _FakeStatements();
    await tester.pumpWidget(
      _routerApp(fake, initial: '/landlord/financials/history'),
    );
    await tester.pumpAndSettle();
    expect(find.text('No statements yet.'), findsOneWidget);
  });

  testWidgets(
    'period selection previews then generates and navigates to detail',
    (tester) async {
      _size(tester);
      final fake = _FakeStatements();
      await tester.pumpWidget(
        _routerApp(fake, initial: '/landlord/financials/period'),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(FilledButton, 'Preview'));
      await tester.pumpAndSettle();
      expect(find.textContaining('FS-PREVIEW'), findsOneWidget);
      await tester.tap(find.widgetWithText(FilledButton, 'Generate'));
      await tester.pumpAndSettle();
      expect(fake.generateCalls, 1);
      expect(find.text('FS-1'), findsOneWidget); // detail page
    },
  );

  testWidgets('detail renders reconciliation and export controls', (
    tester,
  ) async {
    _size(tester);
    final fake = _FakeStatements();
    await tester.pumpWidget(
      _routerApp(fake, initial: '/landlord/financials/s1'),
    );
    await tester.pumpAndSettle();
    expect(find.text('Reconciliation'), findsOneWidget);
    expect(find.widgetWithText(OutlinedButton, 'Export PDF'), findsOneWidget);
    expect(find.widgetWithText(OutlinedButton, 'Export CSV'), findsOneWidget);
    await tester.tap(find.widgetWithText(OutlinedButton, 'Export CSV'));
    await tester.pump();
    expect(fake.lastDownload, 'csv');
  });

  testWidgets('transactions drill-down lists entries', (tester) async {
    _size(tester);
    final fake = _FakeStatements();
    await tester.pumpWidget(
      _routerApp(fake, initial: '/landlord/financials/s1/transactions'),
    );
    await tester.pumpAndSettle();
    expect(find.text('Invoice INV-1'), findsOneWidget);
  });

  testWidgets('Swahili localization is applied', (tester) async {
    _size(tester);
    final fake = _FakeStatements();
    await tester.pumpWidget(_routerApp(fake, locale: const Locale('sw')));
    await tester.pumpAndSettle();
    expect(find.text('Muhtasari wa fedha'), findsNWidgets(2));
  });
}
