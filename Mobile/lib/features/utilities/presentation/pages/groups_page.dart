// Shared-meter groups + unit membership (Task 14.7.2). Structural only.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/utilities/data/models/utility_models.dart';
import 'package:get_keja_mobile/features/utilities/presentation/state/utilities_provider.dart';

class GroupsPage extends ConsumerStatefulWidget {
  const GroupsPage({super.key, required this.propertyId});
  final String propertyId;
  @override
  ConsumerState<GroupsPage> createState() => _GroupsPageState();
}

class _GroupsPageState extends ConsumerState<GroupsPage> {
  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context)!;
    final async = ref.watch(propertyGroupsProvider(widget.propertyId));
    return Scaffold(
      appBar: AppBar(title: Text(l.groups)),
      floatingActionButton: FloatingActionButton.extended(onPressed: () => _add(context, l), icon: const Icon(Icons.add), label: Text(l.addGroup)),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(propertyGroupsProvider(widget.propertyId)),
        child: async.when(
          data: (items) => items.isEmpty
              ? ListView(children: [Text(l.noGroups)])
              : ListView(padding: const EdgeInsets.all(AppSpacing.md), children: items.map((g) => Card(child: ListTile(
                    leading: const Icon(Icons.group_work_outlined),
                    title: Text('${g.name} · ${g.status}'),
                  subtitle: Text('${g.utilityType} · ${g.allocationMethod ?? 'allocation unconfigured'}'),
                  onTap: () => _configureAllocation(context, g),
                  trailing: IconButton(icon: const Icon(Icons.add), tooltip: l.addUnit, onPressed: () => _addUnit(context, g)),
                ))).toList()),
          loading: () => Text(l.loading),
          error: (e, _) => Text('${l.failedToLoadUtilities}: $e', style: const TextStyle(color: Colors.red)),
        ),
      ),
    );
  }

  Future<void> _add(BuildContext context, AppLocalizations l) async {
    final name = TextEditingController();
    final saved = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(
      title: Text(l.addGroup),
      content: TextField(controller: name, decoration: InputDecoration(labelText: l.groupName)),
      actions: [TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: Text(l.cancel)), FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: Text(l.save))],
    ));
    if (saved != true) return;
    try {
      await ref.read(utilitiesRemoteDataSourceProvider).createGroup(propertyId: widget.propertyId, utilityType: 'water', name: name.text.trim(), effectiveStart: DateTime.now().toIso8601String().substring(0, 10));
      ref.invalidate(propertyGroupsProvider(widget.propertyId));
    } catch (_) {}
  }

  Future<void> _addUnit(BuildContext context, UtilityMeterGroup g) async {
    final units = ref.read(propertyUnitsProvider(widget.propertyId)).asData?.value ?? <UnitOption>[];
    String? unitId;
    final weight = TextEditingController();
    final saved = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(
      title: Text(g.name),
      content: Column(mainAxisSize: MainAxisSize.min, children: [
        DropdownButtonFormField<String>(items: units.map((u) => DropdownMenuItem(value: u.id, child: Text(u.unitNumber))).toList(), onChanged: (v) => unitId = v, decoration: InputDecoration(labelText: lUnit(ctx))),
        if (g.allocationMethod == 'fixed_weights')
          TextField(controller: weight, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Approved allocation weight')),
      ]),
      actions: [TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: Text(AppLocalizations.of(ctx)!.cancel)), FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: Text(AppLocalizations.of(ctx)!.save))],
    ));
    if (saved != true || unitId == null) return;
    final allocationWeight = g.allocationMethod == 'fixed_weights' ? num.tryParse(weight.text) : null;
    if (g.allocationMethod == 'fixed_weights' && (allocationWeight == null || allocationWeight <= 0)) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Enter a positive allocation weight.')));
      return;
    }
    try {
      await ref.read(utilitiesRemoteDataSourceProvider).addGroupUnit(g.id, unitId!, allocationWeight: allocationWeight);
      ref.invalidate(propertyGroupsProvider(widget.propertyId));
    } catch (error) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Could not add unit: $error')));
    }
  }

  Future<void> _configureAllocation(BuildContext context, UtilityMeterGroup group) async {
    var method = group.allocationMethod ?? 'equal';
    var vacancyPolicy = group.vacantUnitPolicy ?? 'hold';
    var proration = group.tenancyDayProration;
    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(builder: (ctx, setLocal) => AlertDialog(
        title: const Text('Shared-meter billing policy'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          DropdownButtonFormField<String>(
            value: method,
            decoration: const InputDecoration(labelText: 'Allocation method'),
            items: const [
              DropdownMenuItem(value: 'equal', child: Text('Equal share')),
              DropdownMenuItem(value: 'occupants', child: Text('Registered occupants')),
              DropdownMenuItem(value: 'unit_area', child: Text('Unit floor area')),
              DropdownMenuItem(value: 'fixed_weights', child: Text('Configured weights')),
              DropdownMenuItem(value: 'submeter', child: Text('Verified submeters')),
            ],
            onChanged: (value) => setLocal(() => method = value ?? method),
          ),
          DropdownButtonFormField<String>(
            value: vacancyPolicy,
            decoration: const InputDecoration(labelText: 'Vacant-unit treatment'),
            items: const [
              DropdownMenuItem(value: 'owner', child: Text('Owner liability')),
              DropdownMenuItem(value: 'hold', child: Text('Hold for review')),
            ],
            onChanged: (value) => setLocal(() => vacancyPolicy = value ?? vacancyPolicy),
          ),
          CheckboxListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Prorate by active tenancy days'),
            value: proration,
            onChanged: (value) => setLocal(() => proration = value ?? false),
          ),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: Text(AppLocalizations.of(ctx)!.cancel)),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: Text(AppLocalizations.of(ctx)!.save)),
        ],
      )),
    );
    if (saved != true) return;
    try {
      await ref.read(utilitiesRemoteDataSourceProvider).setGroupAllocation(
        group.id,
        allocationMethod: method,
        vacantUnitPolicy: vacancyPolicy,
        tenancyDayProration: proration,
      );
      ref.invalidate(propertyGroupsProvider(widget.propertyId));
    } catch (error) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Could not save allocation policy: $error')));
    }
  }

  String lUnit(BuildContext ctx) => AppLocalizations.of(ctx)!.unitOverride;
}