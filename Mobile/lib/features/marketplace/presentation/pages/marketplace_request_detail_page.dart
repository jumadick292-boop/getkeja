// Marketplace request detail (Task 13.5) — customer views quotations + accepts.
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/state/marketplace_state.dart';
import 'package:get_keja_mobile/features/messaging/presentation/conversation_launcher.dart';
import 'package:url_launcher/url_launcher.dart';

class MarketplaceRequestDetailPage extends ConsumerStatefulWidget {
  const MarketplaceRequestDetailPage({super.key, required this.requestId});

  final String requestId;

  @override
  ConsumerState<MarketplaceRequestDetailPage> createState() =>
      _MarketplaceRequestDetailPageState();
}

class _MarketplaceRequestDetailPageState
    extends ConsumerState<MarketplaceRequestDetailPage> {
  Timer? _handoffRefreshTimer;

  String? _customerOperationsJobPath(String workflow, String jobId) {
    final path = switch (workflow) {
      'cleaning' => '/cleaning-operations/jobs',
      'finishing' => '/finishing-operations/jobs',
      'garbage' => '/garbage/jobs',
      'home_maintenance' => '/home-maintenance/jobs',
      'installation' => '/installation-operations/jobs',
      'laundry' => '/laundry/orders',
      'moving' => '/moving/jobs',
      _ => null,
    };
    return path == null ? null : '$path/$jobId';
  }

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(
      () => ref
          .read(marketplaceRequestDetailProvider(widget.requestId).notifier)
          .load(widget.requestId),
    );
    _startHandoffRefresh();
  }

  void _startHandoffRefresh() {
    _handoffRefreshTimer?.cancel();
    _handoffRefreshTimer = Timer.periodic(const Duration(seconds: 15), (_) {
      final current = ref
          .read(marketplaceRequestDetailProvider(widget.requestId))
          .asData
          ?.value;
      if (current == null) return;
      if (current['operationsJob'] is Map ||
          current['status'] == 'cancelled' ||
          current['status'] == 'completed') {
        _handoffRefreshTimer?.cancel();
        return;
      }
      if (current['status'] == 'accepted') {
        ref
            .read(marketplaceRequestDetailProvider(widget.requestId).notifier)
            .load(widget.requestId);
      }
    });
  }

  @override
  void dispose() {
    _handoffRefreshTimer?.cancel();
    super.dispose();
  }

  Future<void> _accept(String quotationId, int version) async {
    try {
      await ref
          .read(marketplaceRequestDetailProvider(widget.requestId).notifier)
          .acceptQuotation(
            widget.requestId,
            quotationId,
            expectedVersion: version,
          );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Could not accept the quotation. Try again.'),
        ),
      );
    }
  }

  Future<void> _cancel() async {
    try {
      await ref
          .read(marketplaceRequestDetailProvider(widget.requestId).notifier)
          .cancel(widget.requestId);
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Could not cancel this request. Try again.'),
        ),
      );
    }
  }

  Future<void> _openAttachment(String attachmentId) async {
    try {
      final result = await ref
          .read(marketplaceRepositoryProvider)
          .getAttachmentDownloadUrl(attachmentId);
      final url = result['url'] as String?;
      if (url == null ||
          !await launchUrl(
            Uri.parse(url),
            mode: LaunchMode.externalApplication,
          )) {
        throw StateError('Attachment URL could not be opened');
      }
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Could not open this attachment. Try again.'),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final detail = ref.watch(
      marketplaceRequestDetailProvider(widget.requestId),
    );
    return Scaffold(
      appBar: AppBar(
        title: const Text('Request detail'),
        actions: [
          IconButton(
            tooltip: 'Contact provider',
            icon: const Icon(Icons.message_outlined),
            onPressed: () => startContextualConversation(
              context,
              ref,
              type: 'marketplace_request',
              marketplaceRequestId: widget.requestId,
              subject: 'Request detail',
            ),
          ),
        ],
      ),
      body: detail.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, _) => Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('Could not load this request.'),
              TextButton(
                onPressed: () => ref
                    .read(
                      marketplaceRequestDetailProvider(
                        widget.requestId,
                      ).notifier,
                    )
                    .load(widget.requestId),
                child: const Text('Try again'),
              ),
            ],
          ),
        ),
        data: (data) {
          final status = data['status'] as String? ?? 'open';
          final description = data['description'] as String? ?? '';
          final operationsJob = data['operationsJob'] is Map
              ? (data['operationsJob'] as Map).cast<String, dynamic>()
              : null;
          final operationsJobId = operationsJob?['id'] as String?;
          final operationsWorkflow = operationsJob?['workflow'] as String?;
          final operationsStatus = operationsJob?['status'] as String?;
          final customerConfirmationStatus =
              operationsJob?['customerConfirmationStatus'] as String?;
          final handoff = data['operationsHandoff'] is Map
              ? (data['operationsHandoff'] as Map).cast<String, dynamic>()
              : null;
          final handoffStatus = handoff?['status'] as String?;
          final attachments =
              (data['attachments'] as List? ?? const <dynamic>[])
                  .whereType<Map<String, dynamic>>()
                  .toList();
          final quotations = (data['quotations'] as List? ?? <dynamic>[])
              .whereType<Map<String, dynamic>>()
              .toList();
          final visibleQuotations = status == 'accepted'
              ? quotations.where((q) => q['status'] == 'accepted').toList()
              : quotations
                    .where(
                      (q) =>
                          q['status'] == 'submitted' ||
                          q['status'] == 'revised',
                    )
                    .toList();
          final canCancel =
              operationsJob == null && (status == 'open' || status == 'quoted');
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                'Status: ${status.toUpperCase()}',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              Text(description),
              const SizedBox(height: 20),
              Text(
                status == 'accepted'
                    ? 'Accepted quotation'
                    : 'Quotations (${visibleQuotations.length} live)',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              if (visibleQuotations.isEmpty)
                const Text('No quotations yet. Providers will respond soon.')
              else
                ...visibleQuotations.map((q) {
                  final id = q['id'] as String? ?? '';
                  final version = (q['versionNumber'] as num?)?.toInt() ?? 1;
                  final total = q['totalAmount'] as String? ?? '';
                  final provider = (q['providerName'] as String?) ?? 'Provider';
                  final currency = q['currency'] as String? ?? 'KES';
                  return Card(
                    child: ListTile(
                      title: Text('$provider — $currency $total'),
                      subtitle: Text('Version $version'),
                      trailing:
                          (status == 'open' || status == 'quoted') &&
                              (q['status'] == 'submitted' ||
                                  q['status'] == 'revised')
                          ? FilledButton(
                              onPressed: () => _accept(id, version),
                              child: const Text('Accept'),
                            )
                          : null,
                    ),
                  );
                }),
              const SizedBox(height: 24),
              if (canCancel)
                OutlinedButton.icon(
                  onPressed: _cancel,
                  icon: const Icon(Icons.cancel),
                  label: const Text('Cancel request'),
                ),
              if (status == 'accepted' && operationsJob == null) ...[
                const SizedBox(height: 12),
                Text(
                  handoffStatus == 'permanent_failure'
                      ? 'The accepted request needs support review before the provider workflow can continue.'
                      : handoffStatus == 'failed'
                      ? 'We are reconnecting your accepted request to the provider’s service workflow.'
                      : 'Your provider is preparing the service workflow.',
                ),
              ],
              if (operationsJobId != null && operationsWorkflow != null) ...[
                const SizedBox(height: 12),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.work_outline),
                  title: Text(
                    'Service status: ${operationsStatus ?? 'confirmed'}',
                  ),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () {
                    final path = _customerOperationsJobPath(
                      operationsWorkflow,
                      operationsJobId,
                    );
                    if (path != null) context.push(path);
                  },
                ),
              ],
              if (attachments.isNotEmpty) ...[
                const SizedBox(height: 20),
                Text(
                  'Attachments',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                for (final attachment in attachments)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.attach_file),
                    title: Text(
                      attachment['fileName'] as String? ?? 'Request attachment',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    trailing: const Icon(Icons.download_outlined),
                    onTap: () => _openAttachment(attachment['id'] as String),
                  ),
              ],
              if (operationsStatus == 'completed' &&
                  customerConfirmationStatus == 'confirmed' &&
                  operationsJobId != null &&
                  operationsWorkflow != null) ...[
                const SizedBox(height: 12),
                FilledButton.icon(
                  onPressed: () => context.push(
                    Uri(
                      path: '/reviews/mine',
                      queryParameters: {
                        'domain': operationsWorkflow,
                        'resourceId': operationsJobId,
                      },
                    ).toString(),
                  ),
                  icon: const Icon(Icons.star_outline),
                  label: const Text('Review provider'),
                ),
              ],
            ],
          );
        },
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: () => context.go('/marketplace/requests'),
        child: const Icon(Icons.arrow_back),
      ),
    );
  }
}
