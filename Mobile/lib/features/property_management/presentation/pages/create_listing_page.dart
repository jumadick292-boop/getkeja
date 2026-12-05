library features.property_management.presentation.pages.create_listing_page;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/property_management/domain/entities/property.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/pricing_form_logic.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';
import 'package:get_keja_mobile/features/property_management/domain/property_form_sections.dart';
import 'package:get_keja_mobile/features/property_management/presentation/widgets/publication_error_notice.dart';
import 'package:get_keja_mobile/features/moderation/presentation/widgets/provider_rejection_notice.dart';

/// Provider-facing create/edit listing workflow (Task 16.3).
///
/// When [existing] is provided the page operates in edit mode: the property,
/// scope, pricing and other details are prefilled and the primary action
/// updates the listing instead of creating a new draft.
class CreateListingPage extends ConsumerStatefulWidget {
  const CreateListingPage({super.key, this.existing});

  final PropertyListing? existing;

  bool get isEdit => existing != null;

  @override
  ConsumerState<CreateListingPage> createState() => _CreateListingPageState();
}

class _CreateListingPageState extends ConsumerState<CreateListingPage> {
  final _formKey = GlobalKey<FormState>();
  final _titleController = TextEditingController();
  final _rentController = TextEditingController();
  final _depositController = TextEditingController();
  final _descriptionController = TextEditingController();
  final _pricingAmountController = TextEditingController();

  String? _propertyId;
  String? _unitId;
  String? _studentRoomId;
  String? _studentBedId;
  Property? _selectedProperty;
  ListingScope _scope = ListingScope.property;
  bool _furnished = false;

  // Structured advertised pricing (Task 16.6). Opt-in so existing create/edit
  // flows are unchanged unless the provider configures a price.
  bool _pricingEnabled = false;
  String _pricingIntent = 'rent';
  String _pricingBasis = 'per_property';
  String _pricingFrequency = 'monthly';
  bool _pricingNegotiable = false;
  String? _existingPricingId;
  bool _pricingRemoved = false;
  String? _pricingNote;
  String? _pricingError;

  bool _created = false;
  String? _createdListingId;
  String? _publishError;
  bool _inventoryLoaded = false;
  final GlobalKey _scopeKey = GlobalKey();
  final GlobalKey _pricingKey = GlobalKey();

  @override
  void initState() {
    super.initState();
    final existing = widget.existing;
    if (existing != null) {
      _propertyId = existing.propertyId;
      _scope = existing.scope;
      _unitId = existing.unitId;
      _studentRoomId = existing.studentRoomId;
      _studentBedId = existing.studentBedId;
      _titleController.text = existing.title;
      _rentController.text =
          existing.rentAmount != null ? existing.rentAmount!.toStringAsFixed(0) : '';
      _depositController.text = existing.depositAmount > 0
          ? existing.depositAmount.toStringAsFixed(0)
          : '';
      _descriptionController.text = existing.description ?? '';
      _furnished = existing.furnished;
    }
    Future.microtask(_bootstrap);
  }

  Future<void> _bootstrap() async {
    final notifier = ref.read(propertyNotifierProvider.notifier);
    await notifier.loadProperties();
    if (_propertyId != null) {
      await _loadInventory();
    }
    if (mounted && _propertyId != null) {
      final match = ref
          .read(propertiesProvider)
          .where((p) => p.id == _propertyId)
          .toList();
      setState(() {
        _selectedProperty = match.isNotEmpty ? match.first : _selectedProperty;
      });
      _applyDefaultPricingIntent();
      if (widget.isEdit) {
        await _loadExistingPricing();
      }
    }
  }

  /// The pricing category for the selected property, normalised to the
  /// taxonomy keys used by [allowedBases] / [allowedFrequencies].
  String get _pricingCategory {
    final raw = _selectedProperty?.marketCategory ??
        _selectedProperty?.propertyTypeKey ??
        _selectedProperty?.propertyType ??
        'residential';
    final value = raw.toLowerCase();
    if (value.contains('student')) return 'student';
    if (value.contains('commercial')) return 'commercial';
    if (value.contains('short')) return 'short_stay';
    if (value.contains('land')) return 'land';
    return 'residential';
  }

