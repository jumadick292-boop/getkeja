// Statement history (Task 14.6).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/statements/presentation/state/statements_provider.dart';

class StatementHistoryPage extends ConsumerWidget {
  const StatementHistoryPage({super.key, this.propertyId});
  final String? propertyId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context)!;
    final async = ref.watch(statementHistoryProvider(propertyId));
    return Scaffold(
      appBar: AppBar(title: Text(l.statementHistory)),
      body: async.when(
        data: (rows) => rows.isEmpty
            ? Center(child: Text(l.noStatements))
            : ListView.separated(
                padding: const EdgeInsets.all(AppSpacing.md),
                itemCount: rows.length,
                separatorBuilder: (_, __) => const Divider(height: 1),
                itemBuilder: (_, i) {
                  final s = rows[i];
                  return ListTile(
                    leading: const Icon(Icons.description_outlined),
                    title: Text(s.reference),
                    subtitle: Text('${s.periodStart} → ${s.periodEnd} · v${s.version} · ${s.status}'),
                    trailing: Icon(s.reconciliationStatus == 'balanced' ? Icons.check_circle_outline : Icons.warning_amber_outlined,
                        color: s.reconciliationStatus == 'balanced' ? Colors.green : Colors.orange),
                    onTap: () => context.push('/landlord/financials/${s.id}'),
                  );
                },
              ),
        loading: () => Center(child: Text(l.loading)),
        error: (e, _) => Center(child: Text('${l.failedToLoadStatements}: $e', style: const TextStyle(color: Colors.red))),
      ),
    );
  }
}