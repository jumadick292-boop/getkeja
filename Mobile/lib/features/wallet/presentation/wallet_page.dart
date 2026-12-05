import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/features/wallet/data/wallet_remote_datasource.dart';

final walletDataSourceProvider = Provider<WalletRemoteDataSource>((ref) {
  final apiClient = ref.watch(apiClientProvider);
  return WalletRemoteDataSource(apiClient.dio);
});

final walletSummaryProvider = FutureProvider<Map<String, dynamic>>((ref) async {
  return ref.watch(walletDataSourceProvider).summary();
});

final walletTransactionsProvider = FutureProvider<List<dynamic>>((ref) async {
  return ref.watch(walletDataSourceProvider).transactions();
});

final walletEligibleInvoicesProvider = FutureProvider<List<dynamic>>((
  ref,
) async {
  return ref.watch(walletDataSourceProvider).eligibleInvoices();
});

String kesMinor(dynamic value) {
  final text = '$value';
  if (text.contains('.')) {
    final decimal = num.tryParse(text) ?? 0;
    return decimal.toStringAsFixed(2);
  }
  final minor = num.tryParse(text) ?? 0;
  return (minor / 100).toStringAsFixed(2);
}

String kesDecimal(dynamic value) {
  final amount = num.tryParse('$value') ?? 0;
  return amount.toStringAsFixed(2);
}

