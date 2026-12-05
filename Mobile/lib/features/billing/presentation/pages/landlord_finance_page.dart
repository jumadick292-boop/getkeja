// Landlord finance overview (Task 14.2).
// Shows unapplied (overpaid) funds and links into per-invoice ledger detail.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/features/billing/data/models/billing_models.dart';
import 'package:get_keja_mobile/features/billing/data/models/finance_models.dart';
import 'package:get_keja_mobile/features/billing/presentation/pages/invoice_ledger_detail_page.dart';
import 'package:get_keja_mobile/features/billing/presentation/state/billing_provider.dart';
import 'package:get_keja_mobile/features/billing/presentation/state/finance_provider.dart';
import 'package:get_keja_mobile/features/property_management/domain/entities/property.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';

class LandlordFinancePage extends ConsumerStatefulWidget {
  const LandlordFinancePage({super.key});

  @override
  ConsumerState<LandlordFinancePage> createState() =>
      _LandlordFinancePageState();
}

class _LandlordFinancePageState extends ConsumerState<LandlordFinancePage> {
  String? _selectedPropertyId;

  @override
  void initState() {
    super.initState();
    Future.microtask(
      () => ref.read(propertyNotifierProvider.notifier).loadProperties(),
    );
  }

  Future<void> _refresh(String? propertyId) async {
    await ref.read(propertyNotifierProvider.notifier).loadProperties();
    if (propertyId == null) return;
    ref.invalidate(landlordInvoicesProvider(propertyId));
    ref.invalidate(
      unappliedFundsProvider((propertyId: propertyId, tenantId: null)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final properties = ref.watch(propertiesProvider);
    final propertiesLoading = ref.watch(propertyLoadingProvider);
    final propertiesError = ref.watch(propertyErrorProvider);
    Property? selectedProperty;
    for (final property in properties) {
      if (property.id == _selectedPropertyId) {
        selectedProperty = property;
        break;
      }
    }
    selectedProperty ??= properties.isEmpty ? null : properties.first;
    final selectedPropertyId = selectedProperty?.id;
    final invoicesAsync = selectedPropertyId == null
        ? null
        : ref.watch(landlordInvoicesProvider(selectedPropertyId));
    final unappliedAsync = selectedPropertyId == null
        ? null
        : ref.watch(
            unappliedFundsProvider((
              propertyId: selectedPropertyId,
              tenantId: null,
            )),
          );

    return Scaffold(
      appBar: AppBar(title: const Text('Finance')),
      body: RefreshIndicator(
        onRefresh: () => _refresh(selectedPropertyId),
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            _PropertyScopeSection(
              properties: properties,
              selectedProperty: selectedProperty,
              isLoading: propertiesLoading,
              error: propertiesError,
              onChanged: (propertyId) {
                setState(() => _selectedPropertyId = propertyId);
              },
            ),
            const SizedBox(height: AppSpacing.lg),
            _UnappliedSection(asyncValue: unappliedAsync),
            const SizedBox(height: AppSpacing.lg),
            Text('Invoices', style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: AppSpacing.sm),
            if (invoicesAsync == null)
              const Text('Select a managed property to view its invoices.')
            else
              invoicesAsync.when(
                data: (invoices) => _InvoiceList(invoices: invoices),
                loading: () => const Padding(
                  padding: EdgeInsets.all(AppSpacing.md),
                  child: LinearProgressIndicator(),
                ),
                error: (e, _) => Text(
                  'Failed to load invoices: $e',
                  style: const TextStyle(color: Colors.red),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _PropertyScopeSection extends StatelessWidget {
  const _PropertyScopeSection({
    required this.properties,
    required this.selectedProperty,
    required this.isLoading,
    required this.error,
    required this.onChanged,
  });

  final List<Property> properties;
  final Property? selectedProperty;
  final bool isLoading;
  final String? error;
  final ValueChanged<String?> onChanged;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Managed property',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: AppSpacing.sm),
            if (properties.isNotEmpty)
              DropdownButtonFormField<String>(
                initialValue: selectedProperty?.id,
                decoration: const InputDecoration(labelText: 'Property'),
                items: properties
                    .map(
                      (property) => DropdownMenuItem(
                        value: property.id,
                        child: Text(
                          property.title,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    )
                    .toList(),
                onChanged: onChanged,
              )
            else if (isLoading)
              const LinearProgressIndicator()
            else
              Text(error ?? 'No managed properties are available.'),
          ],
        ),
      ),
    );
  }
}

class _UnappliedSection extends StatelessWidget {
  const _UnappliedSection({required this.asyncValue});
  final AsyncValue<List<UnappliedFundModel>>? asyncValue;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Unapplied funds',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: AppSpacing.sm),
            if (asyncValue == null)
              const Text('Select a managed property to view unapplied funds.')
            else
              asyncValue!.when(
                data: (funds) => funds.isEmpty
                    ? const Text('No overpayments on record.')
                    : Column(
                        children: funds
                            .map(
                              (f) => ListTile(
                                dense: true,
                                contentPadding: EdgeInsets.zero,
                                leading: const Icon(
                                  Icons.account_balance_wallet_outlined,
                                ),
                                title: Text(
                                  '${f.amount.toStringAsFixed(2)} ${f.currency}',
                                ),
                                subtitle: Text(
                                  f.tenantId == null
                                      ? 'Unassigned'
                                      : 'Tenant ${f.tenantId}',
                                ),
                              ),
                            )
                            .toList(),
                      ),
                loading: () => const LinearProgressIndicator(),
                error: (e, _) => Text(
                  'Failed to load: $e',
                  style: const TextStyle(color: Colors.red),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _InvoiceList extends StatelessWidget {
  const _InvoiceList({required this.invoices});
  final List<BillingInvoiceModel> invoices;

  @override
  Widget build(BuildContext context) {
    if (invoices.isEmpty) {
      return const Padding(
        padding: EdgeInsets.all(AppSpacing.md),
        child: Text('No invoices yet.'),
      );
    }
    return Card(
      child: Column(
        children: invoices
            .map(
              (inv) => ListTile(
                leading: const Icon(Icons.receipt_long_outlined),
                title: Text(
                  inv.invoiceNumber.isEmpty ? inv.id : inv.invoiceNumber,
                ),
                subtitle: Text('${inv.status} · due ${inv.dueDate}'),
                trailing: Text(
                  '${inv.amountOutstanding.toStringAsFixed(2)} ${inv.currency}',
                ),
                onTap: () => Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => InvoiceLedgerDetailPage(invoiceId: inv.id),
                  ),
                ),
              ),
            )
            .toList(),
      ),
    );
  }
}
