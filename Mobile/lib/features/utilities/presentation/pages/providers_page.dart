// Provider directory (Task 14.7.2).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/utilities/data/models/utility_models.dart';
import 'package:get_keja_mobile/features/utilities/presentation/state/utilities_provider.dart';

class ProvidersPage extends ConsumerStatefulWidget {
  const ProvidersPage({super.key});
  @override
  ConsumerState<ProvidersPage> createState() => _ProvidersPageState();
}

class _ProvidersPageState extends ConsumerState<ProvidersPage> {
  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context)!;
    final async = ref.watch(providersListProvider);
    return Scaffold(
      appBar: AppBar(title: Text(l.providerDirectory)),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _add(context, l),
        icon: const Icon(Icons.add),
        label: Text(l.addProvider),
      ),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(providersListProvider),
        child: async.when(
          data: (items) => items.isEmpty
              ? ListView(children: [Text(l.noProviders)])
              : ListView(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  children: items.map((p) => Card(child: ListTile(
                    leading: const Icon(Icons.business_outlined),
                    title: Text('${p.name} (${p.status})'),
                    subtitle: Text(p.contactPhone ?? p.utilityType),
                    trailing: IconButton(
                      icon: Icon(p.status == 'active' ? Icons.toggle_on : Icons.toggle_off),
                      onPressed: () => _toggle(context, l, p),
                    ),
                  ))).toList(),
                ),
          loading: () => Text(l.loading),
          error: (e, _) => Text('${l.failedToLoadUtilities}: $e', style: const TextStyle(color: Colors.red)),
        ),
      ),
    );
  }

  Future<void> _toggle(BuildContext context, AppLocalizations l, UtilityProvider p) async {
    try {
      await ref.read(utilitiesRemoteDataSourceProvider).setProviderStatus(p.id, p.status == 'active' ? 'inactive' : 'active');
      ref.invalidate(providersListProvider);
    } catch (_) {}
  }

  Future<void> _add(BuildContext context, AppLocalizations l) async {
    final types = ref.read(utilityTypesProvider).asData?.value ?? <UtilityType>[];
    final code = TextEditingController();
    final name = TextEditingController();
    final phone = TextEditingController();
    String? type;
    final saved = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(
      title: Text(l.addProvider),
      content: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [
        TextField(controller: code, decoration: InputDecoration(labelText: l.providerCode)),
        TextField(controller: name, decoration: InputDecoration(labelText: l.providerName)),
        DropdownButtonFormField<String>(items: types.map((t) => DropdownMenuItem(value: t.code, child: Text(t.nameEn))).toList(), onChanged: (v) => type = v, decoration: InputDecoration(labelText: l.utilityType)),
        TextField(controller: phone, decoration: InputDecoration(labelText: l.providerPhone)),
      ])),
      actions: [
        TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: Text(l.cancel)),
        FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: Text(l.save)),
      ],
    ));
    if (saved != true) return;
    try {
      await ref.read(utilitiesRemoteDataSourceProvider).createProvider(code: code.text.trim(), name: name.text.trim(), utilityType: type ?? 'water', contactPhone: phone.text.trim());
      ref.invalidate(providersListProvider);
    } catch (_) {}
  }
}