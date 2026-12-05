// Property expense detail (Task 14.5) — status, payments, actions.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/expenses/presentation/state/expenses_provider.dart';

class ExpenseDetailPage extends ConsumerWidget {
  const ExpenseDetailPage({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context)!;
    final detailAsync = ref.watch(expenseDetailProvider(id));

    return Scaffold(
      appBar: AppBar(title: Text(l.expense)),
      body: detailAsync.when(
        data: (d) => ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            Card(
              child: ListTile(
                leading: const Icon(Icons.receipt_long_outlined),
                title: Text(d.expense.description),
                subtitle: Text(
                    '${d.expense.amount.toStringAsFixed(2)} ${d.expense.currency} · ${_status(l, d.expense.status)}'),
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            Text('${l.totalPaid}: ${d.totalPaid.toStringAsFixed(2)} · ${l.outstandingPayable}: ${d.outstanding.toStringAsFixed(2)}'),
            const SizedBox(height: AppSpacing.md),
            if (d.expense.status == 'draft')
              FilledButton(onPressed: () => _submit(ref), child: Text(l.submitForApproval)),
            if (d.expense.status == 'submitted')
              FilledButton(onPressed: () => _approve(ref), child: Text(l.approveExpense)),
            if (d.expense.status == 'approved' || d.expense.status == 'partially_paid')
              OutlinedButton.icon(
                onPressed: () => _pay(context, ref, d),
                icon: const Icon(Icons.payments_outlined),
                label: Text(l.recordPayment),
              ),
            const SizedBox(height: AppSpacing.lg),
            Text(l.paymentHistory, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: AppSpacing.sm),
            if (d.payments.isEmpty)
              Text(l.noPayments)
            else
              Column(
                children: d.payments
                    .map((p) => ListTile(
                          dense: true,
                          leading: const Icon(Icons.payments_outlined),
                          title: Text('${p.amount.toStringAsFixed(2)} ${p.currency}'),
                          subtitle: Text('${p.paymentMethod} · ${p.paymentDate} · ${p.status}'),
                        ))
                    .toList(),
              ),
          ],
        ),
        loading: () => Center(child: Text(l.loading)),
        error: (e, _) => Center(
          child: Text('${l.failedToLoadExpenses}: $e', style: const TextStyle(color: Colors.red)),
        ),
      ),
    );
  }

  Future<void> _submit(WidgetRef ref) async {
    await ref.read(expensesRemoteDataSourceProvider).submit(id);
    ref.invalidate(expenseDetailProvider(id));
  }

  Future<void> _approve(WidgetRef ref) async {
    await ref.read(expensesRemoteDataSourceProvider).approve(id);
    ref.invalidate(expenseDetailProvider(id));
  }

  Future<void> _pay(BuildContext context, WidgetRef ref, dynamic d) async {
    final l = AppLocalizations.of(context)!;
    final amount = TextEditingController();
    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l.recordPayment),
        content: TextField(controller: amount, decoration: InputDecoration(labelText: l.expenseAmount)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(l.cancel)),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: Text(l.save)),
        ],
      ),
    );
    if (saved == true) {
      await ref.read(expensesRemoteDataSourceProvider).recordPayment(
            id,
            amount: num.tryParse(amount.text) ?? 0,
            currency: d.expense.currency,
            paymentMethod: 'other',
            paymentDate: DateTime.now().toIso8601String().substring(0, 10),
          );
      ref.invalidate(expenseDetailProvider(id));
    }
  }

  String _status(AppLocalizations l, String s) {
    switch (s) {
      case 'draft':
        return l.expenseStatusDraft;
      case 'submitted':
        return l.expenseStatusSubmitted;
      case 'approved':
        return l.expenseStatusApproved;
      case 'rejected':
        return l.expenseStatusRejected;
      case 'partially_paid':
        return l.expenseStatusPartiallyPaid;
      case 'paid':
        return l.expenseStatusPaid;
      case 'cancelled':
        return l.expenseStatusCancelled;
      default:
        return s;
    }
  }
}