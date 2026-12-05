// Property expenses remote data source (Task 14.5).
import 'package:dio/dio.dart';
import 'package:get_keja_mobile/core/api/api_client.dart' show ApiConfig;
import 'package:get_keja_mobile/features/expenses/data/models/expense_models.dart';

class ExpensesRemoteDataSource {
  ExpensesRemoteDataSource(this._dio);
  final Dio _dio;
  String get _base => '${ApiConfig.baseUrl}/api/v1/rms/expenses';

  List<T> _list<T>(dynamic data, T Function(Map<String, dynamic>) fromJson) {
    if (data is! List) return <T>[];
    return data.whereType<Map<String, dynamic>>().map(fromJson).toList(growable: false);
  }

  Map<String, dynamic> _unwrap(dynamic data) =>
      data is Map<String, dynamic> ? data : <String, dynamic>{};

  Future<List<ExpenseModel>> list({String? propertyId, String? status, String? currency, int limit = 50, int offset = 0}) async {
    final r = await _dio.get<Map<String, dynamic>>('$_base', queryParameters: <String, dynamic>{
      if (propertyId != null) 'propertyId': propertyId,
      if (status != null) 'status': status,
      if (currency != null) 'currency': currency,
      'limit': limit,
      'offset': offset,
    });
    return _list(r.data?['data'], ExpenseModel.fromJson);
  }

  Future<ExpenseDetailModel> detail(String id) async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/$id');
    return ExpenseDetailModel.fromJson(_unwrap(r.data?['data']));
  }

  Future<ExpenseReportsModel> reports({String? propertyId}) async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/reports', queryParameters: <String, dynamic>{
      if (propertyId != null) 'propertyId': propertyId,
    });
    return ExpenseReportsModel.fromJson(_unwrap(r.data?['data']));
  }

  Future<Map<String, dynamic>> create({
    required String propertyId,
    required String description,
    required num amount,
    required String currency,
    required String expenseDate,
    String? expenseCategoryId,
    String? dueDate,
    String? referenceNumber,
  }) async {
    final r = await _dio.post<Map<String, dynamic>>('$_base', data: <String, dynamic>{
      'propertyId': propertyId,
      'description': description,
      'amount': amount,
      'currency': currency,
      'expenseDate': expenseDate,
      if (expenseCategoryId != null) 'expenseCategoryId': expenseCategoryId,
      if (dueDate != null) 'dueDate': dueDate,
      if (referenceNumber != null) 'referenceNumber': referenceNumber,
    });
    return _unwrap(r.data?['data']);
  }

  Future<void> submit(String id) async {
    await _dio.post<Map<String, dynamic>>('$_base/$id/submit');
  }

  Future<void> approve(String id) async {
    await _dio.post<Map<String, dynamic>>('$_base/$id/approve');
  }

  Future<void> reject(String id, String reason) async {
    await _dio.post<Map<String, dynamic>>('$_base/$id/reject', data: <String, dynamic>{'reason': reason});
  }

  Future<void> recordPayment(String id, {
    required num amount,
    required String currency,
    required String paymentMethod,
    required String paymentDate,
    String? reference,
  }) async {
    await _dio.post<Map<String, dynamic>>('$_base/$id/payments', data: <String, dynamic>{
      'amount': amount,
      'currency': currency,
      'paymentMethod': paymentMethod,
      'paymentDate': paymentDate,
      if (reference != null) 'reference': reference,
    });
  }
}