  void _applyDefaultPricingIntent() {
    final sale = (_selectedProperty?.listingIntent ?? '').toLowerCase() == 'sale';
    _pricingIntent = sale ? 'sale' : 'rent';
    _pricingBasis = defaultBasis(_pricingCategory, _pricingIntent);
    _pricingFrequency = defaultFrequency(_pricingCategory, _pricingIntent);
  }

  void _onPricingIntentChanged(String intent) {
    setState(() {
      _pricingIntent = intent;
      _pricingBasis = defaultBasis(_pricingCategory, intent);
      _pricingFrequency = defaultFrequency(_pricingCategory, intent);
      _pricingError = null;
    });
  }

  /// Prefill the structured price that matches this listing's scope + intent
  /// (edit mode). Best-effort: a load failure leaves the form in create mode.
  Future<void> _loadExistingPricing() async {
    if (_propertyId == null) return;
    try {
      final rows = await ref
          .read(propertyRepositoryProvider)
          .getPropertyPricing(_propertyId!);
      final subject = await _resolvePricingSubject();
      Map<String, dynamic>? match;
      for (final row in rows) {
        if (row['status'] != null && row['status'] != 'active') continue;
        if (row['listingIntent'] != _pricingIntent) continue;
        if ((row['subjectType'] ?? 'property') != subject.subjectType) continue;
        final rowSubject = row['subjectId'] as String?;
        if (rowSubject != subject.subjectId) continue;
        match = row;
        break;
      }
      if (match != null && mounted) {
        final found = match;
        setState(() {
          _existingPricingId = found['id'] as String?;
          _pricingEnabled = true;
          _pricingRemoved = false;
          _pricingAmountController.text =
              (found['amount'] as num?)?.toStringAsFixed(0) ?? '';
          _pricingBasis = found['priceBasis'] as String? ?? _pricingBasis;
          _pricingFrequency =
              found['priceFrequency'] as String? ?? _pricingFrequency;
          _pricingNegotiable = found['negotiable'] as bool? ?? false;
        });
      }
    } catch (_) {
      if (mounted) {
        final l10n = AppLocalizations.of(context)!;
        setState(() => _pricingNote = l10n.pricingLoadFailedNote);
      }
    }
  }

  /// Resolve the pricing subject (type + id) for the current scope. Returns
  /// null when a unit scope cannot be mapped to an inventory unit.
  Future<({String subjectType, String? subjectId})> _resolvePricingSubject() async {
    switch (_scope) {
      case ListingScope.unit:
        final inventoryId = await ref
            .read(propertyRepositoryProvider)
            .resolveInventoryUnitId(
              propertyId: _propertyId!,
              rmsUnitId: _unitId!,
            );
        return (subjectType: 'inventory_unit', subjectId: inventoryId);
      case ListingScope.room:
        return (subjectType: 'student_room', subjectId: _studentRoomId);
      case ListingScope.bed:
        return (subjectType: 'student_bed', subjectId: _studentBedId);
      case ListingScope.property:
        return (subjectType: 'property', subjectId: null);
    }
  }

  @override
  void dispose() {
    _titleController.dispose();
    _rentController.dispose();
    _depositController.dispose();
    _descriptionController.dispose();
    _pricingAmountController.dispose();
    super.dispose();
  }

  Future<void> _loadInventory() async {
    if (_propertyId == null) return;
    final notifier = ref.read(propertyNotifierProvider.notifier);
    await notifier.loadUnits(propertyId: _propertyId);
    await notifier.loadStudentInventory(propertyId: _propertyId!);
    if (!mounted) return;
    final match = ref
        .read(propertiesProvider)
        .where((p) => p.id == _propertyId)
        .toList();
    setState(() {
      _inventoryLoaded = true;
      _selectedProperty = match.isNotEmpty ? match.first : _selectedProperty;
    });
    if (!widget.isEdit) {
      _applyDefaultPricingIntent();
    }
  }

  List<PropertyUnit> get _units => ref.read(unitsProvider);
  List<StudentRoomOption> get _rooms => ref.read(studentRoomsProvider);
  List<StudentBedOption> get _beds => ref.read(studentBedsProvider);

  /// Scopes that are valid for the selected property's actual inventory.
  List<ListingScope> get _availableScopes {
    final scopes = <ListingScope>[ListingScope.property];
    if (_units.isNotEmpty) scopes.add(ListingScope.unit);
    if (_rooms.isNotEmpty) scopes.add(ListingScope.room);
    if (_beds.isNotEmpty) scopes.add(ListingScope.bed);
    return scopes;
  }

