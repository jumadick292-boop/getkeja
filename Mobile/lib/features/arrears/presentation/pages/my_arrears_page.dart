// Tenant my-arrears (Task 14.4) — a tenant's own outstanding invoices.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/arrears/presentation/state/arrears_provider.dart';

class MyArrearsPage extends ConsumerWidget {
  const MyArrearsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context)!;
    final summaryAsync = ref.watch(myArrearsProvider);
    final invoicesAsync = ref.watch(arrearsInvoicesProvider(null));

    return Scaffold(
      appBar: AppBar(title: Text(l.myArrears)),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(myArrearsProvider);
          ref.invalidate(arrearsInvoicesProvider(null));
        },
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            summaryAsync.when(
              data: (s) => Card(
                child: ListTile(
                  leading: const Icon(Icons.receipt_long_outlined),
                  title: Text(l.totalOutstanding),
                  subtitle: Text(s.totalOutstanding.toStringAsFixed(2)),
                ),
              ),
              loading: () => Text(l.loading),
              error: (e, _) => Text('${l.failedToLoadArrears}: $e',
                  style: const TextStyle(color: Colors.red)),
            ),
            const SizedBox(height: AppSpacing.md),
            Text(l.invoices, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: AppSpacing.sm),
            invoicesAsync.when(
              data: (invoices) => invoices.isEmpty
                  ? Text(l.noOutstandingInvoices)
                  : Column(
                      children: invoices
                          .map((inv) => Card(
                                child: ListTile(
                                  leading: const Icon(Icons.description_outlined),
                                  title: Text(inv.invoiceNumber),
                                  subtitle: Text(
                                      '${inv.amountOutstanding.toStringAsFixed(2)} ${inv.currency} · ${inv.category}'),
                                  trailing: const Icon(Icons.chevron_right),
                                  onTap: () => context.push('/arrears/invoices/${inv.id}'),
                                ),
                              ))
                          .toList(),
                    ),
              loading: () => Text(l.loading),
              error: (e, _) => Text('${l.failedToLoadArrears}: $e',
                  style: const TextStyle(color: Colors.red)),
            ),
          ],
        ),
      ),
    );
  }
}