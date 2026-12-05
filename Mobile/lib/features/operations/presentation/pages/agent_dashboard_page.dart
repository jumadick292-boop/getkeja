// Agent dashboard (Task 14.10) — role-protected operational overview.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/generated/app_localizations.dart';
import '../../../../app/theme/design_system.dart';
import '../../../../core/widgets/dashboard_shell.dart';
import '../state/operations_provider.dart';

class AgentDashboardPage extends ConsumerWidget {
  const AgentDashboardPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context)!;
    final dash = ref.watch(agentDashboardProvider);
    final listings = ref.watch(agentListingsProvider);
    final enquiries = ref.watch(agentEnquiriesProvider);
    final viewings = ref.watch(agentViewingsProvider);
    final apps = ref.watch(agentApplicationsProvider);

    return DashboardShell(
      title: l.agentDashboard,
      currentPath: '/agent',
      destinations: DashboardMenus.agent(l),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(agentDashboardProvider);
          ref.invalidate(agentListingsProvider);
          ref.invalidate(agentEnquiriesProvider);
          ref.invalidate(agentViewingsProvider);
          ref.invalidate(agentApplicationsProvider);
        },
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            dash.when(
              data: (d) => Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.sm,
                children: [
                  _card(context, l.authorizedListings, d['authorizedProperties']),
                  _card(context, l.publishedListings, d['listingsPublished']),
                  _card(context, l.newEnquiries, d['enquiriesNew']),
                  _card(context, l.pendingViewings, d['viewingsPending']),
                  _card(context, l.awaitingApplications, d['applicationsAwaiting']),
                ],
              ),
              loading: () => Text(l.loading),
              error: (e, _) => Text('${l.failedToLoad}: $e', style: const TextStyle(color: Colors.red)),
            ),
            const SizedBox(height: AppSpacing.md),
            Text(l.authorizedListings, style: Theme.of(context).textTheme.titleMedium),
            listings.when(
              data: (items) => items.isEmpty
                  ? Text(l.empty)
                  : Column(children: items.map((x) => ListTile(title: Text('${x['title'] ?? ''}'), subtitle: Text('${x['status'] ?? ''}'))).toList()),
              loading: () => Text(l.loading),
              error: (e, _) => Text('${l.failedToLoad}: $e', style: const TextStyle(color: Colors.red)),
            ),
            const SizedBox(height: AppSpacing.md),
            Text(l.newEnquiries, style: Theme.of(context).textTheme.titleMedium),
            enquiries.when(
              data: (items) => items.isEmpty
                  ? Text(l.empty)
                  : Column(children: items.map((x) => ListTile(title: Text('${x['status'] ?? ''}'))).toList()),
              loading: () => Text(l.loading),
              error: (e, _) => Text('${l.failedToLoad}: $e', style: const TextStyle(color: Colors.red)),
            ),
            const SizedBox(height: AppSpacing.md),
            Text(l.pendingViewings, style: Theme.of(context).textTheme.titleMedium),
            viewings.when(
              data: (items) => items.isEmpty
                  ? Text(l.empty)
                  : Column(children: items.map((x) => ListTile(title: Text('${x['status'] ?? ''}'), subtitle: Text('${x['scheduledAt'] ?? ''}'))).toList()),
              loading: () => Text(l.loading),
              error: (e, _) => Text('${l.failedToLoad}: $e', style: const TextStyle(color: Colors.red)),
            ),
            const SizedBox(height: AppSpacing.md),
            Text(l.awaitingApplications, style: Theme.of(context).textTheme.titleMedium),
            apps.when(
              data: (items) => items.isEmpty
                  ? Text(l.empty)
                  : Column(children: items.map((x) => ListTile(title: Text('${x['status'] ?? ''}'))).toList()),
              loading: () => Text(l.loading),
              error: (e, _) => Text('${l.failedToLoad}: $e', style: const TextStyle(color: Colors.red)),
            ),
          ],
        ),
      ),
    );
  }

  Widget _card(BuildContext context, String label, dynamic value) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('$value', style: Theme.of(context).textTheme.headlineSmall),
            const SizedBox(height: 4),
            Text(label),
          ],
        ),
      ),
    );
  }
}