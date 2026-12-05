// Task 16.11 — moderator review queue (backend-connected, paginated).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../l10n/generated/app_localizations.dart';
import '../../../../core/widgets/dashboard_shell.dart';
import '../../../authentication/presentation/state/auth_state.dart';
import '../../data/models/moderation_models.dart';
import '../state/moderation_state.dart';

class ModeratorQueuePage extends ConsumerStatefulWidget {
  const ModeratorQueuePage({super.key});

  @override
  ConsumerState<ModeratorQueuePage> createState() => _ModeratorQueuePageState();
}

class _ModeratorQueuePageState extends ConsumerState<ModeratorQueuePage> {
  final _scroll = ScrollController();

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_onScroll);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref.read(moderationNotifierProvider.notifier).loadQueue(refresh: true);
    });
  }

  @override
  void dispose() {
    _scroll.removeListener(_onScroll);
    _scroll.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (_scroll.position.pixels >= _scroll.position.maxScrollExtent - 200) {
      ref.read(moderationNotifierProvider.notifier).loadMore();
    }
  }

  String _statusLabel(AppLocalizations l10n, String? status) {
    switch (status) {
      case 'pending_review':
        return l10n.statusPendingReview;
      case 'rejected':
        return l10n.statusRejected;
      case 'approved':
      case 'published':
        return l10n.statusApproved;
      default:
        return status ?? '';
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final state = ref.watch(moderationNotifierProvider);
    final notifier = ref.read(moderationNotifierProvider.notifier);
    final permissions =
        ref.watch(authNotifierProvider).user?.permissions ?? const <String>[];
    return DashboardShell(
      title: l10n.moderationQueue,
      currentPath: '/management/moderation',
      destinations: DashboardMenus.centralManagement(l10n, permissions),
      actions: [
        IconButton(
          tooltip: l10n.refresh,
          icon: const Icon(Icons.refresh),
          onPressed: () => notifier.loadQueue(refresh: true),
        ),
      ],
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            child: Wrap(
              spacing: 8,
              children: [
                ChoiceChip(
                  label: Text(l10n.pendingReview),
                  selected: state.status == 'pending_review',
                  onSelected: (_) => notifier.setStatus('pending_review'),
                ),
                ChoiceChip(
                  label: Text(l10n.rejected),
                  selected: state.status == 'rejected',
                  onSelected: (_) => notifier.setStatus('rejected'),
                ),
              ],
            ),
          ),
          if (state.items.isNotEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12),
              child: Wrap(
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 8,
                runSpacing: 4,
                children: [
                  Text('${state.selected.length} ${l10n.selected}'),
                  TextButton(
                    onPressed: notifier.selectAllVisible,
                    child: Text(l10n.selectAll),
                  ),
                  TextButton(
                    onPressed: notifier.clearSelection,
                    child: Text(l10n.clearSelection),
                  ),
                ],
              ),
            ),
          Expanded(child: _buildBody(context, l10n, state, notifier)),
          if (state.selected.isNotEmpty)
            Padding(
              padding: const EdgeInsets.all(12),
              child: Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: state.bulkInProgress
                          ? null
                          : () => _bulkReject(l10n),
                      icon: const Icon(Icons.close),
                      label: Text(l10n.bulkReject),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: ElevatedButton.icon(
                      onPressed: state.bulkInProgress
                          ? null
                          : () => _bulkApprove(l10n),
                      icon: state.bulkInProgress
                          ? const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.check),
                      label: Text(l10n.bulkApprove),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  Future<void> _bulkApprove(AppLocalizations l10n) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.bulkApproveConfirm),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: Text(l10n.cancel),
          ),
          ElevatedButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: Text(l10n.confirm),
          ),
        ],
      ),
    );
    if (ok != true) return;
    await ref.read(moderationNotifierProvider.notifier).bulkApprove();
    if (mounted) _showResults(l10n);
  }

  Future<void> _bulkReject(AppLocalizations l10n) async {
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) {
        final c = TextEditingController();
        return AlertDialog(
          title: Text(l10n.bulkRejectConfirm),
          content: TextField(
            controller: c,
            maxLines: 3,
            decoration: InputDecoration(
              labelText: l10n.rejectionReason,
              hintText: l10n.rejectionReasonHint,
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: Text(l10n.cancel),
            ),
            ElevatedButton(
              onPressed: () {
                final t = c.text.trim();
                if (t.isEmpty) {
                  ScaffoldMessenger.of(ctx).showSnackBar(
                    SnackBar(content: Text(l10n.rejectionReasonRequired)),
                  );
                  return;
                }
                Navigator.of(ctx).pop(t);
              },
              child: Text(l10n.reject),
            ),
          ],
        );
      },
    );
    if (reason == null || reason.trim().isEmpty) return;
    await ref.read(moderationNotifierProvider.notifier).bulkReject(reason);
    if (mounted) _showResults(l10n);
  }

  void _showResults(AppLocalizations l10n) {
    final state = ref.read(moderationNotifierProvider);
    final result = state.bulkResult;
    if (result == null) {
      if (state.bulkError != null) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(state.bulkError!)));
      }
      return;
    }
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.bulkResults),
        content: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('${l10n.bulkApprovedCount}: ${result.approved}'),
              Text('${l10n.bulkRejectedCount}: ${result.rejected}'),
              Text('${l10n.bulkFailedCount}: ${result.failed}'),
              const SizedBox(height: 8),
              ...result.items.map(
                (i) => ListTile(
                  dense: true,
                  contentPadding: EdgeInsets.zero,
                  leading: Icon(
                    i.ok ? Icons.check_circle : Icons.error_outline,
                    color: i.ok
                        ? Colors.green
                        : Theme.of(ctx).colorScheme.error,
                  ),
                  title: Text(i.listingId),
                  subtitle: i.ok
                      ? null
                      : Text(
                          [i.code, i.message].whereType<String>().join(' — '),
                        ),
                ),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: Text(l10n.close),
          ),
        ],
      ),
    );
  }

  Widget _buildBody(
    BuildContext context,
    AppLocalizations l10n,
    ModerationState state,
    ModerationNotifier notifier,
  ) {
    if (state.isLoading && state.items.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }
    if (state.error != null && state.items.isEmpty) {
      return _CenteredMessage(
        message: l10n.queueError,
        actionLabel: l10n.retry,
        onAction: () => notifier.loadQueue(refresh: true),
      );
    }
    if (state.items.isEmpty) {
      return _CenteredMessage(message: l10n.queueEmpty);
    }
    return RefreshIndicator(
      onRefresh: () => notifier.loadQueue(refresh: true),
      child: ListView.builder(
        controller: _scroll,
        itemCount: state.items.length + (state.hasMore ? 1 : 0),
        itemBuilder: (context, index) {
          if (index >= state.items.length) {
            return const Padding(
              padding: EdgeInsets.all(16),
              child: Center(child: CircularProgressIndicator()),
            );
          }
          final item = state.items[index];
          return _QueueCard(
            item: item,
            statusLabel: _statusLabel(l10n, item.status),
            selected: state.selected.contains(item.listingId),
            onToggle: () => notifier.toggleSelect(item.listingId),
            onTap: () => context.push(
              '/management/moderation/listings/${item.listingId}',
            ),
          );
        },
      ),
    );
  }
}

