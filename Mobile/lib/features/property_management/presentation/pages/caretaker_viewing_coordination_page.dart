library features.property_management.presentation.pages.caretaker_viewing_coordination_page;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';
import 'package:go_router/go_router.dart';

class CaretakerViewingCoordinationPage extends ConsumerStatefulWidget {
  final String visitId;
  const CaretakerViewingCoordinationPage({super.key, required this.visitId});

  @override
  ConsumerState<CaretakerViewingCoordinationPage> createState() => _CaretakerViewingCoordinationPageState();
}

class _CaretakerViewingCoordinationPageState extends ConsumerState<CaretakerViewingCoordinationPage> {
  Map<String, dynamic> _visit = {};
  bool _loading = true;
  String? _error;
  bool _attended = false;
  String _outcome = '';
  String _notes = '';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final repo = ref.read(propertyRepositoryProvider);
    try {
      final list = await repo.getCaretakerAssignedViewings();
      final visit = list.firstWhere((v) => v['id'] == widget.visitId, orElse: () => {});
      if (!mounted) return;
      setState(() { _visit = visit; _loading = false; });
    } catch (error) {
      if (!mounted) return;
      setState(() { _error = error.toString(); _loading = false; });
    }
  }

  Future<void> _coordinate() async {
    final repo = ref.read(propertyRepositoryProvider);
    try {
      await repo.coordinateViewing(
        visitId: widget.visitId,
        attended: _attended,
        coordinationOutcome: _outcome.isNotEmpty ? _outcome : null,
        notes: _notes.isNotEmpty ? _notes : null,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Coordination recorded')),
      );
      context.pop();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Failed: $error'), backgroundColor: Colors.red),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    if (_error != null) return Scaffold(body: Center(child: Text(_error!)));

    return Scaffold(
      appBar: AppBar(title: const Text('Viewing Coordination')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Visitor: ${_visit['visitorName'] ?? 'N/A'}'),
            Text('Property: ${_visit['propertyId'] ?? 'N/A'}'),
            Text('Status: ${_visit['status'] ?? 'N/A'}'),
            const SizedBox(height: 24),
            const Text('Did the visitor attend?'),
            Row(
              children: [
                Checkbox(
                  value: _attended,
                  onChanged: (val) => setState(() => _attended = val ?? false),
                ),
                const Text('Attended'),
              ],
            ),
            const SizedBox(height: 16),
            TextField(
              decoration: const InputDecoration(labelText: 'Coordination outcome', border: OutlineInputBorder()),
              onChanged: (val) => _outcome = val,
            ),
            const SizedBox(height: 16),
            TextField(
              decoration: const InputDecoration(labelText: 'Notes', border: OutlineInputBorder()),
              maxLines: 3,
              onChanged: (val) => _notes = val,
            ),
            const SizedBox(height: 24),
            ElevatedButton(onPressed: _coordinate, child: const Text('Record Coordination')),
          ],
        ),
      ),
    );
  }
}
