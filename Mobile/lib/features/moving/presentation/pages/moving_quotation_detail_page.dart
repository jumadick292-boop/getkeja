// Customer moving quotation detail (Task 14.19-R2).
// Shows company info, moving details, financial breakdown, terms, revision
// history link, and acceptance (only for current valid quotations).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/widgets/design_widgets.dart';
import '../state/moving_wizard_state.dart';

class MovingQuotationDetailPage extends ConsumerWidget {
  const MovingQuotationDetailPage({super.key, required this.quotationId, this.requestId});
  final String quotationId;
  final String? requestId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(customerMovingQuotationsProvider);
    return AppPageFrame(
      title: 'Quotation',
      children: [
        async.when(
          loading: () => const AppLoadingIndicator(),
          error: (e, _) => AppNotice(type: NoticeType.error, message: '$e'),
          data: (quotes) {
            final q = quotes.where((x) => x['id'] == quotationId).firstOrNull;
            if (q == null) {
              return const AppNotice(type: NoticeType.error, message: 'Quotation not found');
            }
            return _build(context, q);
          },
        ),
      ],
    );
  }

  Widget _build(BuildContext context, Map<String, dynamic> q) {
    final company = (q['companyName'] as String?) ?? 'Company';
    final total = q['totalAmount'] as String?;
    final subtotal = q['subtotalAmount'] as String?;
    final currency = (q['currency'] as String?) ?? 'KES';
    final status = (q['status'] as String?) ?? 'submitted';
    final validUntil = q['validUntil'] as String?;
    final version = q['versionNumber'] as int?;
    final terms = q['terms'] as String?;
    final reqId = (q['serviceRequestId'] as String?) ?? requestId;
    final canAccept = status == 'submitted' || status == 'revised';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppSectionHeader(title: company, subtitle: status.toUpperCase()),
        if (q['isVerified'] == true)
          const AppNotice(type: NoticeType.success, message: 'Verified company'),
        const AppSpacer(12),
        AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Financial breakdown', style: TextStyle(fontWeight: FontWeight.w700)),
              if (subtotal != null) _row('Subtotal', '$currency $subtotal'),
              if (total != null) _row('Total', '$currency $total', bold: true),
              if (validUntil != null) _row('Valid until', validUntil),
              if (version != null) _row('Version', 'v$version'),
            ],
          ),
        ),
        if (terms != null) ...[
          const AppSpacer(12),
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Terms', style: TextStyle(fontWeight: FontWeight.w700)),
                Text(terms),
              ],
            ),
          ),
        ],
        const AppSpacer(12),
        if (reqId != null)
          SecondaryButton(
            label: 'Compare quotations',
            onPressed: () => context.push('/moving/requests/$reqId/compare'),
            isFullWidth: false,
          ),
        const AppSpacer(12),
        SecondaryButton(
          label: 'Revision history',
          onPressed: () => context.push('/moving/quotations/$quotationId/history'),
          isFullWidth: false,
        ),
        const AppSpacer(12),
        if (canAccept && reqId != null)
          PrimaryButton(
            label: 'Accept quotation',
            onPressed: () => _accept(context, reqId, q),
          )
        else
          AppNotice(
            type: NoticeType.warning,
            message: _blockedReason(status),
          ),
      ],
    );
  }

  String _blockedReason(String status) {
    switch (status) {
      case 'expired':
        return 'This quotation has expired and cannot be accepted.';
      case 'superseded':
        return 'This quotation was superseded by a newer version.';
      case 'declined':
        return 'This quotation was declined.';
      case 'accepted':
        return 'This quotation is already accepted.';
      default:
        return 'This quotation is not currently acceptable.';
    }
  }

  Future<void> _accept(BuildContext context, String reqId, Map<String, dynamic> q) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Accept quotation?'),
        content: const Text('This books the moving job and creates an invoice.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Accept')),
        ],
      ),
    );
    if (confirmed != true) return;
    // Navigation to job happens via the accept-and-book flow on the request
    // detail page; here we route to the request so the customer confirms there.
    if (context.mounted) context.push('/marketplace/requests/$reqId');
  }

  Widget _row(String label, String value, {bool bold = false}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label),
          Text(value, style: TextStyle(fontWeight: bold ? FontWeight.w700 : null)),
        ],
      ),
    );
  }
}