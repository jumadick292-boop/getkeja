// Arrears & debt management state (Task 14.4).
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/features/arrears/data/datasources/arrears_remote_datasource.dart';
import 'package:get_keja_mobile/features/arrears/data/models/arrears_models.dart';

final arrearsRemoteDataSourceProvider = Provider<ArrearsRemoteDataSource>((ref) {
  final apiClient = ref.watch(apiClientProvider);
  return ArrearsRemoteDataSource(apiClient.dio);
});

/// Manager/landlord summary. Pass a propertyId to scope to one property.
final arrearsSummaryProvider =
    FutureProvider.family<ArrearsSummaryModel, String?>((ref, propertyId) async {
  final repo = ref.watch(arrearsRemoteDataSourceProvider);
  return repo.summary(propertyId: propertyId);
});

/// Tenant's own arrears summary.
final myArrearsProvider = FutureProvider<ArrearsSummaryModel>((ref) async {
  final repo = ref.watch(arrearsRemoteDataSourceProvider);
  return repo.mine();
});

final arrearsInvoicesProvider =
    FutureProvider.family<List<ArrearsInvoiceModel>, String?>((ref, propertyId) async {
  final repo = ref.watch(arrearsRemoteDataSourceProvider);
  return repo.listInvoices(propertyId: propertyId);
});

final arrearsDetailProvider =
    FutureProvider.family<ArrearsInvoiceDetailModel, String>((ref, invoiceId) async {
  final repo = ref.watch(arrearsRemoteDataSourceProvider);
  return repo.detail(invoiceId);
});

final arrearsRemindersProvider =
    FutureProvider.family<List<ArrearsReminderModel>, String>((ref, invoiceId) async {
  final repo = ref.watch(arrearsRemoteDataSourceProvider);
  return repo.listReminders(invoiceId: invoiceId);
});