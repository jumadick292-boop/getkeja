// Provider accounts (Task 14.7.2) — masked references, reveal to authorized.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/utilities/data/models/utility_models.dart';
import 'package:get_keja_mobile/features/utilities/presentation/state/utilities_provider.dart';

class AccountsPage extends ConsumerStatefulWidget {
  const AccountsPage({super.key, required this.propertyId});
  final String propertyId;
  @override
  ConsumerState<AccountsPage> createState() => _AccountsPageState();
}

class _AccountsPageState extends ConsumerState<AccountsPage> {
  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context)!;
    final async = ref.watch(propertyAccountsProvider(widget.propertyId));
    return Scaffold(
      appBar: AppBar(title: Text(l.providerAccounts)),
      floatingActionButton: FloatingActionButton.extended(onPressed: () => _add(context, l), icon: const Icon(Icons.add), label: Text(l.addAccount)),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(propertyAccountsProvider(widget.propertyId)),
        child: async.when(
          data: (items) => items.isEmpty
              ? ListView(children: [Text(l.noAccounts)])
              : ListView(padding: const EdgeInsets.all(AppSpacing.md), children: items.map((a) => Card(child: ListTile(
                    leading: const Icon(Icons.confirmation_number_outlined),
                    title: Text('${a.masked} · ${a.status}'),
                    subtitle: Text(a.accountHolder ?? a.utilityType),
                    trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                      IconButton(icon: const Icon(Icons.visibility_outlined), tooltip: l.reveal, onPressed: () => _reveal(context, l, a)),
                      IconButton(icon: const Icon(Icons.delete_outline), tooltip: l.deactivate, onPressed: () => _deactivate(context, a)),
                    ]),
                  ))).toList()),
          loading: () => Text(l.loading),
          error: (e, _) => Text('${l.failedToLoadUtilities}: $e', style: const TextStyle(color: Colors.red)),
        ),
      ),
    );
  }

  Future<void> _reveal(BuildContext context, AppLocalizations l, ProviderAccount a) async {
    try {
      final full = await ref.read(utilitiesRemoteDataSourceProvider).revealAccount(a.id);
      if (!context.mounted) return;
      await showDialog<void>(context: context, builder: (ctx) => AlertDialog(title: Text(l.reveal), content: Text(full), actions: [TextButton(onPressed: () => Navigator.of(ctx).pop(), child: Text(l.cancel))]));
    } catch (_) {}
  }

  Future<void> _deactivate(BuildContext context, ProviderAccount a) async {
    try { await ref.read(utilitiesRemoteDataSourceProvider).deactivateAccount(a.id); ref.invalidate(propertyAccountsProvider(widget.propertyId)); } catch (_) {}
  }

  Future<void> _add(BuildContext context, AppLocalizations l) async {
    final providers = ref.read(providersListProvider).asData?.value ?? <UtilityProvider>[];
    final refc = TextEditingController();
    final holder = TextEditingController();
    String? providerId;
    final saved = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(
      title: Text(l.addAccount),
      content: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [
        DropdownButtonFormField<String>(items: providers.map((p) => DropdownMenuItem(value: p.id, child: Text(p.name))).toList(), onChanged: (v) => providerId = v, decoration: InputDecoration(labelText: l.providers)),
        TextField(controller: refc, decoration: InputDecoration(labelText: l.accountReference)),
        TextField(controller: holder, decoration: InputDecoration(labelText: l.accountHolder)),
      ])),
      actions: [TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: Text(l.cancel)), FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: Text(l.save))],
    ));
    if (saved != true || providerId == null) return;
    try {
      await ref.read(utilitiesRemoteDataSourceProvider).createAccount(providerId: providerId!, propertyId: widget.propertyId, utilityType: 'water', accountReference: refc.text.trim(), accountHolder: holder.text.trim(), effectiveStart: DateTime.now().toIso8601String().substring(0, 10));
      ref.invalidate(propertyAccountsProvider(widget.propertyId));
    } catch (_) {}
  }
}