  bool _scopeRefMissing() {
    switch (_scope) {
      case ListingScope.unit:
        return _unitId != null &&
            !_units.any((u) => u.id == _unitId);
      case ListingScope.room:
        return _studentRoomId != null &&
            !_rooms.any((r) => r.id == _studentRoomId);
      case ListingScope.bed:
        return _studentBedId != null &&
            !_beds.any((b) => b.id == _studentBedId);
      case ListingScope.property:
        return false;
    }
  }

  void _selectScope(ListingScope scope) {
    setState(() {
      _scope = scope;
      // Enforce mutual exclusivity: only the chosen scope keeps a reference.
      if (scope != ListingScope.unit) _unitId = null;
      if (scope != ListingScope.room) _studentRoomId = null;
      if (scope != ListingScope.bed) _studentBedId = null;
      _publishError = null;
    });
  }

  String _scopeLabel(AppLocalizations l10n, ListingScope scope) {
    switch (scope) {
      case ListingScope.property:
        return l10n.scopeProperty;
      case ListingScope.unit:
        return l10n.scopeUnit;
      case ListingScope.room:
        return l10n.scopeRoom;
      case ListingScope.bed:
        return l10n.scopeBed;
    }
  }

  String? _validateScope() {
    final l10n = AppLocalizations.of(context)!;
    switch (_scope) {
      case ListingScope.unit:
        if (_unitId == null || _unitId!.isEmpty) return l10n.selectUnitValidation;
      case ListingScope.room:
        if (_studentRoomId == null || _studentRoomId!.isEmpty) {
          return l10n.selectRoomValidation;
        }
      case ListingScope.bed:
        if (_studentBedId == null || _studentBedId!.isEmpty) {
          return l10n.selectBedValidation;
        }
      case ListingScope.property:
        break;
    }
    return null;
  }

  Map<String, String?> _scopePayload() {
    return <String, String?>{
      'unitId': _scope == ListingScope.unit ? _unitId : null,
      'studentRoomId': _scope == ListingScope.room ? _studentRoomId : null,
      'studentBedId': _scope == ListingScope.bed ? _studentBedId : null,
    };
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    final scopeError = _validateScope();
    if (scopeError != null) {
      setState(() => _publishError = scopeError);
      return;
    }
    final l10n = AppLocalizations.of(context)!;
    // Validate the structured price up-front so we never persist a listing with
    // an invalid advertised price.
    if (_pricingEnabled && !_pricingRemoved) {
      final errors = validatePricingForm(
        category: _pricingCategory,
        intent: _pricingIntent,
        amount: _pricingAmountController.text,
        basis: _pricingBasis,
        frequency: _pricingFrequency,
      );
      if (errors.isNotEmpty) {
        setState(() => _pricingError = l10n.pricingValidationFailed);
        return;
      }
    }
    final rent = double.tryParse(_rentController.text.trim());
    final deposit = double.tryParse(_depositController.text.trim());
    if (rent == null) return;
    final payload = _scopePayload();
    final description = _descriptionController.text.trim().isEmpty
        ? null
        : _descriptionController.text.trim();

    if (widget.isEdit) {
      final updatedId = await ref
          .read(propertyNotifierProvider.notifier)
          .updateListing(
            listingId: widget.existing!.id,
            title: _titleController.text.trim(),
            rentAmount: rent,
            depositAmount: deposit,
            description: description,
            unitId: payload['unitId'],
            studentRoomId: payload['studentRoomId'],
            studentBedId: payload['studentBedId'],
            clearUnit: _scope != ListingScope.unit &&
                widget.existing!.unitId != null,
            clearRoom: _scope != ListingScope.room &&
                widget.existing!.studentRoomId != null,
            clearBed: _scope != ListingScope.bed &&
                widget.existing!.studentBedId != null,
          );
      if (updatedId == null) return;
      final pricingOk = await _persistPricing();
      if (pricingOk && mounted) {
        context.pop();
      }
      return;
    }

    final success = await ref
        .read(propertyNotifierProvider.notifier)
        .createListing(
          propertyId: _propertyId!,
          title: _titleController.text.trim(),
          rentAmount: rent,
          depositAmount: deposit,
          unitId: payload['unitId'],
          studentRoomId: payload['studentRoomId'],
          studentBedId: payload['studentBedId'],
          description: description,
        );
    if (success && mounted) {
      final listing = ref.read(listingsProvider).lastWhere(
            (l) => l.propertyId == _propertyId,
            orElse: () => throw Exception('listing not found'),
          );
      // Persist the advertised price after the draft exists (best-effort: a
      // pricing failure must not discard the created draft).
      await _persistPricing();
      if (mounted) {
        setState(() {
          _created = true;
          _createdListingId = listing.id;
          _publishError = null;
        });
      }
    }
  }

