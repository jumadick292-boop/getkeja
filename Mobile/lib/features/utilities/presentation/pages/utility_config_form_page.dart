// Create/edit utility configuration (Task 14.7.1).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/utilities/data/models/utility_models.dart';
import 'package:get_keja_mobile/features/utilities/presentation/state/utilities_provider.dart';

const _arrangements = <String>[
  'landlord_included',
  'landlord_recharge',
  'tenant_direct',
  'shared_allocated',
  'property_specific',
];

class UtilityConfigFormPage extends ConsumerStatefulWidget {
  const UtilityConfigFormPage({super.key, required this.propertyId, this.configId});
  final String propertyId;
  final String? configId;

  @override
  ConsumerState<UtilityConfigFormPage> createState() => _UtilityConfigFormPageState();
}

class _UtilityConfigFormPageState extends ConsumerState<UtilityConfigFormPage> {
  final _start = TextEditingController();
  final _end = TextEditingController();
  final _notes = TextEditingController();
  String? _utilityType;
  String? _unitId;
  String _arrangement = 'landlord_included';
  bool _enabled = true;
  bool _includedInRent = false;
  bool _separatelyCharged = false;
  bool _landlordPays = false;
  bool _tenantPays = false;
  bool _shared = false;
  String _vacantUnitPolicy = 'hold';
  bool _tenancyDayProration = false;
  int _paymentTermsDays = 7;
  bool _saving = false;
  bool _initialized = false;

  bool get _isEdit => widget.configId != null;

  @override
  void dispose() {
    _start.dispose();
    _end.dispose();
    _notes.dispose();
    super.dispose();
  }

  void _seed(UtilityConfig c) {
    _utilityType = c.utilityType;
    _arrangement = c.responsibilityArrangement;
    _enabled = c.enabled;
    _includedInRent = c.includedInRent;
    _separatelyCharged = c.separatelyCharged;
    _landlordPays = c.landlordPaysProvider;
    _tenantPays = c.tenantPaysProvider;
    _shared = c.sharedAcrossUnits;
    _vacantUnitPolicy = c.vacantUnitPolicy ?? 'hold';
    _tenancyDayProration = c.tenancyDayProration;
    _paymentTermsDays = c.paymentTermsDays;
    _start.text = c.effectiveStart;
    _end.text = c.effectiveEnd ?? '';
    _notes.text = c.notes ?? '';
    _initialized = true;
  }

