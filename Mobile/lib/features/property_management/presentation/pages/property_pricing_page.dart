library features.property_management.presentation.pages.property_pricing_page;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/inventory_state.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/pricing_form_logic.dart';

/// Provider advertised-pricing editor for a property (Task 15.7).
///
/// Category-aware: only relevant bases/frequencies are offered for the
/// property's category + listing intent (rent/sale). Configures the advertised
/// price, a security deposit charge and a couple of utility arrangements. This
/// is advertised pricing only — it never creates invoices, tenancies or
/// payments.
class PropertyPricingPage extends ConsumerStatefulWidget {
  const PropertyPricingPage({
    super.key,
    required this.propertyId,
    required this.category,
  });

  final String propertyId;
  final String category;

  @override
  ConsumerState<PropertyPricingPage> createState() =>
      _PropertyPricingPageState();
}

class _PropertyPricingPageState extends ConsumerState<PropertyPricingPage> {
  final _amountController = TextEditingController();
  final _depositController = TextEditingController();
  String _intent = 'rent';
  String _basis = 'per_property';
  String _frequency = 'monthly';
  String _currency = 'KES';
  bool _negotiable = false;
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _basis = defaultBasis(widget.category, _intent);
    _frequency = defaultFrequency(widget.category, _intent);
  }

  @override
  void dispose() {
    _amountController.dispose();
    _depositController.dispose();
    super.dispose();
  }

  void _onIntentChanged(String intent) {
    setState(() {
      _intent = intent;
      _basis = defaultBasis(widget.category, intent);
      _frequency = defaultFrequency(widget.category, intent);
    });
  }

  Future<void> _submit() async {
    final errors = validatePricingForm(
      category: widget.category,
      intent: _intent,
      amount: _amountController.text,
      basis: _basis,
      frequency: _frequency,
      currency: _currency,
      charges: _depositController.text.trim().isEmpty
          ? const <Map<String, dynamic>>[]
          : <Map<String, dynamic>>[
              <String, dynamic>{'amount': _depositController.text.trim()},
            ],
    );
    if (errors.isNotEmpty) {
      setState(() => _error = errors.join('; '));
      return;
    }
    setState(() {
      _error = null;
      _submitting = true;
    });
    try {
      final ds = ref.read(inventoryRemoteDataSourceProvider);
      final deposit = num.tryParse(_depositController.text.trim());
      await ds.createPricing(
        propertyId: widget.propertyId,
        subjectType: 'property',
        listingIntent: _intent,
        amount: num.parse(_amountController.text.trim()),
        currency: _currency,
        priceBasis: _basis,
        priceFrequency: _frequency,
        negotiable: _negotiable,
        charges: deposit == null
            ? null
            : <Map<String, dynamic>>[
                <String, dynamic>{
                  'type': 'security_deposit',
                  'amount': deposit,
                  'currency': _currency,
                  'mandatory': true,
                  'includedInPrice': false,
                },
              ],
      );
      _amountController.clear();
      _depositController.clear();
      ref.invalidate(propertyPricingProvider(widget.propertyId));
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bases = allowedBases(widget.category, _intent);
    final freqs = allowedFrequencies(widget.category, _intent);
    final preview = num.tryParse(_amountController.text.trim());
    final l10n = AppLocalizations.of(context)!;
    return Scaffold(
      appBar: AppBar(title: Text(l10n.advertisedPricing)),
      body: AppPageFrame(
        title: l10n.pricingTitle,
        children: [
          SegmentedButton<String>(
            segments: <ButtonSegment<String>>[
              ButtonSegment<String>(value: 'rent', label: Text(l10n.pricingRent)),
              ButtonSegment<String>(value: 'sale', label: Text(l10n.pricingSale)),
            ],
            selected: <String>{_intent},
            onSelectionChanged: (s) => _onIntentChanged(s.first),
          ),
          const AppSpacer(12),
          AppTextField(
            controller: _amountController,
            label: l10n.advertisedAmount,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
          ),
          const AppSpacer(8),
          DropdownButtonFormField<String>(
            value: _basis,
            decoration: InputDecoration(labelText: l10n.pricingBasis),
            items: bases
                .map((b) => DropdownMenuItem(value: b, child: Text(b)))
                .toList(),
            onChanged: (v) => setState(() => _basis = v ?? _basis),
          ),
          const AppSpacer(8),
          DropdownButtonFormField<String>(
            value: _frequency,
            decoration: InputDecoration(labelText: l10n.frequency),
            items: freqs
                .map((f) => DropdownMenuItem(value: f, child: Text(f)))
                .toList(),
            onChanged: (v) => setState(() => _frequency = v ?? _frequency),
          ),
          const AppSpacer(8),
          AppTextField(
            controller: _depositController,
            label: l10n.securityDepositOptional,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
          ),
          const AppSpacer(8),
          SwitchListTile(
            value: _negotiable,
            title: Text(l10n.negotiable),
            onChanged: (v) => setState(() => _negotiable = v),
          ),
          if (preview != null) ...[
            const AppSpacer(8),
            AppNotice(
              message: formatPriceLabel(
                amount: preview,
                frequency: _frequency,
                currency: _currency,
                basis: _basis,
              ),
              type: NoticeType.info,
            ),
          ],
          if (_error != null) ...[
            const AppSpacer(8),
            AppNotice(message: _error!, type: NoticeType.error),
          ],
          const AppSpacer(12),
          PrimaryButton(
            label: _submitting ? 'Saving…' : 'Save price',
            isLoading: _submitting,
            onPressed: _submitting ? null : _submit,
          ),
        ],
      ),
    );
  }
}