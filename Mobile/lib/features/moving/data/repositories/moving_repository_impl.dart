// Moving operations repository (Task 13.6).
import 'package:get_keja_mobile/features/moving/data/datasources/moving_remote_datasource.dart';

class MovingRepository {
  MovingRepository(this._remote);

  final MovingRemoteDataSource _remote;

  Future<List<Map<String, dynamic>>> listCustomerJobs({String? status}) => _remote.listCustomerJobs(status: status);
  Future<Map<String, dynamic>> getCustomerJob(String jobId) => _remote.getCustomerJob(jobId);
  Future<Map<String, dynamic>> confirmCompletion(String jobId, {required bool confirm, String? notes}) =>
      _remote.confirmCompletion(jobId, confirm: confirm, notes: notes);
  Future<Map<String, dynamic>> cancelJob(String jobId, String reason) => _remote.cancelJob(jobId, reason);

  Future<List<Map<String, dynamic>>> listProviderJobs({String? status}) => _remote.listProviderJobs(status: status);
  Future<Map<String, dynamic>> getProviderJob(String jobId) => _remote.getProviderJob(jobId);
  Future<Map<String, dynamic>> updateProgress(String jobId, String toStatus, {Map<String, bool>? checklist}) =>
      _remote.updateProgress(jobId, toStatus, checklist: checklist);
  Future<Map<String, dynamic>> submitCompletion(String jobId, {String? notes, bool outstandingIssue = false, List<String> evidence = const []}) =>
      _remote.submitCompletion(jobId, notes: notes, outstandingIssue: outstandingIssue, evidence: evidence);

  // ---- Fleet ----
  Future<List<Map<String, dynamic>>> listVehicles({String? profileId}) => _remote.listVehicles(profileId: profileId);
  Future<Map<String, dynamic>> createVehicle(Map<String, dynamic> body, {String? profileId}) => _remote.createVehicle(body, profileId: profileId);
  Future<Map<String, dynamic>> updateVehicle(String vehicleId, Map<String, dynamic> body) => _remote.updateVehicle(vehicleId, body);
  Future<List<Map<String, dynamic>>> listDrivers({String? profileId}) => _remote.listDrivers(profileId: profileId);
  Future<Map<String, dynamic>> createDriver(Map<String, dynamic> body, {String? profileId}) => _remote.createDriver(body, profileId: profileId);
  Future<Map<String, dynamic>> updateDriver(String driverId, Map<String, dynamic> body) => _remote.updateDriver(driverId, body);

  // ---- Assignment + live location ----
  Future<Map<String, dynamic>> assignDriverVehicle(String jobId, {required String driverId, required String vehicleId}) =>
      _remote.assignDriverVehicle(jobId, driverId: driverId, vehicleId: vehicleId);
  Future<Map<String, dynamic>> updateJobLocation(String jobId, {required double latitude, required double longitude, double? accuracy, double? speed, double? heading}) =>
      _remote.updateJobLocation(jobId, latitude: latitude, longitude: longitude, accuracy: accuracy, speed: speed, heading: heading);
  Future<Map<String, dynamic>> getCustomerJobLocation(String jobId) => _remote.getCustomerJobLocation(jobId);
  Future<Map<String, dynamic>> getProviderJobLocation(String jobId) => _remote.getProviderJobLocation(jobId);
}