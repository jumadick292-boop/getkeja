import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/theme/design_system.dart';
import '../../l10n/generated/app_localizations.dart';
import '../../features/messaging/presentation/state/messaging_state.dart';
import '../../features/notifications/presentation/state/notification_state.dart';
import '../../features/authentication/presentation/state/auth_state.dart';
import '../../features/authentication/presentation/widgets/role_context_switcher.dart';

class DashboardDestination {
  const DashboardDestination({
    required this.label,
    required this.icon,
    required this.path,
  });

  final String label;
  final IconData icon;
  final String path;
}

abstract final class DashboardMenus {
  static List<DashboardDestination> landlord(AppLocalizations l10n) => [
    DashboardDestination(
      label: l10n.overview,
      icon: Icons.dashboard_outlined,
      path: '/landlord',
    ),
    DashboardDestination(
      label: l10n.properties,
      icon: Icons.apartment_outlined,
      path: '/landlord/properties',
    ),
    DashboardDestination(
      label: l10n.tenants,
      icon: Icons.people_outline_rounded,
      path: '/landlord/leasing-dashboard',
    ),
    DashboardDestination(
      label: l10n.profile,
      icon: Icons.person_outline_rounded,
      path: '/account',
    ),
    messages(l10n),
  ];

  static List<DashboardDestination> tenant(AppLocalizations l10n) => [
    DashboardDestination(
      label: l10n.home,
      icon: Icons.home_outlined,
      path: '/tenant/dashboard',
    ),
    DashboardDestination(
      label: l10n.explore,
      icon: Icons.explore_outlined,
      path: '/house-seeker',
    ),
    DashboardDestination(
      label: l10n.saved,
      icon: Icons.bookmark_outline_rounded,
      path: '/house-seeker/saved',
    ),
    DashboardDestination(
      label: l10n.profile,
      icon: Icons.person_outline_rounded,
      path: '/account',
    ),
    messages(l10n),
  ];

  static List<DashboardDestination> provider(
    AppLocalizations l10n, {
    String? accountRole,
  }) {
    final operational = switch (accountRole) {
      'moving_company' || 'individual_mover' => DashboardDestination(
        label: l10n.jobs,
        icon: Icons.local_shipping_outlined,
        path: '/provider/moving/jobs',
      ),
      'laundry_provider' => DashboardDestination(
        label: l10n.orders,
        icon: Icons.local_laundry_service_outlined,
        path: '/laundry/provider/orders',
      ),
      'garbage_provider' => DashboardDestination(
        label: l10n.jobs,
        icon: Icons.delete_outline_rounded,
        path: '/garbage/provider/jobs',
      ),
      _ => DashboardDestination(
        label: l10n.services,
        icon: Icons.home_repair_service_outlined,
        path: '/provider/services',
      ),
    };
    return [
      DashboardDestination(
        label: l10n.overview,
        icon: Icons.dashboard_outlined,
        path: '/provider/dashboard',
      ),
      DashboardDestination(
        label: l10n.requests,
        icon: Icons.inbox_outlined,
        path: '/provider/marketplace',
      ),
      operational,
      DashboardDestination(
        label: l10n.profile,
        icon: Icons.person_outline_rounded,
        path: '/account',
      ),
      messages(l10n),
    ];
  }

  static List<DashboardDestination> agent(AppLocalizations l10n) => [
    DashboardDestination(
      label: l10n.overview,
      icon: Icons.dashboard_outlined,
      path: '/agent',
    ),
    DashboardDestination(
      label: l10n.visits,
      icon: Icons.event_outlined,
      path: '/agent/dashboard',
    ),
    DashboardDestination(
      label: l10n.alerts,
      icon: Icons.notifications_active_outlined,
      path: '/notifications',
    ),
    DashboardDestination(
      label: l10n.profile,
      icon: Icons.person_outline_rounded,
      path: '/account',
    ),
    messages(l10n),
  ];

