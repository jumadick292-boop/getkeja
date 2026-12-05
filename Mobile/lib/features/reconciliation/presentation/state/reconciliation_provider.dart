// Reconciliation & receipts state (Task 14.3).
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/features/reconciliation/data/datasources/reconciliation_remote_datasource.dart';
import 'package:get_keja_mobile/features/reconciliation/data/models/reconciliation_models.dart';

final reconciliationRemoteDataSourceProvider =
    Provider<ReconciliationRemoteDataSource>((ref) {
  final apiClient = ref.watch(apiClientProvider);
  return ReconciliationRemoteDataSource(apiClient.dio);
});

final reconciliationBatchesProvider =
    FutureProvider<List<ReconciliationBatchModel>>((ref) async {
  final repo = ref.watch(reconciliationRemoteDataSourceProvider);
  return repo.listBatches();
});

final reconciliationExceptionsProvider =
    FutureProvider<List<ReconciliationExceptionModel>>((ref) async {
  final repo = ref.watch(reconciliationRemoteDataSourceProvider);
  return repo.listExceptions();
});

/// Tenant/landlord receipts. Pass a propertyId for landlord property scope.
final receiptsProvider =
    FutureProvider.family<List<ReceiptModel>, String?>((ref, propertyId) async {
  final repo = ref.watch(reconciliationRemoteDataSourceProvider);
  return repo.listReceipts(propertyId: propertyId);
});

final receiptDetailProvider =
    FutureProvider.family<ReceiptModel, String>((ref, receiptId) async {
  final repo = ref.watch(reconciliationRemoteDataSourceProvider);
  return repo.getReceipt(receiptId);
});