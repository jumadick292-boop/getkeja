// Customer moving invoice detail + payment (Task 14.19).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/customer_billing_state.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';

class MovingInvoiceDetailPage extends ConsumerStatefulWidget {
  const MovingInvoiceDetailPage({super.key, required this.invoiceId});
  final String invoiceId;

  @override
  ConsumerState<MovingInvoiceDetailPage> createState() => _MovingInvoiceDetailPageState();
}

class _MovingInvoiceDetailPageState extends ConsumerState<MovingInvoiceDetailPage> {
  bool _busy = false;

  Future<void> _pay() async {
    final phone = TextEditingController();
    final amount = TextEditingController(text: (ref.read(customerInvoiceDetailProvider(widget.invoiceId)).value?['amountOutstanding'] ?? '').toString());
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Pay with M-Pesa'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            TextField(controller: phone, decoration: const InputDecoration(labelText: 'Phone (2547XXXXXXXX)')),
            TextField(controller: amount, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Amount')),
          ],
        ),
        actions: <Widget>[
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Pay')),
        ],
      ),
    );
    if (ok != true) return;
    setState(() => _busy = true);
    try {
      final ds = ref.read(movingRemoteDataSourceProvider);
      final res = await ds.payMovingInvoice(widget.invoiceId, <String, dynamic>{
        'amount': double.tryParse(amount.text.trim()) ?? 0,
        'provider': 'mpesa',
        'phoneNumber': phone.text.trim(),
        'idempotencyKey': 'pay-${widget.invoiceId}-${DateTime.now().millisecondsSinceEpoch}',
      });
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Payment initiated: ${res['status'] ?? 'pending'}')));
        ref.invalidate(customerInvoiceDetailProvider(widget.invoiceId));
        ref.invalidate(customerInvoicesProvider);
      }
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final async = ref.watch(customerInvoiceDetailProvider(widget.invoiceId));
    return Scaffold(
      appBar: AppBar(title: const Text('Invoice')),
      body: async.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text('Could not load invoice: $e')),
        data: (inv) {
          final items = (inv['items'] as List?)?.whereType<Map<String, dynamic>>().toList() ?? <Map<String, dynamic>>[];
          final outstanding = inv['amountOutstanding']?.toString() ?? '0';
          final status = inv['status']?.toString() ?? '';
          return ListView(
            padding: const EdgeInsets.all(16),
            children: <Widget>[
              Text(inv['invoiceNumber']?.toString() ?? '', style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: 4),
              Text('Status: $status'),
              Text('Total: ${inv['totalAmount']} ${inv['currency'] ?? 'KES'}'),
              Text('Paid: ${inv['amountPaid']}   Outstanding: $outstanding'),
              const Divider(height: 32),
              Text('Lines', style: Theme.of(context).textTheme.titleMedium),
              ...items.map((it) => ListTile(
                    dense: true,
                    title: Text(it['description']?.toString() ?? ''),
                    trailing: Text('${it['amount']}'),
                  )),
              const SizedBox(height: 16),
              if (status != 'paid' && status != 'void' && status != 'cancelled')
                FilledButton.icon(
                  onPressed: _busy ? null : _pay,
                  icon: const Icon(Icons.payment),
                  label: const Text('Pay outstanding'),
                ),
            ],
          );
        },
      ),
    );
  }
}