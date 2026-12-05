// Property meters + lifecycle (Task 14.7.2).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/utilities/data/models/utility_models.dart';
import 'package:get_keja_mobile/features/utilities/presentation/state/utilities_provider.dart';

class MetersPage extends ConsumerStatefulWidget {
  const MetersPage({super.key, required this.propertyId});
  final String propertyId;
  @override
  ConsumerState<MetersPage> createState() => _MetersPageState();
}

class _MetersPageState extends ConsumerState<MetersPage> {
  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context)!;
    final async = ref.watch(propertyMetersProvider(widget.propertyId));
    return Scaffold(
      appBar: AppBar(title: Text(l.propertyMeters)),
      floatingActionButton: FloatingActionButton.extended(onPressed: () => _add(context, l), icon: const Icon(Icons.add), label: Text(l.addMeter)),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(propertyMetersProvider(widget.propertyId)),
        child: async.when(
          data: (items) => items.isEmpty
              ? ListView(children: [Text(l.noMeters)])
              : ListView(padding: const EdgeInsets.all(AppSpacing.md), children: items.map((m) => Card(child: ListTile(
                    leading: const Icon(Icons.speed_outlined),
                    title: Text('${m.meterNumber} · ${m.status}'),
                    subtitle: Text('${m.meterReference} · ${m.utilityType}'),
                    trailing: _actions(context, m),
                  ))).toList()),
          loading: () => Text(l.loading),
          error: (e, _) => Text('${l.failedToLoadUtilities}: $e', style: const TextStyle(color: Colors.red)),
        ),
      ),
    );
  }

  Widget _actions(BuildContext context, UtilityMeter m) {
    final l = AppLocalizations.of(context)!;
    return Row(mainAxisSize: MainAxisSize.min, children: [
      if (m.status == 'draft' || m.status == 'inactive')
        IconButton(icon: const Icon(Icons.play_arrow), tooltip: l.activate, onPressed: () => _life(context, m.id, 'activate')),
      if (m.status == 'active')
        IconButton(icon: const Icon(Icons.pause), tooltip: l.deactivate, onPressed: () => _life(context, m.id, 'deactivate')),
      IconButton(icon: const Icon(Icons.archive), tooltip: l.retire, onPressed: () => _life(context, m.id, 'retire')),
    ]);
  }

  Future<void> _life(BuildContext context, String id, String action) async {
    try { await ref.read(utilitiesRemoteDataSourceProvider).meterLifecycle(id, action); ref.invalidate(propertyMetersProvider(widget.propertyId)); } catch (_) {}
  }

  Future<void> _add(BuildContext context, AppLocalizations l) async {
    final providers = ref.read(providersListProvider).asData?.value ?? <UtilityProvider>[];
    final units = ref.read(propertyUnitsProvider(widget.propertyId)).asData?.value ?? <UnitOption>[];
    final refc = TextEditingController();
    final number = TextEditingController();
    String? providerId;
    String? unitId;
    final saved = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(
      title: Text(l.addMeter),
      content: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [
        TextField(controller: refc, decoration: InputDecoration(labelText: l.meterReference)),
        TextField(controller: number, decoration: InputDecoration(labelText: l.meterNumber)),
        DropdownButtonFormField<String>(items: providers.map((p) => DropdownMenuItem(value: p.id, child: Text(p.name))).toList(), onChanged: (v) => providerId = v, decoration: InputDecoration(labelText: l.providers)),
        DropdownButtonFormField<String>(items: units.map((u) => DropdownMenuItem(value: u.id, child: Text(u.unitNumber))).toList(), onChanged: (v) => unitId = v, decoration: InputDecoration(labelText: l.unitOverride)),
      ])),
      actions: [TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: Text(l.cancel)), FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: Text(l.save))],
    ));
    if (saved != true) return;
    try {
      await ref.read(utilitiesRemoteDataSourceProvider).createMeter(meterReference: refc.text.trim(), meterNumber: number.text.trim(), utilityType: 'water', propertyId: widget.propertyId, providerId: providerId, unitId: unitId);
      ref.invalidate(propertyMetersProvider(widget.propertyId));
    } catch (_) {}
  }
}