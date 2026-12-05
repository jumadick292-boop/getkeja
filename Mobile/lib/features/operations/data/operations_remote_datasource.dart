// Task 14.10 — agent & caretaker operations datasource (centralized Dio client).
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/api/api_client.dart';

class OperationsRemoteDataSource {
  OperationsRemoteDataSource(this._dio);
  final Dio _dio;
  String get _base => '${ApiConfig.baseUrl}/api/v1';

  static Map<String, dynamic> _unwrap(dynamic v) =>
      v is Map<String, dynamic> ? v : <String, dynamic>{};
  static List<Map<String, dynamic>> _list(dynamic v) =>
      (v as List<dynamic>? ?? <dynamic>[]).whereType<Map<String, dynamic>>().toList();

  // ---- Agent ----
  Future<Map<String, dynamic>> agentDashboard() async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/agent/dashboard');
    return _unwrap(r.data?['data']);
  }

  Future<List<Map<String, dynamic>>> agentListings() async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/agent/listings');
    return _list(r.data?['data']);
  }

  Future<List<Map<String, dynamic>>> agentEnquiries() async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/agent/enquiries');
    return _list(r.data?['data']);
  }

  Future<List<Map<String, dynamic>>> agentViewings() async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/agent/viewings');
    return _list(r.data?['data']);
  }

  Future<List<Map<String, dynamic>>> agentApplications() async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/agent/applications');
    return _list(r.data?['data']);
  }

  // ---- Caretaker ----
  Future<Map<String, dynamic>> caretakerDashboard() async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/caretaker/dashboard');
    return _unwrap(r.data?['data']);
  }

  Future<List<Map<String, dynamic>>> caretakerProperties() async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/caretaker/properties');
    return _list(r.data?['data']);
  }

  Future<List<Map<String, dynamic>>> caretakerMaintenance() async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/caretaker/maintenance');
    return _list(r.data?['data']);
  }

  Future<Map<String, dynamic>> caretakerMaintenanceDetail(String requestId) async {
    final r = await _dio.get<Map<String, dynamic>>(
      '$_base/caretaker/maintenance/$requestId',
    );
    return _unwrap(r.data?['data']);
  }

  Future<Map<String, dynamic>> caretakerUpdateMaintenance({
    required String requestId,
    required String status,
    String? resolutionNotes,
  }) async {
    final r = await _dio.patch<Map<String, dynamic>>(
      '$_base/caretaker/maintenance/$requestId',
      data: <String, dynamic>{
        'status': status,
        if (resolutionNotes != null) 'resolutionNotes': resolutionNotes,
      },
    );
    return _unwrap(r.data?['data']);
  }

  Future<List<Map<String, dynamic>>> caretakerReadings() async {
    final r = await _dio.get<Map<String, dynamic>>('$_base/caretaker/readings');
    return _list(r.data?['data']);
  }
}

final operationsRemoteDataSourceProvider = Provider<OperationsRemoteDataSource>((ref) {
  return OperationsRemoteDataSource(ref.watch(apiClientProvider).dio);
});