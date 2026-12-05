// Cleaning & Property Care remote datasource (Task 13.13).
// Talks to the existing /api/v1/cleaning-operations backend.

import 'package:dio/dio.dart';
import 'package:get_keja_mobile/core/api/api_client.dart' show ApiConfig;
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';

class CleaningOperationsRemoteDataSource {
  CleaningOperationsRemoteDataSource(this._dio);

  final Dio _dio;

  String get _basePath => '${ApiConfig.baseUrl}/api/v1/cleaning-operations';

  AppException _mapError(DioException error) {
    final statusCode = error.response?.statusCode;
    final data = error.response?.data;
    String message = 'Something went wrong. Please try again.';
    if (data is Map && data['message'] is String) {
      message = data['message'] as String;
    } else if (error.message != null) {
      message = error.message!;
    }
    if (statusCode == 401)
      return UnauthorizedException(
        message,
        statusCode: statusCode,
        originalError: error,
      );
    if (statusCode == 403)
      return ForbiddenException(
        message,
        statusCode: statusCode,
        originalError: error,
      );
    if (statusCode == 404)
      return ServerException(
        message: message,
        code: 'NOT_FOUND',
        statusCode: 404,
        originalError: error,
      );
    if (statusCode == 409)
      return ServerException(
        message: message,
        code: 'CONFLICT',
        statusCode: 409,
        originalError: error,
      );
    return ServerException(
      message: message,
      statusCode: statusCode ?? 500,
      originalError: error,
    );
  }

