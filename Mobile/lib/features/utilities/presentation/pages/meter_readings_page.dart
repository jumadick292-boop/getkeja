// Meter readings, consumption & anomalies (Task 14.7.3).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/utilities/data/models/utility_models.dart';
import 'package:get_keja_mobile/features/utilities/presentation/state/utilities_provider.dart';

class MeterReadingsPage extends ConsumerStatefulWidget {
  const MeterReadingsPage({super.key, required this.meterId});
  final String meterId;
  @override
  ConsumerState<MeterReadingsPage> createState() => _MeterReadingsPageState();
}

class _MeterReadingsPageState extends ConsumerState<MeterReadingsPage> {
  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context)!;
    final readings = ref.watch(meterReadingsProvider(widget.meterId));
    final consumption = ref.watch(meterConsumptionProvider(widget.meterId));
    final anomalies = ref.watch(meterAnomaliesProvider(widget.meterId));
    return Scaffold(
      appBar: AppBar(title: Text(l.meterReadings)),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _submit(context, l),
        icon: const Icon(Icons.add),
        label: Text(l.addReading),
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(meterReadingsProvider(widget.meterId));
          ref.invalidate(meterConsumptionProvider(widget.meterId));
          ref.invalidate(meterAnomaliesProvider(widget.meterId));
        },
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            _consumptionCard(l, consumption),
            const SizedBox(height: AppSpacing.md),
            Text(l.meterReadings, style: Theme.of(context).textTheme.titleMedium),
            readings.when(
              data: (items) => items.isEmpty
                  ? Text(l.noReadings)
                  : Column(children: items.map((r) => _readingTile(context, l, r)).toList()),
              loading: () => Text(l.loading),
              error: (e, _) => Text('${l.failedToLoadUtilities}: $e', style: const TextStyle(color: Colors.red)),
            ),
            const SizedBox(height: AppSpacing.md),
            Text(l.anomalies, style: Theme.of(context).textTheme.titleMedium),
            anomalies.when(
              data: (items) => items.isEmpty
                  ? Text(l.noAnomalies)
                  : Column(children: items.map((a) => _anomalyTile(context, l, a)).toList()),
              loading: () => Text(l.loading),
              error: (e, _) => Text('${l.failedToLoadUtilities}: $e', style: const TextStyle(color: Colors.red)),
            ),
          ],
        ),
      ),
    );
  }

  Widget _consumptionCard(AppLocalizations l, AsyncValue<MeterConsumption> async) {
    return async.when(
      data: (c) {
        final last = c.periods.isEmpty ? null : c.periods.last;
        return Card(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(l.consumption, style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: AppSpacing.sm),
              Text(last == null
                  ? l.noReadings
                  : '${last.consumptionValue} ${c.unitOfMeasure} · ${last.method}${last.needsReview ? ' · ${l.needsReview}' : ''}'),
            ]),
          ),
        );
      },
      loading: () => Text(l.loading),
      error: (e, _) => Text('${l.failedToLoadUtilities}: $e', style: const TextStyle(color: Colors.red)),
    );
  }

  Widget _readingTile(BuildContext context, AppLocalizations l, MeterReading r) {
    final canReview = r.status == 'submitted';
    return Card(
      child: ListTile(
        leading: Icon(r.classification == 'estimated' ? Icons.help_outline : Icons.speed_outlined),
        title: Text('${r.readingValue} ${r.readingUnit}'),
        subtitle: Text('${r.readingAt} · ${r.status} · ${r.source}'),
        trailing: canReview
            ? Row(mainAxisSize: MainAxisSize.min, children: [
                IconButton(icon: const Icon(Icons.check), tooltip: l.verify, onPressed: () => _verify(context, l, r.id)),
                IconButton(icon: const Icon(Icons.edit), tooltip: l.correct, onPressed: () => _correct(context, l, r)),
                IconButton(icon: const Icon(Icons.close), tooltip: l.reject, onPressed: () => _reject(context, l, r.id)),
              ])
            : r.status == 'verified'
                ? Row(mainAxisSize: MainAxisSize.min, children: [
                    IconButton(icon: const Icon(Icons.edit), tooltip: l.correct, onPressed: () => _correct(context, l, r)),
                    if (r.classification == 'actual')
                      IconButton(
                        icon: const Icon(Icons.receipt_long_outlined),
                        tooltip: 'Bill utility',
                        onPressed: () => _bill(context, r.id),
                      ),
                  ])
                : null,
      ),
    );
  }

  Widget _anomalyTile(BuildContext context, AppLocalizations l, ReadingAnomaly a) {
    return Card(
      child: ListTile(
        leading: Icon(Icons.warning_amber, color: a.severity == 'high' ? Colors.red : Colors.orange),
        title: Text(a.flagType),
        subtitle: Text('${a.severity} · ${a.reviewStatus} · ${a.reason}'),
        trailing: a.reviewStatus == 'open'
            ? TextButton(onPressed: () => _resolve(context, l, a.id), child: Text(l.markResolved))
            : null,
      ),
    );
  }

  Future<void> _verify(BuildContext context, AppLocalizations l, String id) async {
    try {
      await ref.read(utilitiesRemoteDataSourceProvider).verifyReading(id);
      _refresh();
    } catch (error) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Could not verify reading: $error')));
    }
  }

  Future<void> _bill(BuildContext context, String id) async {
    try {
      final result = await ref.read(utilitiesRemoteDataSourceProvider).billReading(id);
      final message = result['status'] == 'posted'
          ? 'Utility charge posted to tenant invoice.'
          : 'Billing held: ${result['reason'] ?? 'review configuration'}';
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
    } catch (error) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Could not bill reading: $error')));
    }
  }

  Future<void> _reject(BuildContext context, AppLocalizations l, String id) async {
    final reason = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l.reject),
        content: TextField(controller: reason, decoration: InputDecoration(labelText: l.correctionReason)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(l.cancel)),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: Text(l.reject)),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ref.read(utilitiesRemoteDataSourceProvider).rejectReading(id, reason.text);
      _refresh();
    } catch (_) {}
  }

  Future<void> _correct(BuildContext context, AppLocalizations l, MeterReading r) async {
    final value = TextEditingController(text: r.readingValue);
    final reason = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l.correct),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: value, decoration: InputDecoration(labelText: l.readingValue)),
          TextField(controller: reason, decoration: InputDecoration(labelText: l.correctionReason)),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(l.cancel)),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: Text(l.correct)),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ref.read(utilitiesRemoteDataSourceProvider).correctReading(r.id, readingValue: value.text, reason: reason.text);
      _refresh();
    } catch (_) {}
  }

  Future<void> _resolve(BuildContext context, AppLocalizations l, String id) async {
    try {
      await ref.read(utilitiesRemoteDataSourceProvider).resolveAnomaly(id, 'resolved');
      _refresh();
    } catch (_) {}
  }

  Future<void> _submit(BuildContext context, AppLocalizations l) async {
    final value = TextEditingController();
    final estimate = TextEditingController();
    var classification = 'actual';
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(builder: (ctx, setLocal) => AlertDialog(
        title: Text(l.addReading),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: value, decoration: InputDecoration(labelText: l.readingValue)),
          const SizedBox(height: AppSpacing.sm),
          DropdownButtonFormField<String>(
            initialValue: classification,
            decoration: InputDecoration(labelText: l.classification),
            items: const [
              DropdownMenuItem(value: 'actual', child: Text('actual')),
              DropdownMenuItem(value: 'estimated', child: Text('estimated')),
            ],
            onChanged: (v) => setLocal(() => classification = v ?? 'actual'),
          ),
          if (classification == 'estimated') ...[
            const SizedBox(height: AppSpacing.sm),
            TextField(controller: estimate, decoration: InputDecoration(labelText: l.estimateReason)),
          ],
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(l.cancel)),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: Text(l.submit)),
        ],
      )),
    );
    if (ok != true) return;
    try {
      await ref.read(utilitiesRemoteDataSourceProvider).submitReading(
        meterId: widget.meterId,
        readingValue: value.text,
        readingAt: DateTime.now().toIso8601String(),
        classification: classification,
        estimateReason: classification == 'estimated' ? estimate.text : null,
      );
      _refresh();
    } catch (_) {}
  }

  void _refresh() {
    ref.invalidate(meterReadingsProvider(widget.meterId));
    ref.invalidate(meterConsumptionProvider(widget.meterId));
    ref.invalidate(meterAnomaliesProvider(widget.meterId));
  }
}