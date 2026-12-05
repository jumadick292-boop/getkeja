// Marketplace request form (Task 13.5) — create a category-scoped request.
// Renders strict, category-specific detail fields plus a generic fallback.
import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/marketplace_request_access.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/state/marketplace_state.dart';

typedef MarketplacePickedAttachment = ({PlatformFile file, int size});

class MarketplaceRequestFormPage extends ConsumerStatefulWidget {
  const MarketplaceRequestFormPage({
    super.key,
    required this.categoryId,
    required this.categoryName,
    this.domain,
    this.targetProviderProfileId,
  });

  final String categoryId;
  final String categoryName;
  final String? domain;
  final String? targetProviderProfileId;

  @override
  ConsumerState<MarketplaceRequestFormPage> createState() =>
      _MarketplaceRequestFormPageState();
}

class _MarketplaceRequestFormPageState
    extends ConsumerState<MarketplaceRequestFormPage> {
  final _formKey = GlobalKey<FormState>();
  final _titleController = TextEditingController();
  final _descriptionController = TextEditingController();
  final _roomsController = TextEditingController();
  final _areaController = TextEditingController();
  final _propertyTypeController = TextEditingController();
  final _equipmentController = TextEditingController();
  final _preferredDateController = TextEditingController();
  final _notesController = TextEditingController();
  final _existingSystemController = TextEditingController();
  final _powerController = TextEditingController();
  final _inverterController = TextEditingController();
  final _surfacePrepController = TextEditingController();
  final _cleaningSizeController = TextEditingController();
  final _cleaningAreasController = TextEditingController();
  final _cleaningTasksController = TextEditingController();
  final _cleaningAccessController = TextEditingController();

  String? _propertyUse;
  String? _jobType;
  String? _surface;
  String? _finishType;
  String? _cleaningPropertyType;
  String? _cleaningType;
  String? _cleaningCondition;
  String? _cleaningFrequency;
  bool? _cleaningSuppliesProvided;
  String? _indoorOutdoors;
  String? _cctvConnectionType;
  bool? _tvBracketAvailable;
  String? _pestSeverity;
  String? _pestTreatmentType;
  bool _propertyOccupied = true;
  bool _pestRecurring = false;
  String? _landscapingWorkType;
  String? _landscapingFrequency;
  List<Map<String, dynamic>> _savedLocations = const [];
  String? _selectedLocationId;
  bool _locationsLoading = false;
  bool _locationsError = false;
  bool _submitting = false;
  final List<MarketplacePickedAttachment> _attachments =
      <MarketplacePickedAttachment>[];

  bool get _isWifi => widget.categoryId == 'wifi_installation';
  bool get _isInternet => widget.categoryId == 'internet_installation';
  bool get _isSolar => widget.categoryId == 'solar_installation';
  bool get _isPainting => widget.categoryId == 'painting_decoration';
  bool get _isCleaning => widget.domain == 'cleaning';
  bool get _isFinishing => const {
    'roofing',
    'flooring',
    'tiling',
    'painting',
    'painting_decoration',
  }.contains(widget.categoryId);
  bool get _isTvInstallation => widget.categoryId == 'tv_installation';
  bool get _isCctvInstallation => widget.categoryId == 'cctv_installation';
  bool get _isPestControl => widget.categoryId == 'pest_control_general';
  bool get _isLandscaping =>
      const {'landscaping_general', 'gardening'}.contains(widget.categoryId);
  bool get _isHomeMaintenance => const {
    'plumbing_emergency',
    'plumbing_general',
    'electrical_general',
    'electrical_wiring',
    'hvac_service',
    'appliance_repair',
    'carpentry',
    'handyman',
  }.contains(widget.categoryId);
  bool get _isNetwork => _isWifi || _isInternet;

  @override
  void initState() {
    super.initState();
    final roles = ref.read(marketplaceUserRolesProvider);
    if (roles.contains('house_seeker') &&
        MarketplaceRequestAccess.requiresSavedPersonalLocation(
          widget.categoryId,
        )) {
      _loadSavedLocations();
    }
  }

  @override
  void dispose() {
    _titleController.dispose();
    _descriptionController.dispose();
    _roomsController.dispose();
    _areaController.dispose();
    _propertyTypeController.dispose();
    _equipmentController.dispose();
    _preferredDateController.dispose();
    _notesController.dispose();
    _existingSystemController.dispose();
    _powerController.dispose();
    _inverterController.dispose();
    _surfacePrepController.dispose();
    _cleaningSizeController.dispose();
    _cleaningAreasController.dispose();
    _cleaningTasksController.dispose();
    _cleaningAccessController.dispose();
    super.dispose();
  }

  String _localizedName(AppLocalizations l10n) {
    switch (widget.categoryId) {
      case 'wifi_installation':
        return l10n.categoryWifiInstallation;
      case 'internet_installation':
        return l10n.categoryInternetInstallation;
      case 'solar_installation':
        return l10n.categorySolarInstallation;
      case 'painting_decoration':
        return l10n.categoryPaintingDecoration;
      default:
        return widget.categoryName;
    }
  }

  Map<String, dynamic> _buildDetails() {
    final details = <String, dynamic>{};
    final notes = _notesController.text.trim();
    if (_isLandscaping) {
      if (_landscapingWorkType != null) {
        details['workType'] = _landscapingWorkType;
      }
      if (_cleaningSizeController.text.isNotEmpty) {
        details['areaSize'] = _cleaningSizeController.text.trim();
      }
      if (_cleaningAreasController.text.isNotEmpty) {
        details['vegetation'] = _cleaningAreasController.text.trim();
      }
      final tasks = _cleaningTasksController.text
          .split(RegExp(r'[,\n]'))
          .map((task) => task.trim())
          .where((task) => task.isNotEmpty)
          .toList(growable: false);
      if (tasks.isNotEmpty) details['requestedTasks'] = tasks;
      if (_landscapingFrequency != null) {
        details['frequency'] = _landscapingFrequency;
      }
      if (_cleaningAccessController.text.isNotEmpty) {
        details['siteConditions'] = _cleaningAccessController.text.trim();
      }
      if (_preferredDateController.text.isNotEmpty) {
        details['preferredDate'] = _preferredDateController.text.trim();
      }
      if (_powerController.text.isNotEmpty) {
        details['hazardsOrSpecialRequirements'] = _powerController.text.trim();
      }
      if (_cleaningAccessController.text.isNotEmpty) {
        details['accessInstructions'] = _cleaningAccessController.text.trim();
      }
      if (notes.isNotEmpty) details['notes'] = notes;
    } else if (_isPestControl) {
      if (notes.isNotEmpty) details['notes'] = notes;
      if (_preferredDateController.text.isNotEmpty) {
        details['preferredDate'] = _preferredDateController.text.trim();
      }
      if (_propertyUse != null) details['propertyUse'] = _propertyUse;
      if (_existingSystemController.text.isNotEmpty) {
        details['pestType'] = _existingSystemController.text.trim();
      }
      if (_cleaningAreasController.text.isNotEmpty) {
        details['affectedAreas'] = _cleaningAreasController.text.trim();
      }
      if (notes.isNotEmpty) {
        details['infestationDescription'] = notes;
      }
      if (_pestSeverity != null) details['severity'] = _pestSeverity;
      if (_pestTreatmentType != null) {
        details['treatmentType'] = _pestTreatmentType;
      }
      if (_cleaningAccessController.text.isNotEmpty) {
        details['safetyRequirements'] = _cleaningAccessController.text.trim();
      }
      details['propertyOccupied'] = _propertyOccupied;
      details['recurring'] = _pestRecurring;
      if (_preferredDateController.text.isNotEmpty) {
        details['preferredDate'] = _preferredDateController.text.trim();
      }
      if (notes.isNotEmpty) details['notes'] = notes;
    } else if (_isTvInstallation) {
      if (_propertyUse != null) details['propertyUse'] = _propertyUse;
      if (_roomsController.text.isNotEmpty) {
        details['tvQuantity'] = int.tryParse(_roomsController.text);
      }
      if (_jobType != null) details['installationType'] = _jobType;
      if (_equipmentController.text.isNotEmpty) {
        details['screenSizes'] = [_equipmentController.text.trim()];
      }
      if (_tvBracketAvailable != null) {
        details['bracketAvailable'] = _tvBracketAvailable;
      }
      if (_cleaningAccessController.text.isNotEmpty) {
        details['cableManagement'] = _cleaningAccessController.text.trim();
      }
      if (_preferredDateController.text.isNotEmpty) {
        details['preferredDate'] = _preferredDateController.text.trim();
      }
      if (notes.isNotEmpty) details['notes'] = notes;
    } else if (_isCctvInstallation) {
      if (_propertyUse != null) details['propertyUse'] = _propertyUse;
      if (_roomsController.text.isNotEmpty) {
        details['cameraQuantity'] = int.tryParse(_roomsController.text);
      }
      if (_equipmentController.text.isNotEmpty) {
        details['existingEquipment'] = _equipmentController.text.trim();
      }
      if (_indoorOutdoors != null) details['indoorOutdoors'] = _indoorOutdoors;
      if (_cctvConnectionType != null) {
        details['connectionType'] = _cctvConnectionType;
      }
      if (_cleaningAreasController.text.isNotEmpty) {
        details['coverageAreas'] = [_cleaningAreasController.text.trim()];
      }
      if (_preferredDateController.text.isNotEmpty) {
        details['preferredDate'] = _preferredDateController.text.trim();
      }
      if (notes.isNotEmpty) details['notes'] = notes;
    } else if (_isFinishing) {
      if (_propertyUse != null) details['propertyUse'] = _propertyUse;
      if (_propertyTypeController.text.isNotEmpty) {
        details['propertyType'] = _propertyTypeController.text.trim();
      }
      if (_areaController.text.isNotEmpty) {
        details['areaSqM'] = double.tryParse(_areaController.text);
      }
      if (_preferredDateController.text.isNotEmpty) {
        details['preferredDate'] = _preferredDateController.text.trim();
      }
      if (notes.isNotEmpty) details['notes'] = notes;
    } else if (_isHomeMaintenance) {
      if (_propertyUse != null) details['propertyUse'] = _propertyUse;
      if (_preferredDateController.text.isNotEmpty) {
        details['preferredDate'] = _preferredDateController.text.trim();
      }
      if (notes.isNotEmpty) details['notes'] = notes;
    } else if (_isCleaning) {
      if (_cleaningPropertyType != null)
        details['propertyType'] = _cleaningPropertyType;
      if (_cleaningType != null) details['cleaningType'] = _cleaningType;
      if (_cleaningSizeController.text.isNotEmpty)
        details['approximateSize'] = _cleaningSizeController.text.trim();
      if (_roomsController.text.isNotEmpty)
        details['rooms'] = int.parse(_roomsController.text);
      if (_cleaningAreasController.text.isNotEmpty)
        details['areas'] = _cleaningAreasController.text.trim();
      if (_cleaningCondition != null) details['condition'] = _cleaningCondition;
      if (_cleaningFrequency != null) details['frequency'] = _cleaningFrequency;
      final tasks = _cleaningTasksController.text
          .split(RegExp(r'[,\n]'))
          .map((task) => task.trim())
          .where((task) => task.isNotEmpty)
          .toList(growable: false);
      if (tasks.isNotEmpty) details['requestedTasks'] = tasks;
      if (_cleaningSuppliesProvided != null)
        details['suppliesProvided'] = _cleaningSuppliesProvided;
      if (_preferredDateController.text.isNotEmpty)
        details['preferredDate'] = _preferredDateController.text.trim();
      if (_cleaningAccessController.text.isNotEmpty)
        details['accessInstructions'] = _cleaningAccessController.text.trim();
      if (notes.isNotEmpty) details['notes'] = notes;
    } else if (_isNetwork) {
      if (_propertyUse != null) details['propertyUse'] = _propertyUse;
      if (_propertyTypeController.text.isNotEmpty)
        details['propertyType'] = _propertyTypeController.text.trim();
      if (_roomsController.text.isNotEmpty)
        details['rooms'] = int.tryParse(_roomsController.text);
      if (_areaController.text.isNotEmpty)
        details['coverageAreaSqM'] = double.tryParse(_areaController.text);
      if (_equipmentController.text.isNotEmpty)
        details['existingEquipment'] = _equipmentController.text.trim();
      if (_jobType != null) details['jobType'] = _jobType;
      if (_preferredDateController.text.isNotEmpty)
        details['preferredDate'] = _preferredDateController.text.trim();
      if (notes.isNotEmpty) details['notes'] = notes;
    } else if (_isSolar) {
      if (_propertyUse != null) details['propertyUse'] = _propertyUse;
      if (_propertyTypeController.text.isNotEmpty)
        details['propertyType'] = _propertyTypeController.text.trim();
      if (_jobType != null) details['jobType'] = _jobType;
      if (_existingSystemController.text.isNotEmpty)
        details['existingSystem'] = _existingSystemController.text.trim();
      if (_powerController.text.isNotEmpty)
        details['powerRequirementsKw'] = double.tryParse(_powerController.text);
      if (_inverterController.text.isNotEmpty)
        details['existingInverterBatteryPanel'] = _inverterController.text
            .trim();
      if (_preferredDateController.text.isNotEmpty)
        details['preferredDate'] = _preferredDateController.text.trim();
      if (notes.isNotEmpty) details['notes'] = notes;
    } else if (_isPainting) {
      if (_surface != null) details['surface'] = _surface;
      if (_propertyTypeController.text.isNotEmpty)
        details['propertyType'] = _propertyTypeController.text.trim();
      if (_roomsController.text.isNotEmpty)
        details['rooms'] = int.tryParse(_roomsController.text);
      if (_areaController.text.isNotEmpty)
        details['areaSqM'] = double.tryParse(_areaController.text);
      if (_surfacePrepController.text.isNotEmpty)
        details['surfacePreparation'] = _surfacePrepController.text.trim();
      if (_finishType != null) details['finishType'] = _finishType;
      if (_preferredDateController.text.isNotEmpty)
        details['preferredDate'] = _preferredDateController.text.trim();
      if (notes.isNotEmpty) details['notes'] = notes;
    } else {
      if (_roomsController.text.isNotEmpty)
        details['rooms'] = int.tryParse(_roomsController.text);
      if (notes.isNotEmpty) details['notes'] = notes;
    }
    return details;
  }

  Map<String, dynamic>? get _selectedLocation {
    for (final location in _savedLocations) {
      if (location['id'] == _selectedLocationId) return location;
    }
    return null;
  }

  Map<String, dynamic> _normalizeLocation(Map<dynamic, dynamic> location) {
    return {
      for (final entry in location.entries)
        entry.key.toString().replaceAllMapped(
          RegExp(r'_([a-z])'),
          (match) => match[1]!.toUpperCase(),
        ): entry.value,
    };
  }

  Future<void> _loadSavedLocations() async {
    setState(() {
      _locationsLoading = true;
      _locationsError = false;
    });
    try {
      final response = await ref
          .read(apiClientProvider)
          .get<Map<String, dynamic>>('/api/v1/profile/locations');
      final data = response.data?['data'];
      final locations = data is List
          ? data
                .whereType<Map>()
                .map(_normalizeLocation)
                .where((location) {
                  return location['locationType'] == 'personal_residential';
                })
                .toList(growable: false)
          : const <Map<String, dynamic>>[];
      if (!mounted) return;
      setState(() {
        _savedLocations = locations;
        if (!locations.any(
          (location) => location['id'] == _selectedLocationId,
        )) {
          _selectedLocationId = locations.isEmpty
              ? null
              : locations.first['id']?.toString();
        }
      });
    } on DioException catch (_) {
      if (mounted) setState(() => _locationsError = true);
    } finally {
      if (mounted) setState(() => _locationsLoading = false);
    }
  }

  Future<void> _openSavedLocationForm() async {
    final saved = await context.push<bool>(
      '/profile/location',
      extra: const {'locationType': 'personal_residential'},
    );
    if (saved == true && mounted) await _loadSavedLocations();
  }

  Future<void> _submit() async {
    final roles = ref.read(marketplaceUserRolesProvider);
    final accessMessage = MarketplaceRequestAccess.restrictionMessage(
      widget.categoryId,
      roles,
      AppLocalizations.of(context)!,
    );
    if (accessMessage != null) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(accessMessage)));
      return;
    }
    if (!_formKey.currentState!.validate()) return;
    final location = _selectedLocation;
    if ((MarketplaceRequestAccess.requiresSavedPersonalLocation(
              widget.categoryId,
            ) ||
            _isCleaning ||
            _isNetwork ||
            _isSolar ||
            _isHomeMaintenance ||
            _isFinishing ||
            _isTvInstallation ||
            _isCctvInstallation ||
            _isPestControl ||
            _isLandscaping) &&
        location == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            AppLocalizations.of(context)!.marketplaceLocationRequired,
          ),
        ),
      );
      return;
    }
    setState(() => _submitting = true);
    final body = <String, dynamic>{
      'categoryId': widget.categoryId,
      if (widget.targetProviderProfileId != null)
        'targetProviderProfileId': widget.targetProviderProfileId,
      'description': _descriptionController.text.trim(),
      'details': _buildDetails(),
      if (location != null) ...{
        'savedLocationId': location['id'],
        'serviceAddress': location['formattedAddress'],
        'serviceCounty': location['county'],
        'serviceCity': location['city'],
        if (num.tryParse('${location['latitude']}') != null)
          'serviceLatitude': num.parse('${location['latitude']}'),
        if (num.tryParse('${location['longitude']}') != null)
          'serviceLongitude': num.parse('${location['longitude']}'),
      },
      if (_titleController.text.isNotEmpty)
        'title': _titleController.text.trim(),
    };
    try {
      final userId = ref.read(marketplaceUserIdProvider);
      if (userId == null) {
        throw StateError(
          'An authenticated user is required to submit a request',
        );
      }
      final idempotencyStore = ref.read(
        marketplaceRequestIdempotencyStoreProvider,
      );
      final idempotencyKey = await idempotencyStore.getOrCreate(
        userId: userId,
        categoryId: widget.categoryId,
        requestPayload: body,
      );
      body['idempotencyKey'] = idempotencyKey;
      final created = await ref
          .read(marketplaceRepositoryProvider)
          .createRequest(body);
      if (!mounted) return;
      final id = created['id'] as String?;
      if (id != null) {
        for (final attachment in _attachments) {
          final file = attachment.file;
          final bytes = await file.readAsBytes();
          if (!mounted) return;
          if (bytes.length > 10 * 1024 * 1024) {
            throw const ServerException(
              message: 'Each attachment must be 10 MB or smaller.',
              statusCode: 413,
            );
          }
          await ref
              .read(marketplaceRepositoryProvider)
              .uploadRequestAttachment(
                id,
                bytes: bytes,
                fileName: file.name,
                mimeType: _mimeTypeFor(file.name),
              );
          if (!mounted) return;
        }
        await idempotencyStore.clear(
          userId: userId,
          categoryId: widget.categoryId,
        );
        if (!mounted) return;
        context.go('/marketplace/requests/$id');
      } else {
        context.go('/marketplace/requests');
      }
    } on AppException catch (_) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(AppLocalizations.of(context)!.marketplaceRequestError),
        ),
      );
    } catch (_) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Could not send this request or its attachments. Try again.',
          ),
        ),
      );
    }
  }

  String _mimeTypeFor(String fileName) {
    return switch (fileName.split('.').last.toLowerCase()) {
      'pdf' => 'application/pdf',
      'jpg' || 'jpeg' => 'image/jpeg',
      'png' => 'image/png',
      'webp' => 'image/webp',
      _ => 'application/octet-stream',
    };
  }

  Future<void> _pickAttachments() async {
    final result = await FilePicker.pickFiles(
      type: FileType.custom,
      allowedExtensions: const ['pdf', 'jpg', 'jpeg', 'png', 'webp'],
    );
    if (result.isEmpty || !mounted) return;
    final sizes = await Future.wait(result.map((file) => file.length()));
    if (!mounted) return;
    if (sizes.any((size) => size == null || size > 10 * 1024 * 1024)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Each attachment must be 10 MB or smaller.'),
        ),
      );
      return;
    }
    if (_attachments.length + result.length > 5) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('You can attach up to five files.')),
      );
      return;
    }
    setState(() {
      for (var index = 0; index < result.length; index++) {
        _attachments.add((file: result[index], size: sizes[index]!));
      }
    });
  }

  Future<void> _selectPreferredDate() async {
    final now = DateTime.now();
    final selected = await showDatePicker(
      context: context,
      initialDate: now,
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: DateTime(now.year + 5),
    );
    if (selected == null || !mounted) return;
    setState(() {
      _preferredDateController.text =
          '${selected.year.toString().padLeft(4, '0')}-${selected.month.toString().padLeft(2, '0')}-${selected.day.toString().padLeft(2, '0')}';
    });
  }

  Widget _field(
    String label,
    TextEditingController controller, {
    TextInputType? keyboard,
    int maxLines = 1,
    FormFieldValidator<String>? validator,
    bool readOnly = false,
    VoidCallback? onTap,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextFormField(
        key: ValueKey<String>('request-field-$label'),
        controller: controller,
        keyboardType: keyboard,
        maxLines: maxLines,
        validator: validator,
        readOnly: readOnly,
        onTap: onTap,
        decoration: InputDecoration(labelText: label),
      ),
    );
  }

  Widget _serviceLocationSection() {
    if (_locationsLoading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 12),
        child: LinearProgressIndicator(),
      );
    }
    if (_locationsError) {
      final l10n = AppLocalizations.of(context)!;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(l10n.marketplaceLocationError),
          TextButton(
            onPressed: _loadSavedLocations,
            child: Text(l10n.marketplaceCatalogRetry),
          ),
        ],
      );
    }
    if (_savedLocations.isEmpty) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Save a service location once to reuse it for this request.',
          ),
          OutlinedButton.icon(
            onPressed: _openSavedLocationForm,
            icon: const Icon(Icons.add_location_alt_outlined),
            label: const Text('Save service location'),
          ),
        ],
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        DropdownButtonFormField<String>(
          initialValue: _selectedLocationId,
          decoration: const InputDecoration(labelText: 'Service location'),
          items: [
            for (final location in _savedLocations)
              DropdownMenuItem(
                value: location['id']?.toString(),
                child: Text(
                  (location['formattedAddress'] ??
                          location['label'] ??
                          'Saved location')
                      .toString(),
                  overflow: TextOverflow.ellipsis,
                ),
              ),
          ],
          onChanged: (value) => setState(() => _selectedLocationId = value),
        ),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            onPressed: _openSavedLocationForm,
            icon: const Icon(Icons.add_location_alt_outlined),
            label: const Text('Add or update saved location'),
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final roles = ref.watch(marketplaceUserRolesProvider);
    final restriction = MarketplaceRequestAccess.restrictionMessage(
      widget.categoryId,
      roles,
      l10n,
    );
    if (restriction != null) {
      return Scaffold(
        appBar: AppBar(title: Text(_localizedName(l10n))),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.lock_outline_rounded, size: 36),
                const SizedBox(height: 12),
                Text(restriction, textAlign: TextAlign.center),
              ],
            ),
          ),
        ),
      );
    }
    final showLocationBeforeDescription =
        MarketplaceRequestAccess.requiresSavedPersonalLocation(
          widget.categoryId,
        ) &&
        !_isCleaning &&
        !_isNetwork &&
        !_isTvInstallation;
    return Scaffold(
      appBar: AppBar(title: Text(_localizedName(l10n))),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (showLocationBeforeDescription) ...[
              _serviceLocationSection(),
              const SizedBox(height: 12),
            ],
            if (roles.contains('house_seeker') &&
                (_isNetwork || _isTvInstallation)) ...[
              Text(
                l10n.marketplaceConditionalServiceHint,
                style: Theme.of(context).textTheme.bodyMedium,
              ),
              const SizedBox(height: 12),
            ],
            TextFormField(
              controller: _titleController,
              decoration: const InputDecoration(labelText: 'Title (optional)'),
              maxLength: 200,
            ),
            TextFormField(
              key: const ValueKey<String>('request-description'),
              controller: _descriptionController,
              decoration: const InputDecoration(labelText: 'Describe the job'),
              maxLines: 4,
              validator: (value) => (value == null || value.trim().length < 10)
                  ? 'Add at least 10 characters'
                  : null,
            ),
            const SizedBox(height: 8),
            if (_isHomeMaintenance) ...[
              _serviceLocationSection(),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _propertyUse,
                decoration: const InputDecoration(labelText: 'Property use'),
                items: const [
                  DropdownMenuItem(
                    value: 'residential',
                    child: Text('Residential'),
                  ),
                  DropdownMenuItem(
                    value: 'commercial',
                    child: Text('Commercial'),
                  ),
                ],
                onChanged: (value) => setState(() => _propertyUse = value),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Property currently occupied'),
                value: _propertyOccupied,
                onChanged: (value) => setState(() => _propertyOccupied = value),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Recurring or ongoing infestation'),
                value: _pestRecurring,
                onChanged: (value) => setState(() => _pestRecurring = value),
              ),
              const SizedBox(height: 12),
              _field(
                'Preferred visit date',
                _preferredDateController,
                readOnly: true,
                onTap: _selectPreferredDate,
              ),
              _field('Urgency or availability', _notesController, maxLines: 2),
            ],
            if (_isLandscaping) ...[
              _serviceLocationSection(),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _landscapingWorkType,
                decoration: const InputDecoration(labelText: 'Work type'),
                items: [
                  DropdownMenuItem(
                    value: widget.categoryId == 'gardening'
                        ? 'maintenance'
                        : 'landscaping',
                    child: Text(
                      widget.categoryId == 'gardening'
                          ? 'Garden maintenance'
                          : 'Landscaping work',
                    ),
                  ),
                  const DropdownMenuItem(
                    value: 'mowing',
                    child: Text('Mowing'),
                  ),
                  const DropdownMenuItem(
                    value: 'trimming',
                    child: Text('Trimming'),
                  ),
                  const DropdownMenuItem(
                    value: 'planting',
                    child: Text('Planting'),
                  ),
                  const DropdownMenuItem(
                    value: 'cleanup',
                    child: Text('Cleanup'),
                  ),
                  const DropdownMenuItem(value: 'other', child: Text('Other')),
                ],
                onChanged: (value) =>
                    setState(() => _landscapingWorkType = value),
              ),
              const SizedBox(height: 12),
              _field('Approximate area / size', _cleaningSizeController),
              _field(
                'Vegetation, lawn or garden condition',
                _cleaningAreasController,
                maxLines: 2,
              ),
              _field(
                'Requested tasks (comma separated)',
                _cleaningTasksController,
                maxLines: 2,
              ),
              DropdownButtonFormField<String>(
                initialValue: _landscapingFrequency,
                decoration: const InputDecoration(labelText: 'Frequency'),
                items: const [
                  DropdownMenuItem(value: 'one_time', child: Text('One-time')),
                  DropdownMenuItem(value: 'weekly', child: Text('Weekly')),
                  DropdownMenuItem(
                    value: 'fortnightly',
                    child: Text('Fortnightly'),
                  ),
                  DropdownMenuItem(value: 'monthly', child: Text('Monthly')),
                ],
                onChanged: (value) =>
                    setState(() => _landscapingFrequency = value),
              ),
              const SizedBox(height: 12),
              _field(
                'Site conditions and access restrictions',
                _cleaningAccessController,
                maxLines: 2,
              ),
              _field(
                'Hazards or special requirements',
                _powerController,
                maxLines: 2,
              ),
              _field(
                'Preferred appointment date',
                _preferredDateController,
                readOnly: true,
                onTap: _selectPreferredDate,
              ),
              _field(
                'Additional notes (optional)',
                _notesController,
                maxLines: 3,
              ),
            ],
            if (_isCleaning) ...[
              _serviceLocationSection(),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _cleaningPropertyType,
                decoration: const InputDecoration(labelText: 'Property type'),
                items: const [
                  DropdownMenuItem(
                    value: 'residential',
                    child: Text('Residential'),
                  ),
                  DropdownMenuItem(
                    value: 'commercial',
                    child: Text('Commercial'),
                  ),
                  DropdownMenuItem(value: 'office', child: Text('Office')),
                  DropdownMenuItem(
                    value: 'industrial',
                    child: Text('Industrial'),
                  ),
                  DropdownMenuItem(value: 'other', child: Text('Other')),
                ],
                onChanged: (value) =>
                    setState(() => _cleaningPropertyType = value),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _cleaningType,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Cleaning type'),
                items: const [
                  DropdownMenuItem(value: 'routine', child: Text('Routine')),
                  DropdownMenuItem(value: 'deep', child: Text('Deep clean')),
                  DropdownMenuItem(value: 'move_in', child: Text('Move-in')),
                  DropdownMenuItem(value: 'move_out', child: Text('Move-out')),
                  DropdownMenuItem(
                    value: 'post_construction',
                    child: Text('Post-construction'),
                  ),
                  DropdownMenuItem(
                    value: 'sanitisation',
                    child: Text('Sanitisation'),
                  ),
                ],
                onChanged: (value) => setState(() => _cleaningType = value),
              ),
              const SizedBox(height: 12),
              _field('Approximate size', _cleaningSizeController),
              _field(
                'Rooms (optional)',
                _roomsController,
                keyboard: TextInputType.number,
                validator: (value) {
                  if (value == null || value.trim().isEmpty) return null;
                  final rooms = int.tryParse(value);
                  if (rooms == null || rooms < 0 || rooms > 500) {
                    return 'Enter a whole number from 0 to 500';
                  }
                  return null;
                },
              ),
              _field(
                'Areas to clean (optional)',
                _cleaningAreasController,
                maxLines: 2,
              ),
              DropdownButtonFormField<String>(
                initialValue: _cleaningCondition,
                decoration: const InputDecoration(
                  labelText: 'Current condition',
                ),
                items: const [
                  DropdownMenuItem(value: 'light', child: Text('Light')),
                  DropdownMenuItem(value: 'moderate', child: Text('Moderate')),
                  DropdownMenuItem(value: 'heavy', child: Text('Heavy')),
                ],
                onChanged: (value) =>
                    setState(() => _cleaningCondition = value),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _cleaningFrequency,
                decoration: const InputDecoration(labelText: 'Frequency'),
                items: const [
                  DropdownMenuItem(value: 'one_time', child: Text('One time')),
                  DropdownMenuItem(value: 'weekly', child: Text('Weekly')),
                  DropdownMenuItem(
                    value: 'fortnightly',
                    child: Text('Fortnightly'),
                  ),
                  DropdownMenuItem(value: 'monthly', child: Text('Monthly')),
                ],
                onChanged: (value) =>
                    setState(() => _cleaningFrequency = value),
              ),
              const SizedBox(height: 12),
              _field(
                'Requested tasks (comma-separated)',
                _cleaningTasksController,
                maxLines: 3,
              ),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('I will provide cleaning supplies'),
                value: _cleaningSuppliesProvided ?? false,
                tristate: true,
                onChanged: (value) =>
                    setState(() => _cleaningSuppliesProvided = value),
              ),
              _field(
                'Preferred date',
                _preferredDateController,
                readOnly: true,
                onTap: _selectPreferredDate,
              ),
              _field(
                'Access instructions (optional)',
                _cleaningAccessController,
                maxLines: 2,
              ),
            ],
            if (_isNetwork || _isSolar) ...[
              _serviceLocationSection(),
              const SizedBox(height: 12),
            ],
            if (_isNetwork || _isSolar) ...[
              DropdownButtonFormField<String>(
                initialValue: _propertyUse,
                decoration: const InputDecoration(labelText: 'Property use'),
                items: const [
                  DropdownMenuItem(
                    value: 'residential',
                    child: Text('Residential'),
                  ),
                  DropdownMenuItem(
                    value: 'commercial',
                    child: Text('Commercial'),
                  ),
                ],
                onChanged: (value) => setState(() => _propertyUse = value),
              ),
              const SizedBox(height: 12),
              _field('Property type', _propertyTypeController),
            ],
            if (_isNetwork) ...[
              _field(
                'Number of rooms',
                _roomsController,
                keyboard: TextInputType.number,
              ),
              _field(
                'Approx. coverage area (sq m)',
                _areaController,
                keyboard: TextInputType.number,
              ),
              _field(
                'Existing router / network equipment',
                _equipmentController,
                maxLines: 2,
              ),
              DropdownButtonFormField<String>(
                initialValue: _jobType,
                decoration: const InputDecoration(labelText: 'Job type'),
                items: [
                  if (!roles.contains('house_seeker'))
                    const DropdownMenuItem(
                      value: 'new_installation',
                      child: Text('New installation'),
                    ),
                  const DropdownMenuItem(
                    value: 'troubleshooting',
                    child: Text('Troubleshooting'),
                  ),
                ],
                validator: roles.contains('house_seeker')
                    ? (value) => value == null
                          ? l10n.marketplaceConditionalServiceHint
                          : null
                    : null,
                onChanged: (value) => setState(() => _jobType = value),
              ),
              const SizedBox(height: 12),
              _field('Preferred installation date', _preferredDateController),
            ],
            if (_isSolar) ...[
              DropdownButtonFormField<String>(
                initialValue: _jobType,
                decoration: const InputDecoration(labelText: 'Job type'),
                items: const [
                  DropdownMenuItem(
                    value: 'new_installation',
                    child: Text('New installation'),
                  ),
                  DropdownMenuItem(
                    value: 'maintenance',
                    child: Text('Maintenance'),
                  ),
                  DropdownMenuItem(
                    value: 'upgrade',
                    child: Text('System upgrade or expansion'),
                  ),
                  DropdownMenuItem(
                    value: 'water_heating',
                    child: Text('Solar water heating'),
                  ),
                  DropdownMenuItem(
                    value: 'battery_replacement',
                    child: Text('Inverter or battery replacement'),
                  ),
                ],
                onChanged: (value) => setState(() => _jobType = value),
              ),
              const SizedBox(height: 12),
              _field(
                'Existing solar system (if any)',
                _existingSystemController,
                maxLines: 2,
              ),
              _field(
                'Approx. power requirement (kW)',
                _powerController,
                keyboard: TextInputType.number,
              ),
              _field(
                'Existing inverter / battery / panels',
                _inverterController,
                maxLines: 2,
              ),
              _field(
                'Preferred site assessment date',
                _preferredDateController,
              ),
            ],
            if (_isPestControl) ...[
              _serviceLocationSection(),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _propertyUse,
                decoration: const InputDecoration(labelText: 'Property use'),
                items: const [
                  DropdownMenuItem(
                    value: 'residential',
                    child: Text('Residential'),
                  ),
                  DropdownMenuItem(
                    value: 'commercial',
                    child: Text('Commercial'),
                  ),
                  DropdownMenuItem(value: 'other', child: Text('Other')),
                ],
                onChanged: (value) => setState(() => _propertyUse = value),
              ),
              const SizedBox(height: 12),
              _field('Pest or suspected pest', _existingSystemController),
              _field(
                'Affected rooms / areas',
                _cleaningAreasController,
                maxLines: 2,
              ),
              DropdownButtonFormField<String>(
                initialValue: _pestSeverity,
                decoration: const InputDecoration(labelText: 'Severity'),
                items: const [
                  DropdownMenuItem(value: 'low', child: Text('Low')),
                  DropdownMenuItem(value: 'medium', child: Text('Medium')),
                  DropdownMenuItem(value: 'high', child: Text('High')),
                ],
                onChanged: (value) => setState(() => _pestSeverity = value),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _pestTreatmentType,
                decoration: const InputDecoration(
                  labelText: 'Preferred treatment',
                ),
                items: const [
                  DropdownMenuItem(
                    value: 'inspection',
                    child: Text('Inspection first'),
                  ),
                  DropdownMenuItem(value: 'spraying', child: Text('Spraying')),
                  DropdownMenuItem(value: 'baiting', child: Text('Baiting')),
                  DropdownMenuItem(
                    value: 'fumigation',
                    child: Text('Fumigation'),
                  ),
                  DropdownMenuItem(
                    value: 'other',
                    child: Text('Other / provider recommendation'),
                  ),
                ],
                onChanged: (value) =>
                    setState(() => _pestTreatmentType = value),
              ),
              const SizedBox(height: 12),
              _field(
                'Pets / occupants / access notes',
                _cleaningAccessController,
                maxLines: 3,
              ),
              _field(
                'Preferred appointment date',
                _preferredDateController,
                readOnly: true,
                onTap: _selectPreferredDate,
              ),
            ],
            if (_isTvInstallation) ...[
              _serviceLocationSection(),
              const SizedBox(height: 12),
              _field(
                'Number of TVs',
                _roomsController,
                keyboard: TextInputType.number,
              ),
              DropdownButtonFormField<String>(
                initialValue: _jobType,
                decoration: const InputDecoration(
                  labelText: 'Installation type',
                ),
                items: [
                  if (!roles.contains('house_seeker'))
                    const DropdownMenuItem(
                      value: 'wall_mount',
                      child: Text('Wall mounting'),
                    ),
                  const DropdownMenuItem(
                    value: 'stand',
                    child: Text('Stand installation'),
                  ),
                  const DropdownMenuItem(
                    value: 'repositioning',
                    child: Text('Repositioning'),
                  ),
                  if (!roles.contains('house_seeker'))
                    const DropdownMenuItem(
                      value: 'replacement',
                      child: Text('Replacement'),
                    ),
                ],
                validator: roles.contains('house_seeker')
                    ? (value) => value == null
                          ? l10n.marketplaceConditionalServiceHint
                          : null
                    : null,
                onChanged: (value) => setState(() => _jobType = value),
              ),
              const SizedBox(height: 12),
              _field('Screen size(s)', _equipmentController),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Wall/surface mounting bracket is available'),
                value: _tvBracketAvailable ?? false,
                onChanged: (value) =>
                    setState(() => _tvBracketAvailable = value),
              ),
              const SizedBox(height: 12),
              _field(
                'Cable concealment / access notes',
                _cleaningAccessController,
                maxLines: 2,
              ),
              _field(
                'Preferred appointment date',
                _preferredDateController,
                readOnly: true,
                onTap: _selectPreferredDate,
              ),
            ],
            if (_isCctvInstallation) ...[
              _serviceLocationSection(),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _propertyUse,
                decoration: const InputDecoration(labelText: 'Property use'),
                items: const [
                  DropdownMenuItem(
                    value: 'residential',
                    child: Text('Residential'),
                  ),
                  DropdownMenuItem(
                    value: 'commercial',
                    child: Text('Commercial'),
                  ),
                ],
                onChanged: (value) => setState(() => _propertyUse = value),
              ),
              const SizedBox(height: 12),
              _field(
                'Number of cameras',
                _roomsController,
                keyboard: TextInputType.number,
              ),
              DropdownButtonFormField<String>(
                initialValue: _indoorOutdoors,
                decoration: const InputDecoration(
                  labelText: 'Indoor / outdoor',
                ),
                items: const [
                  DropdownMenuItem(value: 'indoor', child: Text('Indoor')),
                  DropdownMenuItem(value: 'outdoor', child: Text('Outdoor')),
                  DropdownMenuItem(
                    value: 'both',
                    child: Text('Indoor and outdoor'),
                  ),
                ],
                onChanged: (value) => setState(() => _indoorOutdoors = value),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _cctvConnectionType,
                decoration: const InputDecoration(
                  labelText: 'Connection preference',
                ),
                items: const [
                  DropdownMenuItem(value: 'wired', child: Text('Wired')),
                  DropdownMenuItem(value: 'wireless', child: Text('Wireless')),
                  DropdownMenuItem(value: 'mixed', child: Text('Mixed')),
                ],
                onChanged: (value) =>
                    setState(() => _cctvConnectionType = value),
              ),
              const SizedBox(height: 12),
              _field(
                'Existing cameras / equipment',
                _equipmentController,
                maxLines: 2,
              ),
              _field('Coverage areas', _cleaningAreasController, maxLines: 2),
              _field(
                'Preferred appointment date',
                _preferredDateController,
                readOnly: true,
                onTap: _selectPreferredDate,
              ),
            ],
            if (_isFinishing) ...[
              _serviceLocationSection(),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _propertyUse,
                decoration: const InputDecoration(labelText: 'Property use'),
                items: const [
                  DropdownMenuItem(
                    value: 'residential',
                    child: Text('Residential'),
                  ),
                  DropdownMenuItem(
                    value: 'commercial',
                    child: Text('Commercial'),
                  ),
                ],
                onChanged: (value) => setState(() => _propertyUse = value),
              ),
              const SizedBox(height: 12),
              _field('Property or room type', _propertyTypeController),
              _field(
                'Approx. area (sq m)',
                _areaController,
                keyboard: TextInputType.number,
              ),
              _field(
                'Preferred date',
                _preferredDateController,
                readOnly: true,
                onTap: _selectPreferredDate,
              ),
            ],
            if (_isPainting) ...[
              DropdownButtonFormField<String>(
                initialValue: _surface,
                decoration: const InputDecoration(labelText: 'Surface'),
                items: const [
                  DropdownMenuItem(value: 'interior', child: Text('Interior')),
                  DropdownMenuItem(value: 'exterior', child: Text('Exterior')),
                ],
                onChanged: (value) => setState(() => _surface = value),
              ),
              const SizedBox(height: 12),
              _field('Property type', _propertyTypeController),
              _field(
                'Number of rooms',
                _roomsController,
                keyboard: TextInputType.number,
              ),
              _field(
                'Approx. area (sq m)',
                _areaController,
                keyboard: TextInputType.number,
              ),
              _field(
                'Surface preparation requirements',
                _surfacePrepController,
                maxLines: 2,
              ),
              DropdownButtonFormField<String>(
                initialValue: _finishType,
                decoration: const InputDecoration(labelText: 'Finish'),
                items: const [
                  DropdownMenuItem(value: 'painting', child: Text('Painting')),
                  DropdownMenuItem(
                    value: 'wallpaper',
                    child: Text('Wallpaper'),
                  ),
                  DropdownMenuItem(
                    value: 'decorative',
                    child: Text('Decorative finish'),
                  ),
                ],
                onChanged: (value) => setState(() => _finishType = value),
              ),
              const SizedBox(height: 12),
              _field('Preferred date', _preferredDateController),
            ],
            if (!_isNetwork &&
                !_isSolar &&
                !_isPainting &&
                !_isCleaning &&
                !_isLandscaping &&
                !_isFinishing) ...[
              _field(
                'Rooms (optional)',
                _roomsController,
                keyboard: TextInputType.number,
              ),
            ],
            _field(
              'Additional notes (optional)',
              _notesController,
              maxLines: 3,
            ),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: _submitting ? null : _pickAttachments,
              icon: const Icon(Icons.attach_file),
              label: const Text('Add photos or documents'),
            ),
            for (final attachment in _attachments)
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.insert_drive_file_outlined),
                title: Text(
                  attachment.file.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                subtitle: Text('${(attachment.size / 1024).ceil()} KB'),
                trailing: IconButton(
                  tooltip: 'Remove ${attachment.file.name}',
                  onPressed: _submitting
                      ? null
                      : () => setState(() => _attachments.remove(attachment)),
                  icon: const Icon(Icons.close),
                ),
              ),
            const SizedBox(height: 24),
            FilledButton(
              onPressed: _submitting ? null : _submit,
              child: _submitting
                  ? const SizedBox(
                      height: 20,
                      width: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text('Post request'),
            ),
          ],
        ),
      ),
    );
  }
}
