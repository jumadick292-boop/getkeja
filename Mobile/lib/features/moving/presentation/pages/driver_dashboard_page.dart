// Driver dashboard (Task 14.16) — operational workspace for company-issued drivers.
// Categorises assigned jobs (upcoming / active / completed), surfaces account +
// verification status, the assigned vehicle for the active job, notifications
// and a first-login password gate.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/moving/presentation/pages/driver_change_password_page.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/driver_portal_state.dart';
import 'package:get_keja_mobile/core/widgets/dashboard_shell.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class DriverDashboardPage extends ConsumerStatefulWidget {
  const DriverDashboardPage({super.key});

  @override
  ConsumerState<DriverDashboardPage> createState() =>
      _DriverDashboardPageState();
}

class _DriverDashboardPageState extends ConsumerState<DriverDashboardPage> {
  static const Set<String> _activeStatuses = <String>{
    'ready_for_move',
    'heading_to_pickup',
    'arrived_at_pickup',
    'loading',
    'in_progress',
    'en_route_to_destination',
    'arrived_at_destination',
    'unloading',
  };
  static const Set<String> _closedStatuses = <String>{
    'completed',
    'cancelled',
    'failed',
  };

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() async {
      await ref.read(driverSelfProvider.notifier).load();
      await ref.read(driverJobsProvider.notifier).load();
    });
  }

  Future<void> _refresh() async {
    await ref.read(driverSelfProvider.notifier).load();
    await ref.read(driverJobsProvider.notifier).load();
  }

  Widget _jobCard(BuildContext context, Map<String, dynamic> job) {
    final id = job['id'] as String;
    final status = (job['status'] as String? ?? '').replaceAll('_', ' ');
    final origin = (job['origin']?['address'] as String?) ?? '';
    final destination = (job['destination']?['address'] as String?) ?? '';
    final date = job['agreedMoveDate'] as String?;
    return Card(
      child: ListTile(
        title: Text(
          status.isEmpty
              ? 'Job'
              : status[0].toUpperCase() + status.substring(1),
        ),
        subtitle: Text(
          '$origin → $destination${date != null ? '\n$date' : ''}',
        ),
        isThreeLine: date != null,
        trailing: const Icon(Icons.chevron_right),
        onTap: () => context.pushNamed(
          'driver-job-detail',
          pathParameters: <String, String>{'jobId': id},
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final self = ref.watch(driverSelfProvider);
    final jobs = ref.watch(driverJobsProvider);
    final l10n = AppLocalizations.of(context)!;
    return DashboardShell(
      title: l10n.assignedJobs,
      currentPath: '/driver',
      destinations: DashboardMenus.driver(l10n),
      actions: <Widget>[
        IconButton(
          tooltip: 'Compliance',
          icon: const Icon(Icons.assignment_turned_in),
          onPressed: () => context.pushNamed('driver-compliance'),
        ),
      ],
      body: self.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) =>
            Center(child: Text('Could not load your driver account: $e')),
        data: (data) {
          final driver = data['driver'] as Map<String, dynamic>;
          final company = data['companyName'] as String? ?? '';
          final mustChange = driver['mustChangePassword'] as bool? ?? false;
          final expired = data['tempPasswordExpired'] as bool? ?? false;
          final all = jobs.maybeWhen(
            data: (l) => l,
            orElse: () => <Map<String, dynamic>>[],
          );
          final upcoming = all
              .where(
                (j) =>
                    !_activeStatuses.contains(j['status']) &&
                    !_closedStatuses.contains(j['status']),
              )
              .toList();
          final active = all
              .where((j) => _activeStatuses.contains(j['status']))
              .toList();
          final completed = all
              .where((j) => _closedStatuses.contains(j['status']))
              .toList();
          return RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: <Widget>[
                if (mustChange || expired)
                  Card(
                    color: const Color(0xFFFFF3E0),
                    child: ListTile(
                      leading: const Icon(Icons.lock_outline),
                      title: Text(
                        expired
                            ? 'Temporary password expired'
                            : 'Change your password',
                      ),
                      subtitle: const Text(
                        'Set a new password before continuing.',
                      ),
                      trailing: TextButton(
                        onPressed: () => Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => const DriverChangePasswordPage(),
                          ),
                        ),
                        child: const Text('Change'),
                      ),
                    ),
                  ),
                Text(
                  driver['fullName'] as String? ?? '',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                Text('Driver ID: ${driver['driverCode'] ?? '—'}'),
                Text('Company: $company'),
                Text(
                  'Account: ${driver['accountStatus'] ?? ''}  •  Verification: ${driver['verificationStatus'] ?? ''}',
                ),
                if (driver['verificationReason'] != null)
                  Text('Verification note: ${driver['verificationReason']}'),
                const Divider(height: 24),
                if (active.isNotEmpty) ...<Widget>[
                  Text(
                    'Active job',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 8),
                  ...active.map((j) => _jobCard(context, j)),
                  const SizedBox(height: 16),
                ],
                Text(
                  'Upcoming jobs',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                if (upcoming.isEmpty)
                  const Text('No upcoming jobs.')
                else
                  ...upcoming.map((j) => _jobCard(context, j)),
                const SizedBox(height: 16),
                Text(
                  'Completed jobs',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                if (completed.isEmpty)
                  const Text('No completed jobs yet.')
                else
                  ...completed.map((j) => _jobCard(context, j)),
              ],
            ),
          );
        },
      ),
    );
  }
}