  static List<DashboardDestination> caretaker(AppLocalizations l10n) => [
    DashboardDestination(
      label: l10n.overview,
      icon: Icons.dashboard_outlined,
      path: '/caretaker',
    ),
    DashboardDestination(
      label: l10n.tasks,
      icon: Icons.checklist_rounded,
      path: '/caretaker/dashboard',
    ),
    DashboardDestination(
      label: l10n.alerts,
      icon: Icons.notifications_active_outlined,
      path: '/notifications',
    ),
    DashboardDestination(
      label: l10n.profile,
      icon: Icons.person_outline_rounded,
      path: '/account',
    ),
    messages(l10n),
  ];

  static List<DashboardDestination> driver(AppLocalizations l10n) => [
    DashboardDestination(
      label: l10n.home,
      icon: Icons.home_outlined,
      path: '/driver',
    ),
    DashboardDestination(
      label: l10n.compliance,
      icon: Icons.assignment_turned_in_outlined,
      path: '/driver/compliance',
    ),
    DashboardDestination(
      label: l10n.alerts,
      icon: Icons.notifications_active_outlined,
      path: '/notifications',
    ),
    DashboardDestination(
      label: l10n.profile,
      icon: Icons.person_outline_rounded,
      path: '/account',
    ),
    messages(l10n),
  ];

  static List<DashboardDestination> general(AppLocalizations l10n) => [
    DashboardDestination(
      label: l10n.home,
      icon: Icons.home_outlined,
      path: '/dashboard',
    ),
    DashboardDestination(
      label: l10n.explore,
      icon: Icons.explore_outlined,
      path: '/house-seeker',
    ),
    DashboardDestination(
      label: l10n.saved,
      icon: Icons.bookmark_outline_rounded,
      path: '/house-seeker/saved',
    ),
    messages(l10n),
    DashboardDestination(
      label: l10n.profile,
      icon: Icons.person_outline_rounded,
      path: '/account',
    ),
  ];

  static List<DashboardDestination> centralManagement(
    AppLocalizations l10n,
    Iterable<String> permissions,
  ) {
    if (!permissions.contains('property.moderate')) return const [];
    return [
      DashboardDestination(
        label: l10n.queue,
        icon: Icons.fact_check_outlined,
        path: '/management/moderation',
      ),
      DashboardDestination(
        label: l10n.alerts,
        icon: Icons.notifications_active_outlined,
        path: '/notifications',
      ),
      DashboardDestination(
        label: l10n.account,
        icon: Icons.person_outline_rounded,
        path: '/account',
      ),
      DashboardDestination(
        label: l10n.profile,
        icon: Icons.badge_outlined,
        path: '/account/profile',
      ),
      messages(l10n),
    ];
  }

  static List<DashboardDestination> forRole(
    AppLocalizations l10n,
    String? role,
  ) => switch (role) {
    'landlord' || 'property_manager' => landlord(l10n),
    'tenant' => tenant(l10n),
    'letting_agent' => agent(l10n),
    'caretaker' => caretaker(l10n),
    'driver' => driver(l10n),
    'moving_company' ||
    'individual_mover' ||
    'laundry_provider' ||
    'garbage_provider' ||
    'service_provider' => provider(l10n, accountRole: role),
    _ => general(l10n),
  };

  static DashboardDestination messages(AppLocalizations l10n) =>
      DashboardDestination(
        label: l10n.messages,
        icon: Icons.forum_outlined,
        path: '/messages',
      );
}

class DashboardShell extends ConsumerWidget {
  const DashboardShell({
    required this.title,
    required this.currentPath,
    required this.destinations,
    required this.body,
    this.actions = const [],
    this.floatingActionButton,
    super.key,
  });

  final String title;
  final String currentPath;
  final List<DashboardDestination> destinations;
  final Widget body;
  final List<Widget> actions;
  final Widget? floatingActionButton;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final width = MediaQuery.sizeOf(context).width;
    final wide = width >= 1000;
    final rail = width >= 700 && width < 1000;
    final l10n = AppLocalizations.of(context)!;
    final unreadMessages = ref.watch(messagingUnreadCountProvider);
    final unreadNotifications = ref.watch(unreadCountProvider);
    final destinationsWithFive = _withMessagesAndProfile(destinations, l10n);
    final effectiveIndex = _selectedIndex(destinationsWithFive, currentPath);

