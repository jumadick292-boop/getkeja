// Reconciliation & receipts remote data source (Task 14.3).
import 'package:dio/dio.dart';
import 'package:get_keja_mobile/core/api/api_client.dart' show ApiConfig;
import 'package:get_keja_mobile/features/reconciliation/data/models/reconciliation_models.dart';

class ReconciliationRemoteDataSource {
  ReconciliationRemoteDataSource(this._dio);
  final Dio _dio;
  String get _base => '${ApiConfig.baseUrl}/api/v1/rms/finance';

  List<T> _list<T>(dynamic data, T Function(Map<String, dynamic>) fromJson) {
    if (data is! List) return <T>[];
    return data.whereType<Map<String, dynamic>>().map(fromJson).toList(growable: false);
  }

  Future<List<ReconciliationBatchModel>> listBatches() async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/reconciliation/batches');
    return _list(r.data?['data'], ReconciliationBatchModel.fromJson);
  }

  Future<List<ReconciliationExceptionModel>> listExceptions({String? status}) async {
    final r = await _dio.get<Map<String, dynamic>>(
      '$_base/reconciliation/exceptions',
      queryParameters: <String, dynamic>{if (status != null) 'status': status},
    );
    return _list(r.data?['data'], ReconciliationExceptionModel.fromJson);
  }

  Future<List<ReceiptModel>> listReceipts({String? propertyId}) async {
    final r = await _dio.get<Map<String, dynamic>>(
      '$_base/receipts',
      queryParameters: <String, dynamic>{if (propertyId != null) 'propertyId': propertyId},
    );
    return _list(r.data?['data'], ReceiptModel.fromJson);
  }

  Future<ReceiptModel> getReceipt(String receiptId) async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/receipts/$receiptId');
    final data = r.data?['data'];
    return ReceiptModel.fromJson(data is Map<String, dynamic> ? data : <String, dynamic>{});
  }
}