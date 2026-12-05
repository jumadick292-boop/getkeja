// Property expenses dashboard (Task 14.5) — landlord/manager.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/expenses/presentation/state/expenses_provider.dart';
import 'package:get_keja_mobile/core/widgets/dashboard_shell.dart';

class ExpensesDashboardPage extends ConsumerWidget {
  const ExpensesDashboardPage({super.key, this.propertyId});
  final String? propertyId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context)!;
    final listAsync = ref.watch(expensesListProvider(propertyId));
    final reportsAsync = ref.watch(expenseReportsProvider(propertyId));

    return DashboardShell(
      title: l.expensesDashboard,
      currentPath: '/landlord/billing/expenses',
      destinations: DashboardMenus.landlord(l),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push('/landlord/billing/expenses/new'),
        icon: const Icon(Icons.add),
        label: Text(l.createExpense),
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(expensesListProvider(propertyId));
          ref.invalidate(expenseReportsProvider(propertyId));
        },
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            reportsAsync.when(
              data: (r) => LayoutBuilder(
                builder: (context, constraints) {
                  final stats = [
                    _stat(l.totalExpenses, r.total),
                    _stat(l.totalPaid, r.paid),
                    _stat(l.outstandingPayable, r.outstanding),
                  ];
                  final compact =
                      constraints.maxWidth < 480 ||
                      MediaQuery.textScalerOf(context).scale(14) > 18;

                  return Card(
                    child: Padding(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      child: compact
                          ? Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                for (
                                  var index = 0;
                                  index < stats.length;
                                  index++
                                ) ...[
                                  if (index > 0)
                                    const SizedBox(height: AppSpacing.sm),
                                  stats[index],
                                ],
                              ],
                            )
                          : Row(
                              children: [
                                for (final stat in stats) Expanded(child: stat),
                              ],
                            ),
                    ),
                  );
                },
              ),
              loading: () => Text(l.loading),
              error: (e, _) => Text(
                '${l.failedToLoadExpenses}: $e',
                style: const TextStyle(color: Colors.red),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            listAsync.when(
              data: (items) => items.isEmpty
                  ? Text(l.noExpenses)
                  : Column(
                      children: items
                          .map(
                            (e) => Card(
                              child: ListTile(
                                leading: const Icon(
                                  Icons.receipt_long_outlined,
                                ),
                                title: Text(e.description),
                                subtitle: Text(
                                  '${e.amount.toStringAsFixed(2)} ${e.currency} · ${_status(l, e.status)}',
                                ),
                                trailing: const Icon(Icons.chevron_right),
                                onTap: () => context.push(
                                  '/landlord/billing/expenses/${e.id}',
                                ),
                              ),
                            ),
                          )
                          .toList(),
                    ),
              loading: () => Text(l.loading),
              error: (e, _) => Text(
                '${l.failedToLoadExpenses}: $e',
                style: const TextStyle(color: Colors.red),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _stat(String label, num value) => Column(
    children: [
      Text(
        value.toStringAsFixed(2),
        style: const TextStyle(fontWeight: FontWeight.bold),
      ),
      Text(label, style: const TextStyle(fontSize: 12)),
    ],
  );

  String _status(AppLocalizations l, String s) {
    switch (s) {
      case 'draft':
        return l.expenseStatusDraft;
      case 'submitted':
        return l.expenseStatusSubmitted;
      case 'approved':
        return l.expenseStatusApproved;
      case 'rejected':
        return l.expenseStatusRejected;
      case 'partially_paid':
        return l.expenseStatusPartiallyPaid;
      case 'paid':
        return l.expenseStatusPaid;
      case 'cancelled':
        return l.expenseStatusCancelled;
      default:
        return s;
    }
  }
}
