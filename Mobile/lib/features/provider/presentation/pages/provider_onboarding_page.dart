import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/provider/presentation/state/provider_state.dart';
import 'package:get_keja_mobile/features/provider/presentation/widgets/provider_sign_out_button.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

/// API-backed provider category onboarding. Profiles are persisted as drafts;
/// only backend verification and existing permission/assignment rules activate
/// operational access.
class ProviderOnboardingPage extends ConsumerStatefulWidget {
  const ProviderOnboardingPage({this.profileId, super.key});

  final String? profileId;

  @override
  ConsumerState<ProviderOnboardingPage> createState() =>
      _ProviderOnboardingPageState();
}

class _ProviderOnboardingPageState
    extends ConsumerState<ProviderOnboardingPage> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _businessController = TextEditingController();
  final _phoneController = TextEditingController();
  final Set<String> _selectedCategories = {};
  List<Map<String, dynamic>> _profiles = [];
  List<Map<String, dynamic>> _organizations = [];
  List<Map<String, dynamic>> _eligibleCategories = [];
  String? _selectedOrganizationId;
  bool _eligibleLoading = false;
  String? _eligibleError;
  String _mode = 'individual';
  bool _loading = true;
  bool _submitting = false;
  String? _error;
  String? _success;

  static const _categories = <String>[
    'landlord',
    'caretaker',
    'real_estate_agent',
    'agency',
    'property_manager',
    'moving_service_provider',
    'garbage_collection_provider',
    'laundry_service_provider',
    'cleaning_service_provider',
    'network_service_provider',
    'solar_service_provider',
    'finishing_service_provider',
    'technical_installation_service_provider',
    'pest_control_service_provider',
  ];

  @override
  void initState() {
    super.initState();
    _loadProfiles();
  }

  @override
  void dispose() {
    _nameController.dispose();
    _businessController.dispose();
    _phoneController.dispose();
    super.dispose();
  }

  Future<void> _loadProfiles() async {
    try {
      final repo = ref.read(providerRepositoryProvider);
      final profiles = await repo.listProfiles();
      final organizations = await repo.listOrganizations();
      if (!mounted) return;
      setState(() {
        _profiles = profiles;
        _organizations = organizations;
      });
      await _loadEligibleCatalogue();
      final id = widget.profileId;
      if (id != null) {
        final profile = await repo.getProfile(id);
        if (!mounted) return;
        _nameController.text =
            (profile['fullName'] ?? profile['businessName'] ?? '') as String;
        _businessController.text = (profile['businessName'] ?? '') as String;
        _phoneController.text = (profile['contactPhone'] ?? '') as String;
        _mode = profile['organisationId'] == null
            ? 'individual'
            : 'organization';
      }
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadEligibleCatalogue() async {
    if (mounted) {
      setState(() {
        _eligibleLoading = true;
        _eligibleError = null;
      });
    }
    try {
      final eligible = await ref
          .read(providerRepositoryProvider)
          .getEligibleCatalogue();
      final categories = (eligible['categories'] as List? ?? const <dynamic>[])
          .whereType<Map>()
          .map((category) => category.cast<String, dynamic>())
          .toList(growable: false);
      if (mounted) setState(() => _eligibleCategories = categories);
    } catch (error) {
      if (mounted) {
        setState(() {
          _eligibleCategories = [];
          _eligibleError = error.toString();
        });
      }
    } finally {
      if (mounted) setState(() => _eligibleLoading = false);
    }
  }

  String _categoryLabel(AppLocalizations l10n, String category) =>
      switch (category) {
        'landlord' => l10n.providerCategoryLandlord,
        'caretaker' => l10n.providerCategoryCaretaker,
        'real_estate_agent' => l10n.providerCategoryAgent,
        'agency' => l10n.providerCategoryAgency,
        'property_manager' => l10n.providerCategoryManager,
        'moving_service_provider' => l10n.providerCategoryMoving,
        'garbage_collection_provider' => l10n.providerCategoryGarbage,
        'laundry_service_provider' => l10n.providerCategoryLaundry,
        'cleaning_service_provider' => l10n.providerCategoryCleaning,
        'network_service_provider' => 'Wi-Fi / Internet',
        'solar_service_provider' => 'Solar',
        'finishing_service_provider' => 'Finishing',
        'technical_installation_service_provider' => 'TV / CCTV',
        'pest_control_service_provider' => 'Pest Control',
        _ => category,
      };

  String _statusLabel(AppLocalizations l10n, String? status) =>
      switch (status) {
        'approved' => l10n.providerStatusApproved,
        'submitted' || 'pending_review' => l10n.providerStatusPending,
        'rejected' => l10n.providerStatusRejected,
        'suspended' => l10n.providerStatusSuspended,
        _ => l10n.providerStatusDraft,
      };

  String _organizationType(String category) => switch (category) {
    'agency' || 'real_estate_agent' => 'letting_agency',
    'landlord' || 'caretaker' || 'property_manager' => 'property_management',
    'moving_service_provider' => 'moving_company',
    'garbage_collection_provider' => 'garbage_collection',
    'laundry_service_provider' => 'laundry',
    'network_service_provider' => 'network_provider',
    'solar_service_provider' => 'solar',
    'finishing_service_provider' => 'finishing',
    'technical_installation_service_provider' => 'technical_installation',
    'pest_control_service_provider' => 'pest_control',
    _ => 'other',
  };

  Future<void> _submit(AppLocalizations l10n) async {
    if (!_formKey.currentState!.validate()) return;
    if (widget.profileId == null && _selectedCategories.isEmpty) {
      setState(() => _error = l10n.providerCategoryRequired);
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
      _success = null;
    });

    final repo = ref.read(providerRepositoryProvider);
    final commonProfile = <String, dynamic>{
      'fullName': _nameController.text.trim(),
      'businessName': _businessController.text.trim().isEmpty
          ? null
          : _businessController.text.trim(),
      'contactPhone': _phoneController.text.trim(),
    };
    try {
      if (widget.profileId case final id?) {
        await repo.updateProfile(id, commonProfile);
        if (mounted) setState(() => _success = l10n.providerDraftSaved);
      } else {
        final existing = _profiles
            .map((profile) => profile['profileCategory'])
            .whereType<String>()
            .toSet();
        final newCategories = _selectedCategories
            .where((category) => !existing.contains(category))
            .toList(growable: false);
        String? organisationId = _selectedOrganizationId;
        if (_mode == 'organization' &&
            organisationId == null &&
            newCategories.isNotEmpty) {
          final type =
              newCategories.contains('agency') ||
                  newCategories.contains('real_estate_agent')
              ? 'letting_agency'
              : newCategories.map(_organizationType).toSet().length == 1
              ? _organizationType(newCategories.first)
              : 'other';
          final stamp = DateTime.now().microsecondsSinceEpoch;
          final slug =
              'keja-$stamp-${_nameController.text.trim().toLowerCase().replaceAll(RegExp(r'[^a-z0-9]+'), '-').replaceAll(RegExp(r'^-+|-+$'), '')}';
          final organization = await repo.createOrganization({
            'name': _nameController.text.trim(),
            'slug': slug,
            'type': type,
            'contactPhone': _phoneController.text.trim(),
          });
          organisationId = organization['id'] as String?;
          if (organisationId == null) {
            throw StateError('Organization creation returned no identifier');
          }
        }
        for (final category in _selectedCategories) {
          if (existing.contains(category)) continue;
          await repo.createProfile({
            'profileCategory': category,
            ...commonProfile,
            if (_mode == 'organization') ...{
              'businessName': _nameController.text.trim(),
              if (organisationId != null) 'organisationId': organisationId,
            },
          });
        }
        await _loadProfiles();
        if (mounted) setState(() => _success = l10n.providerDraftSaved);
      }
    } catch (error) {
      await _loadProfiles();
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  void _openExistingProfile(String category) {
    for (final profile in _profiles) {
      if (profile['profileCategory'] != category) continue;
      final profileId = profile['id'];
      if (profileId is String) {
        context.push('/provider/onboarding?profileId=$profileId');
      }
      return;
    }
  }

  Future<void> _submitForVerification(AppLocalizations l10n) async {
    final id = widget.profileId;
    if (id == null || _submitting) return;
    setState(() {
      _submitting = true;
      _error = null;
      _success = null;
    });
    try {
      await ref.read(providerRepositoryProvider).submitProfile(id);
      await _loadProfiles();
      if (mounted) setState(() => _success = l10n.providerStatusPending);
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final existingCategories = _profiles
        .map((profile) => profile['profileCategory'])
        .whereType<String>()
        .toSet();
    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.providerOnboardingTitle),
        actions: const [ProviderSignOutButton()],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(l10n.providerOnboardingDescription),
                    const SizedBox(height: 16),
                    if (widget.profileId == null) ...[
                      SegmentedButton<String>(
                        segments: [
                          ButtonSegment(
                            value: 'individual',
                            label: Text(l10n.providerIndividual),
                          ),
                          ButtonSegment(
                            value: 'organization',
                            label: Text(l10n.providerBusiness),
                          ),
                        ],
                        selected: {_mode},
                        onSelectionChanged: (selection) => setState(() {
                          _mode = selection.first;
                          if (_mode != 'organization') {
                            _selectedCategories.remove('agency');
                          }
                        }),
                      ),
                      if (_mode == 'organization') ...[
                        const SizedBox(height: 12),
                        DropdownButtonFormField<String?>(
                          initialValue: _selectedOrganizationId,
                          decoration: InputDecoration(
                            labelText: l10n.providerSelectOrganization,
                          ),
                          items: [
                            DropdownMenuItem<String?>(
                              value: null,
                              child: Text(l10n.providerCreateOrganization),
                            ),
                            ..._organizations.map(
                              (organization) => DropdownMenuItem<String?>(
                                value: organization['id'] as String?,
                                child: Text(
                                  organization['name']?.toString() ??
                                      l10n.providerCreateOrganization,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                            ),
                          ],
                          onChanged: (value) =>
                              setState(() => _selectedOrganizationId = value),
                        ),
                      ],
                      const SizedBox(height: 16),
                      Text(
                        l10n.providerCategoriesLabel,
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 4,
                        children: [
                          for (final category in _categories)
                            FilterChip(
                              label: Text(_categoryLabel(l10n, category)),
                              selected:
                                  _selectedCategories.contains(category) ||
                                  existingCategories.contains(category),
                              onSelected:
                                  (category == 'agency' &&
                                      _mode != 'organization')
                                  ? null
                                  : (selected) {
                                      if (existingCategories.contains(
                                        category,
                                      )) {
                                        _openExistingProfile(category);
                                        return;
                                      }
                                      setState(() {
                                        if (selected) {
                                          _selectedCategories.add(category);
                                        } else {
                                          _selectedCategories.remove(category);
                                        }
                                      });
                                    },
                            ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Text(l10n.providerDriversInviteOnly),
                      const SizedBox(height: 16),
                    ],
                    TextFormField(
                      controller: _nameController,
                      decoration: InputDecoration(labelText: l10n.providerName),
                      validator: (value) =>
                          value == null || value.trim().isEmpty
                          ? l10n.providerRequiredField
                          : null,
                    ),
                    if (_mode == 'individual') ...[
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _businessController,
                        decoration: InputDecoration(
                          labelText: l10n.providerTradingName,
                        ),
                      ),
                    ],
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _phoneController,
                      decoration: InputDecoration(
                        labelText: l10n.providerContactPhone,
                      ),
                      validator: (value) =>
                          value == null || value.trim().isEmpty
                          ? l10n.providerRequiredField
                          : null,
                    ),
                    const SizedBox(height: 20),
                    if (_profiles.isNotEmpty) ...[
                      Text(
                        l10n.providerExistingProfiles,
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                      for (final profile in _profiles)
                        ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text(
                            _categoryLabel(
                              l10n,
                              '${profile['profileCategory'] ?? ''}',
                            ),
                          ),
                          subtitle: Text(
                            _statusLabel(
                              l10n,
                              profile['verificationStatus'] as String?,
                            ),
                          ),
                          trailing: TextButton(
                            onPressed: () => context.push(
                              '/provider/onboarding?profileId=${profile['id']}',
                            ),
                            child: Text(l10n.providerResumeSetup),
                          ),
                        ),
                      const SizedBox(height: 12),
                    ],
                    if (_eligibleCategories.isNotEmpty) ...[
                      Text(
                        'Eligible service categories',
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 4,
                        children: [
                          for (final category in _eligibleCategories)
                            Chip(
                              label: Text(
                                category['name']?.toString() ??
                                    category['id']?.toString() ??
                                    '',
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      OutlinedButton(
                        onPressed: () => context.push('/provider/services'),
                        child: const Text('Manage service offerings'),
                      ),
                      const SizedBox(height: 12),
                    ],
                    if (_eligibleLoading) ...[
                      const LinearProgressIndicator(),
                      const SizedBox(height: 8),
                      const Text('Loading eligible service catalogue...'),
                    ],
                    if (_eligibleError != null) ...[
                      Text(
                        'Could not load eligible service catalogue: $_eligibleError',
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.error,
                        ),
                      ),
                      TextButton(
                        onPressed: _eligibleLoading
                            ? null
                            : _loadEligibleCatalogue,
                        child: Text(l10n.retry),
                      ),
                    ],
                    if (_error != null) ...[
                      Text(
                        _error!,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.error,
                        ),
                      ),
                      const SizedBox(height: 8),
                    ],
                    if (_success != null) ...[
                      Text(
                        _success!,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.primary,
                        ),
                      ),
                      const SizedBox(height: 8),
                    ],
                    FilledButton(
                      onPressed: _submitting ? null : () => _submit(l10n),
                      child: _submitting
                          ? const SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : Text(l10n.providerAddCategories),
                    ),
                    if (widget.profileId != null) ...[
                      const SizedBox(height: 8),
                      OutlinedButton(
                        onPressed: _submitting
                            ? null
                            : () => _submitForVerification(l10n),
                        child: Text(l10n.providerSubmitForVerification),
                      ),
                    ],
                  ],
                ),
              ),
            ),
    );
  }
}
