// Provider accepted quotations + linked job + payment status (Task 14.19).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';

final providerAcceptedQuotationsProvider = FutureProvider<List<Map<String, dynamic>>>(
  (ref) => ref.read(movingRemoteDataSourceProvider).listProviderAcceptedQuotations(),
);

class ProviderAcceptedQuotationsPage extends ConsumerWidget {
  const ProviderAcceptedQuotationsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(providerAcceptedQuotationsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Accepted quotations')),
      body: async.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text('Could not load: $e')),
        data: (rows) => rows.isEmpty
            ? const Center(child: Text('No accepted quotations yet.'))
            : ListView(
                padding: const EdgeInsets.all(16),
                children: rows.map((q) {
                  final total = q['total']?.toString() ?? '0';
                  final jobStatus = q['jobStatus']?.toString() ?? '';
                  final invStatus = q['invoiceStatus']?.toString() ?? 'no invoice';
                  final outstanding = q['outstanding']?.toString() ?? '';
                  return Card(
                    child: ListTile(
                      leading: const Icon(Icons.task_alt),
                      title: Text('Job ${q['jobId'] ?? ''}'),
                      subtitle: Text('$jobStatus • invoice: $invStatus${outstanding.isNotEmpty ? ' • outstanding $outstanding' : ''}'),
                      trailing: Text('$total ${q['currency'] ?? 'KES'}'),
                    ),
                  );
                }).toList(),
              ),
      ),
    );
  }
}