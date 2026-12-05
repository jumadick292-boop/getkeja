// Customer moving invoices list (Task 14.19).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/customer_billing_state.dart';

class MovingInvoicesPage extends ConsumerWidget {
  const MovingInvoicesPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final invoices = ref.watch(customerInvoicesProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('My moving invoices')),
      body: invoices.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text('Could not load invoices: $e')),
        data: (rows) => rows.isEmpty
            ? const Center(child: Text('No moving invoices yet.'))
            : RefreshIndicator(
                onRefresh: () async => ref.invalidate(customerInvoicesProvider),
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  children: rows.map((inv) {
                    final outstanding = inv['amountOutstanding']?.toString() ?? '0';
                    final status = inv['status']?.toString() ?? '';
                    return Card(
                      child: ListTile(
                        leading: const Icon(Icons.receipt_long),
                        title: Text(inv['invoiceNumber']?.toString() ?? 'Invoice'),
                        subtitle: Text('$status • outstanding $outstanding ${inv['currency'] ?? 'KES'}'),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: () => context.push('/moving/invoices/${inv['id']}'),
                      ),
                    );
                  }).toList(),
                ),
              ),
      ),
    );
  }
}