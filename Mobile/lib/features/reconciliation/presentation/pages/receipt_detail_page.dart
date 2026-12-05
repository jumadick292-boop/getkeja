// Receipt detail (Task 14.3) — received vs allocated, per-invoice breakdown.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/features/reconciliation/presentation/state/reconciliation_provider.dart';

class ReceiptDetailPage extends ConsumerWidget {
  const ReceiptDetailPage({super.key, required this.receiptId});
  final String receiptId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(receiptDetailProvider(receiptId));
    return Scaffold(
      appBar: AppBar(title: const Text('Receipt')),
      body: async.when(
        data: (r) => ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            Card(
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(r.receiptNumber, style: Theme.of(context).textTheme.titleMedium),
                    const SizedBox(height: AppSpacing.sm),
                    _row('Status', r.status),
                    _row('Received', '${r.amount.toStringAsFixed(2)} ${r.currency}'),
                    _row('Allocated', '${r.amountAllocated.toStringAsFixed(2)} ${r.currency}'),
                    _row('Unapplied', '${r.unapplied.toStringAsFixed(2)} ${r.currency}'),
                  ],
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            Text('Allocated to invoices', style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: AppSpacing.sm),
            if (r.allocations.isEmpty)
              const Text('This payment is not allocated to any invoice.')
            else
              Column(
                children: r.allocations
                    .map((a) => Card(
                          child: ListTile(
                            leading: const Icon(Icons.receipt_outlined),
                            title: Text(a.invoiceNumber ?? a.invoiceId),
                            trailing: Text('${a.amountAllocated.toStringAsFixed(2)} ${r.currency}'),
                          ),
                        ))
                    .toList(),
              ),
          ],
        ),
        loading: () => const Center(child: LinearProgressIndicator()),
        error: (e, _) => Center(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Text('Failed to load receipt: $e', style: const TextStyle(color: Colors.red)),
          ),
        ),
      ),
    );
  }

  Widget _row(String label, String value) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 2),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [Text(label), Text(value, style: const TextStyle(fontWeight: FontWeight.w600))],
        ),
      );
}