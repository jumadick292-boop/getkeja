// Moving operations remote datasource (Task 13.6).
import 'package:dio/dio.dart';
import 'package:get_keja_mobile/core/api/api_client.dart' show ApiConfig;
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';

class MovingRemoteDataSource {
  MovingRemoteDataSource(this._dio);

  final Dio _dio;

  String get _basePath => '${ApiConfig.baseUrl}/api/v1/moving';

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
      return UnauthorizedException(message, statusCode: statusCode, originalError: error);
    }
    if (statusCode == 403) {
      return ForbiddenException(message, statusCode: statusCode, originalError: error);
    }
    return ServerException(message: message, statusCode: statusCode ?? 500, originalError: error);
  }

  Future<List<Map<String, dynamic>>> listCustomerJobs({String? status}) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '$_basePath/jobs',
        queryParameters: <String, dynamic>{if (status != null) 'status': status},
      );
      final data = response.data?['data'];
      if (data is! List) return <Map<String, dynamic>>[];
      return data.whereType<Map<String, dynamic>>().toList();
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> getCustomerJob(String jobId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_basePath/jobs/$jobId');
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> confirmCompletion(String jobId, {required bool confirm, String? notes}) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/jobs/$jobId/confirm-completion',
        data: <String, dynamic>{'confirm': confirm, if (notes != null) 'notes': notes},
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> cancelJob(String jobId, String reason) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/jobs/$jobId/cancel',
        data: <String, dynamic>{'reason': reason},
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  // ---- Provider ----
  Future<List<Map<String, dynamic>>> listProviderJobs({String? status}) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '$_basePath/provider/jobs',
        queryParameters: <String, dynamic>{if (status != null) 'status': status},
      );
      final data = response.data?['data'];
      if (data is! List) return <Map<String, dynamic>>[];
      return data.whereType<Map<String, dynamic>>().toList();
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> getProviderJob(String jobId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_basePath/provider/jobs/$jobId');
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> updateProgress(String jobId, String toStatus, {Map<String, bool>? checklist}) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/jobs/$jobId/progress',
        data: <String, dynamic>{'toStatus': toStatus, if (checklist != null) 'checklist': checklist},
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> submitCompletion(String jobId, {String? notes, bool outstandingIssue = false, List<String> evidence = const []}) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/jobs/$jobId/completion',
        data: <String, dynamic>{
          if (notes != null) 'notes': notes,
          'outstandingIssue': outstandingIssue,
          'evidenceDocumentIds': evidence,
        },
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  // ---- Fleet ----
  Future<List<Map<String, dynamic>>> listVehicles({String? profileId}) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '$_basePath/provider/vehicles',
        queryParameters: <String, dynamic>{if (profileId != null) 'profileId': profileId},
      );
      final data = response.data?['data'];
      if (data is! List) return <Map<String, dynamic>>[];
      return data.whereType<Map<String, dynamic>>().toList();
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> createVehicle(Map<String, dynamic> body, {String? profileId}) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/vehicles',
        queryParameters: <String, dynamic>{if (profileId != null) 'profileId': profileId},
        data: body,
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> updateVehicle(String vehicleId, Map<String, dynamic> body) async {
    try {
      final response = await _dio.patch<Map<String, dynamic>>('$_basePath/provider/vehicles/$vehicleId', data: body);
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<List<Map<String, dynamic>>> listDrivers({String? profileId}) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '$_basePath/provider/drivers',
        queryParameters: <String, dynamic>{if (profileId != null) 'profileId': profileId},
      );
      final data = response.data?['data'];
      if (data is! List) return <Map<String, dynamic>>[];
      return data.whereType<Map<String, dynamic>>().toList();
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> createDriver(Map<String, dynamic> body, {String? profileId}) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/drivers',
        queryParameters: <String, dynamic>{if (profileId != null) 'profileId': profileId},
        data: body,
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> updateDriver(String driverId, Map<String, dynamic> body) async {
    try {
      final response = await _dio.patch<Map<String, dynamic>>('$_basePath/provider/drivers/$driverId', data: body);
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  // ---- Assignment + live location ----
  Future<Map<String, dynamic>> assignDriverVehicle(String jobId, {required String driverId, required String vehicleId}) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/jobs/$jobId/assign',
        data: <String, dynamic>{'driverId': driverId, 'vehicleId': vehicleId},
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> updateJobLocation(String jobId, {required double latitude, required double longitude, double? accuracy, double? speed, double? heading}) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/jobs/$jobId/location',
        data: <String, dynamic>{
          'latitude': latitude,
          'longitude': longitude,
          if (accuracy != null) 'accuracyMeters': accuracy,
          if (speed != null) 'speedMps': speed,
          if (heading != null) 'heading': heading,
        },
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> getCustomerJobLocation(String jobId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_basePath/jobs/$jobId/location');
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> getProviderJobLocation(String jobId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_basePath/provider/jobs/$jobId/location');
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Map<String, dynamic> _unwrap(Response<Map<String, dynamic>> response) {
    final data = response.data?['data'];
    if (data is! Map<String, dynamic>) {
      throw ServerException(message: 'Invalid response from server.', statusCode: 500, originalError: null);
    }
    return data;
  }

  // ---- Driver self-service (Task 14.15) ----
  Future<Map<String, dynamic>> getDriverSelf() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_basePath/driver/me');
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<List<Map<String, dynamic>>> listDriverJobs() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_basePath/driver/jobs');
      final data = response.data?['data'];
      if (data is! List) return <Map<String, dynamic>>[];
      return data.whereType<Map<String, dynamic>>().toList();
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> getDriverJob(String jobId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_basePath/driver/jobs/$jobId');
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> driverUpdateProgress(String jobId, String toStatus, {Map<String, bool>? checklist}) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/driver/jobs/$jobId/progress',
        data: <String, dynamic>{'toStatus': toStatus, if (checklist != null) 'checklist': checklist},
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> driverUpdateLocation(String jobId, {required double latitude, required double longitude, double? accuracy, double? speed, double? heading}) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/driver/jobs/$jobId/location',
        data: <String, dynamic>{
          'latitude': latitude,
          'longitude': longitude,
          if (accuracy != null) 'accuracyMeters': accuracy,
          if (speed != null) 'speedMps': speed,
          if (heading != null) 'heading': heading,
        },
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> driverChangePassword({required String currentPassword, required String newPassword}) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/driver/change-password',
        data: <String, dynamic>{'currentPassword': currentPassword, 'newPassword': newPassword},
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> acceptDriverInvitation(String token) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/driver/accept-invitation',
        data: <String, dynamic>{'token': token},
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  // ---- Fleet lifecycle + history (Task 14.16) ----
  Future<Map<String, dynamic>> inviteDriver(Map<String, dynamic> body, {String? profileId}) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/drivers/invite',
        queryParameters: <String, dynamic>{if (profileId != null) 'profileId': profileId},
        data: body,
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> resendDriverInvitation(String driverId) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>('$_basePath/provider/drivers/$driverId/resend-invitation');
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> revokeDriverInvitation(String driverId) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>('$_basePath/provider/drivers/$driverId/revoke-invitation');
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> setDriverAccountStatus(String driverId, String status) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/drivers/$driverId/status',
        data: <String, dynamic>{'status': status},
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<List<Map<String, dynamic>>> getJobAssignments(String jobId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_basePath/provider/jobs/$jobId/assignments');
      final data = response.data?['data'];
      if (data is! List) return <Map<String, dynamic>>[];
      return data.whereType<Map<String, dynamic>>().toList();
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> getDriverJobRoute(String jobId, {String to = 'destination'}) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '$_basePath/driver/jobs/$jobId/route',
        queryParameters: <String, dynamic>{'to': to},
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  // ---- Driver compliance documents + availability (Task 14.17) ----
  Future<Map<String, dynamic>> getDriverCompliance() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_basePath/driver/compliance');
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> setDriverSelfAvailability(String availability, {String? reason}) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/driver/availability',
        data: <String, dynamic>{'availability': availability, if (reason != null) 'reason': reason},
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> uploadDriverDocument({
    required String filePath,
    required String fileName,
    required String mimeType,
    required String documentType,
    String? expiresAt,
  }) async {
    try {
      final form = FormData.fromMap(<String, dynamic>{
        'documentType': documentType,
        if (expiresAt != null) 'expiresAt': expiresAt,
        'file': await MultipartFile.fromFile(filePath, filename: fileName, contentType: DioMediaType.parse(mimeType)),
      });
      final response = await _dio.post<Map<String, dynamic>>('$_basePath/driver/documents', data: form);
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> replaceDriverDocument({
    required String documentId,
    required String filePath,
    required String fileName,
    required String mimeType,
    required String documentType,
    String? expiresAt,
  }) async {
    try {
      final form = FormData.fromMap(<String, dynamic>{
        'documentType': documentType,
        if (expiresAt != null) 'expiresAt': expiresAt,
        'file': await MultipartFile.fromFile(filePath, filename: fileName, contentType: DioMediaType.parse(mimeType)),
      });
      final response = await _dio.post<Map<String, dynamic>>('$_basePath/driver/documents/$documentId/replace', data: form);
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  // ---- Company compliance review + availability (Task 14.17) ----
  Future<List<Map<String, dynamic>>> companyListDriverDocuments(String driverId, {String? profileId}) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '$_basePath/provider/drivers/$driverId/documents',
        queryParameters: <String, dynamic>{if (profileId != null) 'profileId': profileId},
      );
      final data = response.data?['data'];
      if (data is! List) return <Map<String, dynamic>>[];
      return data.whereType<Map<String, dynamic>>().toList();
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> getDriverReadiness(String driverId, {String? profileId}) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '$_basePath/provider/drivers/$driverId/readiness',
        queryParameters: <String, dynamic>{if (profileId != null) 'profileId': profileId},
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> setDriverCompanyAvailability(String driverId, Map<String, dynamic> body, {String? profileId}) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/drivers/$driverId/availability',
        queryParameters: <String, dynamic>{if (profileId != null) 'profileId': profileId},
        data: body,
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> reviewDriverDocument(String documentId, Map<String, dynamic> body) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '$_basePath/provider/documents/$documentId/review',
        data: body,
      );
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  // ---- Moving company marketplace (Task 14.18) ----
  String get _marketplacePath => '$_basePath/marketplace';

  Future<List<Map<String, dynamic>>> searchMovingCompanies({String? pickupCounty, String? destinationCounty, int limit = 20}) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '$_marketplacePath/search',
        queryParameters: <String, dynamic>{
          if (pickupCounty != null) 'pickupCounty': pickupCounty,
          if (destinationCounty != null) 'destinationCounty': destinationCounty,
          'limit': limit,
        },
      );
      final data = response.data?['data'];
      if (data is! List) return <Map<String, dynamic>>[];
      return data.whereType<Map<String, dynamic>>().toList();
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> generateEstimate(String requestId, Map<String, dynamic> body) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>('$_marketplacePath/requests/$requestId/estimate', data: body);
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> acceptAndBook(String requestId, Map<String, dynamic> body) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>('$_marketplacePath/requests/$requestId/accept-and-book', data: body);
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> upsertCompanyProfile(Map<String, dynamic> body) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>('$_marketplacePath/company/profile', data: body);
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> publishCompanyProfile(Map<String, dynamic> body) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>('$_marketplacePath/company/profile/publish', data: body);
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<List<Map<String, dynamic>>> listPricingRules(String profileId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_marketplacePath/company/pricing-rules', queryParameters: <String, dynamic>{'profileId': profileId});
      final data = response.data?['data'];
      if (data is! List) return <Map<String, dynamic>>[];
      return data.whereType<Map<String, dynamic>>().toList();
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> createPricingRule(Map<String, dynamic> body) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>('$_marketplacePath/company/pricing-rules', data: body);
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<List<Map<String, dynamic>>> listCoverageRoutes(String profileId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_marketplacePath/company/coverage-routes', queryParameters: <String, dynamic>{'profileId': profileId});
      final data = response.data?['data'];
      if (data is! List) return <Map<String, dynamic>>[];
      return data.whereType<Map<String, dynamic>>().toList();
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> createCoverageRoute(Map<String, dynamic> body) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>('$_marketplacePath/company/coverage-routes', data: body);
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<List<Map<String, dynamic>>> listCustomerInvoices() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_marketplacePath/invoices');
      final data = response.data?['data'];
      if (data is! List) return <Map<String, dynamic>>[];
      return data.whereType<Map<String, dynamic>>().toList();
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> getCustomerInvoice(String invoiceId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_marketplacePath/invoices/$invoiceId');
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> payMovingInvoice(String invoiceId, Map<String, dynamic> body) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>('$_marketplacePath/invoices/$invoiceId/pay', data: body);
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<List<Map<String, dynamic>>> listProviderAcceptedQuotations() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_marketplacePath/provider/accepted-quotations');
      final data = response.data?['data'];
      if (data is! List) return <Map<String, dynamic>>[];
      return data.whereType<Map<String, dynamic>>().toList();
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  // ---- Customer moving request + quotations (Task 14.19-R2) ----
  Future<Map<String, dynamic>> getCustomerMovingRequest(String requestId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_marketplacePath/requests/$requestId');
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<List<Map<String, dynamic>>> listCustomerMovingQuotations() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_marketplacePath/quotations');
      final data = response.data?['data'];
      if (data is! List) return <Map<String, dynamic>>[];
      return data.whereType<Map<String, dynamic>>().toList();
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> getQuotationRevisionHistory(String quotationId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_marketplacePath/quotations/$quotationId/history');
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }

  Future<Map<String, dynamic>> compareRequestQuotations(String requestId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('$_marketplacePath/requests/$requestId/quotations/compare');
      return _unwrap(response);
    } on DioException catch (error) {
      throw _mapError(error);
    }
  }
}