// Task 16.12 — route wrapper that opens the property form at a specific section.
// Loads the property through the existing notifier (backend enforces access),
// then renders the existing CreatePropertyPage in edit mode. No duplicate form.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/generated/app_localizations.dart';
import '../../domain/property_form_sections.dart';
import '../state/property_state.dart';
import 'create_property_page.dart';

class PropertyEditPage extends ConsumerStatefulWidget {
  const PropertyEditPage({super.key, required this.propertyId, this.section});

  final String propertyId;
  final PropertyFormSection? section;

  @override
  ConsumerState<PropertyEditPage> createState() => _PropertyEditPageState();
}

class _PropertyEditPageState extends ConsumerState<PropertyEditPage> {
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    try {
      await ref.read(propertyNotifierProvider.notifier).loadProperty(widget.propertyId);
    } catch (e) {
      _error = e.toString();
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    if (_loading) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    final property = ref.watch(propertyNotifierProvider).selectedProperty;
    if (_error != null || property == null || property.id != widget.propertyId) {
      return Scaffold(
        appBar: AppBar(),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Text(_error ?? l10n.propertyLoadFailed),
          ),
        ),
      );
    }
    return CreatePropertyPage(property: property, initialSection: widget.section);
  }
}