  /// Create/update/remove the structured advertised price for the current
  /// listing. Returns true when pricing is in a good state (or not configured),
  /// false when a configured price could not be persisted. Surfaces partial
  /// failures via [_pricingNote] / [_pricingError] without throwing.
  Future<bool> _persistPricing() async {
    final l10n = AppLocalizations.of(context)!;
    final repo = ref.read(propertyRepositoryProvider);
    setState(() {
      _pricingError = null;
      _pricingNote = null;
    });
    if (!_pricingEnabled) return true;

    // Explicit removal of a previously configured price.
    if (_pricingRemoved) {
      final id = _existingPricingId;
      if (id == null) return true;
      try {
        await repo.deletePricing(id);
        if (mounted) setState(() => _existingPricingId = null);
        return true;
      } catch (_) {
        if (mounted) setState(() => _pricingError = l10n.pricingSaveFailed);
        return false;
      }
    }

    final subject = await _resolvePricingSubject();
    if (subject.subjectId == null && subject.subjectType != 'property') {
      // Unit scope not linked to inventory — cannot set a structured price.
      if (mounted) setState(() => _pricingNote = l10n.pricingUnitNoInventoryNote);
      return true;
    }
    final amount = num.tryParse(_pricingAmountController.text.trim());
    if (amount == null) {
      if (mounted) setState(() => _pricingError = l10n.pricingValidationFailed);
      return false;
    }
    try {
      if (_existingPricingId != null) {
        await repo.updatePricing(
          _existingPricingId!,
          amount: amount,
          priceBasis: _pricingBasis,
          priceFrequency: _pricingFrequency,
          negotiable: _pricingNegotiable,
        );
      } else {
        final created = await repo.createPricing(
          propertyId: _propertyId!,
          subjectType: subject.subjectType,
          subjectId: subject.subjectId,
          listingIntent: _pricingIntent,
          amount: amount,
          priceBasis: _pricingBasis,
          priceFrequency: _pricingFrequency,
          negotiable: _pricingNegotiable,
        );
        if (mounted) setState(() => _existingPricingId = created['id'] as String?);
      }
      if (mounted) setState(() => _pricingNote = l10n.pricingSavedNote);
      return true;
    } catch (_) {
      if (mounted) setState(() => _pricingError = l10n.pricingSaveFailed);
      return false;
    }
  }

  void _navigateToSection(PublicationSection section) {
    final l10n = AppLocalizations.of(context)!;
    // Listing-level fixes stay on this form and scroll to the relevant section.
    if (section == PublicationSection.pricing) {
      _scrollTo(_pricingKey);
      return;
    }
    if (section == PublicationSection.inventory) {
      _scrollTo(_scopeKey);
      return;
    }
    // Property-level fixes open the property form at the requested section.
    final propertySection = switch (section) {
      PublicationSection.classification => PropertyFormSection.classification,
      PublicationSection.location => PropertyFormSection.location,
      PublicationSection.land => PropertyFormSection.land,
      _ => PropertyFormSection.classification,
    };
    final propertyId = _propertyId;
    if (propertyId == null) {
      setState(() => _publishError = l10n.saveDraftFirst);
      return;
    }
    context.push('/landlord/properties/$propertyId/edit?section=${propertySection.name}');
  }

  void _scrollTo(GlobalKey key) {
    final ctx = key.currentContext;
    if (ctx == null) return;
    Scrollable.ensureVisible(ctx, alignment: 0.1, duration: const Duration(milliseconds: 300));
  }

  Future<void> _publish() async {
    if (_createdListingId == null) return;
    setState(() => _publishError = null);
    final success = await ref
        .read(propertyNotifierProvider.notifier)
        .publishListing(listingId: _createdListingId!);
    if (success && mounted) {
      context.pop();
    } else if (mounted) {
      // Backend is authoritative: keep the draft and surface the reason.
      final l10n = AppLocalizations.of(context)!;
      setState(() {
        _publishError = ref.read(propertyErrorProvider) ??
            l10n.publishRejectedFallback;
      });
    }
  }

