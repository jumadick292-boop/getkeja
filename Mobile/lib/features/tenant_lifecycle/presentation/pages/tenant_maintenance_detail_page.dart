import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/features/tenant_lifecycle/presentation/state/tenant_lifecycle_state.dart';

class TenantMaintenanceDetailPage extends ConsumerStatefulWidget {
  const TenantMaintenanceDetailPage({required this.requestId, super.key});

  final String requestId;

  @override
  ConsumerState<TenantMaintenanceDetailPage> createState() =>
      _TenantMaintenanceDetailPageState();
}

class _TenantMaintenanceDetailPageState
    extends ConsumerState<TenantMaintenanceDetailPage> {
  final _commentController = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _commentController.dispose();
    super.dispose();
  }

  Future<void> _addComment() async {
    final text = _commentController.text.trim();
    if (text.isEmpty) return;
    setState(() => _busy = true);
    try {
      final ds = ref.read(tenantLifecycleRemoteDataSourceProvider);
      await ds.addMaintenanceComment(widget.requestId, text);
      _commentController.clear();
      ref.invalidate(maintenanceDetailProvider(widget.requestId));
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not add comment: $error')),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _feedback(String outcome) async {
    setState(() => _busy = true);
    try {
      final ds = ref.read(tenantLifecycleRemoteDataSourceProvider);
      await ds.submitResolutionFeedback(widget.requestId, outcome: outcome);
      ref.invalidate(maintenanceDetailProvider(widget.requestId));
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(outcome == 'resolved' ? 'Thanks for confirming' : 'Reported as unresolved')),
        );
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not submit feedback: $error')),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final async = ref.watch(maintenanceDetailProvider(widget.requestId));
    return Scaffold(
      appBar: AppBar(title: const Text('Maintenance request')),
      body: async.when(
        data: (data) {
          final issue = data['issue'] as Map<String, dynamic>;
          final comments = (data['comments'] as List<dynamic>? ?? <dynamic>[])
              .whereType<Map<String, dynamic>>()
              .toList(growable: false);
          final history = (data['history'] as List<dynamic>? ?? <dynamic>[])
              .whereType<Map<String, dynamic>>()
              .toList(growable: false);
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(issue['title'] as String? ?? 'Issue',
                        style: Theme.of(context).textTheme.titleLarge),
                    const SizedBox(height: 8),
                    Text('Status: ${issue['status']}'),
                    const SizedBox(height: 4),
                    Text(issue['description'] as String? ?? ''),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              const AppSectionHeader(title: 'Status timeline'),
              AppCard(
                child: Column(
                  children: history
                      .map((h) => AppTile(
                            isDense: true,
                            leading: const Icon(Icons.timeline, size: 20),
                            title: (h['newStatus'] as String? ?? '').replaceAll('_', ' '),
                            subtitle: h['createdAt'] as String?,
                          ))
                      .toList(growable: false),
                ),
              ),
              const SizedBox(height: 16),
              const AppSectionHeader(title: 'Additional information'),
              AppCard(
                child: Column(
                  children: [
                    ...comments.map((c) => AppTile(
                          isDense: true,
                          leading: const Icon(Icons.comment, size: 20),
                          title: c['content'] as String? ?? '',
                          subtitle:
                              '${(c['authorRole'] as String? ?? '').replaceAll('_', ' ')} · ${c['createdAt']}',
                        )),
                    const SizedBox(height: 8),
                    AppTextField(
                      controller: _commentController,
                      label: 'Add information',
                      maxLines: 2,
                    ),
                    const SizedBox(height: 8),
                    PrimaryButton(
                      label: 'Add',
                      isLoading: _busy,
                      onPressed: _busy ? null : _addComment,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              const AppSectionHeader(title: 'Resolution feedback'),
              Row(
                children: [
                  Expanded(
                    child: SecondaryButton(
                      label: 'Still unresolved',
                      onPressed: _busy ? null : () => _feedback('unresolved'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: PrimaryButton(
                      label: 'Resolved',
                      onPressed: _busy ? null : () => _feedback('resolved'),
                    ),
                  ),
                ],
              ),
            ],
          );
        },
        loading: () => const AppListSkeleton(rows: 4),
        error: (error, _) => Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Could not load request: $error'),
              const SizedBox(height: 12),
              SecondaryButton(
                label: 'Retry',
                onPressed: () => ref.invalidate(maintenanceDetailProvider(widget.requestId)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}