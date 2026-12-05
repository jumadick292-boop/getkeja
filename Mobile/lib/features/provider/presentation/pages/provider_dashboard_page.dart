import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/features/provider/presentation/state/provider_state.dart';

/// Provider foundation dashboard.
///
/// This is a real, API-backed foundation screen (not a finished provider
/// dashboard). It displays live provider-scoped counts from
/// GET /api/v1/provider/dashboard. Full provider workflows arrive in later
/// tasks.
class ProviderDashboardPage extends ConsumerStatefulWidget {
  const ProviderDashboardPage({super.key});

  @override
  ConsumerState<ProviderDashboardPage> createState() =>
      _ProviderDashboardPageState();
}

class _ProviderDashboardPageState extends ConsumerState<ProviderDashboardPage> {
  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() {
      ref.read(providerDashboardProvider.notifier).load();
      ref.read(providerProfilesProvider.notifier).load();
      ref.read(providerServicesProvider.notifier).load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(providerDashboardProvider);
    final profiles = ref.watch(providerProfilesProvider);
    final services = ref.watch(providerServicesProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Provider Dashboard')),
      body: state.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) =>
            Center(child: Text(error.toString(), textAlign: TextAlign.center)),
        data: (dashboard) {
          final profileItems =
              profiles.asData?.value ?? const <Map<String, dynamic>>[];
          final serviceItems =
              services.asData?.value ?? const <Map<String, dynamic>>[];
          final activeServices = serviceItems
              .where((item) => item['status'] == 'active')
              .toList(growable: false);
          return RefreshIndicator(
            onRefresh: () async {
              await ref.read(providerDashboardProvider.notifier).load();
              await ref.read(providerProfilesProvider.notifier).load();
              await ref.read(providerServicesProvider.notifier).load();
            },
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text('Overview', style: Theme.of(context).textTheme.titleLarge),
                const SizedBox(height: 12),
                _tile('New eligible requests', dashboard.newEligibleRequests),
                _tile('Pending quotations', dashboard.pendingQuotations),
                _tile('Accepted quotations', dashboard.acceptedQuotations),
                _tile('Scheduled today', dashboard.scheduledToday),
                _tile('Upcoming jobs', dashboard.upcomingJobs),
                _tile('Active jobs', dashboard.activeJobs),
                _tile('Completed jobs', dashboard.completedJobs),
                _tile('Cancelled jobs', dashboard.cancelledJobs),
                _tile(
                  'Awaiting customer confirmation',
                  dashboard.awaitingConfirmation,
                ),
                _tile('Overdue or interrupted', dashboard.overdueOrInterrupted),
                _tile('Unresolved complaints', dashboard.unresolvedComplaints),
                const SizedBox(height: 20),
                Text(
                  'Provider setup',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: 12),
                if (profileItems.isEmpty)
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('No provider profiles yet'),
                        const SizedBox(height: 8),
                        PrimaryButton(
                          label: 'Complete onboarding',
                          onPressed: () => context.push('/provider/onboarding'),
                        ),
                      ],
                    ),
                  )
                else
                  ...profileItems.map(
                    (profile) => _profileTile(context, profile),
                  ),
                const SizedBox(height: 20),
                Text(
                  'Service operations',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: 12),
                if (activeServices.isEmpty)
                  const AppCard(child: Text('No active service offerings yet'))
                else
                  ...activeServices.map(
                    (service) => AppCard(
                      child: Material(
                        color: Colors.transparent,
                        child: ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text(
                            service['title']?.toString() ??
                                service['categoryName']?.toString() ??
                                'Service',
                          ),
                          subtitle: Text(
                            '${service['domain']?.toString() ?? ''} · ${service['categoryName']?.toString() ?? ''}',
                          ),
                          onTap: () => context.push('/provider/services'),
                        ),
                      ),
                    ),
                  ),
                const SizedBox(height: 12),
                PrimaryButton(
                  label: 'Manage services',
                  onPressed: () => context.push('/provider/services'),
                ),
                const SizedBox(height: 8),
                SecondaryButton(
                  label: 'Unified marketplace',
                  onPressed: () => context.push('/provider/marketplace'),
                ),
                const SizedBox(height: 8),
                SecondaryButton(
                  label: 'Locations',
                  onPressed: () => context.push('/provider/locations'),
                ),
                const SizedBox(height: 8),
                SecondaryButton(
                  label: 'Manage provider profiles',
                  onPressed: () => context.push('/account/profile/manage'),
                ),
                const SizedBox(height: 8),
                SecondaryButton(
                  label: 'Manage organizations',
                  onPressed: () => context.push('/provider/organizations'),
                ),
                const SizedBox(height: 8),
                SecondaryButton(
                  label: 'Operational calendar',
                  onPressed: () => context.push('/scheduling/calendar'),
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  Widget _profileTile(BuildContext context, Map<String, dynamic> profile) {
    final category = profile['profileCategory']?.toString();
    final status = profile['verificationStatus']?.toString() ?? 'draft';
    String? destination;
    String label;
    switch (category) {
      case 'moving_service_provider':
        destination = '/provider/moving/jobs';
        label = 'Moving operations';
        break;
      case 'garbage_collection_provider':
        destination = '/garbage/provider/jobs';
        label = 'Garbage operations';
        break;
      case 'laundry_service_provider':
        destination = '/laundry/provider/orders';
        label = 'Laundry operations';
        break;
      case 'cleaning_service_provider':
        label = 'Cleaning / Landscaping operations';
        if (status == 'approved') {
          destination = '/cleaning-operations/provider/jobs';
        }
        break;
      case 'network_service_provider':
        label = 'Wi-Fi / Internet operations';
        if (status == 'approved') {
          destination = '/installation-operations/provider/jobs';
        }
        break;
      case 'solar_service_provider':
        label = 'Solar operations';
        if (status == 'approved') {
          destination = '/installation-operations/provider/jobs';
        }
        break;
      case 'finishing_service_provider':
        label = 'Finishing operations';
        if (status == 'approved') {
          destination = '/finishing-operations/provider/jobs';
        }
        break;
      case 'technical_installation_service_provider':
        label = 'TV / CCTV operations';
        if (status == 'approved') {
          destination = '/installation-operations/provider/jobs';
        }
        break;
      case 'pest_control_service_provider':
        label = 'Pest control operations';
        if (status == 'approved') {
          destination = '/cleaning-operations/provider/jobs';
        }
        break;
      default:
        label = 'Provider profile';
    }
    return AppCard(
      child: Material(
        color: Colors.transparent,
        child: ListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(label),
          subtitle: Text(status),
          trailing: destination == null
              ? null
              : const Icon(Icons.chevron_right),
          onTap: destination == null ? null : () => context.push(destination!),
        ),
      ),
    );
  }

  Widget _tile(String label, int value) {
    return Card(
      child: ListTile(
        title: Text(label),
        trailing: Text('$value', style: Theme.of(context).textTheme.titleLarge),
      ),
    );
  }
}
