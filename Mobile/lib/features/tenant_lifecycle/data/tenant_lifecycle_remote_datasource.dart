// Tenant lifecycle remote datasource.
// Communicates with the /api/v1/tenant backend endpoints added in Task 14.12-R1:
// lifecycle requests, maintenance completion, participants, utilities and
// genuine multipart document upload. Uses the shared Dio client only.
import 'package:dio/dio.dart';
import 'package:get_keja_mobile/core/api/api_client.dart' show ApiConfig;
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';

class TenantLifecycleRemoteDataSource {
  TenantLifecycleRemoteDataSource(this._dio);

  final Dio _dio;

  String get _basePath => '${ApiConfig.baseUrl}/api/v1/tenant';

  AppException _mapError(DioException error) {
    final statusCode = error.response?.statusCode;
    final data = error.response?.data;
    String message = 'Something went wrong. Please try again.';
    if (data is Map && data['message'] is String) {
      message = data['message'] as String;
    } else if (error.message != null) {
      message = error.message!;
    }
    if (statusCode == 401) {
      return UnauthorizedException(message, statusCode: statusCode, originalError: error);
    }
    if (statusCode == 403) {
      return ForbiddenException(message, statusCode: statusCode, originalError: error);
    }
    if (statusCode == 404) {
      return ServerException(message: message, code: 'NOT_FOUND', statusCode: 404, originalError: error);
    }
    if (statusCode == 409) {
      return ServerException(message: message, code: 'CONFLICT', statusCode: 409, originalError: error);
    }
    return ServerException(message: message, statusCode: statusCode ?? 500, originalError: error);
  }

  // ---- Lifecycle requests ----

  Future<List<Map<String, dynamic>>> listLifecycleRequests() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_basePath/lifecycle-requests');
      final raw = response.data?['data'] as List<dynamic>? ?? <dynamic>[];
      return raw.whereType<Map<String, dynamic>>().toList(growable: false);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> createLifecycleRequest({
    required String requestType,
    String? proposedMoveOutDate,
    String? preferredInspectionDate,
    String? message,
  }) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/lifecycle-requests',
        data: <String, dynamic>{
          'requestType': requestType,
          if (proposedMoveOutDate != null) 'proposedMoveOutDate': proposedMoveOutDate,
          if (preferredInspectionDate != null) 'preferredInspectionDate': preferredInspectionDate,
          if (message != null) 'message': message,
        },
      );
      return response.data?['data'] as Map<String, dynamic>;
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> getLifecycleRequest(String requestId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_basePath/lifecycle-requests/$requestId');
      return response.data?['data'] as Map<String, dynamic>;
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<void> withdrawLifecycleRequest(String requestId) async {
    try {
      await _dio.post<Map<String, dynamic>>('$_basePath/lifecycle-requests/$requestId/withdraw');
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>?> getDepositSettlement() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_basePath/deposit-settlement');
      return response.data?['data'] as Map<String, dynamic>?;
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  // ---- Maintenance completion ----

  Future<Map<String, dynamic>> getMaintenanceDetail(String requestId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_basePath/maintenance-requests/$requestId');
      return response.data?['data'] as Map<String, dynamic>;
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<void> addMaintenanceComment(String requestId, String content) async {
    try {
      await _dio.post<Map<String, dynamic>>(
        '$_basePath/maintenance-requests/$requestId/comments',
        data: <String, dynamic>{'content': content},
      );
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<void> submitResolutionFeedback(
    String requestId, {
    required String outcome,
    String? comment,
  }) async {
    try {
      await _dio.post<Map<String, dynamic>>(
        '$_basePath/maintenance-requests/$requestId/resolution-feedback',
        data: <String, dynamic>{'outcome': outcome, if (comment != null) 'comment': comment},
      );
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  // ---- Participants ----

  Future<List<Map<String, dynamic>>> listParticipants(String tenancyId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_basePath/tenancies/$tenancyId/participants');
      final raw = response.data?['data'] as List<dynamic>? ?? <dynamic>[];
      return raw.whereType<Map<String, dynamic>>().toList(growable: false);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  // ---- Utilities ----

  Future<Map<String, dynamic>> getUtilities() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_basePath/utilities');
      return response.data?['data'] as Map<String, dynamic>;
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  // ---- Document upload (multipart) ----

  Future<Map<String, dynamic>> uploadDocument({
    required String filePath,
    required String fileName,
    required String mimeType,
    String? title,
    String category = 'other',
  }) async {
    try {
      final form = FormData.fromMap(<String, dynamic>{
        if (title != null) 'title': title,
        'category': category,
        'file': await MultipartFile.fromFile(filePath, filename: fileName, contentType: DioMediaType.parse(mimeType)),
      });
      final response = await _dio.post<Map<String, dynamic>>('$_basePath/documents', data: form);
      return response.data?['data'] as Map<String, dynamic>;
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }
}