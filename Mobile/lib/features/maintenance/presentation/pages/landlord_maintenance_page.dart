import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/features/maintenance/presentation/state/maintenance_state.dart';

class LandlordMaintenancePage extends ConsumerStatefulWidget {
  const LandlordMaintenancePage({this.propertyId, super.key});

  final String? propertyId;

  @override
  ConsumerState<LandlordMaintenancePage> createState() =>
      _LandlordMaintenancePageState();
}

class _LandlordMaintenancePageState
    extends ConsumerState<LandlordMaintenancePage> {
  String? _status;
  String? _priority;
  final TextEditingController _unitId = TextEditingController();

  @override
  void dispose() {
    _unitId.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final filters = <String, String?>{
      'propertyId': widget.propertyId,
      'unitId': _unitId.text.trim().isEmpty ? null : _unitId.text.trim(),
      'status': _status,
      'priority': _priority,
    };
    final requests = ref.watch(landlordMaintenanceProvider(filters));

    return Scaffold(
      appBar: AppBar(
        title: const Text('Property Maintenance'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            icon: const Icon(Icons.refresh),
            onPressed: () =>
                ref.invalidate(landlordMaintenanceProvider(filters)),
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(12),
            child: Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                SizedBox(
                  width: 150,
                  child: TextField(
                    controller: _unitId,
                    decoration: const InputDecoration(
                      labelText: 'Unit ID',
                      isDense: true,
                    ),
                    onSubmitted: (_) => setState(() {}),
                  ),
                ),
                DropdownButton<String>(
                  hint: const Text('Status'),
                  value: _status,
                  items: const [
                    'new',
                    'acknowledged',
                    'in_progress',
                    'assigned',
                    'resolved',
                    'closed',
                  ].map((value) => DropdownMenuItem(value: value, child: Text(value))).toList(),
                  onChanged: (value) => setState(() => _status = value),
                ),
                DropdownButton<String>(
                  hint: const Text('Priority'),
                  value: _priority,
                  items: const ['low', 'medium', 'high', 'urgent', 'emergency']
                      .map((value) => DropdownMenuItem(value: value, child: Text(value)))
                      .toList(),
                  onChanged: (value) => setState(() => _priority = value),
                ),
              ],
            ),
          ),
          Expanded(
            child: requests.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (error, _) => Center(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Icon(Icons.error_outline, size: 64, color: Colors.red),
                    const SizedBox(height: 12),
                    Text('$error', textAlign: TextAlign.center),
                    const SizedBox(height: 12),
                    OutlinedButton.icon(
                      onPressed: () =>
                          ref.invalidate(landlordMaintenanceProvider(filters)),
                      icon: const Icon(Icons.refresh),
                      label: const Text('Retry'),
                    ),
                  ],
                ),
              ),
              data: (items) {
                if (items.isEmpty) {
                  return const Center(child: Text('No authorized maintenance requests'));
                }
                return RefreshIndicator(
                  onRefresh: () async =>
                      ref.invalidate(landlordMaintenanceProvider(filters)),
                  child: ListView.builder(
                    physics: const AlwaysScrollableScrollPhysics(),
                    itemCount: items.length,
                    itemBuilder: (context, index) {
                      final item = items[index];
                      return Card(
                        margin: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 6,
                        ),
                        child: ListTile(
                          title: Text('${item['title'] ?? 'Maintenance request'}'),
                          subtitle: Text(
                            '${item['category'] ?? ''} • '
                            '${item['priority'] ?? ''} • '
                            '${item['status'] ?? ''}',
                          ),
                          trailing: const Icon(Icons.chevron_right),
                          onTap: () => context.push(
                            '/landlord/maintenance/${item['id']}',
                          ),
                        ),
                      );
                    },
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}
