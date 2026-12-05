// Task 14.9 — active account context switcher for multi-role accounts.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/api/api_client.dart';
import '../../../../l10n/generated/app_localizations.dart';
import '../../domain/role_context.dart';
import '../state/auth_state.dart';

final _authorizedDashboardContextsProvider =
    FutureProvider<List<Map<String, dynamic>>>((ref) async {
  try {
    final response = await ref.read(apiClientProvider).get<Map<String, dynamic>>('/contexts');
    final data = response.data?['data'];
    final contexts = data is Map ? data['contexts'] : null;
    if (contexts is! List) return const [];
    return contexts.whereType<Map<String, dynamic>>().toList();
  } catch (_) {
    return const [];
  }
});

class RoleContextSwitcher extends ConsumerWidget {
  const RoleContextSwitcher({this.compact = false, super.key});

  final bool compact;

  String _label(AppLocalizations l, DashboardContext c) {
    switch (c) {
      case DashboardContext.landlord:
        return l.landlordContext;
      case DashboardContext.houseSeeker:
        return l.houseSeekerContext;
      case DashboardContext.provider:
        return l.providerContext;
      case DashboardContext.agent:
        return l.agentContext;
      case DashboardContext.caretaker:
        return l.caretakerContext;
      case DashboardContext.organization:
        return l.organizationContext;
      case DashboardContext.dashboard:
        return l.activeContext;
      case DashboardContext.driver:
        return l.activeContext;
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authNotifierProvider).user;
    if (user == null) return const SizedBox.shrink();
    final l = AppLocalizations.of(context)!;
    final serverContexts = ref.watch(_authorizedDashboardContextsProvider);

    // Only genuinely assigned contexts with a known role mapping.
    final entries = <({String role, DashboardContext ctx})>[];
    for (final role in user.roles) {
      final ctx = dashboardForRole(role);
      if (ctx != null) entries.add((role: role, ctx: ctx));
    }
    serverContexts.whenData((contexts) {
      for (final entry in contexts) {
        final role = entry['role'];
        final dashboard = entry['dashboard'];
        if (role is! String || dashboard is! String ||
            entry['available'] != true || entries.any((e) => e.role == role)) {
          continue;
        }
        final ctx = switch (dashboard) {
          'house-seeker' => DashboardContext.houseSeeker,
          'landlord' => DashboardContext.landlord,
          'agent' => DashboardContext.agent,
          'caretaker' => DashboardContext.caretaker,
          'provider' => DashboardContext.provider,
          'driver' => DashboardContext.driver,
          _ => null,
        };
        if (ctx != null) entries.add((role: role, ctx: ctx));
      }
    });
    if (entries.length < 2) return const SizedBox.shrink();

    final active = user.activeContext;
    return PopupMenuButton<String>(
      tooltip: l.switchContext,
      onSelected: (role) async {
        final selected = entries.firstWhere((entry) => entry.role == role);
        try {
          await ref.read(authNotifierProvider.notifier).selectContext(role);
          if (context.mounted) context.go(routeForContext(selected.ctx));
        } catch (_) {
          if (context.mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text(l.switchContext)),
            );
          }
        }
      },
      itemBuilder: (context) => entries
          .map(
            (e) => PopupMenuItem<String>(
              value: e.role,
              child: Row(
                children: [
                  if (e.role == active)
                    const Icon(Icons.check, size: 18)
                  else
                    const SizedBox(width: 18),
                  const SizedBox(width: AppSpacingSm.sm),
                  Text(
                    '${_label(l, e.ctx)}${contextHasDashboard(e.ctx) ? '' : ' (${l.pending})'}',
                  ),
                ],
              ),
            ),
          )
          .toList(),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.switch_account, size: 20),
            if (!compact) ...[
              const SizedBox(width: 4),
              Text(
                _label(
                  l,
                  dashboardForRole(active ?? '') ?? DashboardContext.dashboard,
                ),
              ),
            ],
            const Icon(Icons.arrow_drop_down),
          ],
        ),
      ),
    );
  }
}

class AppSpacingSm {
  const AppSpacingSm._();
  static const double sm = 8;
}
