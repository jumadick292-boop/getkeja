// Task 14.19-R2 — moving request wizard + quotation screens widget tests.
// Uses a Dio HttpClientAdapter fake at the datasource boundary.
import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/moving/data/datasources/moving_remote_datasource.dart';
import 'package:get_keja_mobile/features/moving/presentation/pages/moving_request_wizard_page.dart';
import 'package:get_keja_mobile/features/moving/presentation/pages/moving_quotation_inbox_page.dart';
import 'package:get_keja_mobile/features/moving/presentation/pages/moving_quotation_history_page.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/features/marketplace/data/datasources/marketplace_remote_datasource.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/state/marketplace_state.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter({this.quotes = const <Map<String, dynamic>>[], this.history, this.createId = 'req-1'});
  final List<Map<String, dynamic>> quotes;
  final Map<String, dynamic>? history;
  final String createId;

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<List<int>>? requestStreamFuture, Future<void>? cancelFuture) async {
    Object data;
    if (options.path.endsWith('/marketplace/quotations')) {
      data = quotes;
    } else if (options.path.contains('/history')) {
      data = history ?? <String, dynamic>{'versions': <Map<String, dynamic>>[], 'items': <Map<String, dynamic>>[]};
    } else if (options.path.endsWith('/marketplace/requests') && options.method == 'POST') {
      data = <String, dynamic>{'id': createId};
    } else if (options.path.endsWith('/marketplace/requests')) {
      data = <String, dynamic>{'rows': <Map<String, dynamic>>[], 'total': 0};
    } else {
      data = <String, dynamic>{};
    }
    return ResponseBody.fromString(
      jsonEncode(<String, dynamic>{'success': true, 'data': data}),
      200,
      headers: <String, List<String>>{Headers.contentTypeHeader: <String>['application/json']},
    );
  }

  @override
  void close({bool force = false}) {}
}

Dio _dio(_Adapter a) => Dio()
  ..httpClientAdapter = a
  ..options.baseUrl = 'https://api.test';

Widget _wrap(Widget child, _Adapter a) {
  final dio = _dio(a);
  final router = GoRouter(
    initialLocation: '/',
    routes: [
      GoRoute(path: '/', builder: (_, __) => child),
      GoRoute(path: '/marketplace/requests/:id', builder: (_, __) => const Scaffold(body: Text('request detail'))),
    ],
  );
  return ProviderScope(
    overrides: [
      movingRemoteDataSourceProvider.overrideWithValue(MovingRemoteDataSource(dio)),
      marketplaceRemoteDataSourceProvider.overrideWithValue(MarketplaceRemoteDataSource(dio)),
    ],
    child: MaterialApp.router(routerConfig: router),
  );
}

