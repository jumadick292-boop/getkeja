// Maintenance remote datasource.
import 'package:dio/dio.dart';
import 'package:get_keja_mobile/core/api/api_client.dart' show ApiConfig;
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';
import 'package:get_keja_mobile/features/maintenance/domain/entities/maintenance_service_model.dart';

class MaintenanceRemoteDataSource {
  MaintenanceRemoteDataSource(this._dio);

  final Dio _dio;

  String get _basePath => '${ApiConfig.baseUrl}/api/v1/tenant/maintenance-requests';
  String get _landlordBasePath => '${ApiConfig.baseUrl}/api/v1/landlord/issues';

  AppException _mapError(DioException error) {
    final response = error.response;
    final statusCode = response?.statusCode;
    String message = 'Something went wrong. Please try again.';
    final data = response?.data;
    if (data is Map && data['message'] is String) {
      message = data['message'] as String;
    } else if (error.message != null) {
      message = error.message!;
    }
    if (statusCode == 401) {
      return UnauthorizedException(
        message,
        statusCode: statusCode,
        originalError: error,
      );
    }
    if (statusCode == 403) {
      return ForbiddenException(
        message,
        statusCode: statusCode,
        originalError: error,
      );
    }
    if (statusCode == 404) {
      return ServerException(
        message: message,
        code: 'NOT_FOUND',
        statusCode: 404,
        originalError: error,
      );
    }
    if (statusCode != null && statusCode >= 500) {
      return ServerException(
        message: message,
        statusCode: statusCode,
        originalError: error,
      );
    }
    return ServerException(
      message: message,
      statusCode: statusCode ?? 500,
      originalError: error,
    );
  }

  Future<List<MaintenanceServiceModel>> getMaintenanceRequests() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(_basePath);
      return MaintenanceServiceListResponse.fromJson(
        response.data ?? <String, dynamic>{},
      ).services;
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<MaintenanceServiceModel> submitMaintenanceRequest({
    required String unitId,
    required String title,
    required String category,
    required String priority,
    required String description,
    List<String>? photos,
    String? accessInstructions,
    String? preferredAvailability,
  }) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        _basePath,
        data: <String, dynamic>{
          'unitId': unitId,
          'title': title,
          'category': category,
          'priority': priority,
          'description': description,
          if (photos != null && photos.isNotEmpty) 'photos': photos,
          if (accessInstructions != null)
            'accessInstructions': accessInstructions,
          if (preferredAvailability != null)
            'preferredAvailability': preferredAvailability,
        },
      );
      final data = response.data?['data'];
      if (data is! Map<String, dynamic>) {
        throw ServerException(
          message: 'Invalid response from server.',
          statusCode: 500,
          originalError: null,
        );
      }
      return MaintenanceServiceModel.fromJson(data);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<List<Map<String, dynamic>>> getLandlordIssues({
    String? propertyId,
    String? unitId,
    String? status,
    String? priority,
    String? dateFrom,
    String? dateTo,
  }) async {
    try {
      final response = await _dio.get<dynamic>(
        _landlordBasePath,
        queryParameters: <String, dynamic>{
          if (propertyId != null) 'propertyId': propertyId,
          if (unitId != null) 'unitId': unitId,
          if (status != null) 'status': status,
          if (priority != null) 'priority': priority,
          if (dateFrom != null) 'dateFrom': dateFrom,
          if (dateTo != null) 'dateTo': dateTo,
        },
      );
      final body = response.data;
      final raw = body is Map<String, dynamic>
          ? (body['data'] as List<dynamic>? ?? body['issues'] as List<dynamic>? ?? <dynamic>[])
          : body is List<dynamic>
              ? body
              : <dynamic>[];
      return raw
          .whereType<Map<String, dynamic>>()
          .toList(growable: false);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> getLandlordIssueDetail(String issueId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '$_landlordBasePath/$issueId',
      );
      return response.data ?? <String, dynamic>{};
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> updateLandlordIssue({
    required String issueId,
    String? status,
    String? assignedToUserId,
    String? resolutionNotes,
  }) async {
    try {
      final response = await _dio.patch<Map<String, dynamic>>(
        '$_landlordBasePath/$issueId',
        data: <String, dynamic>{
          if (status != null) 'status': status,
          if (assignedToUserId != null) 'assignedToUserId': assignedToUserId,
          if (resolutionNotes != null) 'resolutionNotes': resolutionNotes,
        },
      );
      return response.data ?? <String, dynamic>{};
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }
}
