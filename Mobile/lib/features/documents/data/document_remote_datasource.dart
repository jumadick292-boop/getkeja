import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';

class DocumentRemoteDataSource {
  DocumentRemoteDataSource(this._dio);
  final Dio _dio;

  String get _base => '${ApiConfig.baseUrl}/api/v1/auth/documents';

  Future<List<Map<String, dynamic>>> list({
    String? propertyId,
    String? tenancyId,
  }) async {
    final response = await _dio.get<dynamic>(
      _base,
      queryParameters: <String, dynamic>{
        if (propertyId != null) 'propertyId': propertyId,
        if (tenancyId != null) 'tenancyId': tenancyId,
      },
    );
    final body = response.data;
    final raw = body is List<dynamic>
        ? body
        : body is Map<String, dynamic>
            ? (body['data'] as List<dynamic>? ?? <dynamic>[])
            : <dynamic>[];
    return raw
        .whereType<Map<String, dynamic>>()
        .toList(growable: false);
  }

  Future<Map<String, dynamic>> create({
    required String propertyId,
    required String title,
    required String type,
    required String fileUrl,
    String? tenancyId,
    String? unitId,
    String? description,
  }) async {
    final response = await _dio.post<Map<String, dynamic>>(
      _base,
      data: <String, dynamic>{
        'propertyId': propertyId,
        'title': title,
        'type': type,
        'fileUrl': fileUrl,
        'visibility': 'participants_only',
        if (tenancyId != null) 'tenancyId': tenancyId,
        if (unitId != null) 'unitId': unitId,
        if (description != null) 'description': description,
      },
    );
    return response.data ?? <String, dynamic>{};
  }

  Future<String> signedUrl(String documentId) async {
    final response = await _dio.get<Map<String, dynamic>>(
      '$_base/$documentId/signed-url',
      queryParameters: const <String, dynamic>{'purpose': 'view'},
    );
    final result = response.data?['signedUrl'] as String?;
    if (result == null || result.isEmpty) {
      throw DioException(
        requestOptions: RequestOptions(path: '$_base/$documentId/signed-url'),
        error: 'Signed URL unavailable',
      );
    }
    return result;
  }

  Future<void> deleteDocument(String documentId) async {
    await _dio.delete<void>('$_base/$documentId');
  }
}

final documentRemoteDataSourceProvider =
    Provider<DocumentRemoteDataSource>((ref) {
  return DocumentRemoteDataSource(ref.watch(apiClientProvider).dio);
});
