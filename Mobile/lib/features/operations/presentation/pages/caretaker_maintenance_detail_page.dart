import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/features/operations/data/operations_remote_datasource.dart';
import 'package:get_keja_mobile/features/operations/presentation/state/operations_provider.dart';

class CaretakerMaintenanceDetailPage extends ConsumerStatefulWidget {
  const CaretakerMaintenanceDetailPage({required this.requestId, super.key});

  final String requestId;

  @override
  ConsumerState<CaretakerMaintenanceDetailPage> createState() =>
      _CaretakerMaintenanceDetailPageState();
}

class _CaretakerMaintenanceDetailPageState
    extends ConsumerState<CaretakerMaintenanceDetailPage> {
  final TextEditingController _notes = TextEditingController();
  bool _saving = false;

  @override
  void dispose() {
    _notes.dispose();
    super.dispose();
  }

  Future<void> _update(String status) async {
    setState(() => _saving = true);
    try {
      final data = ref.read(operationsRemoteDataSourceProvider);
      await data.caretakerUpdateMaintenance(
        requestId: widget.requestId,
        status: status,
        resolutionNotes: _notes.text.trim().isEmpty ? null : _notes.text.trim(),
      );
      if (!mounted) return;
      ref.invalidate(caretakerMaintenanceDetailProvider(widget.requestId));
      ref.invalidate(caretakerMaintenanceProvider);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Maintenance status updated')),
      );
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Unable to update task: $error')),
      );
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final detail = ref.watch(caretakerMaintenanceDetailProvider(widget.requestId));
    return Scaffold(
      appBar: AppBar(title: const Text('Maintenance Task')),
      body: detail.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.lock_outline, size: 64, color: Colors.orange),
              const SizedBox(height: 12),
              const Text('Task unavailable or unauthorized'),
              const SizedBox(height: 8),
              Text('$error', textAlign: TextAlign.center),
              const SizedBox(height: 12),
              OutlinedButton(
                onPressed: () => ref.invalidate(
                  caretakerMaintenanceDetailProvider(widget.requestId),
                ),
                child: const Text('Retry'),
              ),
            ],
          ),
        ),
        data: (task) => ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              '${task['maintenanceType'] ?? 'Maintenance'}',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 8),
            Text('Status: ${task['status'] ?? 'unknown'}'),
            if (task['unitId'] != null) Text('Unit: ${task['unitId']}'),
            const SizedBox(height: 16),
            Text(task['description'] as String? ?? 'No description'),
            const SizedBox(height: 16),
            TextField(
              controller: _notes,
              maxLines: 4,
              decoration: const InputDecoration(
                labelText: 'Work notes',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                OutlinedButton(
                  onPressed: _saving ? null : () => _update('acknowledged'),
                  child: const Text('Acknowledge'),
                ),
                OutlinedButton(
                  onPressed: _saving ? null : () => _update('in_progress'),
                  child: const Text('Start work'),
                ),
                OutlinedButton(
                  onPressed: _saving ? null : () => _update('awaiting_parts_access'),
                  child: const Text('Await parts/access'),
                ),
                FilledButton(
                  onPressed: _saving ? null : () => _update('resolved'),
                  child: const Text('Mark resolved'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
