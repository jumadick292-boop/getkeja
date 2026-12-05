// Customer moving invoices state (Task 14.19).
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'moving_state.dart';

final customerInvoicesProvider = FutureProvider<List<Map<String, dynamic>>>(
  (ref) => ref.read(movingRemoteDataSourceProvider).listCustomerInvoices(),
);

final customerInvoiceDetailProvider =
    FutureProvider.family<Map<String, dynamic>, String>(
  (ref, invoiceId) => ref.read(movingRemoteDataSourceProvider).getCustomerInvoice(invoiceId),
);