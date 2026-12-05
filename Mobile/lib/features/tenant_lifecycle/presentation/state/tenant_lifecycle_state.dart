// Riverpod providers for the tenant lifecycle feature.
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/features/tenant_lifecycle/data/tenant_lifecycle_remote_datasource.dart';

final tenantLifecycleRemoteDataSourceProvider =
    Provider<TenantLifecycleRemoteDataSource>((ref) {
  final apiClient = ref.watch(apiClientProvider);
  return TenantLifecycleRemoteDataSource(apiClient.dio);
});

/// Lifecycle requests for the active tenancy.
final lifecycleRequestsProvider =
    FutureProvider<List<Map<String, dynamic>>>((ref) async {
  final ds = ref.watch(tenantLifecycleRemoteDataSourceProvider);
  return ds.listLifecycleRequests();
});

/// Deposit settlement information for the active tenancy.
final depositSettlementProvider =
    FutureProvider<Map<String, dynamic>?>((ref) async {
  final ds = ref.watch(tenantLifecycleRemoteDataSourceProvider);
  return ds.getDepositSettlement();
});

/// Authorized participants for a tenancy.
final tenancyParticipantsProvider =
    FutureProvider.family<List<Map<String, dynamic>>, String>((ref, tenancyId) async {
  final ds = ref.watch(tenantLifecycleRemoteDataSourceProvider);
  return ds.listParticipants(tenancyId);
});

/// Authoritative utility charges + meters for the active unit.
final tenantUtilitiesProvider =
    FutureProvider<Map<String, dynamic>>((ref) async {
  final ds = ref.watch(tenantLifecycleRemoteDataSourceProvider);
  return ds.getUtilities();
});

/// Maintenance detail (issue + comments + history) for a request.
final maintenanceDetailProvider =
    FutureProvider.family<Map<String, dynamic>, String>((ref, requestId) async {
  final ds = ref.watch(tenantLifecycleRemoteDataSourceProvider);
  return ds.getMaintenanceDetail(requestId);
});