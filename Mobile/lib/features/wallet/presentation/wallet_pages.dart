import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:dio/dio.dart';

import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/features/wallet/presentation/wallet_page.dart';

class WalletTransactionsPage extends ConsumerStatefulWidget {
  const WalletTransactionsPage({super.key});

  @override
  ConsumerState<WalletTransactionsPage> createState() =>
      _WalletTransactionsPageState();
}

class _WalletTransactionsPageState
    extends ConsumerState<WalletTransactionsPage> {
  String _filter = 'All';

  @override
  Widget build(BuildContext context) {
    final transactions = ref.watch(walletTransactionsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Transaction history')),
      body: transactions.when(
        loading: () => const Center(
          child: CircularProgressIndicator(),
        ),
        error: (error, _) => AppNotice(
          message: 'Could not load transactions.',
          type: NoticeType.error,
          actionLabel: 'Retry',
          onAction: () => ref.invalidate(walletTransactionsProvider),
        ),
        data: (items) {
          final filtered = items.where((item) {
            final map = item as Map<String, dynamic>;
            final direction = '${map['direction']}';
            if (_filter == 'Money in') return direction == 'credit';
            if (_filter == 'Money out') return direction == 'debit';
            return true;
          }).toList();

          return Column(
            children: [
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                child: Row(
                  children: [
                    for (final filter in const ['All', 'Money in', 'Money out'])
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(filter),
                          selected: _filter == filter,
                          onSelected: (_) => setState(() => _filter = filter),
                        ),
                      ),
                  ],
                ),
              ),
              Expanded(
                child: filtered.isEmpty
                    ? const Center(
                        child: Padding(
                          padding: EdgeInsets.all(24),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.receipt_long_outlined, size: 48),
                              SizedBox(height: 12),
                              Text(
                                'No wallet transactions',
                                style: AppTypography.titleMedium,
                              ),
                            ],
                          ),
                        ),
                      )
                    : ListView.separated(
                        padding: AppSpacing.compactScreenPadding,
                        itemCount: filtered.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 8),
                        itemBuilder: (context, index) {
                          final map = filtered[index] as Map<String, dynamic>;
                          final incoming = map['direction'] == 'credit';
                          return AppCard(
                            onTap: () => context.push(
                              '/wallet/transactions/detail',
                              extra: map,
                            ),
                            child: Row(
                              children: [
                                Container(
                                  width: 44,
                                  height: 44,
                                  decoration: BoxDecoration(
                                    color: incoming
                                        ? AppColors.brandTint
                                        : Theme.of(context).colorScheme.errorContainer,
                                    borderRadius: AppBorderRadius.mediumRadius,
                                  ),
                                  child: Icon(
                                    incoming
                                        ? Icons.south_west_rounded
                                        : Icons.north_east_rounded,
                                    color: incoming
                                        ? AppColors.brand
                                        : AppColors.error,
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        '${map['transactionType'] ?? map['sourceType'] ?? 'Wallet transaction'}',
                                        style: AppTypography.bodyLarge.copyWith(
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                      const SizedBox(height: 3),
                                      Text(
                                        '${map['createdAt'] ?? ''}',
                                        style: AppTypography.bodySmall,
                                      ),
                                    ],
                                  ),
                                ),
                                Text(
                                  '${incoming ? '+' : '-'}KES ${kesMinor(map['amount'])}',
                                  style: AppTypography.bodyMedium.copyWith(
                                    color: incoming
                                        ? AppColors.brand
                                        : AppColors.error,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                              ],
                            ),
                          );
                        },
                      ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class WalletInvoicesPage extends ConsumerWidget {
  const WalletInvoicesPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final invoices = ref.watch(walletEligibleInvoicesProvider);
    final summary = ref.watch(walletSummaryProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Pay Invoice')),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(walletEligibleInvoicesProvider);
          ref.invalidate(walletSummaryProvider);
          await ref.read(walletEligibleInvoicesProvider.future);
        },
        child: invoices.when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (error, _) => ListView(
            children: [
              AppNotice(
                message: 'Could not load eligible invoices.',
                type: NoticeType.error,
                actionLabel: 'Retry',
                onAction: () => ref.invalidate(walletEligibleInvoicesProvider),
              ),
            ],
          ),
          data: (items) {
            if (items.isEmpty) {
              return ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: AppSpacing.compactScreenPadding,
                children: const [
                  SizedBox(height: 120),
                  Icon(Icons.receipt_long_outlined, size: 56),
                  SizedBox(height: 12),
                  Text(
                    'No eligible invoices',
                    textAlign: TextAlign.center,
                    style: AppTypography.titleMedium,
                  ),
                ],
              );
            }

            final availableText = summary.maybeWhen(
              data: (value) =>
                  'KES ${kesMinor(value['availableMinor'])}',
              orElse: () => 'Loading balance...',
            );
            return ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: AppSpacing.compactScreenPadding,
              children: [
                AppNotice(
                  message: 'Available wallet balance: $availableText',
                  type: NoticeType.info,
                ),
                const SizedBox(height: 12),
                for (final item in items)
                  AppCard(
                    margin: const EdgeInsets.only(bottom: 12),
                    onTap: () => context.push(
                      '/wallet/invoices/pay/${item['id']}',
                      extra: item as Map<String, dynamic>,
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                '${item['invoiceNumber'] ?? 'Invoice'}',
                                style: AppTypography.titleMedium.copyWith(
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                                vertical: 4,
                              ),
                              decoration: BoxDecoration(
                                color: Theme.of(context)
                                    .colorScheme
                                    .primaryContainer,
                                borderRadius: AppBorderRadius.roundRadius,
                              ),
                              child: Text(
                                '${item['status'] ?? 'eligible'}',
                                style: AppTypography.labelSmall,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        _invoiceAmountRow(
                          context,
                          'Outstanding',
                          'KES ${kesDecimal(item['amountOutstanding'])}',
                        ),
                        const SizedBox(height: 6),
                        _invoiceAmountRow(
                          context,
                          'Due',
                          '${item['dueDate'] ?? 'Not specified'}',
                        ),
                      ],
                    ),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }

  Widget _invoiceAmountRow(BuildContext context, String label, String value) {
    return Row(
      children: [
        Expanded(
          child: Text(
            label,
            style: AppTypography.bodySmall.copyWith(
              color: AppColors.mutedText,
            ),
          ),
        ),
        Text(
          value,
          style: AppTypography.bodyMedium.copyWith(
            fontWeight: FontWeight.w700,
          ),
        ),
      ],
    );
  }
}

class WalletInvoicePaymentPage extends ConsumerStatefulWidget {
  const WalletInvoicePaymentPage({super.key, this.invoice, this.invoiceId});

  final Map<String, dynamic>? invoice;
  final String? invoiceId;

  @override
  ConsumerState<WalletInvoicePaymentPage> createState() =>
      _WalletInvoicePaymentPageState();
}

class _WalletInvoicePaymentPageState
    extends ConsumerState<WalletInvoicePaymentPage> {
  bool _submitting = false;
  bool _loadingInvoice = false;
  String? _error;
  Map<String, dynamic>? _result;
  Map<String, dynamic>? _invoice;

  @override
  void initState() {
    super.initState();
    _invoice = widget.invoice;
    if (_invoice == null && widget.invoiceId != null) {
      _loadInvoice(widget.invoiceId!);
    }
  }

  Future<void> _loadInvoice(String invoiceId) async {
    setState(() => _loadingInvoice = true);
    try {
      final invoice = await ref
          .read(walletDataSourceProvider)
          .eligibleInvoice(invoiceId);
      if (!mounted) return;
      setState(() {
        _invoice = invoice;
        _error = null;
      });
    } on DioException catch (error) {
      if (!mounted) return;
      final statusCode = error.response?.statusCode;
      setState(() {
        _error = statusCode == 404
            ? 'Invoice not found.'
            : statusCode == 403
                ? 'You are not authorized to pay this invoice.'
                : 'Could not load invoice details.';
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not load invoice details.');
    } finally {
      if (mounted) setState(() => _loadingInvoice = false);
    }
  }

  Future<void> _confirm() async {
    final invoice = _invoice;
    if (invoice == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Confirm wallet payment'),
        content: Text(
          'Pay KES ${kesDecimal(invoice['amountOutstanding'])} '
          'to ${invoice['invoiceNumber'] ?? 'invoice'}?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Confirm payment'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final result = await ref.read(walletDataSourceProvider).payInvoice(
        invoiceId: '${invoice['id']}',
        amount: num.tryParse('${invoice['amountOutstanding']}') ?? 0,
        idempotencyKey:
            'flutter-invoice-${invoice['id']}-${DateTime.now().microsecondsSinceEpoch}',
      );
      if (!mounted) return;
      setState(() => _result = result);
      ref.invalidate(walletSummaryProvider);
      ref.invalidate(walletTransactionsProvider);
      ref.invalidate(walletEligibleInvoicesProvider);
    } catch (error) {
      if (!mounted) return;
      if (error is DioException) {
        final data = error.response?.data;
        final message = data is Map<String, dynamic>
            ? '${data['message'] ?? data['error'] ?? ''}'.trim()
            : '';
        setState(() {
          _error = message.toLowerCase().contains('insufficient')
              ? 'Insufficient wallet balance. Please add money and retry.'
              : message.isNotEmpty
                  ? message
                  : 'The wallet payment could not be completed.';
        });
      } else {
        setState(() => _error = '$error');
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final invoice = _invoice;
    if (_loadingInvoice) {
      return Scaffold(
        appBar: AppBar(title: const Text('Pay Invoice')),
        body: const Center(child: CircularProgressIndicator()),
      );
    }
    if (_error != null && invoice == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Pay Invoice')),
        body: Center(
          child: Padding(
            padding: AppSpacing.compactScreenPadding,
            child: AppNotice(
              message: _error!,
              type: NoticeType.error,
              actionLabel: 'Retry',
              onAction: widget.invoiceId == null
                  ? null
                  : () => _loadInvoice(widget.invoiceId!),
            ),
          ),
        ),
      );
    }
    if (invoice == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Pay Invoice')),
        body: const Center(
          child: AppNotice(
            message: 'Invoice details are unavailable.',
            type: NoticeType.warning,
          ),
        ),
      );
    }
    final summary = ref.watch(walletSummaryProvider);
    final outstanding = num.tryParse('${invoice['amountOutstanding']}') ?? 0;
    final insufficient = summary.maybeWhen(
      data: (value) =>
          (num.tryParse('${value['availableMinor']}') ?? 0) / 100 < outstanding,
      orElse: () => false,
    );

    return Scaffold(
      appBar: AppBar(title: const Text('Confirm Invoice Payment')),
      body: ListView(
        padding: AppSpacing.compactScreenPadding,
        children: [
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${invoice['invoiceNumber'] ?? 'Invoice'}',
                  style: AppTypography.titleLarge.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 12),
                _invoiceRow('Outstanding', 'KES ${kesDecimal(outstanding)}'),
                const SizedBox(height: 8),
                summary.when(
                  loading: () => _invoiceRow('Available balance', 'Loading...'),
                  error: (_, _) => _invoiceRow(
                    'Available balance',
                    'Unavailable',
                  ),
                  data: (value) => _invoiceRow(
                    'Available balance',
                    'KES ${kesMinor(value['availableMinor'])}',
                  ),
                ),
              ],
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 16),
            AppNotice(
              message: _error!,
              type: NoticeType.error,
            ),
          ],
          if (insufficient) ...[
            const SizedBox(height: 16),
            AppNotice(
              message:
                  'Insufficient wallet balance. Add money before paying this invoice.',
              type: NoticeType.warning,
              actionLabel: 'Add Money',
              onAction: () => context.push('/wallet/add-money'),
            ),
          ],
          if (_result != null) ...[
            const SizedBox(height: 16),
            AppNotice(
              message:
                  'Payment confirmed. Outstanding: KES ${kesDecimal(_result!['outstanding'])}.',
              type: NoticeType.success,
            ),
          ],
          const SizedBox(height: 16),
          PrimaryButton(
            onPressed: _submitting || insufficient ? null : _confirm,
            isLoading: _submitting,
            label: _result == null ? 'Confirm payment' : 'Paid',
          ),
          if (_result != null) ...[
            const SizedBox(height: 12),
            SecondaryButton(
              onPressed: () => context.go('/wallet'),
              label: 'Return to Wallet',
            ),
          ],
        ],
      ),
    );
  }

  Widget _invoiceRow(String label, String value) {
    return Row(
      children: [
        Expanded(
          child: Text(
            label,
            style: AppTypography.bodySmall.copyWith(color: AppColors.mutedText),
          ),
        ),
        Text(
          value,
          style: AppTypography.bodyMedium.copyWith(fontWeight: FontWeight.w700),
        ),
      ],
    );
  }
}

class WalletTransactionDetailPage extends StatelessWidget {
  const WalletTransactionDetailPage({super.key, this.transaction});

  final Map<String, dynamic>? transaction;

  @override
  Widget build(BuildContext context) {
    final transaction = this.transaction;
    final rawStatus = '${transaction?['status'] ?? ''}'.trim();
    final statusLabel = switch (rawStatus) {
      'completed' => 'Successful',
      'pending' => 'Pending',
      'failed' => 'Failed',
      'cancelled' => 'Cancelled',
      'reversed' => 'Reversed',
      'unverifiable' => 'Unverifiable',
      '' => 'Status unavailable',
      _ => rawStatus[0].toUpperCase() + rawStatus.substring(1),
    };
    final providerReference = transaction?['providerReference']?.toString().trim();
    return Scaffold(
      appBar: AppBar(title: const Text('Transaction details')),
      body: transaction == null
          ? const Center(
              child: AppNotice(
                message: 'Transaction details are unavailable.',
                type: NoticeType.warning,
              ),
            )
          : ListView(
              padding: AppSpacing.compactScreenPadding,
              children: [
                AppCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${transaction['transactionType'] ?? transaction['sourceType'] ?? 'Wallet transaction'}',
                        style: AppTypography.titleLarge.copyWith(
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 12),
                      Text(
                        'KES ${kesMinor(transaction['amount'])}',
                        style: AppTypography.headlineMedium.copyWith(
                          color: transaction['direction'] == 'credit'
                              ? AppColors.brand
                              : AppColors.error,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                AppCard(
                  child: Column(
                    children: [
                      _detailRow('Status', statusLabel),
                      _detailRow('Direction', '${transaction['direction']}'),
                      _detailRow('Balance class', '${transaction['balanceClass']}'),
                      _detailRow('Payment method', '${transaction['transactionType'] ?? 'Wallet'}'),
                      _detailRow('Source', '${transaction['sourceType'] ?? 'wallet'}'),
                      _detailRow('Date', '${transaction['createdAt'] ?? 'Unknown'}'),
                      if (providerReference != null && providerReference.isNotEmpty)
                        _detailRow('Provider reference', providerReference),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                SecondaryButton(
                  onPressed: () {
                    final reference =
                        '${transaction['sourceEventId'] ?? transaction['paymentTransactionId'] ?? ''}';
                    if (reference.isNotEmpty) {
                      Clipboard.setData(ClipboardData(text: reference));
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('Reference copied')),
                      );
                    }
                  },
                  label: 'Copy transaction reference',
                  icon: const Icon(Icons.copy_outlined, size: 18),
                ),
              ],
            ),
    );
  }

  Widget _detailRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Text(
              label,
              style: AppTypography.bodySmall.copyWith(color: AppColors.mutedText),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            flex: 2,
            child: Text(
              value,
              textAlign: TextAlign.end,
              style: AppTypography.bodyMedium.copyWith(fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }
}

class AddMoneyPage extends ConsumerStatefulWidget {
  const AddMoneyPage({super.key});

  @override
  ConsumerState<AddMoneyPage> createState() => _AddMoneyPageState();
}

class _AddMoneyPageState extends ConsumerState<AddMoneyPage> {
  final _amountController = TextEditingController();
  final _phoneController = TextEditingController();
  String _provider = 'mpesa';
  bool _submitting = false;
  String _status = '';
  String? _attemptId;
  String? _checkoutUrl;
  Timer? _timer;

  @override
  void dispose() {
    _timer?.cancel();
    _amountController.dispose();
    _phoneController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final amount = num.tryParse(_amountController.text.trim());
    if (amount == null || amount <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter a valid funding amount')),
      );
      return;
    }
    if (_provider == 'mpesa') {
      final phone = _phoneController.text.trim().replaceAll(RegExp(r'[\s-]'), '');
      if (!RegExp(r'^(\+?254|0)(7\d{8}|1\d{8})$').hasMatch(phone)) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Enter a valid Kenyan M-Pesa phone number')),
        );
        return;
      }
    }

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Confirm funding'),
        content: Text(
          'Add KES ${amount.toStringAsFixed(2)} using ${_provider == 'mpesa' ? 'M-Pesa STK Push' : 'Pesapal'}?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Confirm'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    setState(() => _submitting = true);
    try {
      final result = await ref.read(walletDataSourceProvider).initiateFunding(
        amount: amount,
        provider: _provider,
        phoneNumber: _provider == 'mpesa'
            ? _phoneController.text.trim()
            : null,
        idempotencyKey:
            'flutter-wallet-${DateTime.now().microsecondsSinceEpoch}',
      );
      if (!mounted) return;
      setState(() {
        _attemptId = '${result['fundingAttemptId']}';
        _status = '${result['status']}';
        _checkoutUrl = result['checkoutUrl'] as String?;
      });
      if (_provider == 'pesapal' && _checkoutUrl != null) {
        final uri = Uri.parse(_checkoutUrl!);
        if (await canLaunchUrl(uri)) {
          await launchUrl(uri, mode: LaunchMode.externalApplication);
        }
      }
      _startPolling();
    } catch (error) {
      if (!mounted) return;
      setState(() => _status = 'failed');
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('$error')),
      );
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  void _startPolling() {
    _timer?.cancel();
    if (_attemptId == null) return;
    _timer = Timer.periodic(const Duration(seconds: 5), (_) async {
      try {
        final result = await ref
            .read(walletDataSourceProvider)
            .fundingStatus(_attemptId!);
        if (!mounted) return;
        final status = '${result['status']}';
        setState(() => _status = status);
        if (const {
          'confirmed',
          'failed',
          'cancelled',
          'mismatched',
          'unverifiable',
        }.contains(status)) {
          _timer?.cancel();
          ref.invalidate(walletSummaryProvider);
          ref.invalidate(walletTransactionsProvider);
        }
      } catch (_) {}
    });
  }

  @override
  Widget build(BuildContext context) {
    final terminal = const {
      'confirmed',
      'failed',
      'cancelled',
      'mismatched',
      'unverifiable',
    }.contains(_status);
    return Scaffold(
      appBar: AppBar(title: const Text('Add Money')),
      body: ListView(
        padding: AppSpacing.compactScreenPadding,
        children: [
          AppSectionHeader(
            title: 'Funding details',
            subtitle: 'Add available funds to your customer wallet',
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _amountController,
            enabled: _attemptId == null,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: const InputDecoration(
              labelText: 'Amount (KES)',
              prefixText: 'KES ',
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 16),
          AppCardSection(
            title: 'Payment method',
            children: [
              RadioListTile<String>(
                value: 'mpesa',
                groupValue: _provider,
                onChanged: _attemptId == null
                    ? (value) => setState(() => _provider = value!)
                    : null,
                title: const Text('M-Pesa STK Push'),
                subtitle: const Text('Approve a prompt on your Kenyan phone'),
                secondary: const Icon(Icons.phone_android_rounded),
              ),
              const Divider(height: 1),
              RadioListTile<String>(
                value: 'pesapal',
                groupValue: _provider,
                onChanged: _attemptId == null
                    ? (value) => setState(() => _provider = value!)
                    : null,
                title: const Text('Pesapal'),
                subtitle: const Text('Continue through Pesapal hosted checkout'),
                secondary: const Icon(Icons.open_in_browser_rounded),
              ),
            ],
          ),
          if (_provider == 'mpesa') ...[
            const SizedBox(height: 16),
            TextField(
              controller: _phoneController,
              enabled: _attemptId == null,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(
                labelText: 'M-Pesa phone number',
                hintText: '0712 345 678',
                border: OutlineInputBorder(),
              ),
            ),
          ],
          if (_status.isNotEmpty) ...[
            const SizedBox(height: 16),
            AppNotice(
              message: _status == 'confirmed'
                  ? 'Funding confirmed. Your wallet balance has been updated.'
                  : terminal
                      ? 'Funding ended: $_status.'
                      : 'Funding is pending provider confirmation.',
              type: _status == 'confirmed'
                  ? NoticeType.success
                  : terminal
                      ? NoticeType.error
                      : NoticeType.warning,
              actionLabel: terminal ? 'Refresh' : null,
              onAction: terminal
                  ? () {
                      if (_attemptId != null) _startPolling();
                    }
                  : null,
            ),
          ],
          const SizedBox(height: 16),
          PrimaryButton(
            onPressed: _submitting || _attemptId != null ? null : _submit,
            isLoading: _submitting,
            label: _attemptId == null ? 'Review & Confirm' : 'Payment in progress',
          ),
          if (terminal) ...[
            const SizedBox(height: 12),
            SecondaryButton(
              onPressed: () => context.pop(),
              label: 'Return to Wallet',
            ),
          ],
        ],
      ),
    );
  }
}
