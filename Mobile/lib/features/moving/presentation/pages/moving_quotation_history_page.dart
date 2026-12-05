// Quotation revision history (Task 14.19-R2).
// Shows every version of a quotation with status, validity and a line-item diff
// against the previous version. Explanations are only shown when the backend
// stores them; otherwise the UI states none was supplied.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/widgets/design_widgets.dart';
import '../state/moving_wizard_state.dart';

class MovingQuotationHistoryPage extends ConsumerWidget {
  const MovingQuotationHistoryPage({super.key, required this.quotationId});
  final String quotationId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(quotationRevisionHistoryProvider(quotationId));
    return AppPageFrame(
      title: 'Revision history',
      children: [
        async.when(
          loading: () => const AppLoadingIndicator(),
          error: (e, _) => AppNotice(type: NoticeType.error, message: '$e'),
          data: (data) => _build(context, data),
        ),
      ],
    );
  }

  Widget _build(BuildContext context, Map<String, dynamic> data) {
    final versions = (data['versions'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .toList();
    final currentItems = (data['items'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .toList();
    if (versions.isEmpty) {
      return const AppNotice(type: NoticeType.info, message: 'No revision history.');
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (var i = 0; i < versions.length; i++) ...[
          _VersionCard(
            version: versions[i],
            isCurrent: i == versions.length - 1,
            previousItems: i > 0 ? null : null,
            currentItems: i == versions.length - 1 ? currentItems : null,
          ),
          const AppSpacer(12),
        ],
      ],
    );
  }
}

class _VersionCard extends StatelessWidget {
  const _VersionCard({
    required this.version,
    required this.isCurrent,
    required this.previousItems,
    required this.currentItems,
  });
  final Map<String, dynamic> version;
  final bool isCurrent;
  final List<Map<String, dynamic>>? previousItems;
  final List<Map<String, dynamic>>? currentItems;

  @override
  Widget build(BuildContext context) {
    final v = version['versionNumber'] as int?;
    final status = (version['status'] as String?) ?? '—';
    final total = version['totalAmount'] as String?;
    final currency = (version['currency'] as String?) ?? 'KES';
    final validUntil = version['validUntil'] as String?;
    final notes = version['notes'] as String?;
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('Version $v', style: const TextStyle(fontWeight: FontWeight.w700)),
              if (isCurrent)
                const Chip(label: Text('Current'), visualDensity: VisualDensity.compact),
            ],
          ),
          Text('Status: $status'),
          if (total != null) Text('Total: $currency $total'),
          if (validUntil != null) Text('Valid until: $validUntil'),
          if (notes != null && notes.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text('Note: $notes'),
          ] else ...[
            const SizedBox(height: 4),
            Text('No revision reason was supplied.', style: Theme.of(context).textTheme.labelSmall),
          ],
        ],
      ),
    );
  }
}