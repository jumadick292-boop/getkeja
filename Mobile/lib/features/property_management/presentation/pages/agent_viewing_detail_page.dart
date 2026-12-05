library features.property_management.presentation.pages.agent_viewing_detail_page;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/features/property_management/presentation/state/property_state.dart';

class AgentViewingDetailPage extends ConsumerStatefulWidget {
  final String visitId;
  const AgentViewingDetailPage({super.key, required this.visitId});

  @override
  ConsumerState<AgentViewingDetailPage> createState() => _AgentViewingDetailPageState();
}

class _AgentViewingDetailPageState extends ConsumerState<AgentViewingDetailPage> {
  Map<String, dynamic> _visit = {};
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final repo = ref.read(propertyRepositoryProvider);
    try {
      final list = await repo.getAgentAssignedViewings();
      final visit = list.firstWhere((v) => v['id'] == widget.visitId, orElse: () => {});
      if (!mounted) return;
      setState(() { _visit = visit; _loading = false; });
    } catch (error) {
      if (!mounted) return;
      setState(() { _error = error.toString(); _loading = false; });
    }
  }

  Future<void> _action(String action, {Map<String, dynamic>? body}) async {
    final repo = ref.read(propertyRepositoryProvider);
    try {
      if (action == 'complete') {
        await repo.completeViewing(
          visitId: widget.visitId,
          outcome: body?['outcome'] as String?,
          hostNotes: body?['hostNotes'] as String?,
        );
      } else if (action == 'no-show') {
        await repo.markNoShow(
          visitId: widget.visitId,
          reason: body?['reason'] as String?,
        );
      }
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Viewing $action recorded')),
      );
      _load();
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
      appBar: AppBar(title: const Text('Viewing Details')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Visitor: ${_visit['visitorName'] ?? 'N/A'}', style: const TextStyle(fontSize: 18)),
            Text('Phone: ${_visit['visitorPhone'] ?? 'N/A'}'),
            Text('Email: ${_visit['visitorEmail'] ?? 'N/A'}'),
            Text('Property: ${_visit['propertyId'] ?? 'N/A'}'),
            Text('Unit: ${_visit['unitId'] ?? 'N/A'}'),
            Text('Status: ${_visit['status'] ?? 'N/A'}'),
            Text('Outcome: ${_visit['outcome'] ?? 'N/A'}'),
            const SizedBox(height: 24),
            if (_visit['status'] == 'confirmed') ...[
              ElevatedButton.icon(
                onPressed: () => _action('complete', body: {'outcome': 'positive', 'hostNotes': ''}),
                icon: const Icon(Icons.check_circle),
                label: const Text('Complete Viewing'),
              ),
              const SizedBox(height: 8),
              ElevatedButton.icon(
                onPressed: () => _action('no-show', body: {'reason': 'Client did not attend'}),
                icon: const Icon(Icons.event_busy),
                label: const Text('Mark No-Show'),
                style: ElevatedButton.styleFrom(backgroundColor: Colors.orange),
              ),
            ],
            const SizedBox(height: 24),
            TextField(
              decoration: const InputDecoration(labelText: 'Host notes', border: OutlineInputBorder()),
              maxLines: 3,
              onChanged: (val) => _visit['hostNotes'] = val,
            ),
            const SizedBox(height: 16),
            ElevatedButton(
              onPressed: () => _action('complete', body: {'outcome': 'positive', 'hostNotes': _visit['hostNotes']}),
              child: const Text('Save Notes & Complete'),
            ),
          ],
        ),
      ),
    );
  }
}
