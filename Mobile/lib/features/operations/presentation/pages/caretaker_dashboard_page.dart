// Caretaker dashboard (Task 14.10) — assignment-scoped operational overview.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../l10n/generated/app_localizations.dart';
import '../../../../app/theme/design_system.dart';
import '../../../../core/widgets/dashboard_shell.dart';
import '../state/operations_provider.dart';

class CaretakerDashboardPage extends ConsumerWidget {
  const CaretakerDashboardPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context)!;
    final dash = ref.watch(caretakerDashboardProvider);
    final props = ref.watch(caretakerPropertiesProvider);
    final maint = ref.watch(caretakerMaintenanceProvider);
    final readings = ref.watch(caretakerReadingsProvider);

    return DashboardShell(
      title: l.caretakerDashboard,
      currentPath: '/caretaker',
      destinations: DashboardMenus.caretaker(l),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(caretakerDashboardProvider);
          ref.invalidate(caretakerPropertiesProvider);
          ref.invalidate(caretakerMaintenanceProvider);
          ref.invalidate(caretakerReadingsProvider);
        },
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            dash.when(
              data: (d) => Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.sm,
                children: [
                  _card(context, l.assignedProperties, d['assignedProperties']),
                  _card(context, l.openMaintenance, d['openMaintenance']),
                  _card(context, l.completedWork, d['completedMaintenance']),
                  _card(context, l.readingsPending, d['meterReadingsPending']),
                ],
              ),
              loading: () => Text(l.loading),
              error: (e, _) => Text('${l.failedToLoad}: $e', style: const TextStyle(color: Colors.red)),
            ),
            const SizedBox(height: AppSpacing.md),
            Text(l.assignedProperties, style: Theme.of(context).textTheme.titleMedium),
            props.when(
              data: (items) => items.isEmpty
                  ? Text(l.empty)
                  : Column(children: items.map((x) => ListTile(title: Text('${x['title'] ?? ''}'))).toList()),
              loading: () => Text(l.loading),
              error: (e, _) => Text('${l.failedToLoad}: $e', style: const TextStyle(color: Colors.red)),
            ),
            const SizedBox(height: AppSpacing.md),
            Text(l.openMaintenance, style: Theme.of(context).textTheme.titleMedium),
            maint.when(
              data: (items) => items.isEmpty
                  ? Text(l.empty)
                  : Column(
                      children: items
                          .map(
                            (x) => ListTile(
                              title: Text('${x['maintenanceType'] ?? 'Maintenance'}'),
                              subtitle: Text('${x['status'] ?? ''}'),
                              trailing: const Icon(Icons.chevron_right),
                              onTap: x['id'] == null
                                  ? null
                                  : () => context.push(
                                        '/caretaker/maintenance/${x['id']}',
                                      ),
                            ),
                          )
                          .toList(),
                    ),
              loading: () => Text(l.loading),
              error: (e, _) => Text('${l.failedToLoad}: $e', style: const TextStyle(color: Colors.red)),
            ),
            const SizedBox(height: AppSpacing.md),
            Text(l.readingsPending, style: Theme.of(context).textTheme.titleMedium),
            readings.when(
              data: (items) => items.isEmpty
                  ? Text(l.empty)
                  : Column(children: items.map((x) => ListTile(title: Text('${x['readingValue'] ?? ''} ${x['readingUnit'] ?? ''}'), subtitle: Text('${x['status'] ?? ''}'))).toList()),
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