// Arrears dashboard (Task 14.4) — landlord/manager property scope.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/arrears/presentation/state/arrears_provider.dart';
import 'package:get_keja_mobile/core/widgets/dashboard_shell.dart';

class ArrearsDashboardPage extends ConsumerWidget {
  const ArrearsDashboardPage({super.key, this.propertyId});
  final String? propertyId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context)!;
    final summaryAsync = ref.watch(arrearsSummaryProvider(propertyId));

    return DashboardShell(
      title: l.arrearsDashboard,
      currentPath: propertyId == null
          ? '/landlord/arrears'
          : '/landlord/arrears/$propertyId',
      destinations: [
        ...DashboardMenus.landlord(l),
        if (propertyId != null)
          DashboardDestination(
            label: l.arrearsDashboard,
            icon: Icons.warning_amber_outlined,
            path: '/landlord/arrears/$propertyId',
          ),
      ],
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(arrearsSummaryProvider(propertyId)),
        child: summaryAsync.when(
          data: (s) => ListView(
            padding: const EdgeInsets.all(AppSpacing.md),
            children: [
              Card(
                child: ListTile(
                  leading: const Icon(Icons.account_balance_wallet_outlined),
                  title: Text(l.totalOutstanding),
                  subtitle: Text('${s.totalOutstanding.toStringAsFixed(2)} '
                      '${s.byCurrency.isEmpty ? 'KES' : s.byCurrency.first.currency}'),
                ),
              ),
              const SizedBox(height: AppSpacing.sm),
              Text('${l.partiallyPaidCount}: ${s.partiallyPaid} · ${l.disputedCount}: ${s.disputed}',
                  style: Theme.of(context).textTheme.bodyMedium),
              const SizedBox(height: AppSpacing.lg),
              Text(l.ageing, style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: AppSpacing.sm),
              if (s.byAgeing.isEmpty)
                Text(l.noOutstandingInvoices)
              else
                Column(
                  children: s.byAgeing
                      .map((b) => ListTile(
                            dense: true,
                            leading: const Icon(Icons.schedule_outlined),
                            title: Text(b.label.isEmpty ? b.category : b.label),
                            trailing: Text('${b.amount.toStringAsFixed(2)} ${b.currency}'),
                          ))
                      .toList(),
                ),
            ],
          ),
          loading: () => Center(child: Text(l.loading)),
          error: (e, _) => ListView(children: [
            Text('${l.failedToLoadArrears}: $e',
                style: const TextStyle(color: Colors.red)),
          ]),
        ),
      ),
    );
  }
}