  Future<List<Map<String, dynamic>>> listCustomerJobs({String? status}) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '$_basePath/jobs',
        queryParameters: <String, dynamic>{
          if (status != null) 'status': status,
          'limit': 50,
        },
      );
      return (res.data?['data'] as List<dynamic>? ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .toList(growable: false);
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> getCustomerJob(String jobId) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '$_basePath/jobs/$jobId',
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> confirmCompletion(
    String jobId, {
    required bool confirm,
    String? notes,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '$_basePath/jobs/$jobId/confirm-completion',
        data: <String, dynamic>{
          'confirm': confirm,
          if (notes != null) 'notes': notes,
        },
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> decideMaterial(
    String jobId,
    String materialId, {
    required bool approve,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '$_basePath/jobs/$jobId/materials/$materialId/decide',
        data: <String, dynamic>{'decision': approve ? 'approve' : 'reject'},
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> decideAmendment(
    String jobId,
    String amendmentId, {
    required bool approve,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '$_basePath/jobs/$jobId/amendments/$amendmentId/decide',
        data: <String, dynamic>{'decision': approve ? 'approve' : 'reject'},
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<List<Map<String, dynamic>>> listProviderJobs({
    String? status,
    String? organizationId,
  }) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '$_basePath/provider/jobs',
        options: Options(
          headers: <String, dynamic>{
            if (organizationId != null) 'x-organization-id': organizationId,
          },
        ),
        queryParameters: <String, dynamic>{
          if (status != null) 'status': status,
          'limit': 50,
        },
      );
      return (res.data?['data'] as List<dynamic>? ?? <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .toList(growable: false);
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> createJobFromQuotation(
    String quotationId, {
    String? organizationId,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/jobs',
        options: Options(
          headers: <String, dynamic>{
            if (organizationId != null) 'x-organization-id': organizationId,
          },
        ),
        data: <String, dynamic>{'quotationId': quotationId},
      );
      final data = res.data?['data'];
      if (data is! Map<String, dynamic>) {
        throw ServerException(
          message: 'Invalid response from server.',
          statusCode: 500,
          originalError: null,
        );
      }
      return data.cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> getProviderJob(
    String jobId, {
    String? organizationId,
  }) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '$_basePath/provider/jobs/$jobId',
        options: Options(
          headers: <String, dynamic>{
            if (organizationId != null) 'x-organization-id': organizationId,
          },
        ),
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> updateProgress(
    String jobId,
    String to, {
    String? reason,
    String? organizationId,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/jobs/$jobId/progress',
        options: Options(
          headers: <String, dynamic>{
            if (organizationId != null) 'x-organization-id': organizationId,
          },
        ),
        data: <String, dynamic>{'to': to, if (reason != null) 'reason': reason},
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> submitCompletion(
    String jobId, {
    String? notes,
    String? organizationId,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/jobs/$jobId/completion',
        options: Options(
          headers: <String, dynamic>{
            if (organizationId != null) 'x-organization-id': organizationId,
          },
        ),
        data: <String, dynamic>{if (notes != null) 'notes': notes},
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> recordAssessment(
    String jobId,
    Map<String, dynamic> body, {
    String? organizationId,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/jobs/$jobId/assessments',
        options: Options(
          headers: <String, dynamic>{
            if (organizationId != null) 'x-organization-id': organizationId,
          },
        ),
        data: body,
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> addChecklist(
    String jobId,
    Map<String, dynamic> body, {
    String? organizationId,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/jobs/$jobId/checklists',
        options: Options(
          headers: <String, dynamic>{
            if (organizationId != null) 'x-organization-id': organizationId,
          },
        ),
        data: body,
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> addArea(
    String jobId,
    Map<String, dynamic> body, {
    String? organizationId,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/jobs/$jobId/areas',
        options: Options(
          headers: <String, dynamic>{
            if (organizationId != null) 'x-organization-id': organizationId,
          },
        ),
        data: body,
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> addMaterial(
    String jobId,
    Map<String, dynamic> body, {
    String? organizationId,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/jobs/$jobId/materials',
        options: Options(
          headers: <String, dynamic>{
            if (organizationId != null) 'x-organization-id': organizationId,
          },
        ),
        data: body,
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> proposeAmendment(
    String jobId,
    Map<String, dynamic> body, {
    String? organizationId,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/jobs/$jobId/amendments',
        options: Options(
          headers: <String, dynamic>{
            if (organizationId != null) 'x-organization-id': organizationId,
          },
        ),
        data: body,
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> toggleChecklistItem(
    String jobId,
    String checklistId,
    String itemId,
    bool done, {
    String? organizationId,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/jobs/$jobId/checklists/$checklistId/items',
        options: Options(
          headers: <String, dynamic>{
            if (organizationId != null) 'x-organization-id': organizationId,
          },
        ),
        data: <String, dynamic>{'itemId': itemId, 'done': done},
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> assignStaff(
    String jobId,
    String userId, {
    String? label,
    String? organizationId,
  }) async {
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/jobs/$jobId/staff',
        options: Options(
          headers: <String, dynamic>{
            if (organizationId != null) 'x-organization-id': organizationId,
          },
        ),
        data: <String, dynamic>{
          'userId': userId,
          if (label != null) 'label': label,
        },
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> revokeStaff(
    String jobId,
    String staffUserId, {
    String? organizationId,
  }) async {
    try {
      final res = await _dio.delete<Map<String, dynamic>>(
        '$_basePath/provider/jobs/$jobId/staff/$staffUserId',
        options: Options(
          headers: <String, dynamic>{
            if (organizationId != null) 'x-organization-id': organizationId,
          },
        ),
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> uploadEvidence(
    String jobId,
    String filePath,
    String fileName, {
    String kind = 'evidence',
    String? organizationId,
  }) async {
    try {
      final form = FormData.fromMap(<String, dynamic>{
        'kind': kind,
        'file': await MultipartFile.fromFile(filePath, filename: fileName),
      });
      final res = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/jobs/$jobId/evidence',
        data: form,
        options: Options(
          headers: <String, dynamic>{
            if (organizationId != null) 'x-organization-id': organizationId,
          },
        ),
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> getEvidenceDownloadUrl(
    String jobId,
    String attachmentId, {
    String? organizationId,
  }) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        '$_basePath/jobs/$jobId/attachments/$attachmentId/download-url',
        options: Options(
          headers: <String, dynamic>{
            if (organizationId != null) 'x-organization-id': organizationId,
          },
        ),
      );
      return (res.data?['data'] as Map<String, dynamic>)
          .cast<String, dynamic>();
    } on DioException catch (e) {
      throw _mapError(e);
    }
  }
}
