// Customer moving job detail (Task 13.6, extended Task 14.14 with live tracking).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';
import 'package:get_keja_mobile/features/moving/presentation/widgets/moving_job_tracking_view.dart';
import 'package:get_keja_mobile/features/messaging/presentation/conversation_launcher.dart';

class MovingJobDetailPage extends ConsumerStatefulWidget {
  const MovingJobDetailPage({super.key, required this.jobId});

  final String jobId;

  @override
  ConsumerState<MovingJobDetailPage> createState() =>
      _MovingJobDetailPageState();
}

class _MovingJobDetailPageState extends ConsumerState<MovingJobDetailPage> {
  @override
  void initState() {
    super.initState();
    Future<void>.microtask(
      () => ref
          .read(customerMovingJobDetailProvider(widget.jobId).notifier)
          .load(),
    );
  }

  Future<void> _confirm() async {
    try {
      await ref
          .read(customerMovingJobDetailProvider(widget.jobId).notifier)
          .confirmCompletion(confirm: true);
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('$error')));
    }
  }

  Future<void> _reportIncomplete() async {
    try {
      await ref
          .read(customerMovingJobDetailProvider(widget.jobId).notifier)
          .confirmCompletion(confirm: false, notes: 'Reported incomplete');
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('$error')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final detail = ref.watch(customerMovingJobDetailProvider(widget.jobId));
    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.movingJobDetails),
        actions: [
          IconButton(
            tooltip: l10n.contactProvider,
            icon: const Icon(Icons.message_outlined),
            onPressed: () => startContextualConversation(
              context,
              ref,
              type: 'moving_job',
              movingJobId: widget.jobId,
              subject: l10n.movingJobDetails,
            ),
          ),
        ],
      ),
      body: detail.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => Center(child: Text('$error')),
        data: (job) {
          final status = (job['status'] as String? ?? '').replaceAll('_', ' ');
          final checklist =
              (job['checklist'] as Map?)?.cast<String, dynamic>() ??
              <String, dynamic>{};
          final history = (job['history'] as List? ?? <dynamic>[])
              .whereType<Map<String, dynamic>>()
              .toList();
          final awaiting = job['status'] == 'awaiting_customer_confirmation';
          final assignment = job['assignment'] is Map
              ? Map<String, dynamic>.from(job['assignment'] as Map)
              : null;
          const trackingStatuses = {
            'ready_for_move',
            'heading_to_pickup',
            'arrived_at_pickup',
            'loading',
            'in_progress',
            'en_route_to_destination',
            'arrived_at_destination',
            'unloading',
          };
          final showTracking = trackingStatuses.contains(job['status']);
          final oCoord = job['originCoordinates'] is Map
              ? Map<String, dynamic>.from(job['originCoordinates'] as Map)
              : null;
          final dCoord = job['destinationCoordinates'] is Map
              ? Map<String, dynamic>.from(job['destinationCoordinates'] as Map)
              : null;
          final originLatLng = oCoord != null
              ? LatLng(
                  (oCoord['latitude'] as num).toDouble(),
                  (oCoord['longitude'] as num).toDouble(),
                )
              : null;
          final destLatLng = dCoord != null
              ? LatLng(
                  (dCoord['latitude'] as num).toDouble(),
                  (dCoord['longitude'] as num).toDouble(),
                )
              : null;
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                '${l10n.movingStatus}: ${status.toUpperCase()}',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              Text('${l10n.movingOrigin}: ${job['originAddress'] ?? '-'}'),
              Text(
                '${l10n.movingDestination}: ${job['destinationAddress'] ?? '-'}',
              ),
              Text('${l10n.movingSchedule}: ${job['agreedMoveDate'] ?? '-'}'),
              Text(
                '${l10n.movingAcceptedQuotation}: ${job['currency'] ?? 'KES'} ${job['agreedPrice'] ?? '-'}',
              ),
              if (assignment != null) ...[
                const SizedBox(height: 16),
                Text(
                  'Assigned driver',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                ListTile(
                  leading: const Icon(Icons.person_outline),
                  title: Text(assignment['driverName']?.toString() ?? 'Driver'),
                  subtitle: Text(assignment['driverPhone']?.toString() ?? ''),
                ),
                ListTile(
                  leading: const Icon(Icons.local_shipping_outlined),
                  title: Text(
                    assignment['vehicleRegistration']?.toString() ?? 'Vehicle',
                  ),
                  subtitle: Text(assignment['vehicleType']?.toString() ?? ''),
                ),
              ],
              if (showTracking) ...[
                const SizedBox(height: 16),
                Text(
                  'Live tracking',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                MovingJobTrackingView(
                  jobId: widget.jobId,
                  providerSide: false,
                  origin: originLatLng,
                  destination: destLatLng,
                ),
              ],
              const SizedBox(height: 16),
              Text(
                l10n.movingChecklist,
                style: Theme.of(context).textTheme.titleMedium,
              ),
              ...checklist.entries.map(
                (e) => CheckboxListTile(
                  dense: true,
                  value: e.value == true,
                  onChanged: null,
                  title: Text(e.key.replaceAll('_', ' ')),
                ),
              ),
              const SizedBox(height: 16),
              Text(
                l10n.movingProgress,
                style: Theme.of(context).textTheme.titleMedium,
              ),
              AppTimeline(
                entries: history
                    .map((event) {
                      final action = (event['action'] as String? ?? '')
                          .replaceAll('_', ' ');
                      final normalized = action.toLowerCase();
                      final tone = switch (normalized) {
                        'completed' ||
                        'confirmed' ||
                        'delivered' => AppTimelineTone.success,
                        'cancelled' ||
                        'failed' ||
                        'rejected' => AppTimelineTone.error,
                        'in progress' ||
                        'loading' ||
                        'pending' => AppTimelineTone.warning,
                        _ => AppTimelineTone.info,
                      };
                      return AppTimelineEntry(
                        title: action.isEmpty
                            ? l10n.movingProgress
                            : '${action[0].toUpperCase()}${action.substring(1)}',
                        timestamp: event['createdAt']?.toString(),
                        tone: tone,
                        icon: Icons.local_shipping_outlined,
                      );
                    })
                    .toList(growable: false),
              ),
              const SizedBox(height: 24),
              if (awaiting) ...[
                FilledButton(
                  onPressed: _confirm,
                  child: Text(l10n.movingConfirmCompletion),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: _reportIncomplete,
                  child: Text(l10n.movingReportIncomplete),
                ),
              ],
            ],
          );
        },
      ),
    );
  }
}
