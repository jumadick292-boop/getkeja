// Reusable property classification selector (Task 15.1).
// Loads authoritative taxonomy from the backend and lets the provider pick
// listing intent, market category, property type (dynamically filtered) and
// intended audience. Preserves selections and validates combinations.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/widgets/design_widgets.dart';
import '../../../../l10n/generated/app_localizations.dart';
import '../state/classification_state.dart';

class PropertyClassification {
  const PropertyClassification({
    this.listingIntent,
    this.marketCategory,
    this.propertyTypeKey,
    this.intendedAudience,
  });

  final String? listingIntent;
  final String? marketCategory;
  final String? propertyTypeKey;
  final String? intendedAudience;

  bool get isValid =>
      listingIntent != null && marketCategory != null && propertyTypeKey != null;

  PropertyClassification copyWith({
    String? listingIntent,
    String? marketCategory,
    String? propertyTypeKey,
    String? intendedAudience,
    bool clearType = false,
  }) {
    return PropertyClassification(
      listingIntent: listingIntent ?? this.listingIntent,
      marketCategory: marketCategory ?? this.marketCategory,
      propertyTypeKey: clearType ? null : (propertyTypeKey ?? this.propertyTypeKey),
      intendedAudience: intendedAudience ?? this.intendedAudience,
    );
  }
}

class PropertyClassificationSelector extends ConsumerStatefulWidget {
  const PropertyClassificationSelector({
    super.key,
    required this.value,
    required this.onChanged,
  });

  final PropertyClassification value;
  final ValueChanged<PropertyClassification> onChanged;

  @override
  ConsumerState<PropertyClassificationSelector> createState() =>
      _PropertyClassificationSelectorState();
}

class _PropertyClassificationSelectorState
    extends ConsumerState<PropertyClassificationSelector> {
  @override
  Widget build(BuildContext context) {
    final async = ref.watch(classificationProvider);
    return async.when(
      loading: () => const AppListSkeleton(),
      error: (e, _) => AppNotice(type: NoticeType.error, message: '$e'),
      data: (data) => _build(context, data),
    );
  }

  Widget _build(BuildContext context, ClassificationData data) {
    final l10n = AppLocalizations.of(context)!;
    final types = widget.value.marketCategory != null
        ? data.typesForCategory(widget.value.marketCategory!)
        : <ClassificationType>[];
    // Task 16.7 — audience is selectable for every category, but only the
    // compatible options are offered. The current value is preserved even when
    // it becomes incompatible (never silently replaced); an inline warning asks
    // the provider to fix it before submitting.
    final allowedKeys =
        allowedAudienceKeys(widget.value.marketCategory, widget.value.listingIntent);
    final audiences = data.audiences
        .where((a) => allowedKeys.contains(a.key))
        .toList();
    final currentAudience = widget.value.intendedAudience;
    final audienceIncompatible = currentAudience != null &&
        currentAudience.isNotEmpty &&
        !allowedKeys.contains(currentAudience);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppSectionHeader(title: l10n.classification),
        DropdownButtonFormField<String>(
          value: widget.value.listingIntent,
          decoration: InputDecoration(labelText: l10n.listingIntent),
          items: data.intents
              .map((i) => DropdownMenuItem(value: i.key, child: Text(i.label)))
              .toList(),
          onChanged: (v) => widget.onChanged(widget.value.copyWith(listingIntent: v)),
        ),
        const AppSpacer(12),
        DropdownButtonFormField<String>(
          value: widget.value.marketCategory,
          decoration: InputDecoration(labelText: l10n.marketCategoryLabel),
          items: data.categories
              .map((c) => DropdownMenuItem(value: c.key, child: Text(c.label)))
              .toList(),
          onChanged: (v) => widget.onChanged(
            widget.value.copyWith(marketCategory: v, clearType: true),
          ),
        ),
        if (widget.value.marketCategory != null) ...[
          const AppSpacer(4),
          Text(
            data.categoryByKey(widget.value.marketCategory!)?.description ?? '',
            style: Theme.of(context).textTheme.labelSmall,
          ),
        ],
        const AppSpacer(12),
        DropdownButtonFormField<String>(
          value: widget.value.propertyTypeKey,
          decoration: InputDecoration(labelText: l10n.summaryPropertyType),
          items: types
              .map((t) => DropdownMenuItem(value: t.key, child: Text(t.label)))
              .toList(),
          onChanged: widget.value.marketCategory == null
              ? null
              : (v) => widget.onChanged(widget.value.copyWith(propertyTypeKey: v)),
        ),
        const AppSpacer(12),
        DropdownButtonFormField<String>(
          value: audienceIncompatible ? null : currentAudience,
          decoration: InputDecoration(labelText: l10n.intendedAudience),
          items: audiences
              .map((a) => DropdownMenuItem(value: a.key, child: Text(a.label)))
              .toList(),
          onChanged: (v) =>
              widget.onChanged(widget.value.copyWith(intendedAudience: v)),
        ),
        const AppSpacer(4),
        Text(
          l10n.intendedAudienceHelp,
          style: Theme.of(context).textTheme.labelSmall,
        ),
        if (audienceIncompatible) ...[
          const AppSpacer(4),
          AppNotice(
            message: l10n.intendedAudienceIncompatible,
            type: NoticeType.warning,
          ),
        ],
      ],
    );
  }
}