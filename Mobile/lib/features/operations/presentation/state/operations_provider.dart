// Task 14.10 — agent & caretaker dashboard providers.
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../data/operations_remote_datasource.dart';

final agentDashboardProvider = FutureProvider<Map<String, dynamic>>((ref) async {
  return ref.watch(operationsRemoteDataSourceProvider).agentDashboard();
});
final agentListingsProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  return ref.watch(operationsRemoteDataSourceProvider).agentListings();
});
final agentEnquiriesProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  return ref.watch(operationsRemoteDataSourceProvider).agentEnquiries();
});
final agentViewingsProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  return ref.watch(operationsRemoteDataSourceProvider).agentViewings();
});
final agentApplicationsProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  return ref.watch(operationsRemoteDataSourceProvider).agentApplications();
});

final caretakerDashboardProvider = FutureProvider<Map<String, dynamic>>((ref) async {
  return ref.watch(operationsRemoteDataSourceProvider).caretakerDashboard();
});
final caretakerPropertiesProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  return ref.watch(operationsRemoteDataSourceProvider).caretakerProperties();
});
final caretakerMaintenanceProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  return ref.watch(operationsRemoteDataSourceProvider).caretakerMaintenance();
});
final caretakerMaintenanceDetailProvider =
    FutureProvider.family<Map<String, dynamic>, String>((ref, requestId) async {
  return ref
      .watch(operationsRemoteDataSourceProvider)
      .caretakerMaintenanceDetail(requestId);
});
final caretakerReadingsProvider = FutureProvider<List<Map<String, dynamic>>>((ref) async {
  return ref.watch(operationsRemoteDataSourceProvider).caretakerReadings();
});