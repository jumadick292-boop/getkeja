library features.property_management.presentation.pages.property_inventory_page;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/property_management/data/datasources/inventory_remote_datasource.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/inventory_state.dart';

/// Provider inventory overview for a property (Task 15.6).
///
/// Shows sections (floors/blocks) and rentable/manageable units, with category
/// badges, lifecycle status and RMS linkage. Progressive: a simple property with
/// no inventory shows an empty state with a single "add unit" action; a
/// multi-unit or mixed-use building shows the full inventory.
class PropertyInventoryPage extends ConsumerStatefulWidget {
  const PropertyInventoryPage({super.key, required this.propertyId});

  final String propertyId;

  @override
  ConsumerState<PropertyInventoryPage> createState() =>
      _PropertyInventoryPageState();
}

class _PropertyInventoryPageState extends ConsumerState<PropertyInventoryPage> {
  final _labelController = TextEditingController();
  String _category = 'residential';
  String? _error;
  bool _submitting = false;

  static const _categories = <String>[
    'residential',
    'commercial',
    'student',
    'short_stay',
    'land',
  ];

  @override
  void dispose() {
    _labelController.dispose();
    super.dispose();
  }

  Future<void> _addUnit() async {
    final label = _labelController.text.trim();
    if (label.isEmpty) {
      setState(() => _error = 'Enter a unit label');
      return;
    }
    setState(() {
      _error = null;
      _submitting = true;
    });
    try {
      final ds = ref.read(inventoryRemoteDataSourceProvider);
      await ds.createUnit(
        propertyId: widget.propertyId,
        category: _category,
        label: label,
      );
      _labelController.clear();
      ref.invalidate(inventoryOverviewProvider(widget.propertyId));
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _archiveUnit(String unitId) async {
    try {
      final ds = ref.read(inventoryRemoteDataSourceProvider);
      await ds.updateUnit(unitId, status: 'archived');
      ref.invalidate(inventoryOverviewProvider(widget.propertyId));
    } catch (e) {
      setState(() => _error = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    final async = ref.watch(inventoryOverviewProvider(widget.propertyId));
    final l10n = AppLocalizations.of(context)!;
    return Scaffold(
      appBar: AppBar(title: Text(l10n.propertyInventory)),
      body: async.when(
        loading: () => const AppLoadingIndicator(),
        error: (e, _) => AppNotice(
          message: l10n.couldNotLoadInventory(e.toString()),
          type: NoticeType.error,
        ),
        data: (overview) => _buildContent(overview, l10n),
      ),
    );
  }

  Widget _buildContent(InventoryOverviewModel overview, AppLocalizations l10n) {
    return AppPageFrame(
      title: l10n.inventoryTitle,
      children: [
        AppCard(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                _stat(l10n.statTotal, overview.counts.total),
                _stat(l10n.statActive, overview.counts.active),
                _stat(l10n.statSections, overview.sections.length),
              ],
            ),
          ),
        ),
        const AppSpacer(16),
        if (overview.counts.byCategory.isNotEmpty) ...[
          AppSectionHeader(title: l10n.byCategory),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: overview.counts.byCategory.entries
                .map(
                  (e) => Chip(
                    label: Text('${e.key}: ${e.value}'),
                  ),
                )
                .toList(),
          ),
          const AppSpacer(16),
        ],
        AppSectionHeader(title: l10n.addUnit),
        AppTextField(
          controller: _labelController,
          label: l10n.unitLabel,
          hintText: l10n.unitLabelHint,
        ),
        const AppSpacer(8),
        DropdownButtonFormField<String>(
          value: _category,
          decoration: InputDecoration(labelText: l10n.categoryLabel),
          items: _categories
              .map((c) => DropdownMenuItem(value: c, child: Text(c)))
              .toList(),
          onChanged: (v) => setState(() => _category = v ?? 'residential'),
        ),
        if (_error != null) ...[
          const AppSpacer(8),
          AppNotice(message: _error!, type: NoticeType.error),
        ],
        const AppSpacer(12),
        PrimaryButton(
          label: _submitting ? l10n.addingUnit : l10n.addUnit,
          isLoading: _submitting,
          onPressed: _submitting ? null : _addUnit,
        ),
        const AppSpacer(16),
        AppSectionHeader(title: l10n.unitsLabel),
        if (overview.units.isEmpty)
          AppNotice(
            message: l10n.noInventoryUnits,
            type: NoticeType.info,
          )
        else
          ...overview.units.map((u) => _unitTile(u)),
      ],
    );
  }

  Widget _stat(String label, int value) {
    final cs = Theme.of(context).colorScheme;
    return Column(
      children: [
        Text(
          '$value',
          style: TextStyle(
            fontSize: 24,
            fontWeight: FontWeight.w700,
            color: cs.primary,
          ),
        ),
        Text(label, style: TextStyle(color: cs.onSurfaceVariant)),
      ],
    );
  }

  Widget _unitTile(InventoryUnitModel u) {
    final subtitle = <String>[
      u.category,
      if (u.unitType != null) u.unitType!,
      if (u.block != null) u.block!,
      if (u.floor != null) 'Floor ${u.floor}',
      if (u.isRmsLinked) 'RMS linked',
    ].join(' · ');
    return AppTile(
      title: u.label,
      subtitle: subtitle,
      trailing: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          _statusChip(u.status),
          IconButton(
            icon: const Icon(Icons.archive_outlined),
            tooltip: 'Archive',
            onPressed: u.status == 'archived' ? null : () => _archiveUnit(u.id),
          ),
        ],
      ),
    );
  }

  Widget _statusChip(String status) {
    final cs = Theme.of(context).colorScheme;
    final color = switch (status) {
      'active' => AppColors.success,
      'archived' || 'inactive' => cs.onSurfaceVariant,
      'maintenance' => AppColors.warning,
      _ => cs.primary,
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.15),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        status,
        style: TextStyle(color: color, fontSize: 12),
      ),
    );
  }
}