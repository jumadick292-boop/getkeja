// Arrears & debt management remote data source (Task 14.4).
import 'package:dio/dio.dart';
import 'package:get_keja_mobile/core/api/api_client.dart' show ApiConfig;
import 'package:get_keja_mobile/features/arrears/data/models/arrears_models.dart';

class ArrearsRemoteDataSource {
  ArrearsRemoteDataSource(this._dio);
  final Dio _dio;
  String get _base => '${ApiConfig.baseUrl}/api/v1/rms/arrears';

  List<T> _list<T>(dynamic data, T Function(Map<String, dynamic>) fromJson) {
    if (data is! List) return <T>[];
    return data.whereType<Map<String, dynamic>>().map(fromJson).toList(growable: false);
  }

  Map<String, dynamic> _unwrap(dynamic data) =>
      data is Map<String, dynamic> ? data : <String, dynamic>{};

  Future<ArrearsSummaryModel> summary({String? propertyId}) async {
    final r = await _dio.get<Map<String, dynamic>>(
      '$_base/summary',
      queryParameters: <String, dynamic>{if (propertyId != null) 'propertyId': propertyId},
    );
    return ArrearsSummaryModel.fromJson(_unwrap(r.data?['data']));
  }

  Future<ArrearsSummaryModel> mine() async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/mine');
    return ArrearsSummaryModel.fromJson(_unwrap(r.data?['data']));
  }

  Future<List<ArrearsInvoiceModel>> listInvoices({String? propertyId}) async {
    final r = await _dio.get<Map<String, dynamic>>(
      '$_base/invoices',
      queryParameters: <String, dynamic>{if (propertyId != null) 'propertyId': propertyId},
    );
    return _list(r.data?['data'], ArrearsInvoiceModel.fromJson);
  }

  Future<ArrearsInvoiceDetailModel> detail(String invoiceId) async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/invoices/$invoiceId');
    return ArrearsInvoiceDetailModel.fromJson(_unwrap(r.data?['data']));
  }

  Future<void> createPromise({
    String? invoiceId,
    required num amount,
    required String currency,
    required String expectedDate,
    String? note,
  }) async {
    await _dio.post<Map<String, dynamic>>('$_base/promises', data: <String, dynamic>{
      if (invoiceId != null) 'invoiceId': invoiceId,
      'amount': amount,
      'currency': currency,
      'expectedDate': expectedDate,
      if (note != null) 'note': note,
    });
  }

  Future<void> respondPromise(String promiseId, String action) async {
    await _dio.post<Map<String, dynamic>>(
        '$_base/promises/$promiseId/respond', data: <String, dynamic>{'action': action});
  }

  Future<void> submitDispute({
    required String invoiceId,
    required String reasonCategory,
    required String explanation,
  }) async {
    await _dio.post<Map<String, dynamic>>('$_base/disputes', data: <String, dynamic>{
      'invoiceId': invoiceId,
      'reasonCategory': reasonCategory,
      'explanation': explanation,
    });
  }

  Future<void> withdrawDispute(String disputeId) async {
    await _dio.post<Map<String, dynamic>>('$_base/disputes/$disputeId/withdraw');
  }

  Future<List<ArrearsReminderModel>> listReminders({String? invoiceId}) async {
    final r = await _dio.get<Map<String, dynamic>>(
      '$_base/reminders',
      queryParameters: <String, dynamic>{if (invoiceId != null) 'invoiceId': invoiceId},
    );
    return _list(r.data?['data'], ArrearsReminderModel.fromJson);
  }
}