library features.property_management.presentation.pages.leasing_dashboard_page;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/core/widgets/dashboard_shell.dart';
import 'package:get_keja_mobile/features/property_management/domain/entities/property.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class LeasingDashboardPage extends ConsumerStatefulWidget {
  const LeasingDashboardPage({super.key});

  @override
  ConsumerState<LeasingDashboardPage> createState() =>
      _LeasingDashboardPageState();
}

class _LeasingDashboardPageState extends ConsumerState<LeasingDashboardPage> {
  @override
  void initState() {
    super.initState();
    Future.microtask(
      () => ref.read(propertyNotifierProvider.notifier).loadLeasingDashboard(),
    );
  }

  Future<void> _reload() {
    return ref.read(propertyNotifierProvider.notifier).loadLeasingDashboard();
  }

  Future<void> _assignVisit(BuildContext context, SiteVisit visit) async {
    final notifier = ref.read(propertyNotifierProvider.notifier);
    final staff = ref.read(assignmentsProvider);
    final agents = staff
        .where((a) => a.assignmentType == 'letting_agent')
        .map((a) => a.userId)
        .toSet();

    if (agents.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('No letting agents assigned to this property'),
          backgroundColor: AppColors.error,
        ),
      );
      return;
    }

    final selectedId = <String>{};
    final result = await showDialog<String?>(
      context: context,
      builder: (dialogContext) {
        return AlertDialog(
          title: Text('Assign Viewing'),
          content: SizedBox(
            width: double.maxFinite,
            child: ListView.builder(
              shrinkWrap: true,
              itemCount: agents.length,
              itemBuilder: (_, i) {
                final id = agents.elementAt(i);
                return RadioListTile<String?>(
                  title: Text(id),
                  value: id,
                  groupValue: selectedId.isEmpty ? null : selectedId.first,
                  onChanged: (value) {
                    selectedId.clear();
                    if (value != null) selectedId.add(value);
                  },
                );
              },
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, null),
              child: const Text('Cancel'),
            ),
            ElevatedButton(
              onPressed: selectedId.isEmpty
                  ? null
                  : () => Navigator.pop(dialogContext, selectedId.first),
              child: const Text('Assign'),
            ),
          ],
        );
      },
    );

    if (result == null) return;

    final ok = await notifier.assignSiteVisit(
      visitId: visit.id,
      assignedToUserId: result,
      assignmentType: 'letting_agent',
    );

    if (!mounted) return;
    if (ok) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Viewing assigned successfully')),
      );
      _reload();
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Failed to assign viewing: ${ref.read(propertyErrorProvider)}',
          ),
          backgroundColor: AppColors.error,
        ),
      );
    }
  }

  Widget _buildEnquiries(BuildContext context) {
    final enquiries = ref.watch(enquiriesProvider);
    final isLoading = ref.watch(propertyLoadingProvider);
    final error = ref.watch(propertyErrorProvider);

    if (isLoading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (error != null) {
      return Center(child: Text(error));
    }
    if (enquiries.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.message_outlined, size: 64, color: AppColors.mutedText),
            const SizedBox(height: 16),
            Text('No enquiries yet'),
          ],
        ),
      );
    }

    return ListView.builder(
      itemCount: enquiries.length,
      itemBuilder: (_, i) {
        final e = enquiries[i];
        return ListTile(
          title: Text(e.prospectiveRenterName),
          subtitle: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(e.propertyId),
              if (e.assignedToUserId != null)
                Text('Assigned: ${e.assignedToUserId}'),
              Text(e.status),
            ],
          ),
          trailing: Text(e.isNew ? 'New' : ''),
        );
      },
    );
  }

  Widget _buildSiteVisits(BuildContext context) {
    final visits = ref.watch(siteVisitsProvider);
    final isLoading = ref.watch(siteVisitLoadingProvider);
    final error = ref.watch(siteVisitErrorProvider);
    if (isLoading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (error != null) {
      return Center(child: Text(error));
    }
    if (visits.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.calendar_today_outlined,
              size: 64,
              color: AppColors.mutedText,
            ),
            const SizedBox(height: 16),
            Text('No site visits yet'),
          ],
        ),
      );
    }

    return ListView.builder(
      itemCount: visits.length,
      itemBuilder: (_, i) {
        final v = visits[i];
        final assigned = v.assignedToUserId != null;
        return ListTile(
          title: Text(v.visitorName ?? 'Visitor'),
          subtitle: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('${v.propertyId} ${v.status}'),
              if (assigned)
                Text(
                  'Assigned: ${v.assignedToUserId}',
                  style: const TextStyle(color: AppColors.success),
                ),
              if (!assigned)
                Text(
                  'Unassigned',
                  style: const TextStyle(color: AppColors.warning),
                ),
            ],
          ),
          trailing: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (!assigned)
                IconButton(
                  icon: Icon(Icons.person_add, color: AppColors.brand),
                  onPressed: () => _assignVisit(context, v),
                  tooltip: 'Assign staff',
                ),
              IconButton(
                icon: const Icon(Icons.chevron_right),
                onPressed: () => context.push('/landlord/site-visits/${v.id}'),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildStaff(BuildContext context) {
    final assignments = ref.watch(assignmentsProvider);
    final isLoading = ref.watch(propertyLoadingProvider);

    if (isLoading) {
      return const Center(child: CircularProgressIndicator());
    }

    if (assignments.isEmpty) {
      return const Center(child: Text('No staff assignments'));
    }

    return ListView.builder(
      itemCount: assignments.length,
      itemBuilder: (_, i) {
        final a = assignments[i];
        return ListTile(
          title: Text(a.userId),
          subtitle: Text('${a.assignmentType} — ${a.status}'),
          trailing: Text(
            a.effectiveTo != null ? 'Until ${a.effectiveTo}' : 'Active',
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;

    return DashboardShell(
      title: l10n.tenants,
      currentPath: '/landlord/leasing-dashboard',
      destinations: DashboardMenus.landlord(l10n),
      actions: [
        IconButton(icon: const Icon(Icons.refresh), onPressed: _reload),
      ],
      body: DefaultTabController(
        length: 3,
        child: Column(
          children: [
            TabBar(
              tabs: [
                Tab(text: l10n.newEnquiries),
                Tab(text: l10n.visits),
                Tab(text: l10n.staff),
              ],
            ),
            Expanded(
              child: TabBarView(
                children: [
                  _buildEnquiries(context),
                  _buildSiteVisits(context),
                  _buildStaff(context),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
