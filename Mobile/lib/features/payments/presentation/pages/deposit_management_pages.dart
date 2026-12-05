import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../domain/entities/payment_models.dart';
import '../state/deposit_management_provider.dart';
import '../state/payment_provider.dart';
import '../../../../l10n/generated/app_localizations.dart';
import '../../../../core/widgets/dashboard_shell.dart';

class DepositManagementDashboardPage extends ConsumerStatefulWidget {
  const DepositManagementDashboardPage({super.key});

  @override
  ConsumerState<DepositManagementDashboardPage> createState() =>
      _DepositManagementDashboardPageState();
}

class _DepositManagementDashboardPageState
    extends ConsumerState<DepositManagementDashboardPage> {
  final _propertyController = TextEditingController();
  final _tenancyController = TextEditingController();
  String? _status;
  DepositManagerFilters _filters = (
    propertyId: null,
    tenancyId: null,
    status: null,
  );

  @override
  void dispose() {
    _propertyController.dispose();
    _tenancyController.dispose();
    super.dispose();
  }

  void _applyFilters() {
    setState(() {
      _filters = (
        propertyId: _propertyController.text.trim().isEmpty
            ? null
            : _propertyController.text.trim(),
        tenancyId: _tenancyController.text.trim().isEmpty
            ? null
            : _tenancyController.text.trim(),
        status: _status,
      );
    });
  }

  void _clearFilters() {
    _propertyController.clear();
    _tenancyController.clear();
    setState(() {
      _status = null;
      _filters = (propertyId: null, tenancyId: null, status: null);
    });
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final deposits = ref.watch(managedDepositsProvider(_filters));

    return DashboardShell(
      title: l10n.depositManagerTitle,
      currentPath: '/landlord/billing/deposits',
      destinations: DashboardMenus.landlord(l10n),
      body: RefreshIndicator(
        onRefresh: () async =>
            ref.invalidate(managedDepositsProvider(_filters)),
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            TextField(
              controller: _propertyController,
              decoration: InputDecoration(
                labelText: l10n.depositManagerFilterProperty,
              ),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _tenancyController,
              decoration: InputDecoration(
                labelText: l10n.depositManagerFilterTenancy,
              ),
            ),
            const SizedBox(height: 8),
            DropdownButtonFormField<String?>(
              initialValue: _status,
              isExpanded: true,
              decoration: InputDecoration(
                labelText: l10n.depositManagerFilterStatus,
              ),
              items: [
                DropdownMenuItem<String?>(
                  value: null,
                  child: Text(l10n.depositManagerAllStatuses),
                ),
                for (final status in const [
                  'expected',
                  'partially_received',
                  'received',
                  'partially_refunded',
                  'refunded',
                  'forfeited',
                  'transferred',
                ])
                  DropdownMenuItem<String?>(
                    value: status,
                    child: Text(_depositStatusLabel(l10n, status)),
                  ),
              ],
              onChanged: (value) => setState(() => _status = value),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              children: [
                FilledButton(
                  onPressed: _applyFilters,
                  child: Text(l10n.depositManagerApplyFilters),
                ),
                TextButton(
                  onPressed: _clearFilters,
                  child: Text(l10n.depositManagerClearFilters),
                ),
              ],
            ),
            const SizedBox(height: 16),
            deposits.when(
              loading: () => const Center(
                child: Padding(
                  padding: EdgeInsets.all(24),
                  child: CircularProgressIndicator(),
                ),
              ),
              error: (error, stackTrace) => Column(
                children: [
                  Text(l10n.depositLoadError(error.toString())),
                  TextButton(
                    onPressed: () =>
                        ref.invalidate(managedDepositsProvider(_filters)),
                    child: Text(l10n.retry),
                  ),
                ],
              ),
              data: (items) {
                if (items.isEmpty) {
                  return Padding(
                    padding: const EdgeInsets.all(24),
                    child: Center(child: Text(l10n.depositManagerEmpty)),
                  );
                }
                return Column(
                  children: [
                    for (final deposit in items)
                      Card(
                        child: InkWell(
                          onTap: () => context.push(
                            '/landlord/billing/deposits/${deposit.id}',
                          ),
                          child: Padding(
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        deposit.tenantName ??
                                            '${l10n.deposit} ${deposit.id.substring(0, 8)}',
                                        style: Theme.of(
                                          context,
                                        ).textTheme.titleMedium,
                                      ),
                                    ),
                                    Chip(
                                      label: Text(
                                        _depositStatusLabel(
                                          l10n,
                                          deposit.status,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                Text(
                                  deposit.propertyTitle ??
                                      deposit.propertyId ??
                                      '',
                                ),
                                _DepositValue(
                                  label: l10n.depositExpectedAmount,
                                  value: deposit.expectedAmount,
                                  currency: deposit.currency,
                                ),
                                _DepositValue(
                                  label: l10n.depositReceivedAmount,
                                  value: deposit.receivedAmount,
                                  currency: deposit.currency,
                                ),
                                _DepositValue(
                                  label: l10n.depositOutstandingAmount,
                                  value: deposit.outstandingAmount,
                                  currency: deposit.currency,
                                ),
                                _DepositValue(
                                  label: l10n.depositHeldBalance,
                                  value:
                                      deposit.recordedBalance ??
                                      deposit.receivedAmount,
                                  currency: deposit.currency,
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                  ],
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

class DepositManagementDetailPage extends ConsumerStatefulWidget {
  const DepositManagementDetailPage({
    required this.depositId,
    required this.isManager,
    super.key,
  });

  final String depositId;
  final bool isManager;

  @override
  ConsumerState<DepositManagementDetailPage> createState() =>
      _DepositManagementDetailPageState();
}

class _DepositManagementDetailPageState
    extends ConsumerState<DepositManagementDetailPage> {
  bool _submitting = false;
  DepositReconciliationModel? _reconciliation;
  final Map<String, String> _idempotencyKeys = {};

  Future<bool> _runAction(
    BuildContext context,
    Future<void> Function() action,
  ) async {
    if (_submitting) return false;
    setState(() => _submitting = true);
    final l10n = AppLocalizations.of(context)!;
    try {
      await action();
      if (!context.mounted) return false;
      ref.invalidate(depositDetailProvider(widget.depositId));
      ref.invalidate(depositEligibilityProvider(widget.depositId));
      ref.invalidate(depositsProvider);
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(l10n.depositActionSuccess)));
      return true;
    } catch (error) {
      if (!context.mounted) return false;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(l10n.depositActionError(error.toString()))),
      );
      return false;
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _proposeDeduction(DepositModel deposit) async {
    final l10n = AppLocalizations.of(context)!;
    final amount = TextEditingController();
    final reason = TextEditingController();
    final description = TextEditingController();
    final evidence = TextEditingController();
    final formKey = GlobalKey<FormState>();
    final values = await showDialog<Map<String, String>>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(l10n.depositProposeDeduction),
        content: Form(
          key: formKey,
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextFormField(
                  controller: amount,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  decoration: InputDecoration(
                    labelText: l10n.depositSettlementAmount,
                  ),
                  validator: (value) {
                    final parsed = num.tryParse(value ?? '');
                    if (parsed == null ||
                        parsed <= 0 ||
                        parsed >
                            (deposit.recordedBalance ??
                                deposit.receivedAmount)) {
                      return l10n.depositInvalidAmount;
                    }
                    return null;
                  },
                ),
                TextFormField(
                  controller: reason,
                  decoration: InputDecoration(
                    labelText: l10n.depositDeductionReason,
                  ),
                  validator: (value) => (value?.trim().length ?? 0) < 3
                      ? l10n.depositRequiredField
                      : null,
                ),
                TextFormField(
                  controller: description,
                  decoration: InputDecoration(
                    labelText: l10n.depositDeductionDescription,
                  ),
                  validator: (value) => (value?.trim().length ?? 0) < 3
                      ? l10n.depositRequiredField
                      : null,
                ),
                TextFormField(
                  controller: evidence,
                  decoration: InputDecoration(
                    labelText: l10n.depositEvidenceReference,
                  ),
                ),
              ],
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: Text(l10n.cancel),
          ),
          FilledButton(
            onPressed: () {
              if (!formKey.currentState!.validate()) return;
              Navigator.pop(dialogContext, {
                'amount': amount.text.trim(),
                'reason': reason.text.trim(),
                'description': description.text.trim(),
                'evidence': evidence.text.trim(),
              });
            },
            child: Text(l10n.depositProposeDeduction),
          ),
        ],
      ),
    );
    amount.dispose();
    reason.dispose();
    description.dispose();
    evidence.dispose();
    if (values == null || !mounted) return;
    final evidenceReference = values['evidence']!.isEmpty
        ? null
        : values['evidence'];
    final requestFingerprint = jsonEncode([
      'deduction',
      deposit.id,
      values['amount'],
      deposit.currency,
      values['reason'],
      values['description'],
      evidenceReference,
    ]);
    final idempotencyKey = _idempotencyKeys.putIfAbsent(
      requestFingerprint,
      () => 'mobile-deduction-${DateTime.now().microsecondsSinceEpoch}',
    );
    final succeeded = await _runAction(context, () async {
      await ref
          .read(paymentRepositoryProvider)
          .proposeDepositDeduction(
            depositId: deposit.id,
            amount: num.parse(values['amount']!),
            currency: deposit.currency,
            reason: values['reason']!,
            description: values['description']!,
            evidenceReference: evidenceReference,
            idempotencyKey: idempotencyKey,
          );
    });
    if (succeeded) _idempotencyKeys.remove(requestFingerprint);
  }

  Future<void> _respondToDeduction(String deductionId, String decision) async {
    final l10n = AppLocalizations.of(context)!;
    String? response;
    if (decision == 'dispute') {
      final controller = TextEditingController();
      response = await showDialog<String>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(l10n.depositDisputeDeduction),
          content: TextField(
            controller: controller,
            decoration: InputDecoration(labelText: l10n.depositDisputeReason),
            minLines: 2,
            maxLines: 4,
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: Text(l10n.cancel),
            ),
            FilledButton(
              onPressed: () {
                if (controller.text.trim().length < 3) return;
                Navigator.pop(dialogContext, controller.text.trim());
              },
              child: Text(l10n.depositDisputeDeduction),
            ),
          ],
        ),
      );
      controller.dispose();
      if (response == null || response.length < 3) return;
    }
    if (!mounted) return;
    await _runAction(context, () async {
      await ref
          .read(paymentRepositoryProvider)
          .respondToDepositDeduction(
            deductionId: deductionId,
            decision: decision,
            response: response,
          );
    });
  }

  Future<void> _initiateSettlement(DepositModel deposit) async {
    final l10n = AppLocalizations.of(context)!;
    final controller = TextEditingController(
      text: (deposit.recordedBalance ?? deposit.receivedAmount).toString(),
    );
    final value = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(l10n.depositStartSettlement),
        content: TextField(
          controller: controller,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: InputDecoration(labelText: l10n.depositSettlementAmount),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: Text(l10n.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, controller.text),
            child: Text(l10n.depositStartSettlement),
          ),
        ],
      ),
    );
    controller.dispose();
    final amount = num.tryParse(value ?? '');
    if (amount == null || amount <= 0 || !mounted) return;
    final requestFingerprint = jsonEncode(['settlement', deposit.id, amount]);
    final idempotencyKey = _idempotencyKeys.putIfAbsent(
      requestFingerprint,
      () => 'mobile-settlement-${DateTime.now().microsecondsSinceEpoch}',
    );
    final succeeded = await _runAction(context, () async {
      await ref
          .read(paymentRepositoryProvider)
          .initiateDepositSettlement(
            depositId: deposit.id,
            amount: amount,
            idempotencyKey: idempotencyKey,
          );
    });
    if (succeeded) _idempotencyKeys.remove(requestFingerprint);
  }

  Future<void> _submitEvidence(String settlementId) async {
    final l10n = AppLocalizations.of(context)!;
    final evidence = TextEditingController();
    final transactionReference = TextEditingController();
    final values = await showDialog<(String, String?)>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(l10n.depositSubmitSettlementEvidence),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: evidence,
              decoration: InputDecoration(
                labelText: l10n.depositSettlementEvidence,
              ),
            ),
            TextField(
              controller: transactionReference,
              decoration: InputDecoration(
                labelText: l10n.depositExternalTransactionReference,
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: Text(l10n.cancel),
          ),
          FilledButton(
            onPressed: () {
              if (evidence.text.trim().length < 3) return;
              Navigator.pop(dialogContext, (
                evidence.text.trim(),
                transactionReference.text.trim().isEmpty
                    ? null
                    : transactionReference.text.trim(),
              ));
            },
            child: Text(l10n.depositSubmitSettlementEvidence),
          ),
        ],
      ),
    );
    evidence.dispose();
    transactionReference.dispose();
    if (values == null || !mounted) return;
    await _runAction(context, () async {
      await ref
          .read(paymentRepositoryProvider)
          .submitDepositSettlementEvidence(
            settlementId: settlementId,
            evidenceReference: values.$1,
            externalTransactionReference: values.$2,
          );
    });
  }

  Future<void> _reconcile() async {
    final l10n = AppLocalizations.of(context)!;
    setState(() => _submitting = true);
    try {
      final result = await ref
          .read(paymentRepositoryProvider)
          .reconcileDeposit(widget.depositId);
      if (!mounted) return;
      setState(() => _reconciliation = result);
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(l10n.depositActionError(error.toString()))),
      );
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final depositState = ref.watch(depositDetailProvider(widget.depositId));
    final eligibilityState = ref.watch(
      depositEligibilityProvider(widget.depositId),
    );

    return Scaffold(
      appBar: AppBar(title: Text(l10n.depositDetailTitle)),
      body: depositState.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, stackTrace) => Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(l10n.depositLoadError(error.toString())),
              TextButton(
                onPressed: () =>
                    ref.invalidate(depositDetailProvider(widget.depositId)),
                child: Text(l10n.retry),
              ),
            ],
          ),
        ),
        data: (deposit) => RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(depositDetailProvider(widget.depositId));
            ref.invalidate(depositEligibilityProvider(widget.depositId));
          },
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              _BalanceCard(deposit: deposit),
              const SizedBox(height: 12),
              Text(
                l10n.depositPaymentsAndReceipts,
                style: Theme.of(context).textTheme.titleMedium,
              ),
              if (deposit.payments.isEmpty)
                Text(l10n.depositNoPayments)
              else
                for (final payment in deposit.payments)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(
                      '${payment.currency} ${payment.amount} · '
                      '${_depositStatusLabel(l10n, payment.status)}',
                    ),
                    subtitle: Text(
                      [
                        if (payment.provider != null) payment.provider!,
                        if (payment.receiptNumber != null)
                          '${l10n.receipts}: ${payment.receiptNumber}',
                        if (payment.providerTransactionId != null)
                          payment.providerTransactionId!,
                        if (payment.receiptReference != null)
                          payment.receiptReference!,
                        payment.receiptDate ?? payment.createdAt,
                      ].join('\n'),
                    ),
                    leading: Icon(
                      payment.receiptNumber == null
                          ? Icons.pending_outlined
                          : Icons.receipt_long_outlined,
                    ),
                  ),
              if (deposit.transactions.isNotEmpty) ...[
                const SizedBox(height: 8),
                Text(
                  l10n.depositTransactionHistory,
                  style: Theme.of(context).textTheme.titleSmall,
                ),
                for (final transaction in deposit.transactions)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(
                      '${_depositTransactionLabel(l10n, transaction.transactionType)} · '
                      '${transaction.currency} ${transaction.amount}',
                    ),
                    subtitle: Text(
                      [
                        if (transaction.reason != null) transaction.reason!,
                        if (transaction.notes != null) transaction.notes!,
                        transaction.transactionDate,
                        if (transaction.evidenceReference != null)
                          '${l10n.depositSettlementEvidence}: ${transaction.evidenceReference}',
                      ].join('\n'),
                    ),
                  ),
              ],
              const Divider(),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      l10n.depositDeductionTitle,
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                  ),
                  if (widget.isManager)
                    IconButton(
                      onPressed: _submitting
                          ? null
                          : () => _proposeDeduction(deposit),
                      icon: const Icon(Icons.add),
                      tooltip: l10n.depositProposeDeduction,
                    ),
                ],
              ),
              if (deposit.deductions.isEmpty)
                Text(l10n.depositNoDeductions)
              else
                for (final deduction in deposit.deductions)
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${deduction.reason} · ${deduction.currency} '
                            '${deduction.amount}',
                            style: Theme.of(context).textTheme.titleSmall,
                          ),
                          Text(deduction.description),
                          Text(_depositStatusLabel(l10n, deduction.status)),
                          if (deduction.evidenceReference != null)
                            SelectableText(deduction.evidenceReference!),
                          if (deduction.tenantResponse != null)
                            Text(deduction.tenantResponse!),
                          if (!widget.isManager &&
                              deduction.status == 'proposed')
                            Wrap(
                              spacing: 8,
                              children: [
                                TextButton(
                                  onPressed: _submitting
                                      ? null
                                      : () => _respondToDeduction(
                                          deduction.id,
                                          'approve',
                                        ),
                                  child: Text(l10n.depositApproveDeduction),
                                ),
                                TextButton(
                                  onPressed: _submitting
                                      ? null
                                      : () => _respondToDeduction(
                                          deduction.id,
                                          'dispute',
                                        ),
                                  child: Text(l10n.depositDisputeDeduction),
                                ),
                              ],
                            ),
                        ],
                      ),
                    ),
                  ),
              const Divider(),
              Text(
                l10n.depositEligibilityTitle,
                style: Theme.of(context).textTheme.titleMedium,
              ),
              eligibilityState.when(
                loading: () => const LinearProgressIndicator(),
                error: (error, stackTrace) =>
                    Text(l10n.depositActionError(error.toString())),
                data: (eligibility) => Card(
                  child: ListTile(
                    leading: Icon(
                      eligibility.eligible
                          ? Icons.check_circle_outline
                          : Icons.pending_actions,
                    ),
                    title: Text(
                      eligibility.eligible
                          ? l10n.depositEligible
                          : l10n.depositNotEligible,
                    ),
                    subtitle: Text(eligibility.reason),
                  ),
                ),
              ),
              const Divider(),
              Text(
                l10n.depositSettlementTitle,
                style: Theme.of(context).textTheme.titleMedium,
              ),
              Text(l10n.depositManualSettlementNotice),
              for (final settlement in deposit.settlements)
                Card(
                  child: ListTile(
                    title: Text(
                      '${settlement.currency} ${settlement.amount} · '
                      '${_depositStatusLabel(l10n, settlement.status)}',
                    ),
                    subtitle: Text(
                      settlement.failureReason ??
                          settlement.externalTransactionReference ??
                          settlement.evidenceReference ??
                          settlement.method,
                    ),
                    trailing: widget.isManager && settlement.status == 'pending'
                        ? IconButton(
                            onPressed: _submitting
                                ? null
                                : () => _submitEvidence(settlement.id),
                            icon: const Icon(Icons.upload_file),
                            tooltip: l10n.depositSubmitSettlementEvidence,
                          )
                        : null,
                  ),
                ),
              if (deposit.workflowEvents.isNotEmpty) ...[
                const Divider(),
                Text(
                  l10n.depositAuditHistory,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                for (final event in deposit.workflowEvents)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(_depositEventLabel(l10n, event.eventType)),
                    subtitle: Text(event.createdAt),
                  ),
              ],
              if (widget.isManager)
                eligibilityState.maybeWhen(
                  data: (eligibility) => eligibility.eligible
                      ? FilledButton(
                          onPressed: _submitting
                              ? null
                              : () => _initiateSettlement(deposit),
                          child: Text(l10n.depositStartSettlement),
                        )
                      : const SizedBox.shrink(),
                  orElse: () => const SizedBox.shrink(),
                ),
              if (widget.isManager) ...[
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: _submitting ? null : _reconcile,
                  child: Text(l10n.depositReconciliationTitle),
                ),
                if (_reconciliation != null)
                  Text(
                    _reconciliation!.reconciled
                        ? l10n.depositReconciled
                        : l10n.depositReconciliationNeedsReview,
                  ),
              ],
              const Divider(),
              for (final transaction in deposit.transactions)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(
                    '${transaction.currency} ${transaction.amount} · '
                    '${_depositTransactionLabel(l10n, transaction.transactionType)}',
                  ),
                  subtitle: Text(transaction.reason ?? transaction.notes ?? ''),
                  trailing: transaction.evidenceReference == null
                      ? null
                      : const Icon(Icons.attach_file),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _BalanceCard extends StatelessWidget {
  const _BalanceCard({required this.deposit});

  final DepositModel deposit;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            _DepositValue(
              label: l10n.depositExpectedAmount,
              value: deposit.expectedAmount,
              currency: deposit.currency,
            ),
            _DepositValue(
              label: l10n.depositReceivedAmount,
              value: deposit.receivedAmount,
              currency: deposit.currency,
            ),
            _DepositValue(
              label: l10n.depositHeldBalance,
              value: deposit.recordedBalance ?? deposit.receivedAmount,
              currency: deposit.currency,
            ),
            _DepositValue(
              label: l10n.depositOutstandingAmount,
              value: deposit.outstandingAmount,
              currency: deposit.currency,
            ),
          ],
        ),
      ),
    );
  }
}

