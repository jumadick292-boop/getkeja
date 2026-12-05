// Company driver compliance review + availability (Task 14.17) — provider-side
// review of a driver's documents, server-authoritative readiness, and
// availability override with history.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/features/moving/presentation/state/moving_state.dart';

class ProviderDriverCompliancePage extends ConsumerStatefulWidget {
  const ProviderDriverCompliancePage({super.key, required this.driverId, this.profileId});

  final String driverId;
  final String? profileId;

  @override
  ConsumerState<ProviderDriverCompliancePage> createState() => _ProviderDriverCompliancePageState();
}

class _ProviderDriverCompliancePageState extends ConsumerState<ProviderDriverCompliancePage> {
  bool _loading = true;
  bool _busy = false;
  List<Map<String, dynamic>> _documents = <Map<String, dynamic>>[];
  Map<String, dynamic>? _readiness;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final ds = ref.read(movingRemoteDataSourceProvider);
      final docs = await ds.companyListDriverDocuments(widget.driverId, profileId: widget.profileId);
      final readiness = await ds.getDriverReadiness(widget.driverId, profileId: widget.profileId);
      if (!mounted) return;
      setState(() {
        _documents = docs;
        _readiness = readiness;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = '$e';
        _loading = false;
      });
    }
  }

  Future<void> _review(String documentId, String decision, {String? reason}) async {
    setState(() => _busy = true);
    try {
      final ds = ref.read(movingRemoteDataSourceProvider);
      await ds.reviewDriverDocument(documentId, <String, dynamic>{
        'decision': decision,
        if (reason != null) 'reason': reason,
      });
      await _load();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Document $decision')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _setAvailability(String availability) async {
    setState(() => _busy = true);
    try {
      final ds = ref.read(movingRemoteDataSourceProvider);
      await ds.setDriverCompanyAvailability(widget.driverId, <String, dynamic>{'availability': availability}, profileId: widget.profileId);
      await _load();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _reject(String documentId) async {
    final controller = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Rejection reason'),
        content: TextField(controller: controller, decoration: const InputDecoration(hintText: 'Why is this rejected?')),
        actions: <Widget>[
          TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.of(context).pop(controller.text.trim()), child: const Text('Reject')),
        ],
      ),
    );
    if (reason == null) return;
    await _review(documentId, 'rejected', reason: reason.isEmpty ? null : reason);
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
    return Scaffold(
      appBar: AppBar(title: const Text('Driver compliance')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text('Could not load: $_error'))
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: <Widget>[
                      if (_readiness != null) ...<Widget>[
                        Card(
                          color: (_readiness!['eligible'] as bool? ?? false) ? Colors.green.shade50 : Colors.orange.shade50,
                          child: ListTile(
                            leading: Icon((_readiness!['eligible'] as bool? ?? false) ? Icons.verified_user : Icons.warning_amber),
                            title: Text((_readiness!['eligible'] as bool? ?? false) ? 'Ready for assignment' : 'Not ready'),
                            subtitle: Text(((_readiness!['reasons'] as List?)?.whereType<String>().join('\n')) ?? ''),
                          ),
                        ),
                        const SizedBox(height: 12),
                      ],
                      Text('Availability override', style: Theme.of(context).textTheme.titleMedium),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        children: <String>['available', 'unavailable', 'busy', 'suspended']
                            .map((a) => ActionChip(
                                  label: Text(a),
                                  onPressed: _busy ? null : () => _setAvailability(a),
                                ))
                            .toList(),
                      ),
                      const Divider(height: 32),
                      Text('Documents', style: Theme.of(context).textTheme.titleMedium),
                      const SizedBox(height: 8),
                      if (_documents.isEmpty)
                        const Text('No documents submitted.')
                      else
                        ..._documents.map((doc) {
                          final status = doc['status'] as String? ?? 'uploaded';
                          final type = (doc['documentType'] as String? ?? '').replaceAll('_', ' ');
                          final reason = doc['rejectionReason'] as String?;
                          return Card(
                            child: ListTile(
                              title: Text(type),
                              subtitle: Text('$status${reason != null ? ' • $reason' : ''}'),
                              trailing: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: <Widget>[
                                  Icon(Icons.circle, size: 12, color: _statusColor(status)),
                                  IconButton(
                                    tooltip: 'Approve',
                                    icon: const Icon(Icons.check_circle, color: Colors.green),
                                    onPressed: _busy ? null : () => _review(doc['id'] as String, 'approved'),
                                  ),
                                  IconButton(
                                    tooltip: 'Reject',
                                    icon: const Icon(Icons.cancel, color: Colors.red),
                                    onPressed: _busy ? null : () => _reject(doc['id'] as String),
                                  ),
                                ],
                              ),
                            ),
                          );
                        }),
                    ],
                  ),
                ),
    );
  }
}