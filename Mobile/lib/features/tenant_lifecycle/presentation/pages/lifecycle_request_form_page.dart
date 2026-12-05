import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/features/tenant_lifecycle/presentation/state/tenant_lifecycle_state.dart';

class LifecycleRequestFormPage extends ConsumerStatefulWidget {
  const LifecycleRequestFormPage({super.key});

  @override
  ConsumerState<LifecycleRequestFormPage> createState() => _LifecycleRequestFormPageState();
}

class _LifecycleRequestFormPageState extends ConsumerState<LifecycleRequestFormPage> {
  static const _types = <String, String>{
    'renewal': 'Request renewal',
    'non_renewal': 'Intention not to renew',
    'notice_to_vacate': 'Notice to vacate',
    'move_out_inspection': 'Request move-out inspection',
  };

  String _type = 'renewal';
  final _messageController = TextEditingController();
  DateTime? _moveOutDate;
  DateTime? _inspectionDate;
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _messageController.dispose();
    super.dispose();
  }

  Future<void> _pickDate({required bool inspection}) async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: now.add(const Duration(days: 7)),
      firstDate: now,
      lastDate: now.add(const Duration(days: 365 * 3)),
    );
    if (picked == null) return;
    setState(() {
      if (inspection) {
        _inspectionDate = picked;
      } else {
        _moveOutDate = picked;
      }
    });
  }

  String _fmt(DateTime? d) => d == null
      ? 'Not set'
      : '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  Future<void> _submit() async {
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final ds = ref.read(tenantLifecycleRemoteDataSourceProvider);
      await ds.createLifecycleRequest(
        requestType: _type,
        proposedMoveOutDate:
            (_type == 'notice_to_vacate' || _type == 'non_renewal') ? _fmt(_moveOutDate) : null,
        preferredInspectionDate:
            _type == 'move_out_inspection' ? _fmt(_inspectionDate) : null,
        message: _messageController.text.trim().isEmpty ? null : _messageController.text.trim(),
      );
      ref.invalidate(lifecycleRequestsProvider);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Request submitted')),
      );
      Navigator.of(context).pop();
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = error.toString();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final needsMoveOut = _type == 'notice_to_vacate' || _type == 'non_renewal';
    final needsInspection = _type == 'move_out_inspection';
    return AppPageFrame(
      title: 'New tenancy request',
      description: 'Submitting a request does not change your tenancy. Your landlord will review it.',
      children: [
        if (_error != null) ...[
          AppNotice(message: _error!, type: NoticeType.error),
          const SizedBox(height: 16),
        ],
        AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              DropdownButtonFormField<String>(
                initialValue: _type,
                decoration: const InputDecoration(labelText: 'Request type'),
                items: _types.entries
                    .map((e) => DropdownMenuItem<String>(value: e.key, child: Text(e.value)))
                    .toList(growable: false),
                onChanged: (value) => setState(() => _type = value ?? 'renewal'),
              ),
              if (needsMoveOut) ...[
                const SizedBox(height: 16),
                AppTile(
                  title: 'Proposed move-out date',
                  subtitle: _fmt(_moveOutDate),
                  trailing: const Icon(Icons.calendar_today),
                  onTap: () => _pickDate(inspection: false),
                ),
              ],
              if (needsInspection) ...[
                const SizedBox(height: 16),
                AppTile(
                  title: 'Preferred inspection date',
                  subtitle: _fmt(_inspectionDate),
                  trailing: const Icon(Icons.calendar_today),
                  onTap: () => _pickDate(inspection: true),
                ),
              ],
              const SizedBox(height: 16),
              AppTextField(
                controller: _messageController,
                label: 'Message (optional)',
                maxLines: 3,
              ),
            ],
          ),
        ),
        const SizedBox(height: 24),
        PrimaryButton(
          label: 'Submit request',
          isLoading: _submitting,
          onPressed: _submitting ? null : _submit,
        ),
      ],
    );
  }
}