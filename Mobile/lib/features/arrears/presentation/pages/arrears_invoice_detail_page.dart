// Arrears invoice detail (Task 14.4) — promises, disputes, reminders, history.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/arrears/presentation/state/arrears_provider.dart';

class ArrearsInvoiceDetailPage extends ConsumerWidget {
  const ArrearsInvoiceDetailPage({super.key, required this.invoiceId});
  final String invoiceId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context)!;
    final detailAsync = ref.watch(arrearsDetailProvider(invoiceId));
    final remindersAsync = ref.watch(arrearsRemindersProvider(invoiceId));

    return Scaffold(
      appBar: AppBar(title: Text(l.invoiceArrears)),
      body: detailAsync.when(
        data: (d) => ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            Card(
              child: ListTile(
                leading: const Icon(Icons.receipt_long_outlined),
                title: Text(d.invoice.invoiceNumber),
                subtitle: Text(
                    '${l.outstandingLabel} ${d.invoice.amountOutstanding.toStringAsFixed(2)} ${d.invoice.currency} · ${d.invoice.category}'),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            Row(
              children: [
                OutlinedButton.icon(
                  onPressed: () => _createPromise(context, ref, d.invoice.id),
                  icon: const Icon(Icons.assignment_outlined),
                  label: Text(l.promiseToPay),
                ),
                const SizedBox(width: AppSpacing.sm),
                OutlinedButton.icon(
                  onPressed: () => _raiseDispute(context, ref, d.invoice.id),
                  icon: const Icon(Icons.flag_outlined),
                  label: Text(l.raiseDispute),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.lg),
            Text(l.promises, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: AppSpacing.sm),
            if (d.promises.isEmpty)
              Text(l.noPromises)
            else
              Column(
                children: d.promises
                    .map((p) => ListTile(
                          dense: true,
                          leading: const Icon(Icons.event_outlined),
                          title: Text(
                              '${p.amount.toStringAsFixed(2)} ${p.currency} · ${p.fulfilment}'),
                          subtitle: Text('${p.expectedDate} · ${p.status}'),
                          trailing: (p.status == 'proposed' || p.status == 'accepted')
                              ? Row(mainAxisSize: MainAxisSize.min, children: [
                                  IconButton(
                                    icon: const Icon(Icons.check),
                                    tooltip: l.accept,
                                    onPressed: () => _respond(ref, p.id, 'accept'),
                                  ),
                                  IconButton(
                                    icon: const Icon(Icons.close),
                                    tooltip: l.cancel,
                                    onPressed: () => _respond(ref, p.id, 'cancel'),
                                  ),
                                ])
                              : null,
                        ))
                    .toList(),
              ),
            const SizedBox(height: AppSpacing.lg),
            Text(l.disputes, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: AppSpacing.sm),
            if (d.disputes.isEmpty)
              Text(l.noDisputes)
            else
              Column(
                children: d.disputes
                    .map((x) => ListTile(
                          dense: true,
                          leading: const Icon(Icons.gavel_outlined),
                          title: Text(x.reasonCategory),
                          subtitle: Text('${x.status} · ${x.explanation}'),
                          trailing: (x.status == 'submitted' ||
                                  x.status == 'under_review' ||
                                  x.status == 'awaiting_information')
                              ? TextButton(
                                  onPressed: () => _withdraw(ref, x.id),
                                  child: Text(l.withdraw),
                                )
                              : null,
                        ))
                    .toList(),
              ),
            const SizedBox(height: AppSpacing.lg),
            Text(l.paymentHistory, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: AppSpacing.sm),
            if (d.allocations.isEmpty)
              Text(l.noPayments)
            else
              Column(
                children: d.allocations
                    .map((a) => ListTile(
                          dense: true,
                          leading: const Icon(Icons.payments_outlined),
                          title: Text(a.amountAllocated.toStringAsFixed(2)),
                          subtitle: Text(a.invoiceNumber ?? ''),
                        ))
                    .toList(),
              ),
            const SizedBox(height: AppSpacing.lg),
            Text(l.reminderHistory, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: AppSpacing.sm),
            remindersAsync.when(
              data: (reminders) => reminders.isEmpty
                  ? Text(l.noReminders)
                  : Column(
                      children: reminders
                          .map((r) => ListTile(
                                dense: true,
                                leading: const Icon(Icons.notifications_outlined),
                                title: Text(r.milestone),
                                subtitle: Text(r.status),
                              ))
                          .toList(),
                    ),
              loading: () => Text(l.loading),
              error: (e, _) => Text('${l.failedToLoadArrears}: $e',
                  style: const TextStyle(color: Colors.red)),
            ),
          ],
        ),
        loading: () => Center(child: Text(l.loading)),
        error: (e, _) => Center(
          child: Text('${l.failedToLoadArrears}: $e',
              style: const TextStyle(color: Colors.red)),
        ),
      ),
    );
  }

  Future<void> _respond(WidgetRef ref, String promiseId, String action) async {
    await ref.read(arrearsRemoteDataSourceProvider).respondPromise(promiseId, action);
    ref.invalidate(arrearsDetailProvider(invoiceId));
  }

  Future<void> _withdraw(WidgetRef ref, String disputeId) async {
    await ref.read(arrearsRemoteDataSourceProvider).withdrawDispute(disputeId);
    ref.invalidate(arrearsDetailProvider(invoiceId));
  }

  Future<void> _createPromise(
      BuildContext context, WidgetRef ref, String invId) async {
    final l = AppLocalizations.of(context)!;
    final amount = TextEditingController();
    final date = TextEditingController();
    final saved = await showDialog<bool>(
      context: context,
      builder: (dialogCtx) => AlertDialog(
        title: Text(l.recordPromise),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: amount, decoration: InputDecoration(labelText: l.amount)),
            TextField(
                controller: date,
                decoration: InputDecoration(labelText: l.expectedDate)),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogCtx, false), child: Text(l.cancel)),
          FilledButton(onPressed: () => Navigator.pop(dialogCtx, true), child: Text(l.save)),
        ],
      ),
    );
    if (saved == true) {
      await ref.read(arrearsRemoteDataSourceProvider).createPromise(
            invoiceId: invId,
            amount: num.tryParse(amount.text) ?? 0,
            currency: 'KES',
            expectedDate: date.text,
          );
      ref.invalidate(arrearsDetailProvider(invId));
    }
  }

  Future<void> _raiseDispute(
      BuildContext context, WidgetRef ref, String invId) async {
    final l = AppLocalizations.of(context)!;
    final reason = TextEditingController();
    final explanation = TextEditingController();
    final saved = await showDialog<bool>(
      context: context,
      builder: (dialogCtx) => AlertDialog(
        title: Text(l.raiseDispute),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: reason, decoration: InputDecoration(labelText: l.reasonCategory)),
            TextField(controller: explanation, decoration: InputDecoration(labelText: l.explanation)),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogCtx, false), child: Text(l.cancel)),
          FilledButton(onPressed: () => Navigator.pop(dialogCtx, true), child: Text(l.submit)),
        ],
      ),
    );
    if (saved == true) {
      await ref.read(arrearsRemoteDataSourceProvider).submitDispute(
            invoiceId: invId,
            reasonCategory: reason.text,
            explanation: explanation.text,
          );
      ref.invalidate(arrearsDetailProvider(invId));
    }
  }
}