// Quotation comparison (Task 14.19-R2).
// Side-by-side (horizontally scrollable) comparison of current live quotations
// for one request. Never ranks by cheapest; shows all configured fields.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/widgets/design_widgets.dart';
import '../state/moving_wizard_state.dart';

class MovingQuotationComparisonPage extends ConsumerWidget {
  const MovingQuotationComparisonPage({super.key, required this.requestId});
  final String requestId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(requestQuotationComparisonProvider(requestId));
    return AppPageFrame(
      title: 'Compare quotations',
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
    final quotes = (data['quotations'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .toList();
    if (quotes.isEmpty) {
      return const AppNotice(type: NoticeType.info, message: 'No live quotations to compare yet.');
    }
    final rows = <String, List<String>>{
      'Company': quotes.map((q) => '${q['companyName'] ?? '—'}').toList(),
      'Verified': quotes.map((q) => q['isVerified'] == true ? 'Yes' : 'No').toList(),
      'Rating': quotes.map((q) => q['ratingAvg'] != null ? '${q['ratingAvg']}' : '—').toList(),
      'Total': quotes.map((q) => '${q['currency'] ?? 'KES'} ${q['totalAmount'] ?? '—'}').toList(),
      'Subtotal': quotes.map((q) => '${q['subtotalAmount'] ?? '—'}').toList(),
      'Version': quotes.map((q) => 'v${q['versionNumber'] ?? '?'}').toList(),
      'Valid until': quotes.map((q) => '${q['validUntil'] ?? '—'}').toList(),
      'Items': quotes.map((q) => '${(q['items'] as List<dynamic>? ?? []).length}').toList(),
      'Terms': quotes.map((q) => '${q['terms'] ?? '—'}').toList(),
    };
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: DataTable(
        columns: [
          const DataColumn(label: Text('Field')),
          for (var i = 0; i < quotes.length; i++) DataColumn(label: Text('Quote ${i + 1}')),
        ],
        rows: [
          for (final entry in rows.entries)
            DataRow(cells: [
              DataCell(Text(entry.key)),
              for (final v in entry.value) DataCell(Text(v)),
            ]),
        ],
      ),
    );
  }
}