// Property expenses state (Task 14.5).
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/features/expenses/data/datasources/expenses_remote_datasource.dart';
import 'package:get_keja_mobile/features/expenses/data/models/expense_models.dart';

final expensesRemoteDataSourceProvider = Provider<ExpensesRemoteDataSource>((ref) {
  final apiClient = ref.watch(apiClientProvider);
  return ExpensesRemoteDataSource(apiClient.dio);
});

/// Expense list for a property (optionally filtered by status).
final expensesListProvider =
    FutureProvider.family<List<ExpenseModel>, String?>((ref, propertyId) async {
  final repo = ref.watch(expensesRemoteDataSourceProvider);
  return repo.list(propertyId: propertyId);
});

final expenseDetailProvider =
    FutureProvider.family<ExpenseDetailModel, String>((ref, id) async {
  final repo = ref.watch(expensesRemoteDataSourceProvider);
  return repo.detail(id);
});

final expenseReportsProvider =
    FutureProvider.family<ExpenseReportsModel, String?>((ref, propertyId) async {
  final repo = ref.watch(expensesRemoteDataSourceProvider);
  return repo.reports(propertyId: propertyId);
});