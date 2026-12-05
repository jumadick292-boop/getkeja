import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/features/maintenance/presentation/state/maintenance_state.dart';

class LandlordMaintenanceDetailPage extends ConsumerStatefulWidget {
  const LandlordMaintenanceDetailPage({required this.issueId, super.key});

  final String issueId;

  @override
  ConsumerState<LandlordMaintenanceDetailPage> createState() =>
      _LandlordMaintenanceDetailPageState();
}

class _LandlordMaintenanceDetailPageState
    extends ConsumerState<LandlordMaintenanceDetailPage> {
  final TextEditingController _caretakerId = TextEditingController();
  final TextEditingController _notes = TextEditingController();
  bool _saving = false;

  @override
  void dispose() {
    _caretakerId.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _save({String? status}) async {
    setState(() => _saving = true);
    try {
      final data = ref.read(maintenanceRemoteDataSourceProvider);
      await data.updateLandlordIssue(
        issueId: widget.issueId,
        status: status,
        assignedToUserId: _caretakerId.text.trim().isEmpty
            ? null
            : _caretakerId.text.trim(),
        resolutionNotes: _notes.text.trim().isEmpty ? null : _notes.text.trim(),
      );
      if (!mounted) return;
      ref.invalidate(landlordMaintenanceDetailProvider(widget.issueId));
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Maintenance updated')),
      );
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Unable to update maintenance: $error')),
      );
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final detail = ref.watch(landlordMaintenanceDetailProvider(widget.issueId));
    return Scaffold(
      appBar: AppBar(
        title: const Text('Maintenance Detail'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh),
            onPressed: () =>
                ref.invalidate(landlordMaintenanceDetailProvider(widget.issueId)),
          ),
        ],
      ),
      body: detail.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.lock_outline, size: 64, color: Colors.orange),
              const SizedBox(height: 12),
              const Text('Request unavailable or unauthorized'),
              const SizedBox(height: 8),
              Text('$error', textAlign: TextAlign.center),
              OutlinedButton(
                onPressed: () =>
                    ref.invalidate(landlordMaintenanceDetailProvider(widget.issueId)),
                child: const Text('Retry'),
              ),
            ],
          ),
        ),
        data: (item) => ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              '${item['title'] ?? 'Maintenance request'}',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 8),
            Text('Status: ${item['status'] ?? 'unknown'}'),
            Text('Priority: ${item['priority'] ?? 'unknown'}'),
            Text('Category: ${item['category'] ?? 'unknown'}'),
            if (item['unitId'] != null) Text('Unit: ${item['unitId']}'),
            if (item['tenancyId'] != null)
              Text('Tenancy: ${item['tenancyId']}'),
            const SizedBox(height: 16),
            Text('${item['description'] ?? 'No description'}'),
            const SizedBox(height: 16),
            TextField(
              controller: _caretakerId,
              decoration: const InputDecoration(
                labelText: 'Assigned caretaker user ID',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _notes,
              maxLines: 3,
              decoration: const InputDecoration(
                labelText: 'Resolution / work notes',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                FilledButton(
                  onPressed: _saving ? null : () => _save(status: 'assigned'),
                  child: const Text('Assign / Reassign'),
                ),
                OutlinedButton(
                  onPressed: _saving ? null : () => _save(status: 'in_progress'),
                  child: const Text('Request work'),
                ),
                OutlinedButton(
                  onPressed: _saving ? null : () => _save(status: 'resolved'),
                  child: const Text('Confirm resolved'),
                ),
                OutlinedButton(
                  onPressed: _saving ? null : () => _save(status: 'closed'),
                  child: const Text('Close'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
