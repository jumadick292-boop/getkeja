// Utilities state (Task 14.7.1).
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/features/utilities/data/datasources/utilities_remote_datasource.dart';
import 'package:get_keja_mobile/features/utilities/data/models/utility_models.dart';

final utilitiesRemoteDataSourceProvider = Provider<UtilitiesRemoteDataSource>((ref) {
  final apiClient = ref.watch(apiClientProvider);
  return UtilitiesRemoteDataSource(apiClient.dio);
});

/// Available utility types (water, electricity, ...).
final utilityTypesProvider = FutureProvider<List<UtilityType>>((ref) async {
  final repo = ref.watch(utilitiesRemoteDataSourceProvider);
  return repo.listTypes();
});

/// Configurations for a property (default + unit overrides).
final propertyConfigurationsProvider =
    FutureProvider.family<List<UtilityConfig>, String>((ref, propertyId) async {
  final repo = ref.watch(utilitiesRemoteDataSourceProvider);
  return repo.listByProperty(propertyId);
});

/// A single configuration (edit mode).
final utilityConfigDetailProvider =
    FutureProvider.family<UtilityConfig, String>((ref, id) async {
  final repo = ref.watch(utilitiesRemoteDataSourceProvider);
  return repo.detail(id);
});

// ---- Task 14.7.2 ----
final providersListProvider = FutureProvider<List<UtilityProvider>>((ref) async {
  final repo = ref.watch(utilitiesRemoteDataSourceProvider);
  return repo.listProviders();
});
final propertyAccountsProvider =
    FutureProvider.family<List<ProviderAccount>, String>((ref, propertyId) async {
  final repo = ref.watch(utilitiesRemoteDataSourceProvider);
  return repo.listAccounts(propertyId: propertyId);
});
final tariffsListProvider =
    FutureProvider.family<List<UtilityTariff>, String?>((ref, providerId) async {
  final repo = ref.watch(utilitiesRemoteDataSourceProvider);
  return repo.listTariffs(providerId: providerId);
});
final propertyMetersProvider =
    FutureProvider.family<List<UtilityMeter>, String>((ref, propertyId) async {
  final repo = ref.watch(utilitiesRemoteDataSourceProvider);
  return repo.listMeters(propertyId: propertyId);
});
final propertyGroupsProvider =
    FutureProvider.family<List<UtilityMeterGroup>, String>((ref, propertyId) async {
  final repo = ref.watch(utilitiesRemoteDataSourceProvider);
  return repo.listGroups(propertyId: propertyId);
});
final propertyUnitsProvider =
    FutureProvider.family<List<UnitOption>, String>((ref, propertyId) async {
  final repo = ref.watch(utilitiesRemoteDataSourceProvider);
  return repo.listUnits(propertyId);
});
// ---- Task 14.7.3 ----
final meterReadingsProvider =
    FutureProvider.family<List<MeterReading>, String>((ref, meterId) async {
  final repo = ref.watch(utilitiesRemoteDataSourceProvider);
  return repo.listReadings(meterId: meterId);
});
final meterConsumptionProvider =
    FutureProvider.family<MeterConsumption, String>((ref, meterId) async {
  final repo = ref.watch(utilitiesRemoteDataSourceProvider);
  return repo.meterConsumption(meterId);
});
final meterAnomaliesProvider =
    FutureProvider.family<List<ReadingAnomaly>, String>((ref, meterId) async {
  final repo = ref.watch(utilitiesRemoteDataSourceProvider);
  return repo.listAnomalies(meterId: meterId);
});
