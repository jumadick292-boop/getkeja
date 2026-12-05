import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/billing/data/datasources/finance_remote_datasource.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter(this.onFetch);

  final Future<ResponseBody> Function(RequestOptions options) onFetch;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) {
    return onFetch(options);
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  test('requests unapplied funds with a managed property scope', () async {
    late RequestOptions request;
    final dio = Dio()
      ..httpClientAdapter = _Adapter((options) async {
        request = options;
        return ResponseBody.fromString(
          jsonEncode(<String, dynamic>{'data': <dynamic>[]}),
          200,
          headers: <String, List<String>>{
            Headers.contentTypeHeader: <String>[Headers.jsonContentType],
          },
        );
      });

    await FinanceRemoteDataSource(dio).unapplied(propertyId: 'property-1');

    expect(request.path, endsWith('/rms/finance/unapplied'));
    expect(request.queryParameters['propertyId'], 'property-1');
    expect(request.queryParameters.containsKey('tenantId'), isFalse);
  });
}
