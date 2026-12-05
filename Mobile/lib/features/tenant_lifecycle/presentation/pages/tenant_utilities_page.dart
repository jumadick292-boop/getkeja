import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/features/tenant_lifecycle/presentation/state/tenant_lifecycle_state.dart';

class TenantUtilitiesPage extends ConsumerWidget {
  const TenantUtilitiesPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(tenantUtilitiesProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Utilities')),
      body: async.when(
        data: (data) {
          final charges = (data['charges'] as List<dynamic>? ?? <dynamic>[])
              .whereType<Map<String, dynamic>>()
              .toList(growable: false);
          final meters = (data['meters'] as List<dynamic>? ?? <dynamic>[])
              .whereType<Map<String, dynamic>>()
              .toList(growable: false);
          final credits = (data['credits'] as List<dynamic>? ?? <dynamic>[])
              .whereType<Map<String, dynamic>>()
              .toList(growable: false);
          if (charges.isEmpty && meters.isEmpty && credits.isEmpty) {
            return const Center(
              child: Padding(
                padding: EdgeInsets.all(24),
                child: Text(
                  'No utility charges or meters are recorded for your unit yet.',
                  textAlign: TextAlign.center,
                ),
              ),
            );
          }
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              if (meters.isNotEmpty) ...[
                const AppSectionHeader(title: 'Meters'),
                AppCard(
                  child: Column(
                    children: meters
                        .map(
                          (m) => AppTile(
                            leading: const Icon(Icons.speed),
                            title: m['meterReference'] as String? ?? 'Meter',
                            subtitle:
                                '${m['utilityType'] ?? ''} (${m['unitOfMeasure'] ?? ''})',
                          ),
                        )
                        .toList(growable: false),
                  ),
                ),
                const SizedBox(height: 16),
              ],
              if (charges.isNotEmpty) ...[
                const AppSectionHeader(title: 'Utility charges'),
                AppCard(
                  child: Column(
                    children: charges
                        .map(
                          (c) => AppTile(
                            leading: const Icon(Icons.receipt_long),
                            title:
                                c['description'] as String? ?? 'Utility charge',
                            subtitle:
                                '${c['invoiceNumber'] ?? ''} · due ${c['dueDate'] ?? ''}',
                            trailing: Text(
                              '${c['currency'] ?? 'KES'} ${c['amount']}',
                              style: const TextStyle(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        )
                        .toList(growable: false),
                  ),
                ),
              ],
              if (credits.isNotEmpty) ...[
                const AppSectionHeader(title: 'Utility correction credits'),
                AppCard(
                  child: Column(
                    children: credits
                        .map((credit) {
                          final currency =
                              credit['currency'] as String? ?? 'KES';
                          return AppTile(
                            leading: const Icon(Icons.credit_score_outlined),
                            title: 'Correction credit',
                            subtitle:
                                '$currency ${credit['amount']} issued · '
                                '$currency ${credit['amountApplied']} applied',
                            trailing: Text(
                              '$currency ${credit['amountAvailable']} available',
                              style: const TextStyle(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          );
                        })
                        .toList(growable: false),
                  ),
                ),
              ],
            ],
          );
        },
        loading: () => const AppListSkeleton(rows: 4),
        error: (error, _) => Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Could not load utilities: $error'),
              const SizedBox(height: 12),
              SecondaryButton(
                label: 'Retry',
                onPressed: () => ref.invalidate(tenantUtilitiesProvider),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