class _QueueCard extends StatelessWidget {
  const _QueueCard({
    required this.item,
    required this.statusLabel,
    required this.selected,
    required this.onToggle,
    required this.onTap,
  });
  final ModerationQueueItem item;
  final String statusLabel;
  final bool selected;
  final VoidCallback onToggle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final location = [item.city, item.county].whereType<String>().join(', ');
    final price = item.advertisedAmount ?? item.rentAmount;
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      child: ListTile(
        onTap: onTap,
        leading: Checkbox(value: selected, onChanged: (_) => onToggle()),
        title: Text(
          item.title?.isNotEmpty == true
              ? item.title!
              : (item.propertyTitle ?? l10n.listing),
        ),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (location.isNotEmpty) Text(location),
            Text(
              [
                item.marketCategory ?? '',
                item.listingIntent ?? '',
                if (item.listingScope != null &&
                    item.listingScope != 'property')
                  item.listingScope!,
              ].where((e) => e.isNotEmpty).join(' · '),
            ),
            if (price != null)
              Text(
                '${item.advertisedCurrency ?? 'KES'} ${price.toStringAsFixed(0)}',
              ),
          ],
        ),
        trailing: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Chip(label: Text(statusLabel)),
            if (item.updatedAt != null)
              Text(
                '${item.updatedAt!.day}/${item.updatedAt!.month}/${item.updatedAt!.year}',
                style: Theme.of(context).textTheme.bodySmall,
              ),
          ],
        ),
      ),
    );
  }
}

class _CenteredMessage extends StatelessWidget {
  const _CenteredMessage({
    required this.message,
    this.actionLabel,
    this.onAction,
  });
  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(message),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: 8),
            ElevatedButton(onPressed: onAction, child: Text(actionLabel!)),
          ],
        ],
      ),
    );
  }
}
