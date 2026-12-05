// Reconciliation admin overview (Task 14.3) — finance administrators only.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/features/reconciliation/presentation/state/reconciliation_provider.dart';

class ReconciliationAdminPage extends ConsumerWidget {
  const ReconciliationAdminPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final batchesAsync = ref.watch(reconciliationBatchesProvider);
    final exceptionsAsync = ref.watch(reconciliationExceptionsProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Reconciliation')),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(reconciliationBatchesProvider);
          ref.invalidate(reconciliationExceptionsProvider);
        },
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            Text('Batches', style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: AppSpacing.sm),
            batchesAsync.when(
              data: (batches) => batches.isEmpty
                  ? const Text('No reconciliation batches yet.')
                  : Column(
                      children: batches
                          .map((b) => Card(
                                child: ListTile(
                                  leading: const Icon(Icons.account_balance_wallet_outlined),
                                  title: Text('${b.provider} · ${b.status}'),
                                  subtitle: Text(
                                      'matched ${b.matchedRecords}/${b.totalRecords} · unmatched ${b.unmatchedRecords} · exceptions ${b.exceptionRecords}'),
                                ),
                              ))
                          .toList(),
                    ),
              loading: () => const LinearProgressIndicator(),
              error: (e, _) => Text('Failed to load batches: $e',
                  style: const TextStyle(color: Colors.red)),
            ),
            const SizedBox(height: AppSpacing.lg),
            Text('Exceptions', style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: AppSpacing.sm),
            exceptionsAsync.when(
              data: (exceptions) => exceptions.isEmpty
                  ? const Text('No exceptions.')
                  : Column(
                      children: exceptions
                          .map((e) => Card(
                                child: ListTile(
                                  leading: Icon(
                                    e.severity == 'high' || e.severity == 'critical'
                                        ? Icons.error_outline
                                        : Icons.warning_amber_outlined,
                                  ),
                                  title: Text(e.type),
                                  subtitle: Text('${e.severity} · ${e.status}${e.reason == null ? '' : ' · ${e.reason}'}'),
                                ),
                              ))
                          .toList(),
                    ),
              loading: () => const LinearProgressIndicator(),
              error: (e, _) => Text('Failed to load exceptions: $e',
                  style: const TextStyle(color: Colors.red)),
            ),
          ],
        ),
      ),
    );
  }
}