  Future<void> _save() async {
    final l = AppLocalizations.of(context)!;
    final start = _start.text.trim();
    final end = _end.text.trim();
    if (_utilityType == null || start.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.utilityType)));
      return;
    }
    if (end.isNotEmpty && end.compareTo(start) <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.effectiveEndDate)));
      return;
    }
    setState(() => _saving = true);
    final repo = ref.read(utilitiesRemoteDataSourceProvider);
    try {
      if (_isEdit) {
        await repo.update(widget.configId!, enabled: _enabled, responsibilityArrangement: _arrangement,
            effectiveStart: start, effectiveEnd: end.isEmpty ? null : end, notes: _notes.text.trim(),
            includedInRent: _includedInRent, separatelyCharged: _separatelyCharged,
            landlordPaysProvider: _landlordPays, tenantPaysProvider: _tenantPays, sharedAcrossUnits: _shared,
            vacantUnitPolicy: _vacantUnitPolicy, tenancyDayProration: _tenancyDayProration, paymentTermsDays: _paymentTermsDays);
      } else {
        await repo.create(propertyId: widget.propertyId, utilityType: _utilityType!, unitId: _unitId,
            responsibilityArrangement: _arrangement, effectiveStart: start, enabled: _enabled,
            effectiveEnd: end.isEmpty ? null : end, notes: _notes.text.trim(),
            includedInRent: _includedInRent, separatelyCharged: _separatelyCharged,
            landlordPaysProvider: _landlordPays, tenantPaysProvider: _tenantPays, sharedAcrossUnits: _shared,
            vacantUnitPolicy: _vacantUnitPolicy, tenancyDayProration: _tenancyDayProration, paymentTermsDays: _paymentTermsDays);
      }
      if (mounted) Navigator.of(context).pop();
    } catch (_) {
      if (mounted) setState(() => _saving = false);
    }
  }

  String _arrangementLabel(AppLocalizations l, String a) {
    switch (a) {
      case 'landlord_included':
        return l.arrangementLandlordIncluded;
      case 'landlord_recharge':
        return l.arrangementLandlordRecharge;
      case 'tenant_direct':
        return l.arrangementTenantDirect;
      case 'shared_allocated':
        return l.arrangementSharedAllocated;
      default:
        return l.arrangementPropertySpecific;
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context)!;
    final typesAsync = ref.watch(utilityTypesProvider);

    if (_isEdit && !_initialized) {
      return Scaffold(
        appBar: AppBar(title: Text(l.editUtility)),
        body: ref.watch(utilityConfigDetailProvider(widget.configId!)).when(
              data: (c) => _buildForm(context, l, typesAsync.asData?.value ?? <UtilityType>[], c),
              loading: () => Text(l.loading),
              error: (e, _) => Text('$e', style: const TextStyle(color: Colors.red)),
            ),
      );
    }
    return _buildForm(context, l, typesAsync.asData?.value ?? <UtilityType>[], null);
  }

  Widget _buildForm(BuildContext context, AppLocalizations l, List<UtilityType> types, UtilityConfig? existing) {
    if (existing != null && !_initialized) _seed(existing);
    final typeNames = <String, String>{for (final t in types) t.code: t.nameEn};
    return Scaffold(
      appBar: AppBar(title: Text(_isEdit ? l.editUtility : l.addUtility)),
      body: ListView(
        padding: const EdgeInsets.all(AppSpacing.md),
        children: [
          DropdownButtonFormField<String>(
            initialValue: _utilityType,
            decoration: InputDecoration(labelText: l.utilityType),
            items: types
                .map((t) => DropdownMenuItem(value: t.code, child: Text(typeNames[t.code] ?? t.code)))
                .toList(),
            onChanged: (v) => setState(() => _utilityType = v),
          ),
          const SizedBox(height: AppSpacing.sm),
          if (!_isEdit)
            DropdownButtonFormField<String>(
              initialValue: _unitId,
              decoration: InputDecoration(labelText: l.propertyLevel),
              items: (ref.watch(propertyUnitsProvider(widget.propertyId)).asData?.value ?? <UnitOption>[])
                  .map((u) => DropdownMenuItem(value: u.id, child: Text(u.unitNumber)))
                  .toList(),
              onChanged: (v) => setState(() => _unitId = v),
            ),
          const SizedBox(height: AppSpacing.sm),
          DropdownButtonFormField<String>(
            initialValue: _arrangement,
            decoration: InputDecoration(labelText: l.responsibilityArrangement),
            items: _arrangements.map((a) => DropdownMenuItem(value: a, child: Text(_arrangementLabel(l, a)))).toList(),
            onChanged: (v) => setState(() => _arrangement = v ?? 'landlord_included'),
          ),
          const SizedBox(height: AppSpacing.sm),
          TextField(controller: _start, decoration: InputDecoration(labelText: l.effectiveStartDate)),
          const SizedBox(height: AppSpacing.sm),
          TextField(controller: _end, decoration: InputDecoration(labelText: l.effectiveEndDate)),
          const SizedBox(height: AppSpacing.sm),
          SwitchListTile(value: _enabled, onChanged: (v) => setState(() => _enabled = v), title: Text(l.utilityEnabled)),
          if (_arrangement == 'property_specific') ...[
            SwitchListTile(value: _includedInRent, onChanged: (v) => setState(() => _includedInRent = v), title: Text(l.utilityIncludedInRent)),
            SwitchListTile(value: _separatelyCharged, onChanged: (v) => setState(() => _separatelyCharged = v), title: Text(l.utilitySeparatelyCharged)),
            SwitchListTile(value: _landlordPays, onChanged: (v) => setState(() => _landlordPays = v), title: Text(l.utilityLandlordPays)),
            SwitchListTile(value: _tenantPays, onChanged: (v) => setState(() => _tenantPays = v), title: Text(l.utilityTenantPays)),
            SwitchListTile(value: _shared, onChanged: (v) => setState(() => _shared = v), title: Text(l.utilityShared)),
          ],
          DropdownButtonFormField<String>(
            initialValue: _vacantUnitPolicy,
            decoration: const InputDecoration(labelText: 'Vacant-period responsibility'),
            items: const [
              DropdownMenuItem(value: 'owner', child: Text('Owner liability')),
              DropdownMenuItem(value: 'hold', child: Text('Hold for review')),
            ],
            onChanged: (v) => setState(() => _vacantUnitPolicy = v ?? 'hold'),
          ),
          SwitchListTile(
            value: _tenancyDayProration,
            onChanged: (v) => setState(() => _tenancyDayProration = v),
            title: const Text('Prorate utility charges by active tenancy days'),
          ),
          DropdownButtonFormField<int>(
            initialValue: _paymentTermsDays,
            decoration: const InputDecoration(labelText: 'Utility payment term (calendar days)'),
            items: const [7, 14, 30].map((days) => DropdownMenuItem(value: days, child: Text('$days days'))).toList(),
            onChanged: (v) => setState(() => _paymentTermsDays = v ?? 7),
          ),
          const SizedBox(height: AppSpacing.sm),
          TextField(controller: _notes, maxLines: 3, decoration: InputDecoration(labelText: l.utilityNotes)),
          const SizedBox(height: AppSpacing.lg),
          FilledButton(onPressed: _saving ? null : _save, child: Text(_saving ? l.loading : l.save)),
        ],
      ),
    );
  }
}