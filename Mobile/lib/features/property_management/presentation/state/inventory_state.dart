library features.property_management.presentation.state.inventory_state;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/features/property_management/data/datasources/inventory_remote_datasource.dart';

final inventoryRemoteDataSourceProvider = Provider<InventoryRemoteDataSource>((ref) {
  final apiClient = ref.watch(apiClientProvider);
  return InventoryRemoteDataSource(apiClient.dio);
});

/// Inventory overview for a single property (Task 15.6).
final inventoryOverviewProvider =
    FutureProvider.family<InventoryOverviewModel, String>((ref, propertyId) async {
  final ds = ref.watch(inventoryRemoteDataSourceProvider);
  return ds.getInventory(propertyId);
});

/// Advertised pricing list for a single property (Task 15.7).
final propertyPricingProvider =
    FutureProvider.family<List<Map<String, dynamic>>, String>((ref, propertyId) async {
  final ds = ref.watch(inventoryRemoteDataSourceProvider);
  return ds.getPricing(propertyId);
});