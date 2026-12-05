// Customer moving jobs list (Task 13.6).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';
import 'package:get_keja_mobile/core/widgets/dashboard_card_family.dart';

class MovingJobsPage extends ConsumerStatefulWidget {
  const MovingJobsPage({super.key});

  @override
  ConsumerState<MovingJobsPage> createState() => _MovingJobsPageState();
}

class _MovingJobsPageState extends ConsumerState<MovingJobsPage> {
  @override
  void initState() {
    super.initState();
    Future<void>.microtask(
      () => ref.read(customerMovingJobsProvider.notifier).load(),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final jobs = ref.watch(customerMovingJobsProvider);
    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.movingJobs),
        actions: <Widget>[
          IconButton(
            tooltip: 'New moving request',
            icon: const Icon(Icons.add_box_outlined),
            onPressed: () => context.pushNamed('moving-request-wizard'),
          ),
          IconButton(
            tooltip: 'Quotations',
            icon: const Icon(Icons.request_quote_outlined),
            onPressed: () => context.pushNamed('moving-quotations'),
          ),
          IconButton(
            tooltip: 'Find companies',
            icon: const Icon(Icons.search),
            onPressed: () => context.pushNamed('moving-marketplace-search'),
          ),
          IconButton(
            tooltip: 'Invoices',
            icon: const Icon(Icons.receipt_long),
            onPressed: () => context.pushNamed('moving-invoices'),
          ),
        ],
      ),
      body: jobs.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('$error'),
              const SizedBox(height: 8),
              OutlinedButton(
                onPressed: () =>
                    ref.read(customerMovingJobsProvider.notifier).load(),
                child: Text(l10n.movingRetry),
              ),
            ],
          ),
        ),
        data: (items) {
          if (items.isEmpty) return Center(child: Text(l10n.movingNoJobs));
          return ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: items.length,
            separatorBuilder: (_, __) => const Divider(height: 1),
            itemBuilder: (context, index) {
              final job = items[index];
              final id = job['id'] as String? ?? '';
              final status = (job['status'] as String? ?? '').replaceAll(
                '_',
                ' ',
              );
              final date = job['agreedMoveDate'] as String? ?? '';
              return WorkflowRecordCard(
                title: status.isEmpty ? l10n.movingJobs : status,
                status: status,
                subtitle: date.isEmpty ? null : date,
                icon: Icons.local_shipping_outlined,
                onTap: () => context.push('/moving/jobs/$id'),
              );
            },
          );
        },
      ),
    );
  }
}
