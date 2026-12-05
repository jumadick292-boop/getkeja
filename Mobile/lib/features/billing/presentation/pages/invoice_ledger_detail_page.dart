// Invoice ledger detail (Task 14.2) — landlord view.
// Shows ledger-derived summary, active allocations, and manual allocate/reverse.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/features/billing/presentation/state/finance_provider.dart';

class InvoiceLedgerDetailPage extends ConsumerWidget {
  const InvoiceLedgerDetailPage({super.key, required this.invoiceId});
  final String invoiceId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final summaryAsync = ref.watch(invoiceSummaryProvider(invoiceId));
    final allocationsAsync = ref.watch(invoiceAllocationsProvider(invoiceId));

    return Scaffold(
      appBar: AppBar(title: const Text('Invoice ledger')),
      body: RefreshIndicator(
        onRefresh: () async => invalidateInvoiceFinance(ref, invoiceId),
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            summaryAsync.when(
              data: (s) => Card(
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(s.invoiceNumber.isEmpty ? 'Invoice' : s.invoiceNumber,
                          style: Theme.of(context).textTheme.titleMedium),
                      const SizedBox(height: AppSpacing.sm),
                      _row('Status', s.status),
                      _row('Total', '${s.total.toStringAsFixed(2)} ${s.currency}'),
                      _row('Allocated', '${s.allocated.toStringAsFixed(2)} ${s.currency}'),
                      _row('Outstanding', '${s.derivedOutstanding.toStringAsFixed(2)} ${s.currency}'),
                      _row('Balanced', s.balanced ? 'yes' : 'NO'),
                    ],
                  ),
                ),
              ),
              loading: () => const LinearProgressIndicator(),
              error: (e, _) => Text('Failed to load summary: $e',
                  style: const TextStyle(color: Colors.red)),
            ),
            const SizedBox(height: AppSpacing.lg),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text('Allocations', style: Theme.of(context).textTheme.titleMedium),
                TextButton.icon(
                  onPressed: () => _showAllocate(context, ref),
                  icon: const Icon(Icons.add),
                  label: const Text('Allocate'),
                ),
              ],
            ),
            allocationsAsync.when(
              data: (allocs) => allocs.isEmpty
                  ? const Text('No allocations yet.')
                  : Column(
                      children: allocs
                          .map((a) => Card(
                                child: ListTile(
                                  leading: Icon(a.isActive
                                      ? Icons.check_circle_outline
                                      : Icons.undo),
                                  title: Text(
                                      '${a.amountAllocated.toStringAsFixed(2)} ${a.currency}'),
                                  subtitle: Text(
                                      '${a.status} · ${a.invoiceNumber ?? a.invoiceId}'),
                                  trailing: a.isActive
                                      ? TextButton(
                                          onPressed: () => _showReverse(context, ref, a.id),
                                          child: const Text('Reverse'),
                                        )
                                      : null,
                                ),
                              ))
                          .toList(),
                    ),
              loading: () => const Padding(
                padding: EdgeInsets.all(AppSpacing.md),
                child: LinearProgressIndicator(),
              ),
              error: (e, _) => Text('Failed to load allocations: $e',
                  style: const TextStyle(color: Colors.red)),
            ),
          ],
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

  Future<void> _showAllocate(BuildContext context, WidgetRef ref) async {
    final amountCtl = TextEditingController();
    final paymentIdCtl = TextEditingController();
    final formKey = GlobalKey<FormState>();
    final repo = ref.read(financeRemoteDataSourceProvider);
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Allocate payment'),
        content: Form(
          key: formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextFormField(
                controller: paymentIdCtl,
                decoration: const InputDecoration(labelText: 'Payment ID'),
                validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
              ),
              TextFormField(
                controller: amountCtl,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: const InputDecoration(labelText: 'Amount'),
                validator: (v) {
                  final n = double.tryParse(v ?? '');
                  return (n == null || n <= 0) ? 'Enter a positive amount' : null;
                },
              ),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => navigator.pop(false), child: const Text('Cancel')),
          FilledButton(
            onPressed: () {
              if (formKey.currentState?.validate() ?? false) navigator.pop(true);
            },
            child: const Text('Allocate'),
          ),
        ],
      ),
    );

    if (ok != true) return;
    try {
      final result = await repo.allocate(
        paymentId: paymentIdCtl.text.trim(),
        invoiceId: invoiceId,
        amount: double.parse(amountCtl.text.trim()),
      );
      invalidateInvoiceFinance(ref, invoiceId);
      messenger.showSnackBar(SnackBar(
        content: Text(result.created ? 'Allocated' : 'Allocation already existed'),
      ));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text('Allocation failed: $e')));
    }
  }

  Future<void> _showReverse(BuildContext context, WidgetRef ref, String allocationId) async {
    final reasonCtl = TextEditingController();
    final repo = ref.read(financeRemoteDataSourceProvider);
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Reverse allocation'),
        content: TextField(
          controller: reasonCtl,
          decoration: const InputDecoration(labelText: 'Reason'),
        ),
        actions: [
          TextButton(onPressed: () => navigator.pop(false), child: const Text('Cancel')),
          FilledButton(
            onPressed: () {
              if (reasonCtl.text.trim().isEmpty) return;
              navigator.pop(true);
            },
            child: const Text('Reverse'),
          ),
        ],
      ),
    );

    if (ok != true) return;
    try {
      await repo.reverse(allocationId, reasonCtl.text.trim());
      invalidateInvoiceFinance(ref, invoiceId);
      messenger.showSnackBar(const SnackBar(content: Text('Allocation reversed')));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text('Reversal failed: $e')));
    }
  }
}