void main() {
  testWidgets('wizard starts on pickup step and validates address', (tester) async {
    await tester.pumpWidget(_wrap(const MovingRequestWizardPage(), _Adapter()));
    await tester.pumpAndSettle();
    expect(find.text('Pickup location'), findsOneWidget);
    // Next without address → validation error.
    await tester.ensureVisible(find.widgetWithText(PrimaryButton, 'Next'));
    await tester.tap(find.widgetWithText(PrimaryButton, 'Next'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Enter a pickup address'), findsOneWidget);
  });

  testWidgets('wizard advances through steps and preserves state', (tester) async {
    await tester.pumpWidget(_wrap(const MovingRequestWizardPage(), _Adapter()));
    await tester.pumpAndSettle();
    // Fill pickup.
    await tester.enterText(find.byType(TextField).first, '12 Pickup Road');
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.widgetWithText(PrimaryButton, 'Next'));
    await tester.tap(find.widgetWithText(PrimaryButton, 'Next'));
    await tester.pumpAndSettle();
    expect(find.text('Destination'), findsWidgets);
    // Fill destination.
    await tester.enterText(find.byType(TextField).first, '34 Dest Road');
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.widgetWithText(PrimaryButton, 'Next'));
    await tester.tap(find.widgetWithText(PrimaryButton, 'Next'));
    await tester.pumpAndSettle();
    expect(find.text('Property & household load'), findsOneWidget);
    // Back preserves pickup.
    await tester.ensureVisible(find.widgetWithText(SecondaryButton, 'Back'));
    await tester.tap(find.widgetWithText(SecondaryButton, 'Back'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.widgetWithText(SecondaryButton, 'Back'));
    await tester.tap(find.widgetWithText(SecondaryButton, 'Back'));
    await tester.pumpAndSettle();
    expect(find.text('12 Pickup Road'), findsOneWidget);
  });

  testWidgets('wizard submits and navigates on success', (tester) async {
    await tester.pumpWidget(_wrap(const MovingRequestWizardPage(), _Adapter(createId: 'req-xyz')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, '12 Pickup Road');
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.widgetWithText(PrimaryButton, 'Next'));
    await tester.tap(find.widgetWithText(PrimaryButton, 'Next'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, '34 Dest Road');
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.widgetWithText(PrimaryButton, 'Next'));
    await tester.tap(find.widgetWithText(PrimaryButton, 'Next'));
    await tester.pumpAndSettle();
    // Property step → Next.
    await tester.ensureVisible(find.widgetWithText(PrimaryButton, 'Next'));
    await tester.tap(find.widgetWithText(PrimaryButton, 'Next'));
    await tester.pumpAndSettle();
    // Schedule step: set date.
    await tester.enterText(find.byType(TextField).first, '2026-12-15');
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.widgetWithText(PrimaryButton, 'Next'));
    await tester.tap(find.widgetWithText(PrimaryButton, 'Next'));
    await tester.pumpAndSettle();
    // Services step → Next.
    await tester.ensureVisible(find.widgetWithText(PrimaryButton, 'Next'));
    await tester.tap(find.widgetWithText(PrimaryButton, 'Next'));
    await tester.pumpAndSettle();
    expect(find.text('Review & submit'), findsOneWidget);
    await tester.ensureVisible(find.widgetWithText(PrimaryButton, 'Submit'));
    await tester.tap(find.widgetWithText(PrimaryButton, 'Submit'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.byType(MovingRequestWizardPage), findsNothing);
  });

  testWidgets('quotation inbox groups and renders quotations', (tester) async {
    final adapter = _Adapter(quotes: <Map<String, dynamic>>[
      <String, dynamic>{
        'id': 'q1',
        'companyName': 'Acme Movers',
        'status': 'submitted',
        'totalAmount': '20000',
        'currency': 'KES',
        'versionNumber': 1,
        'validUntil': '2026-12-31',
      },
      <String, dynamic>{
        'id': 'q2',
        'companyName': 'Beta Movers',
        'status': 'accepted',
        'totalAmount': '18000',
        'currency': 'KES',
        'versionNumber': 2,
      },
    ]);
    await tester.pumpWidget(_wrap(const MovingQuotationInboxPage(), adapter));
    await tester.pumpAndSettle();
    expect(find.text('Acme Movers'), findsOneWidget);
    expect(find.text('Beta Movers'), findsOneWidget);
    expect(find.text('New'), findsOneWidget);
    expect(find.text('Accepted'), findsOneWidget);
  });

  testWidgets('quotation inbox shows empty state', (tester) async {
    await tester.pumpWidget(_wrap(const MovingQuotationInboxPage(), _Adapter()));
    await tester.pumpAndSettle();
    expect(find.textContaining('No quotations yet'), findsOneWidget);
  });

  testWidgets('revision history renders versions with current badge', (tester) async {
    final adapter = _Adapter(history: <String, dynamic>{
      'versions': <Map<String, dynamic>>[
        <String, dynamic>{'versionNumber': 1, 'status': 'superseded', 'totalAmount': '20000', 'currency': 'KES'},
        <String, dynamic>{'versionNumber': 2, 'status': 'submitted', 'totalAmount': '22000', 'currency': 'KES'},
      ],
      'items': <Map<String, dynamic>>[],
    });
    await tester.pumpWidget(_wrap(const MovingQuotationHistoryPage(quotationId: 'q1'), adapter));
    await tester.pumpAndSettle();
    expect(find.text('Version 1'), findsOneWidget);
    expect(find.text('Version 2'), findsOneWidget);
    expect(find.text('Current'), findsOneWidget);
    expect(find.textContaining('No revision reason'), findsWidgets);
  });
}