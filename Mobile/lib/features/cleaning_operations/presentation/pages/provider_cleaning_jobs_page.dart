// Provider cleaning jobs list + detail (Task 13.13).
import 'package:flutter/material.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../app/theme/design_system.dart';
import '../../../../core/widgets/design_widgets.dart';
import '../../../../core/errors/app_exceptions.dart';
import '../../../../l10n/generated/app_localizations.dart';
import '../../../scheduling/presentation/state/scheduling_state.dart';
import '../state/cleaning_operations_state.dart';

class ProviderCleaningJobsPage extends ConsumerWidget {
  const ProviderCleaningJobsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final jobsAsync = ref.watch(providerCleaningJobsProvider);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.cleaningOperations)),
      body: jobsAsync.when(
        data: (jobs) {
          if (jobs.isEmpty) {
            return Center(
              child: Text(
                l10n.cleaningOperationsEmpty,
                style: AppTypography.bodyMedium,
              ),
            );
          }
          return RefreshIndicator(
            onRefresh: () async => ref.invalidate(providerCleaningJobsProvider),
            child: ListView.builder(
              padding: AppSpacing.screenPadding,
              itemCount: jobs.length,
              itemBuilder: (context, i) {
                final job = jobs[i];
                return AppCard(
                  margin: const EdgeInsets.only(bottom: 12),
                  onTap: () => context.push(
                    '/cleaning-operations/provider/jobs/${job['id']}',
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        job['categoryId']?.toString() ?? '',
                        style: AppTypography.titleMedium,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Status: ${job['status']}',
                        style: AppTypography.bodySmall,
                      ),
                      if ((job['serviceAddress']?.toString() ?? '')
                          .isNotEmpty) ...[
                        const SizedBox(height: 4),
                        Text(
                          job['serviceAddress'].toString(),
                          style: AppTypography.bodySmall,
                        ),
                      ],
                      if (job['agreedPrice'] != null) ...[
                        const SizedBox(height: 4),
                        Text(
                          '${job['currency'] ?? 'KES'} ${job['agreedPrice']}',
                          style: AppTypography.bodySmall,
                        ),
                      ],
                    ],
                  ),
                );
              },
            ),
          );
        },
        loading: () => const AppListSkeleton(rows: 5),
        error: (_, __) => AppNotice(
          message: l10n.couldNotLoadNotifications,
          type: NoticeType.error,
          actionLabel: l10n.retry,
          onAction: () => ref.invalidate(providerCleaningJobsProvider),
        ),
      ),
    );
  }
}

class ProviderCleaningJobDetailPage extends ConsumerStatefulWidget {
  const ProviderCleaningJobDetailPage({super.key, required this.jobId});

  final String jobId;

  @override
  ConsumerState<ProviderCleaningJobDetailPage> createState() =>
      _ProviderCleaningJobDetailPageState();
}

