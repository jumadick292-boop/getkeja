// Landlord financial overview dashboard (Task 14.6).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/statements/presentation/state/statements_provider.dart';
import 'package:get_keja_mobile/core/widgets/dashboard_shell.dart';

class StatementsDashboardPage extends ConsumerWidget {
  const StatementsDashboardPage({super.key, this.propertyId});
  final String? propertyId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context)!;
    final async = ref.watch(statementsDashboardProvider(propertyId));
    return DashboardShell(
      title: l.financialOverview,
      currentPath: '/landlord/financials',
      destinations: DashboardMenus.landlord(l),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push('/landlord/financials/period'),
        icon: const Icon(Icons.description_outlined),
        label: Text(l.generateStatement),
      ),
      body: RefreshIndicator(
        onRefresh: () async =>
            ref.invalidate(statementsDashboardProvider(propertyId)),
        child: async.when(
          data: (d) => ListView(
            padding: const EdgeInsets.all(AppSpacing.md),
            children: [
              if (d.totals.isEmpty)
                Text(l.noStatements)
              else
                ...d.totals.map(
                  (t) => Card(
                    child: Padding(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${l.currency}: ${t['currency'] ?? ''}',
                            style: const TextStyle(fontWeight: FontWeight.bold),
                          ),
                          const SizedBox(height: AppSpacing.sm),
                          _row(context, l.totalRentInvoiced, t['rentInvoiced']),
                          _row(context, l.totalRentReceived, t['rentReceived']),
                          _row(
                            context,
                            l.outstandingRent,
                            t['outstandingRent'],
                          ),
                          _row(
                            context,
                            l.totalExpenses,
                            t['expensesRecognized'],
                          ),
                          _row(
                            context,
                            l.supplierPayments,
                            t['supplierPayments'],
                          ),
                          _row(
                            context,
                            l.outstandingPayables,
                            t['outstandingPayables'],
                          ),
                          _row(context, l.unappliedFunds, t['unapplied']),
                        ],
                      ),
                    ),
                  ),
                ),
              const SizedBox(height: AppSpacing.md),
              if (d.byProperty.isNotEmpty) ...[
                Text(
                  l.byProperty,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: AppSpacing.sm),
                ...d.byProperty.map(
                  (p) => Card(
                    child: ListTile(
                      leading: const Icon(Icons.apartment_outlined),
                      title: Text(p['propertyName'] as String? ?? ''),
                      subtitle: Text(_propertySubtitle(p)),
                    ),
                  ),
                ),
              ],
              if (d.topExpenseCategories.isNotEmpty) ...[
                const SizedBox(height: AppSpacing.md),
                Text(
                  l.topExpenseCategories,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: AppSpacing.sm),
                ...d.topExpenseCategories.map(
                  (c) => ListTile(
                    dense: true,
                    leading: const Icon(Icons.label_outline),
                    title: Text(c['category'] as String? ?? ''),
                    trailing: Text(
                      (c['amount'] as num? ?? 0).toStringAsFixed(2),
                    ),
                  ),
                ),
              ],
              const SizedBox(height: AppSpacing.md),
              Row(
                children: [
                  OutlinedButton.icon(
                    onPressed: () =>
                        context.push('/landlord/financials/history'),
                    icon: const Icon(Icons.history),
                    label: Text(l.statementHistory),
                  ),
                ],
              ),
            ],
          ),
          loading: () => Center(child: Text(l.loading)),
          error: (e, _) => Center(
            child: Text(
              '${l.failedToLoadStatements}: $e',
              style: const TextStyle(color: Colors.red),
            ),
          ),
        ),
      ),
    );
  }

  Widget _row(BuildContext context, String label, dynamic value) {
    final amount = Text(
      (value as num? ?? 0).toStringAsFixed(2),
      style: const TextStyle(fontWeight: FontWeight.w600),
    );
    final compact =
        MediaQuery.sizeOf(context).width < 400 ||
        MediaQuery.textScalerOf(context).scale(14) > 18;

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: compact
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: const TextStyle(fontSize: 13)),
                SizedBox(
                  width: double.infinity,
                  child: FittedBox(
                    alignment: Alignment.centerLeft,
                    fit: BoxFit.scaleDown,
                    child: amount,
                  ),
                ),
              ],
            )
          : Row(
              children: [
                Expanded(
                  child: Text(label, style: const TextStyle(fontSize: 13)),
                ),
                Flexible(
                  child: FittedBox(
                    alignment: Alignment.centerRight,
                    fit: BoxFit.scaleDown,
                    child: amount,
                  ),
                ),
              ],
            ),
    );
  }

  String _propertySubtitle(Map<String, dynamic> p) {
    final list = (p['byCurrency'] as List<dynamic>? ?? <dynamic>[]);
    final parts = list.whereType<Map<String, dynamic>>().map(
      (c) =>
          '${c['currency'] ?? ''} in ${(c['invoiced'] as num? ?? 0).toStringAsFixed(0)} / out ${(c['expensesRecognized'] as num? ?? 0).toStringAsFixed(0)}',
    );
    return parts.join(' · ');
  }
}