class _DepositValue extends StatelessWidget {
  const _DepositValue({
    required this.label,
    required this.value,
    required this.currency,
  });

  final String label;
  final num value;
  final String currency;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final amount = Text('$currency ${value.toStringAsFixed(2)}');
        final compact =
            constraints.maxWidth < 360 ||
            MediaQuery.textScalerOf(context).scale(14) > 18;

        return Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: compact
              ? Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(label),
                    SizedBox(
                      width: double.infinity,
                      child: FittedBox(
                        alignment: Alignment.centerLeft,
                        fit: BoxFit.scaleDown,
                        child: amount,
                      ),
                    ),
                  ],
                )
              : Row(
                  children: [
                    Expanded(child: Text(label)),
                    Flexible(
                      child: FittedBox(
                        alignment: Alignment.centerRight,
                        fit: BoxFit.scaleDown,
                        child: amount,
                      ),
                    ),
                  ],
                ),
        );
      },
    );
  }
}

String _depositStatusLabel(AppLocalizations l10n, String status) {
  return switch (status) {
    'expected' => l10n.depositStatusExpected,
    'partially_received' => l10n.depositStatusPartial,
    'received' => l10n.depositStatusReceived,
    'partially_refunded' => l10n.depositStatusPartiallyRefunded,
    'refunded' => l10n.depositStatusCompleted,
    'forfeited' => l10n.depositStatusForfeited,
    'transferred' => l10n.depositStatusTransferred,
    'pending' => l10n.depositStatusPending,
    'processing' => l10n.depositStatusProcessing,
    'completed' => l10n.depositStatusCompleted,
    'failed' => l10n.depositStatusFailed,
    'proposed' => l10n.depositStatusProposed,
    'approved' => l10n.depositStatusApproved,
    'disputed' => l10n.depositStatusDisputed,
    'rejected' => l10n.depositStatusRejected,
    'applied' => l10n.depositStatusApplied,
    _ => l10n.depositStatusUnknown,
  };
}

