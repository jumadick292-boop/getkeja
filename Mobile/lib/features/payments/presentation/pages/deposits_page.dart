// Deposits page.
// Shows tenant security deposits and transaction history.
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/payments/domain/entities/payment_models.dart';
import 'package:get_keja_mobile/features/payments/presentation/pages/mpesa_stk_push_page.dart';
import 'package:get_keja_mobile/features/payments/presentation/state/payment_provider.dart';
import 'package:get_keja_mobile/core/widgets/dashboard_card_family.dart';

class DepositsPage extends ConsumerWidget {
  const DepositsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final depositsAsync = ref.watch(depositsProvider);
    final l10n = AppLocalizations.of(context)!;

    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.deposits),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: () => ref.refresh(depositsProvider),
          ),
        ],
      ),
      body: depositsAsync.when(
        data: (result) {
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              if (result.deposits.isEmpty)
                Center(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(
                        Icons.account_balance_wallet,
                        size: 64,
                        color: Colors.grey,
                      ),
                      SizedBox(height: 16),
                      Text(
                        l10n.depositNoDeposits,
                        style: const TextStyle(
                          fontSize: 18,
                          color: Colors.grey,
                        ),
                      ),
                    ],
                  ),
                )
              else
                ...result.deposits.map(
                  (deposit) => _DepositCard(
                    deposit: deposit,
                    onPay: () async {
                      await Navigator.of(context).push<void>(
                        MaterialPageRoute(
                          builder: (_) => MpesaStkPushPage(
                            depositId: deposit.id,
                            amount: deposit.outstandingAmount,
                          ),
                        ),
                      );
                      ref.invalidate(depositsProvider);
                    },
                  ),
                ),
              if (result.transactions.isNotEmpty) ...[
                const SizedBox(height: 24),
                Text(
                  l10n.depositHistory,
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 16),
                ...result.transactions.map(
                  (tx) => FinancialRecordCard(
                    title: _transactionLabel(l10n, tx.transactionType),
                    status: tx.transactionType,
                    date: tx.transactionDate,
                    reference: tx.reference,
                    amount: '${tx.currency} ${tx.amount}',
                  ),
                ),
              ],
            ],
          );
        },
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.error, size: 64, color: Colors.red),
              const SizedBox(height: 16),
              Text(
                l10n.depositLoadError(error.toString()),
                style: const TextStyle(color: Colors.red),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _DepositCard extends StatelessWidget {
  const _DepositCard({required this.deposit, required this.onPay});

  final DepositModel deposit;
  final VoidCallback onPay;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  l10n.deposit,
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                Chip(
                  label: Text(_statusLabel(l10n, deposit.status)),
                  backgroundColor: deposit.status == 'received'
                      ? Colors.green.shade100
                      : Colors.orange.shade100,
                ),
              ],
            ),
            const SizedBox(height: 16),
            _InfoRow(
              label: l10n.depositExpectedAmount,
              value: '${deposit.currency} ${deposit.expectedAmount}',
            ),
            _InfoRow(
              label: l10n.depositReceivedAmount,
              value: '${deposit.currency} ${deposit.receivedAmount}',
            ),
            _InfoRow(
              label: l10n.depositHeldBalance,
              value:
                  '${deposit.currency} ${deposit.recordedBalance ?? deposit.receivedAmount}',
            ),
            _InfoRow(
              label: l10n.depositOutstandingAmount,
              value: '${deposit.currency} ${deposit.outstandingAmount}',
            ),
            if (deposit.paymentStatus == 'pending' ||
                deposit.paymentStatus == 'processing')
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(l10n.depositPaymentPending),
              ),
            if (deposit.depositSchemeReference != null)
              _InfoRow(
                label: l10n.depositSchemeReference,
                value: deposit.depositSchemeReference!,
              ),
            if (deposit.heldBy != null)
              _InfoRow(label: l10n.depositHeldBy, value: deposit.heldBy!),
            if (deposit.refundDueDate != null)
              _InfoRow(
                label: l10n.depositRefundDue,
                value: deposit.refundDueDate!,
              ),
            if (deposit.isFullyPaid)
              Padding(
                padding: EdgeInsets.only(top: 8),
                child: Text(
                  l10n.depositFullyPaid,
                  style: const TextStyle(
                    color: Colors.green,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: () => GoRouter.of(
                  context,
                ).push('/tenant/payments/deposits/${deposit.id}'),
                icon: const Icon(Icons.receipt_long_outlined),
                label: Text(l10n.depositViewDetails),
              ),
            ),

            if (deposit.outstandingAmount > 0) ...[
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  onPressed: onPay,
                  icon: const Icon(Icons.payment),
                  label: Text(l10n.depositPay),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

String _statusLabel(AppLocalizations l10n, String status) => switch (status) {
  'expected' => l10n.depositStatusExpected,
  'partially_received' => l10n.depositStatusPartial,
  'received' => l10n.depositStatusReceived,
  _ => status,
};

String _transactionLabel(AppLocalizations l10n, String type) => switch (type) {
  'received' => l10n.depositTransactionReceived,
  'refunded' => l10n.depositTransactionRefunded,
  'deducted' => l10n.depositTransactionDeducted,
  'released' => l10n.depositTransactionReleased,
  _ => type,
};

class _InfoRow extends StatelessWidget {
  const _InfoRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: const TextStyle(fontSize: 14, color: Colors.grey)),
          Text(
            value,
            style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
          ),
        ],
      ),
    );
  }
}