    return Scaffold(
      backgroundColor: AppColors.pageBackground,
      body: SafeArea(
        bottom: false,
        child: Row(
          children: [
            if (wide)
              _DashboardSidebar(
                title: title,
                destinations: destinationsWithFive,
                selectedIndex: effectiveIndex,
              )
            else if (rail)
              NavigationRail(
                selectedIndex: effectiveIndex,
                onDestinationSelected: (index) =>
                    _navigate(context, destinationsWithFive[index]),
                labelType: NavigationRailLabelType.all,
                destinations: destinationsWithFive
                    .map(
                      (d) => NavigationRailDestination(
                        icon: Icon(d.icon),
                        label: Text(d.label),
                      ),
                    )
                    .toList(growable: false),
              ),
            Expanded(
              child: Scaffold(
                backgroundColor: AppColors.pageBackground,
                appBar: AppBar(
                  title: Text(
                    title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  leading: Builder(
                    builder: (context) => Navigator.of(context).canPop()
                        ? const BackButton()
                        : const Icon(
                            Icons.home_work_outlined,
                            color: AppColors.brand,
                          ),
                  ),
                  actions: [
                    const RoleContextSwitcher(compact: true),
                    _HeaderAction(
                      tooltip: l10n.messages,
                      icon: Icons.forum_outlined,
                      count: unreadMessages.maybeWhen(
                        data: (count) => count,
                        orElse: () => 0,
                      ),
                      onPressed: () => _push(context, '/messages'),
                    ),
                    _HeaderAction(
                      tooltip: l10n.notificationsTitle,
                      icon: Icons.notifications_none_rounded,
                      count: unreadNotifications.maybeWhen(
                        data: (count) => count,
                        orElse: () => 0,
                      ),
                      onPressed: () => _push(context, '/notifications'),
                    ),
                    ...actions,
                    IconButton(
                      tooltip: l10n.signOut,
                      icon: const Icon(Icons.logout_rounded),
                      onPressed: () async {
                        try {
                          await ref
                              .read(authNotifierProvider.notifier)
                              .handleAction(const AuthAction.logout());
                        } on Exception {
                          if (!context.mounted) return;
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(
                              content: Text(
                                'Signed out on this device, but the server session could not be revoked.',
                              ),
                            ),
                          );
                        } finally {
                          if (context.mounted) context.go('/welcome');
                        }
                      },
                    ),
                    const SizedBox(width: AppSpacing.xs),
                  ],
                ),
                body: body,
                bottomNavigationBar: wide || rail
                    ? null
                    : SafeArea(
                        top: false,
                        child: _FiveItemBottomBar(
                          destinations: destinationsWithFive,
                          selectedIndex: effectiveIndex,
                          onSelected: (index) =>
                              _navigate(context, destinationsWithFive[index]),
                        ),
                      ),
                floatingActionButton: floatingActionButton,
              ),
            ),
          ],
        ),
      ),
    );
  }

  static int _selectedIndex(
    List<DashboardDestination> destinations,
    String path,
  ) {
    var selected = 0;
    var matchLength = -1;
    for (var i = 0; i < destinations.length; i++) {
      final destinationPath = destinations[i].path;
      if ((path == destinationPath || path.startsWith('$destinationPath/')) &&
          destinationPath.length > matchLength) {
        selected = i;
        matchLength = destinationPath.length;
      }
    }
    return selected;
  }

  static List<DashboardDestination> _withMessagesAndProfile(
    List<DashboardDestination> incoming,
    AppLocalizations l10n,
  ) {
    final primary = incoming
        .where((d) => d.path != '/messages' && d.path != '/account')
        .take(3)
        .toList();
    while (primary.length < 3) {
      primary.add(
        DashboardDestination(
          label: l10n.alerts,
          icon: Icons.notifications_none_rounded,
          path: '/notifications',
        ),
      );
    }
    return [
      ...primary,
      DashboardMenus.messages(l10n),
      DashboardDestination(
        label: l10n.profile,
        icon: Icons.person_outline_rounded,
        path: '/account',
      ),
    ];
  }

  static void _navigate(
    BuildContext context,
    DashboardDestination destination,
  ) {
    if (GoRouterState.of(context).uri.path != destination.path) {
      context.push(destination.path);
    }
  }

  static void _push(BuildContext context, String path) {
    if (GoRouterState.of(context).uri.path != path) {
      context.push(path);
    }
  }
}

