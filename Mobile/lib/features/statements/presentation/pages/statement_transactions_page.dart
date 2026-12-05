// Statement transaction drill-down (Task 14.6).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/statements/presentation/state/statements_provider.dart';

class StatementTransactionsPage extends ConsumerWidget {
  const StatementTransactionsPage({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context)!;
    final async = ref.watch(statementTransactionsProvider(id));
    return Scaffold(
      appBar: AppBar(title: Text(l.transactions)),
      body: async.when(
        data: (rows) => rows.isEmpty
            ? Center(child: Text(l.noTransactions))
            : ListView.separated(
                padding: const EdgeInsets.all(AppSpacing.md),
                itemCount: rows.length,
                separatorBuilder: (_, __) => const Divider(height: 1),
                itemBuilder: (_, i) {
                  final t = rows[i];
                  return ListTile(
                    leading: Icon(t.credit > 0 ? Icons.outbound : Icons.receipt_long_outlined),
                    title: Text(t.description),
                    subtitle: Text('${t.date} · ${t.category} · ${t.currency}'),
                    trailing: Text('Dr ${t.debit.toStringAsFixed(2)} / Cr ${t.credit.toStringAsFixed(2)}'),
                  );
                },
              ),
        loading: () => Center(child: Text(l.loading)),
        error: (e, _) => Center(child: Text('${l.failedToLoadStatements}: $e', style: const TextStyle(color: Colors.red))),
      ),
    );
  }
}