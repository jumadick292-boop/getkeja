// Provider moving job detail + operational management (Task 13.6, extended 14.14).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';
import 'package:get_keja_mobile/features/moving/presentation/pages/driver_location_sharing_page.dart';

class ProviderMovingJobDetailPage extends ConsumerStatefulWidget {
  const ProviderMovingJobDetailPage({super.key, required this.jobId});

  final String jobId;

  @override
  ConsumerState<ProviderMovingJobDetailPage> createState() => _ProviderMovingJobDetailPageState();
}

class _ProviderMovingJobDetailPageState extends ConsumerState<ProviderMovingJobDetailPage> {
  static const _next = <String, String>{
    'confirmed': 'preparation',
    'awaiting_customer_details': 'preparation',
    'preparation': 'ready_for_move',
    'ready_for_move': 'heading_to_pickup',
    'heading_to_pickup': 'arrived_at_pickup',
    'arrived_at_pickup': 'loading',
    'loading': 'in_progress',
    'in_progress': 'en_route_to_destination',
    'en_route_to_destination': 'arrived_at_destination',
    'arrived_at_destination': 'unloading',
  };

  static const _trackingStatuses = {
    'ready_for_move', 'heading_to_pickup', 'arrived_at_pickup', 'loading',
    'in_progress', 'en_route_to_destination', 'arrived_at_destination', 'unloading',
  };

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() => ref.read(providerMovingJobDetailProvider(widget.jobId).notifier).load());
  }

  Future<void> _advance(String to) async {
    try {
      await ref.read(providerMovingJobDetailProvider(widget.jobId).notifier).updateProgress(to);
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$error')));
    }
  }

  Future<void> _submitCompletion() async {
    try {
      await ref.read(providerMovingJobDetailProvider(widget.jobId).notifier).submitCompletion(notes: 'Move completed');
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$error')));
    }
  }

  Future<void> _assign() async {
    final drivers = await ref.read(providerDriversProvider(null).future);
    final vehicles = await ref.read(providerVehiclesProvider(null).future);
    if (!mounted) return;
    if (drivers.isEmpty || vehicles.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Add at least one driver and one vehicle in the fleet first.')),
      );
      return;
    }
    String? driverId = drivers.first['id']?.toString();
    String? vehicleId = vehicles.first['id']?.toString();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: const Text('Assign driver & vehicle'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<String>(
                initialValue: driverId,
                decoration: const InputDecoration(labelText: 'Driver'),
                items: drivers
                    .map((d) => DropdownMenuItem<String>(value: d['id']?.toString(), child: Text(d['fullName']?.toString() ?? 'Driver')))
                    .toList(),
                onChanged: (v) => setLocal(() => driverId = v),
              ),
              DropdownButtonFormField<String>(
                initialValue: vehicleId,
                decoration: const InputDecoration(labelText: 'Vehicle'),
                items: vehicles
                    .map((v) => DropdownMenuItem<String>(value: v['id']?.toString(), child: Text(v['registrationNumber']?.toString() ?? 'Vehicle')))
                    .toList(),
                onChanged: (v) => setLocal(() => vehicleId = v),
              ),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Assign')),
          ],
        ),
      ),
    );
    if (ok != true || driverId == null || vehicleId == null) return;
    try {
      await ref.read(movingRepositoryProvider).assignDriverVehicle(widget.jobId, driverId: driverId!, vehicleId: vehicleId!);
      await ref.read(providerMovingJobDetailProvider(widget.jobId).notifier).load();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$error')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final detail = ref.watch(providerMovingJobDetailProvider(widget.jobId));
    return Scaffold(
      appBar: AppBar(title: Text(l10n.movingJobDetails)),
      body: detail.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => Center(child: Text('$error')),
        data: (job) {
          final status = job['status'] as String? ?? '';
          final canViewLocations = job['canViewLocations'] == true;
          final checklist = (job['checklist'] as Map?)?.cast<String, dynamic>() ?? <String, dynamic>{};
          final next = _next[status];
          final atUnloading = status == 'unloading';
          final assignment = job['assignment'] is Map ? Map<String, dynamic>.from(job['assignment'] as Map) : null;
          final trackingActive = _trackingStatuses.contains(status);
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text('${l10n.movingStatus}: ${status.replaceAll('_', ' ').toUpperCase()}',
                  style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 8),
              if (canViewLocations) ...[
                Text('${l10n.movingOrigin}: ${job['originAddress'] ?? '-'}'),
                Text('${l10n.movingDestination}: ${job['destinationAddress'] ?? '-'}'),
              ] else
                Text(l10n.movingOrigin),
              Text('${l10n.movingSchedule}: ${job['agreedMoveDate'] ?? '-'}'),
              const SizedBox(height: 16),
              if (assignment != null) ...[
                Text('Assigned driver', style: Theme.of(context).textTheme.titleMedium),
                ListTile(
                  dense: true,
                  leading: const Icon(Icons.person_outline),
                  title: Text(assignment['driverName']?.toString() ?? 'Driver'),
                  subtitle: Text(assignment['driverPhone']?.toString() ?? ''),
                ),
                ListTile(
                  dense: true,
                  leading: const Icon(Icons.local_shipping_outlined),
                  title: Text(assignment['vehicleRegistration']?.toString() ?? 'Vehicle'),
                  subtitle: Text(assignment['vehicleType']?.toString() ?? ''),
                ),
                if (trackingActive)
                  OutlinedButton.icon(
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute(builder: (_) => DriverLocationSharingPage(jobId: widget.jobId)),
                    ),
                    icon: const Icon(Icons.location_searching),
                    label: const Text('Share live location'),
                  ),
              ] else
                OutlinedButton.icon(
                  onPressed: _assign,
                  icon: const Icon(Icons.person_add_alt),
                  label: const Text('Assign driver & vehicle'),
                ),
              const SizedBox(height: 16),
              Text(l10n.movingChecklist, style: Theme.of(context).textTheme.titleMedium),
              ...checklist.entries.map((e) => CheckboxListTile(
                    dense: true,
                    value: e.value == true,
                    onChanged: null,
                    title: Text(e.key.replaceAll('_', ' ')),
                  )),
              const SizedBox(height: 24),
              if (next != null)
                FilledButton(
                  onPressed: () => _advance(next),
                  child: Text(next.replaceAll('_', ' ')),
                ),
              if (atUnloading)
                FilledButton(
                  onPressed: _submitCompletion,
                  child: Text(l10n.movingConfirmCompletion),
                ),
            ],
          );
        },
      ),
    );
  }
}