class _HeaderAction extends StatelessWidget {
  const _HeaderAction({
    required this.tooltip,
    required this.icon,
    required this.count,
    required this.onPressed,
  });

  final String tooltip;
  final IconData icon;
  final int count;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => IconButton(
    tooltip: tooltip,
    onPressed: onPressed,
    icon: Badge(
      isLabelVisible: count > 0,
      label: Text(count > 99 ? '99+' : '$count'),
      child: Icon(icon),
    ),
  );
}

class _FiveItemBottomBar extends StatelessWidget {
  const _FiveItemBottomBar({
    required this.destinations,
    required this.selectedIndex,
    required this.onSelected,
  });

  final List<DashboardDestination> destinations;
  final int selectedIndex;
  final ValueChanged<int> onSelected;

  @override
  Widget build(BuildContext context) => Material(
    color: AppColors.surfaceWhite,
    elevation: 4,
    child: SizedBox(
      key: const ValueKey('dashboard-bottom-navigation'),
      height: 64,
      child: Row(
        children: List.generate(destinations.length, (index) {
          final destination = destinations[index];
          final selected = index == selectedIndex;
          final color = selected ? AppColors.brand : AppColors.mutedText;
          return Expanded(
            child: Semantics(
              button: true,
              selected: selected,
              label: destination.label,
              child: Tooltip(
                message: destination.label,
                child: InkWell(
                  onTap: () => onSelected(index),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(
                      minHeight: 56,
                      minWidth: 48,
                    ),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(destination.icon, size: 22, color: color),
                        const SizedBox(height: 3),
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 2),
                          child: Text(
                            destination.label,
                            maxLines: 1,
                            softWrap: false,
                            overflow: TextOverflow.ellipsis,
                            textAlign: TextAlign.center,
                            style: AppTypography.labelSmall.copyWith(
                              color: color,
                              fontSize: 10,
                              fontWeight: selected
                                  ? FontWeight.w700
                                  : FontWeight.w500,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          );
        }),
      ),
    ),
  );
}

class _DashboardSidebar extends StatelessWidget {
  const _DashboardSidebar({
    required this.title,
    required this.destinations,
    required this.selectedIndex,
  });

  final String title;
  final List<DashboardDestination> destinations;
  final int selectedIndex;

  @override
  Widget build(BuildContext context) => Material(
    color: AppColors.surfaceWhite,
    child: SizedBox(
      width: 248,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.all(AppSpacing.lg),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Get Keja',
                  style: AppTypography.titleLarge.copyWith(
                    color: AppColors.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: AppSpacing.xs),
                Text(
                  title,
                  style: AppTypography.bodySmall.copyWith(
                    color: AppColors.mutedText,
                  ),
                ),
              ],
            ),
          ),
          const Divider(height: 1),
          Expanded(
            child: ListView.builder(
              padding: const EdgeInsets.all(AppSpacing.sm),
              itemCount: destinations.length,
              itemBuilder: (context, index) {
                final d = destinations[index];
                return ListTile(
                  selected: index == selectedIndex,
                  selectedColor: AppColors.brand,
                  selectedTileColor: AppColors.brandTint,
                  leading: Icon(d.icon),
                  title: Text(
                    d.label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(AppBorderRadius.medium),
                  ),
                  onTap: () => DashboardShell._navigate(context, d),
                );
              },
            ),
          ),
        ],
      ),
    ),
  );
}
