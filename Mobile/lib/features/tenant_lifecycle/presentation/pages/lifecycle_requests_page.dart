import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/features/tenant_lifecycle/presentation/pages/lifecycle_request_form_page.dart';
import 'package:get_keja_mobile/features/tenant_lifecycle/presentation/state/tenant_lifecycle_state.dart';

class LifecycleRequestsPage extends ConsumerWidget {
  const LifecycleRequestsPage({super.key});

  static const _typeLabels = <String, String>{
    'renewal': 'Renewal request',
    'non_renewal': 'Intention not to renew',
    'notice_to_vacate': 'Notice to vacate',
    'move_out_inspection': 'Move-out inspection',
  };

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final requestsAsync = ref.watch(lifecycleRequestsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Tenancy requests')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => Navigator.of(context).push(
          MaterialPageRoute<void>(builder: (_) => const LifecycleRequestFormPage()),
        ),
        icon: const Icon(Icons.add),
        label: const Text('New request'),
      ),
      body: requestsAsync.when(
        data: (requests) {
          if (requests.isEmpty) {
            return const Center(child: Text('No tenancy requests yet.'));
          }
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: requests.length,
            separatorBuilder: (_, __) => const SizedBox(height: 12),
            itemBuilder: (context, index) {
              final r = requests[index];
              final type = r['requestType'] as String? ?? 'renewal';
              final status = r['status'] as String? ?? 'submitted';
              return AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(child: Text(_typeLabels[type] ?? type)),
                        _StatusChip(status: status),
                      ],
                    ),
                    if ((r['message'] as String?)?.isNotEmpty ?? false) ...[
                      const SizedBox(height: 8),
                      Text(r['message'] as String),
                    ],
                    if ((r['proposedMoveOutDate'] as String?)?.isNotEmpty ?? false) ...[
                      const SizedBox(height: 8),
                      Text('Proposed move-out: ${r['proposedMoveOutDate']}'),
                    ],
                  ],
                ),
              );
            },
          );
        },
        loading: () => const AppListSkeleton(rows: 4),
        error: (error, _) => Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Could not load requests: $error'),
              const SizedBox(height: 12),
              SecondaryButton(
                label: 'Retry',
                onPressed: () => ref.invalidate(lifecycleRequestsProvider),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _StatusChip extends StatelessWidget {
  const _StatusChip({required this.status});
  final String status;

  @override
  Widget build(BuildContext context) {
    final color = switch (status) {
      'approved' || 'completed' => Colors.green,
      'rejected' => Colors.red,
      'withdrawn' => Colors.grey,
      'under_review' => Colors.orange,
      _ => Colors.blue,
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.15),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(
        status.replaceAll('_', ' '),
        style: TextStyle(color: color, fontWeight: FontWeight.w600, fontSize: 12),
      ),
    );
  }
}