// Receipts list (Task 14.3) — tenant's own receipts or a landlord property.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/features/reconciliation/presentation/pages/receipt_detail_page.dart';
import 'package:get_keja_mobile/features/reconciliation/presentation/state/reconciliation_provider.dart';

class ReceiptsListPage extends ConsumerWidget {
  const ReceiptsListPage({super.key, this.propertyId});
  final String? propertyId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final receiptsAsync = ref.watch(receiptsProvider(propertyId));
    return Scaffold(
      appBar: AppBar(title: const Text('Receipts')),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(receiptsProvider(propertyId)),
        child: receiptsAsync.when(
          data: (receipts) => receipts.isEmpty
              ? ListView(children: const [Padding(padding: EdgeInsets.all(AppSpacing.md), child: Text('No receipts yet.'))])
              : ListView.builder(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  itemCount: receipts.length,
                  itemBuilder: (context, i) {
                    final r = receipts[i];
                    return Card(
                      child: ListTile(
                        leading: const Icon(Icons.receipt_long_outlined),
                        title: Text(r.receiptNumber),
                        subtitle: Text('${r.amount.toStringAsFixed(2)} ${r.currency} · ${r.status}'),
                        onTap: () => Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => ReceiptDetailPage(receiptId: r.id),
                          ),
                        ),
                      ),
                    );
                  },
                ),
          loading: () => const Center(child: LinearProgressIndicator()),
          error: (e, _) => ListView(children: [
            Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Text('Failed to load receipts: $e', style: const TextStyle(color: Colors.red)),
            ),
          ]),
        ),
      ),
    );
  }
}