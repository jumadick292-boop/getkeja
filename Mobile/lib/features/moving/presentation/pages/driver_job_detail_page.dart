// Driver job detail (Task 14.16) — full operational view for an assigned job.
// Shows customer/provider contacts, pickup/destination + coordinates, vehicle,
// instructions, timeline, gated progress controls, real foreground location
// sharing, job-scoped messaging and a route/ETA estimate. All data is fetched
// from the backend using the authenticated driver's identity; the server
// enforces the active-assignment check.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/features/messaging/presentation/conversation_launcher.dart';
import 'package:get_keja_mobile/features/moving/presentation/pages/driver_location_sharing_page.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/driver_portal_state.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';

class DriverJobDetailPage extends ConsumerStatefulWidget {
  const DriverJobDetailPage({super.key, required this.jobId});

  final String jobId;

  @override
  ConsumerState<DriverJobDetailPage> createState() => _DriverJobDetailPageState();
}

class _DriverJobDetailPageState extends ConsumerState<DriverJobDetailPage> {
  // Forward transitions a driver (provider actor) may perform. The server is
  // authoritative; this only decides which controls to render.
  static const Map<String, List<String>> _next = <String, List<String>>{
    'confirmed': <String>['awaiting_customer_details', 'preparation'],
    'awaiting_customer_details': <String>['preparation'],
    'preparation': <String>['ready_for_move'],
    'ready_for_move': <String>['heading_to_pickup'],
    'heading_to_pickup': <String>['arrived_at_pickup'],
    'arrived_at_pickup': <String>['loading'],
    'loading': <String>['in_progress'],
    'in_progress': <String>['en_route_to_destination'],
    'en_route_to_destination': <String>['arrived_at_destination'],
    'arrived_at_destination': <String>['unloading'],
    'unloading': <String>['awaiting_customer_confirmation'],
  };

  bool _busy = false;
  Map<String, dynamic>? _route;

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() => ref.read(driverJobDetailProvider(widget.jobId).notifier).load());
  }

  Future<void> _advance(String toStatus) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Confirm update'),
        content: Text('Mark this job as "$toStatus"?'),
        actions: <Widget>[
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Confirm')),
        ],
      ),
    );
    if (ok != true) return;
    setState(() => _busy = true);
    try {
      await ref.read(driverJobDetailProvider(widget.jobId).notifier).advance(toStatus);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _loadRoute(String to) async {
    setState(() => _busy = true);
    try {
      final route = await ref.read(movingRemoteDataSourceProvider).getDriverJobRoute(widget.jobId, to: to);
      setState(() => _route = route);
    } catch (e) {
      if (mounted) {
        setState(() => _route = null);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Route unavailable: $e')));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _label(String s) => s.replaceAll('_', ' ');

  @override
  Widget build(BuildContext context) {
    final detail = ref.watch(driverJobDetailProvider(widget.jobId));
    return Scaffold(
      appBar: AppBar(
        title: const Text('Job'),
        actions: <Widget>[
          IconButton(
            tooltip: 'Message',
            icon: const Icon(Icons.chat_bubble_outline),
            onPressed: () => startContextualConversation(context, ref, type: 'moving_job', movingJobId: widget.jobId),
          ),
        ],
      ),
      body: detail.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text('Could not load job: $e')),
        data: (job) {
          final status = job['status'] as String? ?? '';
          final customer = job['customer'] as Map<String, dynamic>?;
          final provider = job['provider'] as Map<String, dynamic>?;
          final assignment = job['assignment'] as Map<String, dynamic>?;
          final origin = job['originCoordinates'] as Map<String, dynamic>?;
          final destination = job['destinationCoordinates'] as Map<String, dynamic>?;
          final history = (job['history'] as List?) ?? <dynamic>[];
          final next = _next[status] ?? <String>[];
          return ListView(
            padding: const EdgeInsets.all(16),
            children: <Widget>[
              Text('Status: ${_label(status)}', style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: 12),
              if (customer != null) ...<Widget>[
                Text('Customer: ${customer['name'] ?? '—'}'),
                if (customer['phone'] != null) Text('Customer phone: ${customer['phone']}'),
              ],
              if (provider != null) ...<Widget>[
                Text('Company: ${provider['name'] ?? '—'}'),
                if (provider['phone'] != null) Text('Company phone: ${provider['phone']}'),
              ],
              const Divider(height: 24),
              Text('Pickup: ${job['originAddress'] ?? '—'}'),
              if (origin != null) Text('Pickup coords: ${origin['latitude']}, ${origin['longitude']}'),
              if (job['originContactInstructions'] != null) Text('Pickup notes: ${job['originContactInstructions']}'),
              const SizedBox(height: 8),
              Text('Destination: ${job['destinationAddress'] ?? '—'}'),
              if (destination != null) Text('Destination coords: ${destination['latitude']}, ${destination['longitude']}'),
              if (job['destinationContactInstructions'] != null) Text('Destination notes: ${job['destinationContactInstructions']}'),
              const Divider(height: 24),
              if (assignment != null) ...<Widget>[
                Text('Vehicle: ${assignment['vehicleRegistration'] ?? '—'} (${assignment['vehicleType'] ?? ''})'),
                const SizedBox(height: 8),
              ],
              if (job['agreedMoveDate'] != null) Text('Scheduled: ${job['agreedMoveDate']}'),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: <Widget>[
                  OutlinedButton.icon(onPressed: _busy ? null : () => _loadRoute('pickup'), icon: const Icon(Icons.directions), label: const Text('Route to pickup')),
                  OutlinedButton.icon(onPressed: _busy ? null : () => _loadRoute('destination'), icon: const Icon(Icons.flag), label: const Text('Route to destination')),
                ],
              ),
              if (_route != null)
                Card(
                  child: ListTile(
                    leading: const Icon(Icons.timeline),
                    title: const Text('Route estimate'),
                    subtitle: Text('${_route!['distanceMeters'] ?? '—'} m • ${_route!['durationSeconds'] ?? '—'} s (estimate)'),
                  ),
                ),
              const SizedBox(height: 12),
              OutlinedButton.icon(
                onPressed: _busy ? null : () => Navigator.of(context).push(
                  MaterialPageRoute<void>(builder: (_) => DriverLocationSharingPage(jobId: widget.jobId)),
                ),
                icon: const Icon(Icons.my_location),
                label: const Text('Share live location'),
              ),
              const Divider(height: 24),
              const Text('Update progress'),
              if (next.isEmpty)
                const Text('No driver actions available for this stage.'),
              ...next.map((t) => Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: FilledButton.tonal(
                      onPressed: _busy ? null : () => _advance(t),
                      child: Text(_label(t)),
                    ),
                  )),
              const Divider(height: 24),
              Text('Timeline', style: Theme.of(context).textTheme.titleMedium),
              if (history.isEmpty) const Text('No updates yet.'),
              ...history.map((h) {
                final m = h as Map<String, dynamic>;
                return ListTile(
                  dense: true,
                  leading: const Icon(Icons.circle, size: 10),
                  title: Text(_label(m['action'] as String? ?? '')),
                  subtitle: Text('${m['newStatus'] ?? ''} • ${m['createdAt'] ?? ''}'),
                );
              }),
            ],
          );
        },
      ),
    );
  }
}