class WalletPage extends ConsumerWidget {
  const WalletPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final summary = ref.watch(walletSummaryProvider);
    final transactions = ref.watch(walletTransactionsProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('My Wallet'),
        actions: [
          IconButton(
            tooltip: 'Transaction history',
            icon: const Icon(Icons.receipt_long_outlined),
            onPressed: () => context.push('/wallet/transactions'),
          ),
          IconButton(
            tooltip: 'Refresh wallet',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () {
              ref.invalidate(walletSummaryProvider);
              ref.invalidate(walletTransactionsProvider);
              ref.invalidate(walletEligibleInvoicesProvider);
            },
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(walletSummaryProvider);
          ref.invalidate(walletTransactionsProvider);
          await ref.read(walletSummaryProvider.future);
          await ref.read(walletTransactionsProvider.future);
        },
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: AppSpacing.compactScreenPadding,
          children: [
            summary.when(
              loading: () => const _WalletBalanceSkeleton(),
              error: (error, _) => AppNotice(
                message: 'Could not load your wallet.',
                type: NoticeType.error,
                actionLabel: 'Retry',
                onAction: () => ref.invalidate(walletSummaryProvider),
              ),
              data: (value) => _WalletBalanceCard(
                available: '${value['availableMinor']}',
                pending: '${value['pendingMinor']}',
              ),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: PrimaryButton(
                    onPressed: () => context.push('/wallet/add-money'),
                    label: 'Add Money',
                    icon: const Icon(Icons.add_rounded, size: 20),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: SecondaryButton(
                    onPressed: () => context.push('/wallet/invoices'),
                    label: 'Pay Invoice',
                    icon: const Icon(Icons.receipt_outlined, size: 20),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 24),
            AppSectionHeader(
              title: 'Recent transactions',
              subtitle: 'Latest wallet activity',
              action: 'View all',
              onAction: () => context.push('/wallet/transactions'),
            ),
            const SizedBox(height: 12),
            transactions.when(
              loading: () => const LinearProgressIndicator(),
              error: (error, _) => AppNotice(
                message: 'Could not load transactions.',
                type: NoticeType.error,
                actionLabel: 'Retry',
                onAction: () => ref.invalidate(walletTransactionsProvider),
              ),
              data: (items) {
                if (items.isEmpty) {
                  return AppCard(
                    child: Column(
                      children: [
                        const Icon(
                          Icons.receipt_long_outlined,
                          size: 44,
                          color: AppColors.mutedText,
                        ),
                        const SizedBox(height: 12),
                        Text(
                          'No transactions yet',
                          style: AppTypography.titleMedium.copyWith(
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          'Funding and wallet invoice payments will appear here.',
                          textAlign: TextAlign.center,
                          style: AppTypography.bodySmall.copyWith(
                            color: AppColors.mutedText,
                          ),
                        ),
                        const SizedBox(height: 16),
                        SecondaryButton(
                          onPressed: () => context.push('/wallet/add-money'),
                          label: 'Add Money',
                          icon: const Icon(Icons.add_rounded, size: 18),
                        ),
                      ],
                    ),
                  );
                }
                return AppCard(
                  padding: EdgeInsets.zero,
                  child: Column(
                    children: [
                      for (
                        var index = 0;
                        index < items.take(5).length;
                        index++
                      ) ...[
                        if (index > 0) const Divider(height: 1),
                        _TransactionTile(
                          transaction: items[index] as Map<String, dynamic>,
                        ),
                      ],
                    ],
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _WalletBalanceSkeleton extends StatelessWidget {
  const _WalletBalanceSkeleton();

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 188,
      decoration: BoxDecoration(
        color: AppColors.navy,
        borderRadius: AppBorderRadius.largeRadius,
      ),
      padding: AppSpacing.cardPadding,
      alignment: Alignment.center,
      child: const LinearProgressIndicator(
        color: Colors.white,
        backgroundColor: AppColors.mutedText,
      ),
    );
  }
}

class _WalletBalanceCard extends StatelessWidget {
  const _WalletBalanceCard({required this.available, required this.pending});

  final String available;
  final String pending;

  @override
  Widget build(BuildContext context) {
    return Container(
      constraints: const BoxConstraints(minHeight: 188),
      decoration: BoxDecoration(
        color: AppColors.navy,
        borderRadius: AppBorderRadius.largeRadius,
      ),
      padding: AppSpacing.cardPadding,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(
                Icons.account_balance_wallet_rounded,
                color: Colors.white,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Available balance',
                  style: AppTypography.labelMedium.copyWith(
                    color: Colors.white.withValues(alpha: 0.78),
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 5,
                ),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.12),
                  borderRadius: AppBorderRadius.roundRadius,
                ),
                child: const Text(
                  'KES',
                  style: TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          SizedBox(
            width: double.infinity,
            child: FittedBox(
              alignment: Alignment.centerLeft,
              fit: BoxFit.scaleDown,
              child: Text(
                'KES ${kesMinor(available)}',
                style: AppTypography.headlineMedium.copyWith(
                  color: Colors.white,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ),
          const SizedBox(height: 18),
          LayoutBuilder(
            builder: (context, constraints) {
              final compact =
                  constraints.maxWidth < 320 ||
                  MediaQuery.textScalerOf(context).scale(14) > 20;
              final pendingAmount = Text(
                'KES ${kesMinor(pending)}',
                style: AppTypography.titleSmall.copyWith(
                  color: Colors.white,
                  fontWeight: FontWeight.w700,
                ),
              );

              return Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 10,
                ),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.08),
                  borderRadius: AppBorderRadius.mediumRadius,
                ),
                child: compact
                    ? Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Icon(
                                Icons.schedule_outlined,
                                color: AppColors.pending,
                                size: 18,
                              ),
                              const SizedBox(width: 8),
                              Text(
                                'Pending',
                                style: AppTypography.bodySmall.copyWith(
                                  color: Colors.white,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 4),
                          SizedBox(
                            width: double.infinity,
                            child: FittedBox(
                              alignment: Alignment.centerLeft,
                              fit: BoxFit.scaleDown,
                              child: pendingAmount,
                            ),
                          ),
                        ],
                      )
                    : Row(
                        children: [
                          const Icon(
                            Icons.schedule_outlined,
                            color: AppColors.pending,
                            size: 18,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              'Pending',
                              style: AppTypography.bodySmall.copyWith(
                                color: Colors.white,
                              ),
                            ),
                          ),
                          Flexible(
                            child: FittedBox(
                              alignment: Alignment.centerRight,
                              fit: BoxFit.scaleDown,
                              child: pendingAmount,
                            ),
                          ),
                        ],
                      ),
              );
            },
          ),
          const SizedBox(height: 8),
          Text(
            'Pending funds are not available to spend.',
            style: AppTypography.bodySmall.copyWith(
              color: Colors.white.withValues(alpha: 0.68),
            ),
          ),
        ],
      ),
    );
  }
}

class _TransactionTile extends StatelessWidget {
  const _TransactionTile({required this.transaction});

  final Map<String, dynamic> transaction;

  @override
  Widget build(BuildContext context) {
    final direction = '${transaction['direction']}';
    final incoming = direction == 'credit';
    final amount = transaction['amount'];
    final status = '${transaction['status'] ?? 'completed'}';

    return Material(
      color: Colors.transparent,
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        leading: Container(
          width: 44,
          height: 44,
          decoration: BoxDecoration(
            color: incoming
                ? AppColors.brandTint
                : Theme.of(context).colorScheme.errorContainer,
            borderRadius: AppBorderRadius.mediumRadius,
          ),
          child: Icon(
            incoming ? Icons.south_west_rounded : Icons.north_east_rounded,
            color: incoming ? AppColors.brand : AppColors.error,
          ),
        ),
        title: Text(
          '${transaction['transactionType'] ?? transaction['sourceType'] ?? 'Wallet transaction'}',
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: AppTypography.bodyMedium.copyWith(fontWeight: FontWeight.w700),
        ),
        subtitle: Padding(
          padding: const EdgeInsets.only(top: 4),
          child: Text(
            '${transaction['createdAt'] ?? ''} · ${status[0].toUpperCase()}${status.substring(1)}',
            style: AppTypography.bodySmall,
          ),
        ),
        trailing: SizedBox(
          width: 118,
          child: Align(
            alignment: Alignment.centerRight,
            child: FittedBox(
              alignment: Alignment.centerRight,
              fit: BoxFit.scaleDown,
              child: Text(
                '${incoming ? '+' : '-'}KES ${kesMinor(amount)}',
                style: AppTypography.bodyMedium.copyWith(
                  color: incoming ? AppColors.brand : AppColors.error,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ),
        ),
        onTap: () =>
            context.push('/wallet/transactions/detail', extra: transaction),
      ),
    );
  }
}