class _ProviderCleaningJobDetailPageState
    extends ConsumerState<ProviderCleaningJobDetailPage> {
  bool _busy = false;

  String _errorMessage(Object error) =>
      error is AppException ? error.message : error.toString();

  void _showError(String action, Object error) {
    if (!mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text('$action: ${_errorMessage(error)}')));
  }

  bool _can(Map<String, dynamic> job, String permission) {
    final permissions = job['permissions'];
    return permissions is Map && permissions[permission] == true;
  }

  Future<void> _run(Future<dynamic> Function() action) async {
    setState(() => _busy = true);
    try {
      await action();
      ref.invalidate(providerCleaningJobDetailProvider(widget.jobId));
      ref.invalidate(providerCleaningJobsProvider);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _perform(Future<dynamic> Function() action, String label) async {
    try {
      await _run(action);
    } catch (error) {
      _showError('Could not $label', error);
    }
  }

  Future<Map<String, String>?> _collectFields(
    String title,
    Map<String, String> labels, {
    Set<String> multiline = const <String>{},
  }) async {
    final controllers = <String, TextEditingController>{
      for (final key in labels.keys) key: TextEditingController(),
    };
    try {
      return await showDialog<Map<String, String>>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(title),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                for (final entry in labels.entries)
                  TextField(
                    controller: controllers[entry.key],
                    maxLines: multiline.contains(entry.key) ? 3 : 1,
                    keyboardType:
                        entry.key == 'quantity' ||
                            entry.key == 'proposedCost' ||
                            entry.key == 'estimatedDurationMinutes'
                        ? TextInputType.number
                        : TextInputType.text,
                    decoration: InputDecoration(labelText: entry.value),
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext, <String, String>{
                for (final entry in controllers.entries)
                  if (entry.value.text.trim().isNotEmpty)
                    entry.key: entry.value.text.trim(),
              }),
              child: const Text('Save'),
            ),
          ],
        ),
      );
    } finally {
      for (final controller in controllers.values) {
        controller.dispose();
      }
    }
  }

  Future<void> _assess() async {
    final fields = await _collectFields(
      'Record assessment',
      const {
        'findings': 'Findings (required)',
        'scopeAssessment': 'Scope assessment',
        'recommendedTasks': 'Recommended tasks',
        'estimatedDurationMinutes': 'Estimated duration (minutes)',
        'suppliesRequired': 'Supplies required',
        'safetyConcerns': 'Safety concerns',
        'customerVisibleReport': 'Customer-visible report',
        'internalNotes': 'Internal notes',
      },
      multiline: const {
        'findings',
        'scopeAssessment',
        'recommendedTasks',
        'suppliesRequired',
        'safetyConcerns',
        'customerVisibleReport',
        'internalNotes',
      },
    );
    if (fields == null || !mounted) return;
    if ((fields['findings'] ?? '').isEmpty &&
        (fields['customerVisibleReport'] ?? '').isEmpty) {
      _showError(
        'Assessment not saved',
        'Enter findings or a customer-visible report.',
      );
      return;
    }
    final minutes = fields.remove('estimatedDurationMinutes');
    final duration = minutes == null ? null : int.tryParse(minutes);
    if (minutes != null && (duration == null || duration < 0)) {
      _showError(
        'Assessment not saved',
        'Duration must be a non-negative whole number.',
      );
      return;
    }
    await _perform(
      () async => ref
          .read(cleaningOperationsRemoteDataSourceProvider)
          .recordAssessment(widget.jobId, <String, dynamic>{
            ...fields,
            if (duration != null) 'estimatedDurationMinutes': duration,
            'complete': true,
          }),
      'record assessment',
    );
  }

  Future<void> _createChecklist() async {
    final fields = await _collectFields(
      'Create checklist',
      const {
        'title': 'Checklist title (required)',
        'items': 'Checklist items, one per line (required)',
      },
      multiline: const {'items'},
    );
    if (fields == null || !mounted) return;
    final title = fields['title']?.trim() ?? '';
    final items = (fields['items'] ?? '')
        .split('\n')
        .map((item) => item.trim())
        .where((item) => item.isNotEmpty)
        .toList(growable: false);
    if (title.isEmpty || items.isEmpty) {
      _showError(
        'Checklist not saved',
        'Enter a title and at least one checklist item.',
      );
      return;
    }
    await _perform(
      () async => ref
          .read(cleaningOperationsRemoteDataSourceProvider)
          .addChecklist(widget.jobId, <String, dynamic>{
            'title': title,
            'items': [
              for (var index = 0; index < items.length; index++)
                <String, dynamic>{
                  'id': 'item-${index + 1}',
                  'label': items[index],
                },
            ],
          }),
      'create checklist',
    );
  }

  Future<void> _addArea() async {
    final fields = await _collectFields(
      'Add cleaning area',
      const {
        'name': 'Area name (required)',
        'approximateSize': 'Approximate size',
        'notes': 'Notes',
      },
      multiline: const {'notes'},
    );
    if (fields == null || !mounted) return;
    if ((fields['name'] ?? '').isEmpty) {
      _showError('Area not saved', 'Enter an area name.');
      return;
    }
    await _perform(
      () async => ref.read(cleaningOperationsRemoteDataSourceProvider).addArea(
        widget.jobId,
        <String, dynamic>{...fields, 'areaType': 'room'},
      ),
      'add area',
    );
  }

  Future<void> _addMaterial() async {
    final fields = await _collectFields(
      'Propose cleaning material',
      const {
        'description': 'Material description (required)',
        'quantity': 'Quantity',
        'unit': 'Unit',
        'proposedCost': 'Proposed cost',
        'notes': 'Notes',
      },
      multiline: const {'notes'},
    );
    if (fields == null || !mounted) return;
    if ((fields['description'] ?? '').isEmpty) {
      _showError('Material not saved', 'Enter a material description.');
      return;
    }
    final quantityText = fields.remove('quantity');
    final costText = fields.remove('proposedCost');
    final quantity = quantityText == null
        ? null
        : double.tryParse(quantityText);
    final cost = costText == null ? null : double.tryParse(costText);
    if ((quantityText != null && (quantity == null || quantity <= 0)) ||
        (costText != null && (cost == null || cost < 0))) {
      _showError(
        'Material not saved',
        'Quantity must be positive and cost cannot be negative.',
      );
      return;
    }
    await _perform(
      () async => ref
          .read(cleaningOperationsRemoteDataSourceProvider)
          .addMaterial(widget.jobId, <String, dynamic>{
            ...fields,
            if (quantity != null) 'quantity': quantity,
            if (cost != null) 'proposedCost': cost,
          }),
      'propose material',
    );
  }

  Future<void> _proposeAmendment() async {
    final fields = await _collectFields(
      'Propose scope or cost change',
      const {
        'reason': 'Describe the requested change (required)',
        'additionalCost': 'Additional cost',
      },
      multiline: const {'reason'},
    );
    if (fields == null || !mounted) return;
    if ((fields['reason'] ?? '').isEmpty) {
      _showError('Change not submitted', 'Describe the requested change.');
      return;
    }
    final costText = fields.remove('additionalCost');
    final cost = costText == null ? null : double.tryParse(costText);
    if (costText != null && (cost == null || cost < 0)) {
      _showError(
        'Change not submitted',
        'Additional cost must be a non-negative number.',
      );
      return;
    }
    await _perform(
      () async => ref
          .read(cleaningOperationsRemoteDataSourceProvider)
          .proposeAmendment(widget.jobId, <String, dynamic>{
            ...fields,
            if (cost != null) 'additionalCost': cost,
          }),
      'propose change',
    );
  }

  Future<void> _schedule(Map<String, dynamic> job) async {
    final now = DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: now.add(const Duration(days: 1)),
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: DateTime(now.year + 5),
    );
    if (date == null || !mounted) return;
    final startTime = await showTimePicker(
      context: context,
      initialTime: const TimeOfDay(hour: 9, minute: 0),
    );
    if (startTime == null || !mounted) return;
    final endTime = await showTimePicker(
      context: context,
      initialTime: const TimeOfDay(hour: 10, minute: 0),
    );
    if (endTime == null || !mounted) return;
    final startAt = DateTime(
      date.year,
      date.month,
      date.day,
      startTime.hour,
      startTime.minute,
    );
    final endAt = DateTime(
      date.year,
      date.month,
      date.day,
      endTime.hour,
      endTime.minute,
    );
    if (!endAt.isAfter(startAt)) {
      _showError(
        'Schedule not created',
        'The end time must be after the start time on the selected date.',
      );
      return;
    }
    await _perform(() async {
      await ref
          .read(schedulingRepositoryProvider)
          .createActivity(<String, dynamic>{
            'domain': 'cleaning',
            'resourceId': widget.jobId,
            'startAt': startAt.toUtc().toIso8601String(),
            'endAt': endAt.toUtc().toIso8601String(),
            'timeZone': 'Africa/Nairobi',
            'allDay': false,
            if ((job['serviceAddress']?.toString() ?? '').isNotEmpty)
              'address': job['serviceAddress'],
          });
    }, 'schedule cleaning service');
  }

  Future<void> _complete() async {
    final fields = await _collectFields(
      'Submit completion for confirmation',
      const {'notes': 'Completion notes'},
      multiline: const {'notes'},
    );
    if (fields == null || !mounted) return;
    await _perform(
      () async => ref
          .read(cleaningOperationsRemoteDataSourceProvider)
          .submitCompletion(widget.jobId, notes: fields['notes']),
      'submit completion',
    );
  }

  Future<void> _uploadEvidence() async {
    final picked = await FilePicker.pickFiles(
      type: FileType.custom,
      allowedExtensions: const ['pdf', 'jpg', 'jpeg', 'png', 'webp'],
    );
    if (picked.isEmpty || picked.single.path == null || !mounted) return;
    await _perform(() async {
      await ref
          .read(cleaningOperationsRemoteDataSourceProvider)
          .uploadEvidence(
            widget.jobId,
            picked.single.path!,
            picked.single.name,
            kind: 'evidence',
          );
    }, 'upload evidence');
  }

  Future<void> _revokeStaff(String staffUserId) async {
    await _perform(
      () async => ref
          .read(cleaningOperationsRemoteDataSourceProvider)
          .revokeStaff(widget.jobId, staffUserId),
      'revoke staff assignment',
    );
  }

  Future<void> _openEvidence(String attachmentId) async {
    try {
      final result = await ref
          .read(cleaningOperationsRemoteDataSourceProvider)
          .getEvidenceDownloadUrl(widget.jobId, attachmentId);
      final url = Uri.tryParse(result['url']?.toString() ?? '');
      if (url == null ||
          !await launchUrl(url, mode: LaunchMode.externalApplication)) {
        _showError(
          'Evidence not opened',
          'The secure evidence link could not be opened.',
        );
      }
    } catch (error) {
      _showError('Evidence not opened', error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final detailAsync = ref.watch(
      providerCleaningJobDetailProvider(widget.jobId),
    );
    return Scaffold(
      appBar: AppBar(title: Text(l10n.cleaningOperations)),
      body: detailAsync.when(
        data: (job) {
          final status = job['status']?.toString() ?? '';
          final assessments =
              (job['assessments'] as List<dynamic>? ?? <dynamic>[]);
          final checklists =
              (job['checklists'] as List<dynamic>? ?? <dynamic>[]);
          final areas = (job['areas'] as List<dynamic>? ?? <dynamic>[]);
          final materials = (job['materials'] as List<dynamic>? ?? <dynamic>[]);
          final amendments =
              (job['amendments'] as List<dynamic>? ?? <dynamic>[]);
          final attachments =
              (job['attachments'] as List<dynamic>? ?? <dynamic>[]);
          final staff = (job['staff'] as List<dynamic>? ?? <dynamic>[]);
          final history = (job['history'] as List<dynamic>? ?? <dynamic>[]);
          final canProgress = _can(job, 'provider.cleaning.update_progress');
          final canAssess = _can(job, 'provider.cleaning.manage_assessments');
          final canSchedule = _can(job, 'provider.cleaning.manage_schedule');
          final canPropose = _can(job, 'provider.cleaning.propose_changes');
          final canUploadEvidence = _can(
            job,
            'provider.cleaning.upload_evidence',
          );
          final canAssignStaff = _can(job, 'provider.cleaning.assign_staff');
          final terminal = const {
            'completed',
            'cancelled',
            'failed',
          }.contains(status);
          return ListView(
            padding: AppSpacing.screenPadding,
            children: [
              AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      job['categoryId']?.toString() ?? '',
                      style: AppTypography.titleMedium,
                    ),
                    const SizedBox(height: 4),
                    Text(status, style: AppTypography.bodyMedium),
                    if ((job['serviceAddress']?.toString() ?? '')
                        .isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(
                        job['serviceAddress'].toString(),
                        style: AppTypography.bodySmall,
                      ),
                    ],
                    if (job['agreedPrice'] != null) ...[
                      const SizedBox(height: 4),
                      Text(
                        '${job['currency'] ?? 'KES'} ${job['agreedPrice']}',
                        style: AppTypography.bodySmall,
                      ),
                    ],
                  ],
                ),
              ),
              if (!terminal && canSchedule) ...[
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: _busy ? null : () => _schedule(job),
                  icon: const Icon(Icons.event_available_outlined),
                  label: const Text('Schedule service'),
                ),
                OutlinedButton.icon(
                  onPressed: () => context.push('/scheduling/calendar'),
                  icon: const Icon(Icons.calendar_month_outlined),
                  label: const Text('Open provider calendar'),
                ),
              ],
              if (!terminal && assessments.isEmpty && canAssess)
                PrimaryButton(
                  label: l10n.recordAssessment,
                  onPressed: _busy ? null : _assess,
                ),
              if (!terminal && canProgress) ...[
                OutlinedButton.icon(
                  onPressed: _busy ? null : _createChecklist,
                  icon: const Icon(Icons.playlist_add_check_outlined),
                  label: const Text('Create checklist'),
                ),
                OutlinedButton.icon(
                  onPressed: _busy ? null : _addArea,
                  icon: const Icon(Icons.meeting_room_outlined),
                  label: const Text('Add cleaning area'),
                ),
              ],
              for (final cl in checklists) ...[
                AppSectionHeader(
                  title: (cl as Map)['title']?.toString() ?? l10n.checklist,
                ),
                for (final item
                    in (cl['items'] as List<dynamic>? ?? <dynamic>[])) ...[
                  CheckboxListTile(
                    contentPadding: EdgeInsets.zero,
                    value: (item as Map)['done'] == true,
                    onChanged: _busy || !canProgress
                        ? null
                        : (v) => _perform(
                            () => ref
                                .read(
                                  cleaningOperationsRemoteDataSourceProvider,
                                )
                                .toggleChecklistItem(
                                  widget.jobId,
                                  cl['id'] as String,
                                  item['id'] as String,
                                  v ?? false,
                                ),
                            'update checklist',
                          ),
                    title: Text(item['label']?.toString() ?? ''),
                  ),
                ],
              ],
              if (areas.isNotEmpty) ...[
                AppSectionHeader(title: 'Cleaning areas'),
                for (final area in areas)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text((area as Map)['name']?.toString() ?? ''),
                    subtitle: Text(
                      '${area['status'] ?? 'pending'}${area['approximateSize'] == null ? '' : ' · ${area['approximateSize']}'}',
                    ),
                  ),
              ],
              if (!terminal && canPropose) ...[
                OutlinedButton.icon(
                  onPressed: _busy ? null : _addMaterial,
                  icon: const Icon(Icons.inventory_2_outlined),
                  label: const Text('Propose material'),
                ),
                OutlinedButton.icon(
                  onPressed: _busy ? null : _proposeAmendment,
                  icon: const Icon(Icons.edit_note_outlined),
                  label: const Text('Propose scope or cost change'),
                ),
              ],
              if (materials.isNotEmpty) ...[
                AppSectionHeader(title: 'Materials'),
                for (final material in materials)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(
                      (material as Map)['description']?.toString() ?? '',
                    ),
                    subtitle: Text(
                      '${material['quantity'] ?? ''} ${material['unit'] ?? ''} · ${material['approvalStatus'] ?? 'pending'}'
                      '${material['proposedCost'] == null ? '' : ' · ${job['currency'] ?? 'KES'} ${material['proposedCost']}'}',
                    ),
                  ),
              ],
              if (amendments.isNotEmpty) ...[
                AppSectionHeader(title: 'Scope and cost changes'),
                for (final amendment in amendments)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text((amendment as Map)['reason']?.toString() ?? ''),
                    subtitle: Text(
                      '${amendment['status'] ?? 'pending'} · ${amendment['currency'] ?? job['currency'] ?? 'KES'} ${amendment['additionalCost'] ?? '0'}',
                    ),
                  ),
              ],
              if (canAssignStaff && staff.isNotEmpty) ...[
                AppSectionHeader(title: 'Assigned staff'),
                for (final assignment in staff.where(
                  (item) => (item as Map)['isActive'] == true,
                ))
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.person_outline),
                    title: Text(
                      (assignment as Map)['label']?.toString() ??
                          assignment['userId']?.toString() ??
                          'Assigned staff',
                    ),
                    subtitle: Text(assignment['userId']?.toString() ?? ''),
                    trailing: IconButton(
                      tooltip: 'Remove staff assignment',
                      onPressed: _busy
                          ? null
                          : () => _revokeStaff(assignment['userId'] as String),
                      icon: const Icon(Icons.person_remove_outlined),
                    ),
                  ),
              ],
              if (!terminal && canUploadEvidence) ...[
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: _busy ? null : _uploadEvidence,
                  icon: const Icon(Icons.upload_file_outlined),
                  label: const Text('Upload completion evidence'),
                ),
              ],
              if (attachments.isNotEmpty) ...[
                AppSectionHeader(title: 'Completion evidence'),
                for (final attachment in attachments)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.attach_file),
                    onTap: () =>
                        _openEvidence((attachment as Map)['id'] as String),
                    title: Text(
                      attachment['fileName']?.toString() ??
                          attachment['kind']?.toString() ??
                          'Evidence',
                    ),
                    subtitle: Text(
                      'Uploaded ${(attachment['createdAt'] ?? '').toString()}',
                    ),
                  ),
              ],
              if (canProgress &&
                  const {
                    'confirmed',
                    'awaiting_customer_decision',
                    'scheduled',
                    'assigned',
                  }.contains(status))
                PrimaryButton(
                  label: l10n.startWork,
                  onPressed: _busy
                      ? null
                      : () => _perform(
                          () async => ref
                              .read(cleaningOperationsRemoteDataSourceProvider)
                              .updateProgress(widget.jobId, 'in_progress'),
                          'start work',
                        ),
                ),
              if (canProgress && status == 'in_progress') ...[
                PrimaryButton(
                  label: 'Mark as awaiting supplies',
                  onPressed: _busy
                      ? null
                      : () => _perform(
                          () async => ref
                              .read(cleaningOperationsRemoteDataSourceProvider)
                              .updateProgress(
                                widget.jobId,
                                'awaiting_supplies',
                              ),
                          'update job status',
                        ),
                ),
                PrimaryButton(
                  label: l10n.qualityCheck,
                  onPressed: _busy
                      ? null
                      : () => _perform(
                          () async => ref
                              .read(cleaningOperationsRemoteDataSourceProvider)
                              .updateProgress(widget.jobId, 'quality_check'),
                          'start quality check',
                        ),
                ),
              ],
              if (canProgress && status == 'awaiting_supplies')
                PrimaryButton(
                  label: 'Resume work',
                  onPressed: _busy
                      ? null
                      : () => _perform(
                          () async => ref
                              .read(cleaningOperationsRemoteDataSourceProvider)
                              .updateProgress(widget.jobId, 'in_progress'),
                          'resume work',
                        ),
                ),
              if (canProgress && status == 'quality_check') ...[
                PrimaryButton(
                  label: 'Return to work',
                  onPressed: _busy
                      ? null
                      : () => _perform(
                          () async => ref
                              .read(cleaningOperationsRemoteDataSourceProvider)
                              .updateProgress(widget.jobId, 'in_progress'),
                          'return to work',
                        ),
                ),
                PrimaryButton(
                  label: l10n.confirmCompletion,
                  onPressed: _busy ? null : _complete,
                ),
              ],
              if (history.isNotEmpty) ...[
                AppSectionHeader(title: 'Activity history'),
                for (final event in history.take(10))
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    dense: true,
                    leading: const Icon(Icons.history),
                    title: Text((event as Map)['action']?.toString() ?? ''),
                    subtitle: Text((event['createdAt'] ?? '').toString()),
                  ),
              ],
            ],
          );
        },
        loading: () => const AppListSkeleton(rows: 4),
        error: (_, __) => AppNotice(
          message: l10n.couldNotLoadNotifications,
          type: NoticeType.error,
          actionLabel: l10n.retry,
          onAction: () =>
              ref.invalidate(providerCleaningJobDetailProvider(widget.jobId)),
        ),
      ),
    );
  }
}
