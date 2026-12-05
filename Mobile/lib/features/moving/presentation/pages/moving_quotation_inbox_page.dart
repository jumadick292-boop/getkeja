// Customer moving quotation inbox (Task 14.19-R2).
// Lists quotations across the customer's moving requests, grouped by status.
// Backend status is the source of truth.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/widgets/design_widgets.dart';
import '../state/moving_wizard_state.dart';

class MovingQuotationInboxPage extends ConsumerWidget {
  const MovingQuotationInboxPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(customerMovingQuotationsProvider);
    return AppPageFrame(
      title: 'Quotations',
      children: [
        async.when(
          loading: () => const AppLoadingIndicator(),
          error: (e, _) => AppNotice(type: NoticeType.error, message: '$e'),
          data: (quotes) => _buildList(context, quotes),
        ),
      ],
    );
  }

  Widget _buildList(BuildContext context, List<Map<String, dynamic>> quotes) {
    if (quotes.isEmpty) {
      return const AppNotice(
        type: NoticeType.info,
        message: 'No quotations yet. Submit a moving request to receive quotes from companies.',
      );
    }
    // Group by status bucket.
    final groups = <String, List<Map<String, dynamic>>>{};
    for (final q in quotes) {
      final status = (q['status'] as String?) ?? 'submitted';
      final bucket = _bucket(status);
      groups.putIfAbsent(bucket, () => []).add(q);
    }
    final order = ['New', 'Awaiting review', 'Revised', 'Accepted', 'Declined', 'Expired', 'Superseded'];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final bucket in order)
          if (groups[bucket] != null) ...[
            AppSectionHeader(title: bucket),
            ...groups[bucket]!.map((q) => _QuotationTile(q: q)),
            const AppSpacer(12),
          ],
      ],
    );
  }

  String _bucket(String status) {
    switch (status) {
      case 'submitted':
        return 'New';
      case 'revised':
        return 'Revised';
      case 'accepted':
        return 'Accepted';
      case 'declined':
        return 'Declined';
      case 'expired':
        return 'Expired';
      case 'superseded':
        return 'Superseded';
      case 'withdrawn':
        return 'Declined';
      default:
        return 'Awaiting review';
    }
  }
}

class _QuotationTile extends StatelessWidget {
  const _QuotationTile({required this.q});
  final Map<String, dynamic> q;

  @override
  Widget build(BuildContext context) {
    final company = (q['companyName'] as String?) ?? 'Company';
    final total = q['totalAmount'] as String?;
    final currency = (q['currency'] as String?) ?? 'KES';
    final version = q['versionNumber'] as int?;
    final validUntil = q['validUntil'] as String?;
    return AppCard(
      onTap: () => context.push('/moving/quotations/${q['id']}'),
      child: ListTile(
        leading: CircleAvatar(child: Text(company.isNotEmpty ? company[0] : '?')),
        title: Text(company),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (version != null) Text('v$version'),
            if (total != null) Text('$currency $total'),
            if (validUntil != null) Text('Valid until $validUntil', style: Theme.of(context).textTheme.labelSmall),
          ],
        ),
        trailing: const Icon(Icons.chevron_right),
      ),
    );
  }
}