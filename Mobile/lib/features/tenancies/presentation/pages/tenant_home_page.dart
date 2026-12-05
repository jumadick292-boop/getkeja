import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/payments/presentation/state/payment_provider.dart';
import 'package:get_keja_mobile/features/tenancies/presentation/state/tenancy_state.dart'
    hide tenantDashboardProvider;
import 'package:get_keja_mobile/core/widgets/dashboard_shell.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class TenantHomePage extends ConsumerWidget {
  const TenantHomePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final dashboard = ref.watch(tenantDashboardProvider);
    final tenancies = ref.watch(tenancyProvider);
    final l10n = AppLocalizations.of(context)!;

    return DashboardShell(
      title: l10n.home,
      currentPath: '/tenant/dashboard',
      destinations: DashboardMenus.tenant(l10n),
      actions: [
        IconButton(
          tooltip: 'Refresh',
          icon: const Icon(Icons.refresh),
          onPressed: () {
            ref.invalidate(tenantDashboardProvider);
            ref.read(tenancyProvider.notifier).refresh();
          },
        ),
      ],
      body: dashboard.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(Icons.error_outline, size: 64, color: Colors.red),
                const SizedBox(height: 12),
                Text('$error', textAlign: TextAlign.center),
                const SizedBox(height: 12),
                OutlinedButton(
                  onPressed: () => ref.invalidate(tenantDashboardProvider),
                  child: const Text('Retry'),
                ),
              ],
            ),
          ),
        ),
        data: (paymentDashboard) {
          final d = paymentDashboard.dashboard;
          if (d.activeTenancyId.isEmpty) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Icon(
                      Icons.home_outlined,
                      size: 64,
                      color: Colors.grey,
                    ),
                    const SizedBox(height: 12),
                    const Text(
                      'No active tenancy is linked to this account',
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'Continue your house-seeker journey while you wait for tenancy onboarding.',
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 16),
                    FilledButton(
                      onPressed: () => context.go('/house-seeker'),
                      child: const Text('Open house seeker'),
                    ),
                  ],
                ),
              ),
            );
          }

          return RefreshIndicator(
            onRefresh: () async {
              ref.invalidate(tenantDashboardProvider);
              await ref.read(tenancyProvider.notifier).refresh();
            },
            child: ListView(
              padding: const EdgeInsets.all(16),
              physics: const AlwaysScrollableScrollPhysics(),
              children: [
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          d.propertyName,
                          style: Theme.of(context).textTheme.titleLarge,
                        ),
                        const SizedBox(height: 8),
                        Text('Unit ${d.unitNumber}'),
                        Text(
                          '${d.currency} ${d.outstandingBalance.toStringAsFixed(2)} outstanding',
                        ),
                        Text('Status: ${d.tenancyStatus ?? 'unknown'}'),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                tenancies.when(
                  loading: () => const LinearProgressIndicator(),
                  error: (_, _) => const SizedBox.shrink(),
                  data: (items) => items.length > 1
                      ? Card(
                          child: Padding(
                            padding: const EdgeInsets.all(12),
                            child: DropdownButtonFormField<String>(
                              initialValue: d.activeTenancyId,
                              decoration: const InputDecoration(
                                labelText: 'Tenancy',
                              ),
                              items: items
                                  .map(
                                    (item) => DropdownMenuItem(
                                      value: item.id,
                                      child: Text(
                                        '${item.statusLabel} • ${item.propertyId}',
                                      ),
                                    ),
                                  )
                                  .toList(),
                              onChanged: (id) {
                                if (id != null) {
                                  context.push('/tenant/tenancies/$id');
                                }
                              },
                            ),
                          ),
                        )
                      : const SizedBox.shrink(),
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    FilledButton.icon(
                      onPressed: () => context.push(
                        '/tenant/tenancies/${d.activeTenancyId}',
                      ),
                      icon: const Icon(Icons.home_outlined),
                      label: const Text('My Tenancy'),
                    ),
                    FilledButton.icon(
                      onPressed: () => context.push('/tenant/payments'),
                      icon: const Icon(Icons.payments_outlined),
                      label: const Text('Payments'),
                    ),
                    FilledButton.icon(
                      onPressed: () => context.push('/wallet'),
                      icon: const Icon(Icons.account_balance_wallet_outlined),
                      label: const Text('Wallet'),
                    ),
                    FilledButton.icon(
                      onPressed: () => context.push('/tenant/maintenance'),
                      icon: const Icon(Icons.build_outlined),
                      label: const Text('Maintenance'),
                    ),
                    FilledButton.icon(
                      onPressed: () => context.push(
                        '/tenant/tenancies/${d.activeTenancyId}/documents',
                      ),
                      icon: const Icon(Icons.folder_outlined),
                      label: const Text('Documents'),
                    ),
                    FilledButton.icon(
                      onPressed: () =>
                          context.push('/tenant/lifecycle-requests'),
                      icon: const Icon(Icons.event_note_outlined),
                      label: const Text('Requests'),
                    ),
                    FilledButton.icon(
                      onPressed: () => context.push('/tenant/utilities'),
                      icon: const Icon(Icons.bolt_outlined),
                      label: const Text('Utilities'),
                    ),
                    FilledButton.icon(
                      onPressed: () => context.push(
                        '/tenant/tenancies/${d.activeTenancyId}/participants',
                      ),
                      icon: const Icon(Icons.group_outlined),
                      label: const Text('Participants'),
                    ),
                    FilledButton.icon(
                      onPressed: () => context.push('/house-seeker'),
                      icon: const Icon(Icons.search_outlined),
                      label: const Text('Find another home'),
                    ),
                    FilledButton.icon(
                      onPressed: () => context.push('/marketplace'),
                      icon: const Icon(Icons.storefront_outlined),
                      label: const Text('Service providers'),
                    ),
                    FilledButton.icon(
                      onPressed: () => context.push('/marketplace/requests'),
                      icon: const Icon(Icons.receipt_long_outlined),
                      label: const Text('My service requests'),
                    ),
                  ],
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
