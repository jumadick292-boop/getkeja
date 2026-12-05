import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';
import 'package:get_keja_mobile/features/provider/presentation/state/provider_state.dart';
import 'package:get_keja_mobile/features/provider/presentation/widgets/provider_sign_out_button.dart';

/// Provider services overview + create (Task 13.4). API-backed.
class ProviderServicesPage extends ConsumerStatefulWidget {
  const ProviderServicesPage({super.key});

  @override
  ConsumerState<ProviderServicesPage> createState() =>
      _ProviderServicesPageState();
}

class _ProviderServicesPageState extends ConsumerState<ProviderServicesPage> {
  Map<String, dynamic> _catalogue = <String, dynamic>{};
  List<Map<String, dynamic>> _profiles = <Map<String, dynamic>>[];
  String? _catalogueError;
  String? _profilesError;

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(_load);
  }

  Future<void> _load() async {
    ref.read(providerServicesProvider.notifier).load();
    final repo = ref.read(providerRepositoryProvider);
    try {
      final catalogue = await repo.getCatalogue();
      if (mounted) {
        setState(() => _catalogue = catalogue);
      }
    } catch (error) {
      if (mounted) setState(() => _catalogueError = error.toString());
    }
    try {
      final profiles = await repo.listProfiles();
      if (mounted) setState(() => _profiles = profiles);
    } catch (error) {
      if (mounted) setState(() => _profilesError = error.toString());
    }
  }

  String _profileCategoryLabel(AppLocalizations l10n, String? category) =>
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
        'pest_control_service_provider' => 'Pest control',
        _ => category ?? l10n.providerAccounts,
      };

  Future<void> _addService() async {
    final l10n = AppLocalizations.of(context)!;
    if (_profiles.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_profilesError ?? l10n.providerError)),
      );
      return;
    }
    final providerProfiles = _profiles
        .where((profile) => profile['id'] is String)
        .toList(growable: false);
    if (providerProfiles.isEmpty) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(l10n.providerError)));
      return;
    }
    final categories = (_catalogue['categories'] as List? ?? <dynamic>[])
        .whereType<Map<String, dynamic>>()
        .toList();
    if (categories.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_catalogueError ?? l10n.providerError)),
      );
      return;
    }
    final titleController = TextEditingController();
    final descriptionController = TextEditingController();
    final amountController = TextEditingController();
    String? selectedProfileId = providerProfiles.first['id'] as String;
    String? selectedCategory;
    String status = 'draft';
    final Set<String> selectedCapabilities = <String>{};
    final formKey = GlobalKey<FormState>();

    final saved = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (dialogContext, setDialogState) => AlertDialog(
          title: Text(l10n.providerAddService),
          content: Form(
            key: formKey,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  DropdownButtonFormField<String>(
                    initialValue: selectedProfileId,
                    decoration: InputDecoration(
                      labelText: l10n.providerAccounts,
                    ),
                    items: providerProfiles
                        .map(
                          (profile) => DropdownMenuItem<String>(
                            value: profile['id'] as String,
                            child: Text(
                              _profileCategoryLabel(
                                l10n,
                                profile['profileCategory'] as String?,
                              ),
                            ),
                          ),
                        )
                        .toList(),
                    onChanged: (value) => selectedProfileId = value,
                    validator: (value) =>
                        value == null ? l10n.providerRequired : null,
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    initialValue: selectedCategory,
                    decoration: InputDecoration(
                      labelText: l10n.providerServiceCategory,
                    ),
                    items: categories
                        .map(
                          (c) => DropdownMenuItem<String>(
                            value: c['id'] as String,
                            child: Text(
                              c['name'] as String? ?? c['id'] as String,
                            ),
                          ),
                        )
                        .toList(),
                    onChanged: (v) => selectedCategory = v,
                    validator: (v) => v == null ? l10n.providerRequired : null,
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: titleController,
                    decoration: InputDecoration(
                      labelText: l10n.providerServiceTitle,
                    ),
                    validator: (v) => (v == null || v.trim().isEmpty)
                        ? l10n.providerRequired
                        : null,
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: descriptionController,
                    decoration: const InputDecoration(
                      labelText: 'Package description',
                    ),
                    maxLines: 3,
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    initialValue: status,
                    decoration: InputDecoration(labelText: l10n.providerStatus),
                    items: const [
                      DropdownMenuItem(value: 'draft', child: Text('Draft')),
                      DropdownMenuItem(value: 'active', child: Text('Active')),
                    ],
                    onChanged: (v) => status = v ?? 'draft',
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: amountController,
                    keyboardType: TextInputType.number,
                    decoration: InputDecoration(
                      labelText: l10n.providerBaseAmount,
                    ),
                  ),
                  if (selectedCategory != null &&
                      (categories.firstWhere(
                            (c) => c['id'] == selectedCategory,
                            orElse: () => <String, dynamic>{},
                          )['domain'] ==
                          'landscaping')) ...[
                    const SizedBox(height: 12),
                    const Text(
                      'Landscaping / gardening capabilities',
                      style: TextStyle(fontWeight: FontWeight.w600),
                    ),
                    for (final capability
                        in (_catalogue['capabilities'] as List? ??
                                const <dynamic>[])
                            .whereType<Map>()
                            .where((c) => c['domain'] == 'landscaping'))
                      CheckboxListTile(
                        contentPadding: EdgeInsets.zero,
                        value: selectedCapabilities.contains(
                          capability['id']?.toString(),
                        ),
                        title: Text(
                          capability['name']?.toString() ??
                              capability['id']?.toString() ??
                              'Capability',
                        ),
                        onChanged: (value) {
                          final id = capability['id']?.toString();
                          if (id == null) return;
                          setDialogState(() {
                            if (value == true) {
                              selectedCapabilities.add(id);
                            } else {
                              selectedCapabilities.remove(id);
                            }
                          });
                        },
                      ),
                  ],
                  if (selectedCategory != null &&
                      (categories.firstWhere(
                            (c) => c['id'] == selectedCategory,
                            orElse: () => <String, dynamic>{},
                          )['domain'] ==
                          'pest_control')) ...[
                    const SizedBox(height: 12),
                    const Text(
                      'Pest control capabilities',
                      style: TextStyle(fontWeight: FontWeight.w600),
                    ),
                    for (final capability
                        in (_catalogue['capabilities'] as List? ??
                                const <dynamic>[])
                            .whereType<Map>()
                            .where((c) => c['domain'] == 'pest_control'))
                      CheckboxListTile(
                        contentPadding: EdgeInsets.zero,
                        value: selectedCapabilities.contains(
                          capability['id']?.toString(),
                        ),
                        title: Text(
                          capability['name']?.toString() ??
                              capability['id']?.toString() ??
                              'Capability',
                        ),
                        onChanged: (value) {
                          final id = capability['id']?.toString();
                          if (id == null) return;
                          setDialogState(() {
                            if (value == true) {
                              selectedCapabilities.add(id);
                            } else {
                              selectedCapabilities.remove(id);
                            }
                          });
                        },
                      ),
                  ],
                  if (selectedCategory != null &&
                      (categories.firstWhere(
                            (c) => c['id'] == selectedCategory,
                            orElse: () => <String, dynamic>{},
                          )['domain'] ==
                          'solar')) ...[
                    const SizedBox(height: 12),
                    const Text(
                      'Solar capabilities',
                      style: TextStyle(fontWeight: FontWeight.w600),
                    ),
                    for (final capability
                        in (_catalogue['capabilities'] as List? ??
                                const <dynamic>[])
                            .whereType<Map>()
                            .where((c) => c['domain'] == 'solar'))
                      CheckboxListTile(
                        contentPadding: EdgeInsets.zero,
                        value: selectedCapabilities.contains(
                          capability['id']?.toString(),
                        ),
                        title: Text(
                          capability['name']?.toString() ??
                              capability['id']?.toString() ??
                              'Capability',
                        ),
                        onChanged: (value) {
                          final id = capability['id']?.toString();
                          if (id == null) return;
                          setDialogState(() {
                            if (value == true) {
                              selectedCapabilities.add(id);
                            } else {
                              selectedCapabilities.remove(id);
                            }
                          });
                        },
                      ),
                    if (selectedCategory != null &&
                        const {
                          'painting',
                          'roofing',
                          'flooring',
                          'tiling',
                        }.contains(
                          (categories.firstWhere(
                            (c) => c['id'] == selectedCategory,
                            orElse: () => <String, dynamic>{},
                          ))['domain'],
                        )) ...[
                      const SizedBox(height: 12),
                      const Text(
                        'Finishing capabilities',
                        style: TextStyle(fontWeight: FontWeight.w600),
                      ),
                      for (final capability
                          in (_catalogue['capabilities'] as List? ??
                                  const <dynamic>[])
                              .whereType<Map>()
                              .where((c) {
                                final domain = c['domain']?.toString();
                                return const {
                                  'painting',
                                  'roofing',
                                  'flooring',
                                  'tiling',
                                }.contains(domain);
                              }))
                        CheckboxListTile(
                          contentPadding: EdgeInsets.zero,
                          value: selectedCapabilities.contains(
                            capability['id']?.toString(),
                          ),
                          title: Text(
                            capability['name']?.toString() ??
                                capability['id']?.toString() ??
                                'Capability',
                          ),
                          onChanged: (value) {
                            final id = capability['id']?.toString();
                            if (id == null) return;
                            setDialogState(() {
                              if (value == true) {
                                selectedCapabilities.add(id);
                              } else {
                                selectedCapabilities.remove(id);
                              }
                            });
                          },
                        ),
                    ],
                    if (selectedCategory != null &&
                        (categories.firstWhere(
                              (c) => c['id'] == selectedCategory,
                              orElse: () => <String, dynamic>{},
                            ))['domain'] ==
                            'technical_installation') ...[
                      const SizedBox(height: 12),
                      const Text(
                        'TV / CCTV capabilities',
                        style: TextStyle(fontWeight: FontWeight.w600),
                      ),
                      for (final capability
                          in (_catalogue['capabilities'] as List? ??
                                  const <dynamic>[])
                              .whereType<Map>()
                              .where(
                                (c) => c['domain'] == 'technical_installation',
                              ))
                        CheckboxListTile(
                          contentPadding: EdgeInsets.zero,
                          value: selectedCapabilities.contains(
                            capability['id']?.toString(),
                          ),
                          title: Text(
                            capability['name']?.toString() ??
                                capability['id']?.toString() ??
                                'Capability',
                          ),
                          onChanged: (value) {
                            final id = capability['id']?.toString();
                            if (id == null) return;
                            setDialogState(() {
                              if (value == true) {
                                selectedCapabilities.add(id);
                              } else {
                                selectedCapabilities.remove(id);
                              }
                            });
                          },
                        ),
                    ],
                  ],
                ],
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogContext).pop(false),
              child: Text(l10n.providerCancel),
            ),
            FilledButton(
              onPressed: () {
                if (formKey.currentState?.validate() ?? false) {
                  Navigator.of(dialogContext).pop(true);
                }
              },
              child: Text(l10n.providerSave),
            ),
          ],
        ),
      ),
    );

    if (saved != true) return;
    final selected = categories.firstWhere((c) => c['id'] == selectedCategory);
    final profileId = selectedProfileId;
    if (profileId == null) return;
    final amount = double.tryParse(amountController.text.trim());
    try {
      final created = await ref.read(providerRepositoryProvider).createOffering(
        <String, dynamic>{
          'profileId': profileId,
          'domain': selected['domain'],
          'categoryId': selectedCategory,
          'title': titleController.text.trim(),
          'description': descriptionController.text.trim().isEmpty
              ? null
              : descriptionController.text.trim(),
          'status': status,
          if (selected['domain'] == 'networking')
            'config': <String, dynamic>{
              'serviceType': 'network_installation',
              'package': titleController.text.trim(),
            },
          if (selected['domain'] == 'solar')
            'config': <String, dynamic>{
              'serviceType': 'solar_installation',
              'package': titleController.text.trim(),
            },
          if (selected['domain'] == 'technical_installation')
            'config': <String, dynamic>{
              'serviceType': 'technical_installation',
              'package': titleController.text.trim(),
            },
          if (selected['domain'] == 'pest_control')
            'config': <String, dynamic>{
              'serviceType': 'pest_control',
              'package': titleController.text.trim(),
            },
          if (const {
            'painting',
            'roofing',
            'flooring',
            'tiling',
          }.contains(selected['domain']))
            'config': <String, dynamic>{
              'serviceType': 'finishing',
              'package': titleController.text.trim(),
            },
          if (selectedCapabilities.isNotEmpty)
            'capabilities': <Map<String, dynamic>>[
              for (final id in selectedCapabilities)
                <String, dynamic>{'capabilityId': id, 'enabled': true},
            ],
          if (amount != null)
            'pricing': <String, dynamic>{
              'pricingModel': 'starting',
              'currency': 'KES',
              'baseAmount': amount,
              'isIndicative': true,
            },
        },
      );
      final createdId = created['id']?.toString();
      if (createdId != null && selectedCapabilities.isNotEmpty) {
        await ref.read(providerRepositoryProvider).replaceCapabilities(
          createdId,
          <Map<String, dynamic>>[
            for (final id in selectedCapabilities)
              <String, dynamic>{'capabilityId': id, 'enabled': true},
          ],
        );
      }
      await ref.read(providerServicesProvider.notifier).load();
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(error.toString())));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final state = ref.watch(providerServicesProvider);
    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.providerServices),
        actions: const [ProviderSignOutButton()],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _addService,
        icon: const Icon(Icons.add),
        label: Text(l10n.providerAddService),
      ),
      body: Column(
        children: [
          if (_catalogueError != null)
            AppNotice(message: _catalogueError!, type: NoticeType.error),
          if (_profilesError != null)
            AppNotice(message: _profilesError!, type: NoticeType.error),
          Expanded(
            child: state.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (error, _) => Center(child: Text(error.toString())),
              data: (services) => services.isEmpty
                  ? Center(child: Text(l10n.providerNoServices))
                  : ListView.builder(
                      itemCount: services.length,
                      itemBuilder: (context, index) {
                        final s = services[index];
                        return AppCard(
                          child: ListTile(
                            title: Text(s['title'] as String? ?? ''),
                            subtitle: Text(
                              '${s['categoryName'] ?? s['domain'] ?? ''} · ${s['status'] ?? ''}',
                            ),
                            trailing: Chip(
                              label: Text(s['status'] as String? ?? ''),
                            ),
                          ),
                        );
                      },
                    ),
            ),
          ),
        ],
      ),
    );
  }
}
