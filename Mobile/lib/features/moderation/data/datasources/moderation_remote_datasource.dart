// Task 16.11 — moderator API client (backend is authoritative).
import 'package:dio/dio.dart';

import '../../../../core/errors/app_exceptions.dart';
import 'package:get_keja_mobile/core/api/api_client.dart' show ApiConfig;
import '../models/moderation_models.dart';

class ModerationRemoteDataSource {
  ModerationRemoteDataSource(this._dio);

  final Dio _dio;

  String get _basePath => '${ApiConfig.baseUrl}/api/v1/landlord';

  AppException _mapError(Object error) {
    if (error is DioException) {
      final response = error.response;
      final data = response?.data;
      final message =
          (data is Map<String, dynamic> && data['message'] is String)
              ? data['message'] as String
              : 'An error occurred';
      final statusCode = response?.statusCode;
      if (statusCode == 401) {
        return UnauthorizedException(message, statusCode: statusCode, originalError: error);
      }
      if (statusCode == 403) {
        return ForbiddenException(message, statusCode: statusCode, originalError: error);
      }
      if (statusCode == 404) {
        return ServerException(message: message, statusCode: statusCode ?? 404, originalError: error);
      }
      if (statusCode == 409) {
        return ServerException(message: message, statusCode: statusCode ?? 409, originalError: error);
      }
      if (statusCode == 422 || statusCode == 400) {
        return ValidationException(message, statusCode: statusCode, originalError: error);
      }
      return ServerException(message: message, statusCode: statusCode ?? 500, originalError: error);
    }
    return ServerException(message: error.toString(), originalError: error);
  }

  Future<({List<ModerationQueueItem> items, int total})> getQueue({
    String status = 'pending_review',
    int limit = 20,
    int offset = 0,
  }) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '$_basePath/moderation/queue',
        queryParameters: <String, dynamic>{
          'status': status,
          'limit': limit,
          'offset': offset,
        },
      );
      final data = response.data ?? <String, dynamic>{};
      final rawItems = data['items'] as List<dynamic>? ?? <dynamic>[];
      final items = rawItems
          .whereType<Map<String, dynamic>>()
          .map(ModerationQueueItem.fromJson)
          .toList(growable: false);
      final total = (data['total'] as num?)?.toInt() ?? items.length;
      return (items: items, total: total);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<ModerationDetail> getDetail(String listingId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '$_basePath/moderation/listings/$listingId',
      );
      final data = response.data;
      if (data == null) {
        throw const ServerException(message: 'Failed to load moderation detail', statusCode: 500);
      }
      return ModerationDetail.fromJson(data);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> approve(String listingId) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/listings/$listingId/moderation/approve',
      );
      return response.data ?? <String, dynamic>{};
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> reject(String listingId, String reason) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/listings/$listingId/moderation/reject',
        data: <String, dynamic>{'reason': reason},
      );
      return response.data ?? <String, dynamic>{};
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  /// Task 16.13 — bulk approve/reject (per-item results).
  Future<BulkModerationResult> bulkApprove(List<String> listingIds) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/moderation/bulk/approve',
        data: <String, dynamic>{'listingIds': listingIds},
      );
      return BulkModerationResult.fromJson(response.data ?? <String, dynamic>{});
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<BulkModerationResult> bulkReject(List<String> listingIds, String reason) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/moderation/bulk/reject',
        data: <String, dynamic>{'listingIds': listingIds, 'reason': reason},
      );
      return BulkModerationResult.fromJson(response.data ?? <String, dynamic>{});
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  /// Task 16.11 — provider-visible moderation history (backend enforces access).
  Future<List<ModerationReview>> getHistory(String listingId) async {
    try {
      final response = await _dio.get<List<dynamic>>(
        '$_basePath/listings/$listingId/moderation',
      );
      final raw = response.data ?? <dynamic>[];
      return raw
          .whereType<Map<String, dynamic>>()
          .map(ModerationReview.fromJson)
          .toList(growable: false);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }
}