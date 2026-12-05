// Statement detail (Task 14.6) — snapshot, reconciliation, export, drill-down.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/statements/data/models/statement_models.dart';
import 'package:get_keja_mobile/features/statements/presentation/state/statements_provider.dart';

class StatementDetailPage extends ConsumerWidget {
  const StatementDetailPage({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context)!;
    final async = ref.watch(statementDetailProvider(id));
    return Scaffold(
      appBar: AppBar(title: Text(l.statementReference)),
      body: async.when(
        data: (d) => ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            Card(
              child: ListTile(
                leading: const Icon(Icons.description_outlined),
                title: Text(d.reference),
                subtitle: Text('${d.snapshot.periodStart} → ${d.snapshot.periodEnd} · v${d.version} · ${d.status}'),
                trailing: Text(d.reconciliationStatus == 'balanced' ? l.balanced : l.differences),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            ...d.snapshot.currencies.map((c) => _currencyCard(context, l, c)),
            const SizedBox(height: AppSpacing.md),
            Text(l.reconciliation, style: Theme.of(context).textTheme.titleMedium),
            ...d.snapshot.checks.map((c) => ListTile(
                  dense: true,
                  leading: Icon(c.status == 'balanced' ? Icons.check_circle_outline : Icons.warning_amber_outlined,
                      color: c.status == 'balanced' ? Colors.green : Colors.orange),
                  title: Text('${c.name} · ${c.currency}'),
                  trailing: Text(c.difference.toStringAsFixed(2)),
                )),
            const SizedBox(height: AppSpacing.md),
            Wrap(
              spacing: AppSpacing.sm,
              children: [
                OutlinedButton.icon(onPressed: () => context.push('/landlord/financials/$id/transactions'), icon: const Icon(Icons.list_alt), label: Text(l.viewTransactions)),
                OutlinedButton.icon(onPressed: () => _export(context, ref, 'pdf'), icon: const Icon(Icons.picture_as_pdf_outlined), label: Text(l.exportPdf)),
                OutlinedButton.icon(onPressed: () => _export(context, ref, 'csv'), icon: const Icon(Icons.grid_on_outlined), label: Text(l.exportCsv)),
              ],
            ),
          ],
        ),
        loading: () => Center(child: Text(l.loading)),
        error: (e, _) => Center(child: Text('${l.failedToLoadStatements}: $e', style: const TextStyle(color: Colors.red))),
      ),
    );
  }

  Widget _currencyCard(BuildContext context, AppLocalizations l, StatementCurrencySection c) {
    Widget kv(String k, num? v) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 1),
          child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            Text(k, style: const TextStyle(fontSize: 13)),
            Text((v ?? 0).toStringAsFixed(2), style: const TextStyle(fontWeight: FontWeight.w600)),
          ]),
        );
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${l.currency}: ${c.currency}', style: const TextStyle(fontWeight: FontWeight.bold)),
          const Divider(),
          Text(l.openingBalance, style: const TextStyle(fontSize: 12, color: Colors.grey)),
          kv(l.outstandingReceivables, c.opening['receivables']),
          kv(l.outstandingPayables, c.opening['payables']),
          kv(l.cashReceived, c.opening['cash']),
          const Divider(),
          Text(l.period, style: const TextStyle(fontSize: 12, color: Colors.grey)),
          kv(l.incomeRecognized, c.period['rentInvoiced']),
          kv(l.cashReceived, c.period['rentReceived']),
          kv(l.expensesRecognized, c.period['expensesRecognized']),
          kv(l.cashPaid, c.period['supplierPayments']),
          const Divider(),
          Text(l.closingBalance, style: const TextStyle(fontSize: 12, color: Colors.grey)),
          kv(l.outstandingReceivables, c.closing['receivables']),
          kv(l.outstandingPayables, c.closing['payables']),
          kv(l.cashPaid, c.closing['cash']),
          kv(l.unappliedFunds, c.closing['unapplied']),
        ]),
      ),
    );
  }

  Future<void> _export(BuildContext context, WidgetRef ref, String format) async {
    final l = AppLocalizations.of(context)!;
    try {
      await ref.read(statementsRemoteDataSourceProvider).download(id, format);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('${format.toUpperCase()} ${l.exportPdf}')));
      }
    } catch (e) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }
}