  // Task 16.8 — edit-mode status transitions.
  Future<void> _statusAction(String action) async {
    final id = widget.existing?.id;
    if (id == null) return;
    final l10n = AppLocalizations.of(context)!;
    final ok = await ref
        .read(propertyNotifierProvider.notifier)
        .setListingStatus(listingId: id, action: action);
    if (ok && mounted) {
      context.pop();
    } else if (mounted) {
      setState(() {
        _publishError = ref.read(propertyErrorProvider) ?? l10n.publishRejectedFallback;
      });
    }
  }

  Future<void> _submitForReview() async {
    final id = widget.existing?.id;
    if (id == null) return;
    final l10n = AppLocalizations.of(context)!;
    final ok = await ref
        .read(propertyNotifierProvider.notifier)
        .submitListingForReview(listingId: id);
    if (ok && mounted) {
      context.pop();
    } else if (mounted) {
      setState(() {
        _publishError = ref.read(propertyErrorProvider) ?? l10n.publishRejectedFallback;
      });
    }
  }

  Future<void> _delete() async {
    final id = widget.existing?.id;
    if (id == null) return;
    final l10n = AppLocalizations.of(context)!;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.deleteListing),
        content: Text(l10n.deleteListingConfirm),
        actions: [
          TextButton(
            onPressed: () => context.pop(false),
            child: Text(l10n.cancel),
          ),
          TextButton(
            onPressed: () => context.pop(true),
            child: Text(l10n.delete),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    final ok = await ref
        .read(propertyNotifierProvider.notifier)
        .deleteListing(listingId: id);
    if (ok && mounted) context.pop();
  }

  @override
  Widget build(BuildContext context) {
    final isLoading = ref.watch(propertyLoadingProvider);
    final error = ref.watch(propertyErrorProvider);
    final properties = ref.watch(propertiesProvider);
    final units = ref.watch(unitsProvider);
    final rooms = ref.watch(studentRoomsProvider);
    final beds = ref.watch(studentBedsProvider);
    final notifier = ref.read(propertyNotifierProvider.notifier);
    final l10n = AppLocalizations.of(context)!;

    final scopes = _availableScopes;
    final effectiveScope =
        scopes.contains(_scope) ? _scope : ListingScope.property;

    return Scaffold(
      appBar: AppBar(
        title: Text(widget.isEdit ? l10n.editListing : l10n.newListing),
        leading: IconButton(
          icon: const Icon(Icons.chevron_left_rounded),
          onPressed: () => context.pop(),
        ),
      ),
      body: SafeArea(
        child: Form(
          key: _formKey,
          child: SingleChildScrollView(
            padding: AppSpacing.screenPadding,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (error != null)
                  AppNotice(
                    message: error,
                    type: NoticeType.error,
                    onDismiss: notifier.clearError,
                  ),
                if (widget.existing != null && widget.existing!.status == 'rejected') ...[
                  ProviderRejectionNotice(listingId: widget.existing!.id),
                ],
                if (_publishError != null) ...[
                  PublicationErrorNotice(
                    error: ref.watch(propertyNotifierProvider).publicationError,
                    l10n: l10n,
                    onNavigate: _navigateToSection,
                  ),
                  if (ref.watch(propertyNotifierProvider).publicationError == null)
                    AppNotice(
                      message: _publishError!,
                      type: NoticeType.error,
                    ),
                  const SizedBox(height: AppSpacing.sm),
                ],
                Text(l10n.selectProperty, style: AppTypography.labelMedium),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  isExpanded: true,
                  decoration: InputDecoration(labelText: l10n.propertyLabel),
                  value: _propertyId,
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
                  onChanged: widget.isEdit
                      ? null
                      : (value) async {
                          setState(() {
                            _propertyId = value;
                            _unitId = null;
                            _studentRoomId = null;
                            _studentBedId = null;
                            _scope = ListingScope.property;
                            _created = false;
                            _createdListingId = null;
                            _selectedProperty = null;
                            _inventoryLoaded = false;
                          });
                          await _loadInventory();
                        },
                  validator: (value) {
                    if (value == null || value.isEmpty) {
                      return l10n.selectProperty;
                    }
                    return null;
                  },
                ),
                const SizedBox(height: 16),
                if (_propertyId != null && _selectedProperty != null) ...[
                  _PropertySummary(property: _selectedProperty!),
                  const SizedBox(height: 16),
                  Text(l10n.listingScope, style: AppTypography.labelMedium),
                  const SizedBox(height: 8),
                  Container(
                    key: _scopeKey,
                    child: Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: scopes.map((scope) {
                        final selected = effectiveScope == scope;
                        return ChoiceChip(
                          label: Text(_scopeLabel(l10n, scope)),
                          selected: selected,
                          onSelected: (_) => _selectScope(scope),
                        );
                      }).toList(),
                    ),
                  ),
                  const SizedBox(height: 16),
                  if (!_inventoryLoaded)
                    Text(
                      l10n.loadingInventory,
                      style: AppTypography.bodySmall,
                    )
                  else
                    _ScopeSelector(
                      scope: effectiveScope,
                      units: units,
                      rooms: rooms,
                      beds: beds,
                      unitId: _unitId,
                      roomId: _studentRoomId,
                      bedId: _studentBedId,
                      onUnitSelected: (value) =>
                          setState(() => _unitId = value),
                      onRoomSelected: (value) =>
                          setState(() => _studentRoomId = value),
                      onBedSelected: (value) =>
                          setState(() => _studentBedId = value),
                    ),
                  if (_scopeRefMissing()) ...[
                    const SizedBox(height: 8),
                    AppNotice(
                      message: l10n.deletedInventoryWarning,
                      type: NoticeType.warning,
                    ),
                  ],
                  const SizedBox(height: 16),
                ],
                AppTextField(
                  controller: _titleController,
                  label: l10n.listingTitle,
                  hintText: l10n.listingTitleHint,
                  validator: (value) {
                    if (value == null || value.trim().isEmpty) {
                      return l10n.titleRequired;
                    }
                    return null;
                  },
                ),
                const SizedBox(height: 16),
                AppTextField(
                  controller: _rentController,
                  label: l10n.monthlyRentKes,
                  hintText: l10n.rentHint,
                  keyboardType: TextInputType.number,
                  validator: (value) {
                    if (value == null || value.trim().isEmpty) {
                      return l10n.rentRequired;
                    }
                    return null;
                  },
                ),
                const SizedBox(height: 16),
                AppTextField(
                  controller: _depositController,
                  label: l10n.depositKes,
                  hintText: l10n.depositHint,
                  keyboardType: TextInputType.number,
                ),
                const SizedBox(height: 16),
                AppTextField(
                  controller: _descriptionController,
                  label: l10n.description,
                  hintText: l10n.descriptionHint,
                  maxLines: 3,
                ),
                const SizedBox(height: 8),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(l10n.furnished),
                  value: _furnished,
                  onChanged: (value) => setState(() => _furnished = value),
                ),
                if (_propertyId != null && _selectedProperty != null) ...[
                  const SizedBox(height: 16),
                  SwitchListTile(
                    key: _pricingKey,
                    contentPadding: EdgeInsets.zero,
                    title: Text(l10n.pricingConfigureTitle),
                    subtitle: Text(l10n.pricingConfigureSubtitle),
                    value: _pricingEnabled,
                    onChanged: (value) => setState(() {
                      _pricingEnabled = value;
                      _pricingError = null;
                    }),
                  ),
                  if (_pricingEnabled) ...[
                    const SizedBox(height: 8),
                    Text(l10n.pricingIntentLabel,
                        style: AppTypography.labelMedium),
                    const SizedBox(height: 8),
                    SegmentedButton<String>(
                      segments: <ButtonSegment<String>>[
                        ButtonSegment<String>(
                            value: 'rent', label: Text(l10n.pricingRent)),
                        ButtonSegment<String>(
                            value: 'sale', label: Text(l10n.pricingSale)),
                      ],
                      selected: <String>{_pricingIntent},
                      onSelectionChanged: (s) =>
                          _onPricingIntentChanged(s.first),
                    ),
                    const SizedBox(height: 8),
                    AppTextField(
                      controller: _pricingAmountController,
                      label: l10n.advertisedAmount,
                      keyboardType:
                          const TextInputType.numberWithOptions(decimal: true),
                    ),
                    const SizedBox(height: 8),
                    DropdownButtonFormField<String>(
                      value: _pricingBasis,
                      decoration:
                          InputDecoration(labelText: l10n.pricingBasis),
                      items: allowedBases(_pricingCategory, _pricingIntent)
                          .map((b) =>
                              DropdownMenuItem(value: b, child: Text(b)))
                          .toList(),
                      onChanged: (v) =>
                          setState(() => _pricingBasis = v ?? _pricingBasis),
                    ),
                    const SizedBox(height: 8),
                    DropdownButtonFormField<String>(
                      value: _pricingFrequency,
                      decoration: InputDecoration(labelText: l10n.frequency),
                      items: allowedFrequencies(
                              _pricingCategory, _pricingIntent)
                          .map((f) =>
                              DropdownMenuItem(value: f, child: Text(f)))
                          .toList(),
                      onChanged: (v) => setState(
                          () => _pricingFrequency = v ?? _pricingFrequency),
                    ),
                    const SizedBox(height: 8),
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(l10n.negotiable),
                      value: _pricingNegotiable,
                      onChanged: (v) =>
                          setState(() => _pricingNegotiable = v),
                    ),
                    if (_existingPricingId != null)
                      CheckboxListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(l10n.pricingRemoveLabel),
                        value: _pricingRemoved,
                        onChanged: (v) =>
                            setState(() => _pricingRemoved = v ?? false),
                      ),
                  ],
                  if (_pricingNote != null) ...[
                    const SizedBox(height: 8),
                    AppNotice(
                        message: _pricingNote!, type: NoticeType.info),
                  ],
                  if (_pricingError != null) ...[
                    const SizedBox(height: 8),
                    AppNotice(
                        message: _pricingError!, type: NoticeType.error),
                  ],
                ],
                const SizedBox(height: 24),
                if (!widget.isEdit && !_created)
                  PrimaryButton(
                    label: l10n.createAsDraft,
                    isLoading: isLoading,
                    onPressed: isLoading ? null : _submit,
                  )
                else if (!widget.isEdit && _created)
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      AppNotice(
                        message: l10n.listingCreatedDraft,
                        type: NoticeType.info,
                      ),
                      const SizedBox(height: AppSpacing.md),
                      PrimaryButton(
                        label: l10n.publishListing,
                        isLoading: isLoading,
                        onPressed: isLoading ? null : _publish,
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      OutlinedButton(
                        onPressed: isLoading ? null : () => context.pop(),
                        child: Text(l10n.backToListings),
                      ),
                    ],
                  )
                else
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (widget.existing != null) ...[
                        if (widget.existing!.status == 'rejected')
                          AppNotice(
                            message: l10n.rejectedListingNotice,
                            type: NoticeType.warning,
                          ),
                        if (widget.existing!.status == 'pending_review')
                          AppNotice(
                            message: l10n.pendingReviewNotice,
                            type: NoticeType.info,
                          ),
                        Wrap(
                          spacing: AppSpacing.sm,
                          runSpacing: AppSpacing.sm,
                          children: [
                            if (widget.existing!.status == 'draft' ||
                                widget.existing!.status == 'rejected')
                              OutlinedButton(
                                onPressed: isLoading ? null : _submitForReview,
                                child: Text(l10n.submitForReview),
                              ),
                            if (widget.existing!.status == 'draft' ||
                                widget.existing!.status == 'rejected')
                              OutlinedButton(
                                onPressed: isLoading ? null : () => _statusAction('publish'),
                                child: Text(l10n.publishListing),
                              ),
                            if (widget.existing!.status == 'published')
                              OutlinedButton(
                                onPressed: isLoading ? null : () => _statusAction('pause'),
                                child: Text(l10n.unpublish),
                              ),
                            if (widget.existing!.status == 'paused')
                              OutlinedButton(
                                onPressed: isLoading ? null : () => _statusAction('resume'),
                                child: Text(l10n.resume),
                              ),
                            OutlinedButton(
                              onPressed: isLoading ? null : _delete,
                              child: Text(l10n.delete),
                            ),
                          ],
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],
                      PrimaryButton(
                        label: l10n.saveChanges,
                        isLoading: isLoading,
                        onPressed: isLoading ? null : _submit,
                      ),
                    ],
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _PropertySummary extends StatelessWidget {
  const _PropertySummary({required this.property});

  final Property property;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final classification = property.marketCategory ??
        property.propertyTypeKey ??
        property.propertyType;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(l10n.propertyDetails, style: AppTypography.labelMedium),
            const SizedBox(height: AppSpacing.sm),
            Text('${l10n.addressLabel}: ${property.locationLabel}',
                style: AppTypography.bodyMedium),
            const SizedBox(height: AppSpacing.xs),
            Text('${l10n.classificationLabel}: $classification',
                style: AppTypography.bodySmall.copyWith(
                  color: AppColors.mutedText,
                )),
            if (property.latitude != null && property.longitude != null) ...[
              const SizedBox(height: AppSpacing.xs),
              Text(
                '${l10n.mapLabel}: ${property.latitude!.toStringAsFixed(4)}, ${property.longitude!.toStringAsFixed(4)}',
                style: AppTypography.bodySmall.copyWith(
                  color: AppColors.mutedText,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _ScopeSelector extends StatelessWidget {
  const _ScopeSelector({
    required this.scope,
    required this.units,
    required this.rooms,
    required this.beds,
    required this.unitId,
    required this.roomId,
    required this.bedId,
    required this.onUnitSelected,
    required this.onRoomSelected,
    required this.onBedSelected,
  });

  final ListingScope scope;
  final List<PropertyUnit> units;
  final List<StudentRoomOption> rooms;
  final List<StudentBedOption> beds;
  final String? unitId;
  final String? roomId;
  final String? bedId;
  final ValueChanged<String?> onUnitSelected;
  final ValueChanged<String?> onRoomSelected;
  final ValueChanged<String?> onBedSelected;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    switch (scope) {
      case ListingScope.property:
        return Text(
          l10n.advertiseEntireProperty,
          style: AppTypography.bodySmall,
        );
      case ListingScope.unit:
        final vacant = units
            .where((u) => u.status.toLowerCase() == 'vacant')
            .toList();
        if (vacant.isEmpty) {
          return Text(
            l10n.noVacantUnits,
            style: AppTypography.bodySmall,
          );
        }
        return DropdownButtonFormField<String>(
          isExpanded: true,
          decoration: InputDecoration(labelText: l10n.unitLabel),
          value: unitId,
          items: vacant
              .map(
                (unit) => DropdownMenuItem(
                  value: unit.id,
                  child: Text(
                    '${unit.unitNumber} · ${unit.unitType.replaceAll('_', ' ')}'
                    '${unit.bedrooms != null ? ' · ${unit.bedrooms} ${l10n.bedLabel.toLowerCase()}' : ''}',
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              )
              .toList(),
          onChanged: onUnitSelected,
          validator: (value) =>
              (value == null || value.isEmpty) ? l10n.selectUnitValidation : null,
        );
      case ListingScope.room:
        final available =
            rooms.where((r) => r.isAvailable).toList();
        if (available.isEmpty) {
          return Text(
            l10n.noAvailableRooms,
            style: AppTypography.bodySmall,
          );
        }
        return DropdownButtonFormField<String>(
          isExpanded: true,
          decoration: InputDecoration(labelText: l10n.roomLabel),
          value: roomId,
          items: available
              .map(
                (room) => DropdownMenuItem(
                  value: room.id,
                  child: Text(
                    room.label,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              )
              .toList(),
          onChanged: onRoomSelected,
          validator: (value) =>
              (value == null || value.isEmpty) ? l10n.selectRoomValidation : null,
        );
      case ListingScope.bed:
        final available = beds.where((b) => b.isAvailable).toList();
        if (available.isEmpty) {
          return Text(
            l10n.noAvailableBeds,
            style: AppTypography.bodySmall,
          );
        }
        final roomById = {for (final r in rooms) r.id: r};
        return DropdownButtonFormField<String>(
          isExpanded: true,
          decoration: InputDecoration(labelText: l10n.bedLabel),
          value: bedId,
          items: available
              .map((bed) {
                final room = roomById[bed.roomId];
                final roomLabel = room != null ? ' · ${room.label}' : '';
                return DropdownMenuItem(
                  value: bed.id,
                  child: Text(
                    '${bed.displayName}$roomLabel',
                    overflow: TextOverflow.ellipsis,
                  ),
                );
              })
              .toList(),
          onChanged: onBedSelected,
          validator: (value) =>
              (value == null || value.isEmpty) ? l10n.selectBedValidation : null,
        );
    }
  }
}