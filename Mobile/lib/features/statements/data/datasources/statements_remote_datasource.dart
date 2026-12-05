// Landlord statements remote data source (Task 14.6).
import 'package:dio/dio.dart';
import 'package:get_keja_mobile/core/api/api_client.dart' show ApiConfig;
import 'package:get_keja_mobile/features/statements/data/models/statement_models.dart';

class StatementsRemoteDataSource {
  StatementsRemoteDataSource(this._dio);
  final Dio _dio;
  String get _base => '${ApiConfig.baseUrl}/api/v1/rms/statements';

  Map<String, dynamic> _unwrap(dynamic data) =>
      data is Map<String, dynamic> ? data : <String, dynamic>{};

  Future<StatementDashboard> dashboard({String? propertyId}) async {
    final r = await _dio.get<Map<String, dynamic>>(
      '$_base/dashboard',
      queryParameters: <String, dynamic>{if (propertyId != null) 'propertyId': propertyId},
    );
    return StatementDashboard.fromJson(_unwrap(r.data?['data']));
  }

  Future<StatementSnapshot> preview({
    required String scope,
    String? propertyId,
    required String preset,
    Map<String, String>? custom,
  }) async {
    final base = <String, dynamic>{'scope': scope, 'preset': preset};
    if (propertyId != null) base['propertyId'] = propertyId;
    if (custom != null) base['custom'] = custom;
    final r = await _dio.post<Map<String, dynamic>>('$_base/preview', data: base);
    return StatementSnapshot.fromJson(_unwrap(r.data?['data']));
  }

  Future<Map<String, dynamic>> generate({
    required String scope,
    String? propertyId,
    required String preset,
    Map<String, String>? custom,
    String? correctionReason,
  }) async {
    final body = <String, dynamic>{'scope': scope, 'preset': preset};
    if (propertyId != null) body['propertyId'] = propertyId;
    if (custom != null) body['custom'] = custom;
    if (correctionReason != null) body['correctionReason'] = correctionReason;
    final r = await _dio.post<Map<String, dynamic>>('$_base', data: body);
    return _unwrap(r.data?['data']);
  }

  Future<List<StatementSummary>> history({String? propertyId, int limit = 50, int offset = 0}) async {
    final r = await _dio.get<Map<String, dynamic>>('$_base', queryParameters: <String, dynamic>{
      if (propertyId != null) 'propertyId': propertyId,
      'limit': limit,
      'offset': offset,
    });
    final data = r.data?['data'];
    if (data is! List) return <StatementSummary>[];
    return data.whereType<Map<String, dynamic>>().map(StatementSummary.fromJson).toList(growable: false);
  }

  Future<StatementDetail> detail(String id) async {
    const extra = <String, dynamic>{};
    final r = await _dio.get<Map<String, dynamic>>('$_base/$id', queryParameters: extra);
    return StatementDetail.fromJson(_unwrap(r.data?['data']));
  }

  Future<List<StatementTransactionModel>> transactions(String id, {String? type, int limit = 100, int offset = 0}) async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/$id/transactions', queryParameters: <String, dynamic>{
      if (type != null) 'type': type,
      'limit': limit,
      'offset': offset,
    });
    final data = r.data?['data'];
    if (data is! List) return <StatementTransactionModel>[];
    return data.whereType<Map<String, dynamic>>().map(StatementTransactionModel.fromJson).toList(growable: false);
  }

  Future<Map<String, dynamic>> reconciliation(String id) async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/$id/reconciliation');
    return _unwrap(r.data?['data']);
  }

  /// Download a statement export (secure, authorized). Returns raw bytes.
  Future<List<int>> download(String id, String format) async {
    final r = await _dio.get<List<int>>(
      '$_base/$id/export',
      queryParameters: <String, dynamic>{'format': format},
      options: Options(responseType: ResponseType.bytes),
    );
    return r.data ?? <int>[];
  }
}