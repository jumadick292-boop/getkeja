// Finance remote data source (Task 14.2) — /api/v1/rms/finance.
import 'package:dio/dio.dart';
import 'package:get_keja_mobile/core/api/api_client.dart' show ApiConfig;
import 'package:get_keja_mobile/features/billing/data/models/finance_models.dart';

class FinanceRemoteDataSource {
  FinanceRemoteDataSource(this._dio);
  final Dio _dio;
  String get _basePath => '${ApiConfig.baseUrl}/api/v1/rms/finance';

  Map<String, dynamic> _unwrap(dynamic data) {
    if (data is Map<String, dynamic>) {
      final inner = data['data'];
      if (inner is Map<String, dynamic>) return inner;
      return data;
    }
    return <String, dynamic>{};
  }

  List<T> _mapList<T>(dynamic data, T Function(Map<String, dynamic>) fromJson) {
    if (data is! List) return <T>[];
    return data
        .whereType<Map<String, dynamic>>()
        .map(fromJson)
        .toList(growable: false);
  }

  Future<List<AllocationModel>> listAllocations(String invoiceId) async {
    final r = await _dio.get<Map<String, dynamic>>(
      '$_basePath/invoices/$invoiceId/allocations',
    );
    return _mapList(r.data?['data'], AllocationModel.fromJson);
  }

  Future<InvoiceSummaryModel> summary(String invoiceId) async {
    final r = await _dio.get<Map<String, dynamic>>(
      '$_basePath/invoices/$invoiceId/summary',
    );
    return InvoiceSummaryModel.fromJson(_unwrap(r.data));
  }

  Future<List<UnappliedFundModel>> unapplied({
    required String propertyId,
    String? tenantId,
  }) async {
    final r = await _dio.get<Map<String, dynamic>>(
      '$_basePath/unapplied',
      queryParameters: <String, dynamic>{
        'propertyId': propertyId,
        'tenantId': ?tenantId,
      },
    );
    return _mapList(r.data?['data'], UnappliedFundModel.fromJson);
  }

  Future<AllocationResultModel> allocate({
    required String paymentId,
    required String invoiceId,
    required num amount,
    String? idempotencyKey,
    String? notes,
  }) async {
    final r = await _dio.post<Map<String, dynamic>>(
      '$_basePath/allocate',
      data: <String, dynamic>{
        'paymentId': paymentId,
        'invoiceId': invoiceId,
        'amount': amount,
        'idempotencyKey': ?idempotencyKey,
        'notes': ?notes,
      },
    );
    return AllocationResultModel.fromJson(_unwrap(r.data));
  }

  Future<void> reverse(String allocationId, String reason) async {
    await _dio.post<Map<String, dynamic>>(
      '$_basePath/allocations/$allocationId/reverse',
      data: <String, dynamic>{'reason': reason},
    );
  }

  Future<Map<String, dynamic>> reconcile(String invoiceId) async {
    final r = await _dio.get<Map<String, dynamic>>(
      '$_basePath/invoices/$invoiceId/reconcile',
    );
    return _unwrap(r.data);
  }
}
