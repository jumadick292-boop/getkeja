// Task 16.11 — moderator review detail with persisted data, history and actions.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../l10n/generated/app_localizations.dart';
import '../../data/models/moderation_models.dart';
import '../state/moderation_state.dart';

class ModeratorDetailPage extends ConsumerStatefulWidget {
  const ModeratorDetailPage({super.key, required this.listingId});

  final String listingId;

  @override
  ConsumerState<ModeratorDetailPage> createState() => _ModeratorDetailPageState();
}

class _ModeratorDetailPageState extends ConsumerState<ModeratorDetailPage> {
  final _reasonController = TextEditingController();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref.read(moderationNotifierProvider.notifier).openDetail(widget.listingId);
    });
  }

  @override
  void dispose() {
    _reasonController.dispose();
    super.dispose();
  }

  Future<void> _approve(AppLocalizations l10n) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.approveConfirmTitle),
        content: Text(l10n.approveConfirmBody),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: Text(l10n.cancel)),
          ElevatedButton(onPressed: () => Navigator.of(ctx).pop(true), child: Text(l10n.confirm)),
        ],
      ),
    );
    if (confirmed != true) return;
    final ok = await ref.read(moderationNotifierProvider.notifier).approve(widget.listingId);
    if (!mounted) return;
    if (ok) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l10n.approved)));
      context.pop();
    } else {
      _showActionError();
    }
  }

  Future<void> _reject(AppLocalizations l10n) async {
    _reasonController.clear();
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.rejectConfirmTitle),
        content: TextField(
          controller: _reasonController,
          autofocus: true,
          maxLines: 3,
          decoration: InputDecoration(
            labelText: l10n.rejectionReason,
            hintText: l10n.rejectionReasonHint,
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(), child: Text(l10n.cancel)),
          ElevatedButton(
            onPressed: () {
              final text = _reasonController.text.trim();
              if (text.isEmpty) {
                ScaffoldMessenger.of(ctx).showSnackBar(
                  SnackBar(content: Text(l10n.rejectionReasonRequired)),
                );
                return;
              }
              Navigator.of(ctx).pop(text);
            },
            child: Text(l10n.reject),
          ),
        ],
      ),
    );
    if (reason == null || reason.trim().isEmpty) return;
    final ok = await ref
        .read(moderationNotifierProvider.notifier)
        .reject(widget.listingId, reason);
    if (!mounted) return;
    if (ok) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l10n.rejected)));
      context.pop();
    } else {
      _showActionError();
    }
  }

  void _showActionError() {
    final error = ref.read(moderationNotifierProvider).actionError;
    if (error == null) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error)));
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final state = ref.watch(moderationNotifierProvider);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.moderationDetail)),
      body: _body(context, l10n, state),
      bottomNavigationBar: state.detail == null
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: state.actionInProgress ? null : () => _reject(l10n),
                        icon: const Icon(Icons.close),
                        label: Text(l10n.reject),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: ElevatedButton.icon(
                        onPressed: state.actionInProgress ? null : () => _approve(l10n),
                        icon: state.actionInProgress
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : const Icon(Icons.check),
                        label: Text(l10n.approve),
                      ),
                    ),
                  ],
                ),
              ),
            ),
    );
  }

  Widget _body(BuildContext context, AppLocalizations l10n, ModerationState state) {
    if (state.isDetailLoading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (state.detailError != null) {
      return Center(child: Text(state.detailError!));
    }
    final detail = state.detail;
    if (detail == null) return const SizedBox.shrink();
    final listing = detail.listing;
    final property = detail.property ?? const <String, dynamic>{};
    final coords = (property['latitude'] != null && property['longitude'] != null)
        ? '${property['latitude']}, ${property['longitude']}'
        : null;
    final price = detail.pricing.isNotEmpty ? detail.pricing.first : null;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          (listing['title'] as String?)?.isNotEmpty == true
              ? listing['title'] as String
              : (property['title'] as String? ?? l10n.listing),
          style: Theme.of(context).textTheme.titleLarge,
        ),
        const SizedBox(height: 4),
        Text(_statusLabel(l10n, listing['status'] as String?)),
        const Divider(height: 24),
        _section(l10n.propertyDetails, context, [
          _row(l10n.category, property['marketCategory']),
          _row(l10n.listingIntentLabel, property['listingIntent']),
          _row(l10n.intendedFor, property['intendedAudience']),
          _row(l10n.inventoryScope, listing['unitId'] != null ? 'unit' : 'property'),
        ]),
        if (property['landDetails'] != null) ...[
          _section(l10n.landDetails, context, [
            _row(l10n.landArea,
                '${property['landDetails']['area']} ${property['landDetails']['areaUnit'] ?? ''}'),
            _row(l10n.landTenure, property['landDetails']['tenure']),
            _row(l10n.landUse, property['landDetails']['landUse']),
          ]),
        ],
        _section(l10n.location, context, [
          _row(l10n.cityLabel, property['city']),
          _row(l10n.countyLabel, property['county']),
          if (coords != null) _row(l10n.coordinates, coords),
        ]),
        _section(l10n.advertisedPrice, context, [
          if (price != null)
            _row(
              l10n.advertisedPrice,
              '${price['currency'] ?? 'KES'} ${price['amount']}',
            )
          else
            _row(l10n.advertisedPrice, listing['rentAmount']),
        ]),
        if ((listing['description'] as String?)?.isNotEmpty == true) ...[
          _section(l10n.descriptionLabel, context, [
            Text(listing['description'] as String),
          ]),
        ],
        _section(l10n.publicationStatus, context, [
          Row(
            children: [
              Icon(
                detail.publicationOk == true ? Icons.check_circle : Icons.error_outline,
                color: detail.publicationOk == true ? Colors.green : Theme.of(context).colorScheme.error,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  detail.publicationOk == true
                      ? l10n.publicationReady
                      : l10n.publicationBlocked,
                ),
              ),
            ],
          ),
          if (detail.publicationDetails.isNotEmpty)
            ...detail.publicationDetails.map((e) => Text('• ${e.code}')),
        ]),
        _section(l10n.moderationHistory, context, [
          if (detail.history.isEmpty)
            Text(l10n.noHistory)
          else
            ...detail.history.map((h) => _historyTile(context, l10n, h)),
        ]),
      ],
    );
  }

  Widget _section(String title, BuildContext context, List<Widget> children) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          ...children,
        ],
      ),
    );
  }

  Widget _row(String label, Object? value) {
    if (value == null || (value is String && value.isEmpty)) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 2),
      child: Text('$label: $value'),
    );
  }

  Widget _historyTile(BuildContext context, AppLocalizations l10n, ModerationReview h) {
    final when = h.createdAt;
    return ListTile(
      dense: true,
      contentPadding: EdgeInsets.zero,
      leading: Icon(
        h.decision == 'approved' ? Icons.check_circle : Icons.cancel,
        color: h.decision == 'approved' ? Colors.green : Theme.of(context).colorScheme.error,
      ),
      title: Text(h.decision == 'approved' ? l10n.approved : l10n.rejected),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (h.reason != null && h.reason!.isNotEmpty) Text(h.reason!),
          if (when != null) Text('${when.day}/${when.month}/${when.year}'),
        ],
      ),
    );
  }

  String _statusLabel(AppLocalizations l10n, String? status) {
    switch (status) {
      case 'pending_review':
        return l10n.statusPendingReview;
      case 'rejected':
        return l10n.statusRejected;
      case 'published':
      case 'approved':
        return l10n.statusApproved;
      default:
        return status ?? '';
    }
  }
}