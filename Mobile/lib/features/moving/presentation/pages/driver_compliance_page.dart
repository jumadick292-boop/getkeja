// Driver compliance + availability (Task 14.17) — self-service document
// management and readiness surfaced from the server-authoritative overview.
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/driver_portal_state.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';

class DriverCompliancePage extends ConsumerStatefulWidget {
  const DriverCompliancePage({super.key});

  @override
  ConsumerState<DriverCompliancePage> createState() => _DriverCompliancePageState();
}

class _DriverCompliancePageState extends ConsumerState<DriverCompliancePage> {
  bool _uploading = false;

  static const Map<String, String> _mime = <String, String>{
    'pdf': 'application/pdf',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'png': 'image/png',
    'webp': 'image/webp',
  };

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() => ref.read(driverComplianceProvider.notifier).load());
  }

  Future<void> _upload(String documentType, {String? replaceId}) async {
    final files = await FilePicker.pickFiles(
      type: FileType.custom,
      allowedExtensions: _mime.keys.toList(),
    );
    if (files.isEmpty) return;
    final picked = files.first;
    final path = picked.path;
    if (path == null) {
      _toast('Could not read the selected file');
      return;
    }
    final ext = (picked.extension ?? '').toLowerCase();
    setState(() => _uploading = true);
    try {
      final ds = ref.read(movingRemoteDataSourceProvider);
      if (replaceId != null) {
        await ds.replaceDriverDocument(
          documentId: replaceId,
          filePath: path,
          fileName: picked.name,
          mimeType: _mime[ext] ?? 'application/octet-stream',
          documentType: documentType,
        );
      } else {
        await ds.uploadDriverDocument(
          filePath: path,
          fileName: picked.name,
          mimeType: _mime[ext] ?? 'application/octet-stream',
          documentType: documentType,
        );
      }
      await ref.read(driverComplianceProvider.notifier).load();
      _toast(replaceId != null ? 'Document replaced' : 'Document uploaded');
    } catch (error) {
      _toast('Upload failed: $error');
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _setAvailability(String availability) async {
    try {
      await ref.read(driverComplianceProvider.notifier).setAvailability(availability);
    } catch (error) {
      _toast('Could not update availability: $error');
    }
  }

  void _toast(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _uploadNew() async {
    final controller = TextEditingController(text: 'driving_licence');
    final type = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Document type'),
        content: TextField(
          controller: controller,
          decoration: const InputDecoration(hintText: 'e.g. driving_licence, national_id'),
        ),
        actions: <Widget>[
          TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel')),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(controller.text.trim()),
            child: const Text('Pick file'),
          ),
        ],
      ),
    );
    if (type == null || type.isEmpty) return;
    await _upload(type);
  }

  Color _statusColor(String status) {
    switch (status) {
      case 'approved':
        return Colors.green;
      case 'rejected':
        return Colors.red;
      case 'under_review':
      case 'replacement_uploaded':
        return Colors.orange;
      default:
        return Colors.grey;
    }
  }

  @override
  Widget build(BuildContext context) {
    final async = ref.watch(driverComplianceProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Compliance & availability')),
      floatingActionButton: _uploading
          ? null
          : FloatingActionButton.extended(
              onPressed: _uploadNew,
              icon: const Icon(Icons.upload_file),
              label: const Text('Upload'),
            ),
      body: async.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text('Could not load compliance: $e')),
        data: (data) {
          final driver = data['driver'] as Map<String, dynamic>;
          final documents = (data['documents'] as List?)?.whereType<Map<String, dynamic>>().toList() ?? <Map<String, dynamic>>[];
          final requirements = (data['requirements'] as List?)?.whereType<Map<String, dynamic>>().toList() ?? <Map<String, dynamic>>[];
          final readiness = data['readiness'] as Map<String, dynamic>;
          final eligible = readiness['eligible'] as bool? ?? false;
          final reasons = (readiness['reasons'] as List?)?.whereType<String>().toList() ?? <String>[];
          final availability = driver['availability'] as String? ?? 'available';
          return RefreshIndicator(
            onRefresh: () => ref.read(driverComplianceProvider.notifier).load(),
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: <Widget>[
                Card(
                  color: eligible ? Colors.green.shade50 : Colors.orange.shade50,
                  child: ListTile(
                    leading: Icon(eligible ? Icons.verified_user : Icons.warning_amber),
                    title: Text(eligible ? 'Ready for assignment' : 'Not ready for assignment'),
                    subtitle: Text(eligible ? 'All mandatory documents approved.' : reasons.join('\n')),
                  ),
                ),
                const SizedBox(height: 12),
                Text('Availability', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  children: <Widget>[
                    ChoiceChip(
                      label: const Text('Available'),
                      selected: availability == 'available',
                      onSelected: (_) => _setAvailability('available'),
                    ),
                    ChoiceChip(
                      label: const Text('Unavailable'),
                      selected: availability == 'unavailable',
                      onSelected: (_) => _setAvailability('unavailable'),
                    ),
                  ],
                ),
                const Divider(height: 32),
                Text('Documents', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 8),
                if (documents.isEmpty)
                  const Text('No documents uploaded yet.')
                else
                  ...documents.map((doc) {
                    final status = doc['status'] as String? ?? 'uploaded';
                    final type = doc['documentType'] as String? ?? '';
                    final expires = doc['expiresAt'] as String?;
                    final reason = doc['rejectionReason'] as String?;
                    return Card(
                      child: ListTile(
                        title: Text(type.replaceAll('_', ' ')),
                        subtitle: Text(
                          '$status${expires != null ? ' • expires $expires' : ''}${reason != null ? '\n$reason' : ''}',
                        ),
                        trailing: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: <Widget>[
                            Icon(Icons.circle, size: 12, color: _statusColor(status)),
                            IconButton(
                              tooltip: 'Replace',
                              icon: const Icon(Icons.refresh),
                              onPressed: () => _upload(type, replaceId: doc['id'] as String),
                            ),
                          ],
                        ),
                      ),
                    );
                  }),
                if (requirements.isNotEmpty) ...<Widget>[
                  const Divider(height: 32),
                  Text('Company requirements', style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 8),
                  ...requirements.map((r) => ListTile(
                        dense: true,
                        leading: Icon(r['isMandatory'] == true ? Icons.star : Icons.star_outline, size: 18),
                        title: Text((r['documentType'] as String).replaceAll('_', ' ')),
                        trailing: Text(r['isMandatory'] == true ? 'Mandatory' : 'Optional'),
                      )),
                ],
              ],
            ),
          );
        },
      ),
    );
  }
}