// Landlord statements state (Task 14.6).
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/features/statements/data/datasources/statements_remote_datasource.dart';
import 'package:get_keja_mobile/features/statements/data/models/statement_models.dart';

final statementsRemoteDataSourceProvider = Provider<StatementsRemoteDataSource>((ref) {
  final apiClient = ref.watch(apiClientProvider);
  return StatementsRemoteDataSource(apiClient.dio);
});

/// Financial overview dashboard (optionally scoped to a property).
final statementsDashboardProvider =
    FutureProvider.family<StatementDashboard, String?>((ref, propertyId) async {
  final repo = ref.watch(statementsRemoteDataSourceProvider);
  return repo.dashboard(propertyId: propertyId);
});

final statementHistoryProvider =
    FutureProvider.family<List<StatementSummary>, String?>((ref, propertyId) async {
  final repo = ref.watch(statementsRemoteDataSourceProvider);
  return repo.history(propertyId: propertyId);
});

final statementDetailProvider =
    FutureProvider.family<StatementDetail, String>((ref, id) async {
  final repo = ref.watch(statementsRemoteDataSourceProvider);
  return repo.detail(id);
});

final statementTransactionsProvider =
    FutureProvider.family<List<StatementTransactionModel>, String>((ref, id) async {
  final repo = ref.watch(statementsRemoteDataSourceProvider);
  return repo.transactions(id, limit: 200);
});