String _depositTransactionLabel(AppLocalizations l10n, String type) {
  return switch (type) {
    'received' => l10n.depositTransactionReceived,
    'refunded' => l10n.depositTransactionRefunded,
    'deducted' => l10n.depositTransactionDeducted,
    'released' => l10n.depositTransactionReleased,
    'forfeited' => l10n.depositTransactionForfeited,
    'transferred' => l10n.depositTransactionTransferred,
    'adjusted' => l10n.depositTransactionAdjusted,
    _ => l10n.depositStatusUnknown,
  };
}

String _depositEventLabel(AppLocalizations l10n, String eventType) {
  return switch (eventType) {
    'eligibility_checked' => l10n.depositEventEligibilityChecked,
    'proposed' => l10n.depositEventDeductionProposed,
    'tenant_approved' => l10n.depositEventDeductionApproved,
    'tenant_disputed' => l10n.depositEventDeductionDisputed,
    'finance_approved' => l10n.depositEventDeductionFinanceApproved,
    'finance_rejected' => l10n.depositEventDeductionFinanceRejected,
    'manual_settlement_requested' => l10n.depositEventSettlementRequested,
    'manual_settlement_evidence_submitted' =>
      l10n.depositEventSettlementEvidenceSubmitted,
    'manual_settlement_confirmed' => l10n.depositEventSettlementConfirmed,
    'manual_settlement_failed' => l10n.depositEventSettlementFailed,
    _ => l10n.depositStatusUnknown,
  };
}
