// Property utilities overview (Task 14.7.1) — landlord/manager.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/utilities/data/models/utility_models.dart';
import 'package:get_keja_mobile/features/utilities/presentation/state/utilities_provider.dart';
import 'package:get_keja_mobile/core/widgets/dashboard_shell.dart';

class UtilitiesDashboardPage extends ConsumerWidget {
  const UtilitiesDashboardPage({super.key, required this.propertyId});
  final String propertyId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context)!;
    final configsAsync = ref.watch(propertyConfigurationsProvider(propertyId));
    final typesAsync = ref.watch(utilityTypesProvider);

    return DashboardShell(
      title: l.utilitiesDashboard,
      currentPath: '/landlord/utilities',
      destinations: DashboardMenus.landlord(l),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push('/landlord/utilities/new?propertyId=$propertyId'),
        icon: const Icon(Icons.add),
        label: Text(l.addUtility),
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(propertyConfigurationsProvider(propertyId));
          ref.invalidate(utilityTypesProvider);
        },
        child: configsAsync.when(
          data: (items) {
            final types = typesAsync.asData?.value ?? <UtilityType>[];
            final nameOf = (String code) =>
                types.firstWhere((t) => t.code == code, orElse: () => UtilityType(code: code, nameEn: code, nameSw: code));
            if (items.isEmpty) {
              return ListView(padding: const EdgeInsets.all(AppSpacing.md), children: [Text(l.noUtilities), ..._nav(context, l)]);
            }
            return ListView(
              padding: const EdgeInsets.all(AppSpacing.md),
              children: [..._nav(context, l), ...items.map((c) => _card(context, ref, l, c, nameOf))],
            );
          },
          loading: () => Text(l.loading),
          error: (e, _) => Text('${l.failedToLoadUtilities}: $e', style: const TextStyle(color: Colors.red)),
        ),
      ),
    );
  }

  List<Widget> _nav(BuildContext context, AppLocalizations l) => [
    Card(child: ListTile(leading: const Icon(Icons.business_outlined), title: Text(l.providers), trailing: const Icon(Icons.chevron_right), onTap: () => context.push('/landlord/utilities/providers'))),
    Card(child: ListTile(leading: const Icon(Icons.price_change_outlined), title: Text(l.tariffs), trailing: const Icon(Icons.chevron_right), onTap: () => context.push('/landlord/utilities/tariffs'))),
    Card(child: ListTile(leading: const Icon(Icons.confirmation_number_outlined), title: Text(l.providerAccounts), trailing: const Icon(Icons.chevron_right), onTap: () => context.push('/landlord/utilities/accounts?propertyId=$propertyId'))),
    Card(child: ListTile(leading: const Icon(Icons.speed_outlined), title: Text(l.propertyMeters), trailing: const Icon(Icons.chevron_right), onTap: () => context.push('/landlord/utilities/meters?propertyId=$propertyId'))),
    Card(child: ListTile(leading: const Icon(Icons.group_work_outlined), title: Text(l.groups), trailing: const Icon(Icons.chevron_right), onTap: () => context.push('/landlord/utilities/groups?propertyId=$propertyId'))),
  ];

  Widget _card(BuildContext context, WidgetRef ref, AppLocalizations l, UtilityConfig c, UtilityType Function(String) nameOf) {
    final type = nameOf(c.utilityType);
    final statusLabel = c.status == 'active' ? l.utilityStatusActive : l.utilityStatusInactive;
    return Card(
      child: ListTile(
        leading: const Icon(Icons.bolt_outlined),
        title: Text('${type.nameEn} · $statusLabel'),
        subtitle: Text(_arrangementLabel(l, c.responsibilityArrangement)),
        trailing: c.status == 'active'
            ? IconButton(
                icon: const Icon(Icons.delete_outline),
                tooltip: l.deactivate,
                onPressed: () => _confirmDeactivate(context, ref, l, c),
              )
            : const Icon(Icons.chevron_right),
        onTap: () => context.push('/landlord/utilities/${c.id}/edit?propertyId=$propertyId'),
      ),
    );
  }

  Future<void> _confirmDeactivate(BuildContext context, WidgetRef ref, AppLocalizations l, UtilityConfig c) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l.deactivate),
        content: Text(l.deactivateConfirm),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: Text(l.cancel)),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: Text(l.deactivate)),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ref.read(utilitiesRemoteDataSourceProvider).deactivate(c.id);
      ref.invalidate(propertyConfigurationsProvider(propertyId));
    } catch (_) {
      // Surface nothing destructive; list refresh will reflect server state.
    }
  }

  String _arrangementLabel(AppLocalizations l, String a) {
    switch (a) {
      case 'landlord_included':
        return l.arrangementLandlordIncluded;
      case 'landlord_recharge':
        return l.arrangementLandlordRecharge;
      case 'tenant_direct':
        return l.arrangementTenantDirect;
      case 'shared_allocated':
        return l.arrangementSharedAllocated;
      default:
        return l.arrangementPropertySpecific;
    }
  }
}