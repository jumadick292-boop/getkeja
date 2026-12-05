// Tariff list + creation (Task 14.7.2).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/utilities/data/models/utility_models.dart';
import 'package:get_keja_mobile/features/utilities/presentation/state/utilities_provider.dart';

class TariffsPage extends ConsumerStatefulWidget {
  const TariffsPage({super.key});
  @override
  ConsumerState<TariffsPage> createState() => _TariffsPageState();
}

class _TariffsPageState extends ConsumerState<TariffsPage> {
  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context)!;
    final async = ref.watch(tariffsListProvider(null));
    return Scaffold(
      appBar: AppBar(title: Text(l.tariffs)),
      floatingActionButton: FloatingActionButton.extended(onPressed: () => _add(context, l), icon: const Icon(Icons.add), label: Text(l.addTariff)),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(tariffsListProvider(null)),
        child: async.when(
          data: (items) => items.isEmpty
              ? ListView(children: [Text(l.noTariffs)])
              : ListView(padding: const EdgeInsets.all(AppSpacing.md), children: items.map((t) => Card(child: ListTile(
                    leading: const Icon(Icons.price_change_outlined),
                    title: Text('${t.name} · ${t.status}'),
                    subtitle: Text('${t.fixedCharge} ${t.currency} + ${t.ratePerUnit}/${t.unitOfMeasure} · ${t.effectiveStart}'),
                  ))).toList()),
          loading: () => Text(l.loading),
          error: (e, _) => Text('${l.failedToLoadUtilities}: $e', style: const TextStyle(color: Colors.red)),
        ),
      ),
    );
  }

  Future<void> _add(BuildContext context, AppLocalizations l) async {
    final providers = ref.read(providersListProvider).asData?.value ?? <UtilityProvider>[];
    final name = TextEditingController();
    final fixed = TextEditingController(text: '0');
    final rate = TextEditingController();
    final unit = TextEditingController(text: 'kWh');
    final currency = TextEditingController(text: 'KES');
    String? providerId;
    var tierCalculationMethod = 'progressive';
    var fixedChargeFrequency = 'monthly';
    final saved = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(
      title: Text(l.addTariff),
      content: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [
        DropdownButtonFormField<String>(items: providers.map((p) => DropdownMenuItem(value: p.id, child: Text(p.name))).toList(), onChanged: (v) => providerId = v, decoration: InputDecoration(labelText: l.providers)),
        TextField(controller: name, decoration: InputDecoration(labelText: l.tariffName)),
        TextField(controller: currency, decoration: InputDecoration(labelText: l.currency)),
        TextField(controller: fixed, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: l.fixedCharge)),
        TextField(controller: rate, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: l.ratePerUnit)),
        TextField(controller: unit, decoration: InputDecoration(labelText: l.unitOfMeasure)),
        DropdownButtonFormField<String>(
          initialValue: tierCalculationMethod,
          decoration: const InputDecoration(labelText: 'Tier calculation'),
          items: const [
            DropdownMenuItem(value: 'progressive', child: Text('Progressive tiers')),
            DropdownMenuItem(value: 'single_band', child: Text('One selected band rate')),
          ],
          onChanged: (value) => tierCalculationMethod = value ?? 'progressive',
        ),
        DropdownButtonFormField<String>(
          initialValue: fixedChargeFrequency,
          decoration: const InputDecoration(labelText: 'Fixed-charge frequency'),
          items: const [
            DropdownMenuItem(value: 'monthly', child: Text('Monthly')),
            DropdownMenuItem(value: 'quarterly', child: Text('Quarterly')),
            DropdownMenuItem(value: 'billing_period', child: Text('Each billing period')),
          ],
          onChanged: (value) => fixedChargeFrequency = value ?? 'monthly',
        ),
      ])),
      actions: [TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: Text(l.cancel)), FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: Text(l.save))],
    ));
    if (saved != true || providerId == null) return;
    try {
      await ref.read(utilitiesRemoteDataSourceProvider).createTariff(
        providerId: providerId!,
        utilityType: 'electricity',
        name: name.text.trim(),
        currency: currency.text.trim(),
        fixedCharge: num.tryParse(fixed.text) ?? 0,
        ratePerUnit: num.tryParse(rate.text) ?? 0,
        unitOfMeasure: unit.text.trim(),
        effectiveStart: DateTime.now().toIso8601String().substring(0, 10),
        tierCalculationMethod: tierCalculationMethod,
        fixedChargeFrequency: fixedChargeFrequency,
      );
      ref.invalidate(tariffsListProvider(null));
    } catch (_) {}
  }
}