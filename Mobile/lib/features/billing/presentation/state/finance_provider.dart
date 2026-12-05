// Finance state (Task 14.2) — Riverpod providers for the double-entry ledger.
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/features/billing/data/datasources/finance_remote_datasource.dart';
import 'package:get_keja_mobile/features/billing/data/models/finance_models.dart';

final financeRemoteDataSourceProvider = Provider<FinanceRemoteDataSource>((
  ref,
) {
  final apiClient = ref.watch(apiClientProvider);
  return FinanceRemoteDataSource(apiClient.dio);
});

/// Active allocations against a single invoice.
final invoiceAllocationsProvider =
    FutureProvider.family<List<AllocationModel>, String>((
      ref,
      invoiceId,
    ) async {
      final repo = ref.watch(financeRemoteDataSourceProvider);
      return repo.listAllocations(invoiceId);
    });

/// Ledger-derived balance summary for an invoice.
final invoiceSummaryProvider =
    FutureProvider.family<InvoiceSummaryModel, String>((ref, invoiceId) async {
      final repo = ref.watch(financeRemoteDataSourceProvider);
      return repo.summary(invoiceId);
    });

/// Unapplied (overpaid) funds, optionally scoped to a property or tenant.
final unappliedFundsProvider =
    FutureProvider.family<
      List<UnappliedFundModel>,
      ({String propertyId, String? tenantId})
    >((ref, filter) async {
      final repo = ref.watch(financeRemoteDataSourceProvider);
      return repo.unapplied(
        propertyId: filter.propertyId,
        tenantId: filter.tenantId,
      );
    });

/// Invalidate all finance views for an invoice after a mutation.
void invalidateInvoiceFinance(WidgetRef ref, String invoiceId) {
  ref.invalidate(invoiceAllocationsProvider(invoiceId));
  ref.invalidate(invoiceSummaryProvider(invoiceId));
  ref.invalidate(unappliedFundsProvider);
}
