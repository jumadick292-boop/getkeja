import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/moving/data/datasources/moving_remote_datasource.dart';
import 'package:get_keja_mobile/features/moving/presentation/pages/moving_invoices_page.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';
import 'package:get_keja_mobile/features/notifications/presentation/pages/notifications_page.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter(this.invoices);
  final List<Map<String, dynamic>> invoices;
  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<List<int>>? requestStreamFuture, Future<void>? cancelFuture) async {
    return ResponseBody.fromString(
      jsonEncode(<String, dynamic>{'success': true, 'data': invoices}),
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

void main() {
  testWidgets('customer moving invoices list renders', (tester) async {
    final dio = _dio(_Adapter(<Map<String, dynamic>>[
      <String, dynamic>{'id': 'i1', 'invoiceNumber': 'MOV-1', 'status': 'issued', 'amountOutstanding': '20000', 'currency': 'KES'},
    ]));
    await tester.pumpWidget(
      ProviderScope(
        overrides: [movingRemoteDataSourceProvider.overrideWithValue(MovingRemoteDataSource(dio))],
        child: const MaterialApp(home: MovingInvoicesPage()),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('MOV-1'), findsOneWidget);
    expect(find.textContaining('outstanding 20000'), findsOneWidget);
  });

  test('deep links map invoice/payment/receipt to app routes', () {
    expect(notificationDeepLinkToPath('getkeja://tenant/payments/invoices/abc'), '/moving/invoices/abc');
    expect(notificationDeepLinkToPath('getkeja://invoice/abc'), '/moving/invoices/abc');
    expect(notificationDeepLinkToPath('getkeja://payment/xyz'), '/tenant/payments/receipts');
    expect(notificationDeepLinkToPath('getkeja://marketplace/requests/r1'), '/marketplace/requests/r1');
  });
}