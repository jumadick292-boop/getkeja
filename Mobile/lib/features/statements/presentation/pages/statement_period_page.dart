// Statement period selection + preview + generation (Task 14.6).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/statements/data/models/statement_models.dart';
import 'package:get_keja_mobile/features/statements/presentation/state/statements_provider.dart';

class StatementPeriodPage extends ConsumerStatefulWidget {
  const StatementPeriodPage({super.key, this.propertyId});
  final String? propertyId;

  @override
  ConsumerState<StatementPeriodPage> createState() => _StatementPeriodPageState();
}

class _StatementPeriodPageState extends ConsumerState<StatementPeriodPage> {
  String _preset = 'current_month';
  StatementSnapshot? _preview;
  bool _busy = false;
  String? _error;

  Map<String, String> get _labels => <String, String>{
        'current_month': AppLocalizations.of(context)!.currentMonth,
        'previous_month': AppLocalizations.of(context)!.previousMonth,
        'current_quarter': AppLocalizations.of(context)!.currentQuarter,
        'previous_quarter': AppLocalizations.of(context)!.previousQuarter,
        'current_year': AppLocalizations.of(context)!.currentYear,
        'previous_year': AppLocalizations.of(context)!.previousYear,
      };

  Future<void> _doPreview() async {
    setState(() { _busy = true; _error = null; });
    try {
      final repo = ref.read(statementsRemoteDataSourceProvider);
      final snap = await repo.preview(scope: widget.propertyId == null ? 'portfolio' : 'property', propertyId: widget.propertyId, preset: _preset);
      if (mounted) setState(() => _preview = snap);
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _doGenerate() async {
    setState(() { _busy = true; _error = null; });
    try {
      final repo = ref.read(statementsRemoteDataSourceProvider);
      final res = await repo.generate(scope: widget.propertyId == null ? 'portfolio' : 'property', propertyId: widget.propertyId, preset: _preset);
      final id = res['id'] as String? ?? '';
      if (mounted && id.isNotEmpty) {
        context.push('/landlord/financials/$id');
      }
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context)!;
    return Scaffold(
      appBar: AppBar(title: Text(l.statementPeriod)),
      body: ListView(
        padding: const EdgeInsets.all(AppSpacing.md),
        children: [
          Text(widget.propertyId == null ? l.allProperties : l.property),
          const SizedBox(height: AppSpacing.sm),
          DropdownButtonFormField<String>(
            initialValue: _preset,
            decoration: InputDecoration(labelText: l.period),
            items: _labels.entries.map((e) => DropdownMenuItem(value: e.key, child: Text(e.value))).toList(),
            onChanged: (v) => setState(() { _preset = v ?? 'current_month'; _preview = null; }),
          ),
          const SizedBox(height: AppSpacing.md),
          FilledButton(onPressed: _busy ? null : _doPreview, child: Text(l.preview)),
          if (_preview != null) ...[
            const SizedBox(height: AppSpacing.md),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('${l.statementReference}: ${_preview!.reference}'),
                    Text('${l.period}: ${_preview!.periodStart} → ${_preview!.periodEnd}'),
                    const SizedBox(height: AppSpacing.sm),
                    ..._preview!.currencies.map((c) => Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('${l.currency}: ${c.currency}', style: const TextStyle(fontWeight: FontWeight.bold)),
                            _kv(l.incomeRecognized, c.period['rentInvoiced']),
                            _kv(l.cashReceived, c.period['rentReceived']),
                            _kv(l.expensesRecognized, c.period['expensesRecognized']),
                            _kv(l.cashPaid, c.period['supplierPayments']),
                            _kv(l.outstandingReceivables, c.closing['receivables']),
                            _kv(l.outstandingPayables, c.closing['payables']),
                            _kv(l.unappliedFunds, c.closing['unapplied']),
                            const SizedBox(height: AppSpacing.sm),
                          ],
                        )),
                    Text('${l.reconciliation}: ${l.balanced}'),
                  ],
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            FilledButton.icon(onPressed: _busy ? null : _doGenerate, icon: const Icon(Icons.check), label: Text(l.generate)),
          ],
          if (_error != null) ...[
            const SizedBox(height: AppSpacing.md),
            Text(_error!, style: const TextStyle(color: Colors.red)),
          ],
        ],
      ),
    );
  }

  Widget _kv(String k, dynamic v) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 1),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [Text(k, style: const TextStyle(fontSize: 13)), Text((v as num? ?? 0).toStringAsFixed(2))],
        ),
      );
}