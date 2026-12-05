// Customer cleaning job detail (Task 13.13) — assessment report, pending
// amendments, materials approval and completion confirmation.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../app/theme/design_system.dart';
import '../../../../core/widgets/design_widgets.dart';
import '../../../../l10n/generated/app_localizations.dart';
import '../state/cleaning_operations_state.dart';

class CustomerCleaningJobDetailPage extends ConsumerWidget {
  const CustomerCleaningJobDetailPage({super.key, required this.jobId});

  final String jobId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final detailAsync = ref.watch(customerCleaningJobDetailProvider(jobId));
    return Scaffold(
      appBar: AppBar(title: Text(l10n.cleaningOperations)),
      body: detailAsync.when(
        data: (job) {
          final assessments =
              (job['assessments'] as List<dynamic>? ?? <dynamic>[]);
          final amendments =
              (job['amendments'] as List<dynamic>? ?? <dynamic>[]);
          final materials = (job['materials'] as List<dynamic>? ?? <dynamic>[]);
          final attachments =
              (job['attachments'] as List<dynamic>? ?? <dynamic>[]);
          final pendingAmendments = amendments
              .where((a) => (a as Map)['status'] == 'pending')
              .toList();
          final canConfirm = job['status'] == 'completed_pending_confirmation';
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
                    Text('${job['status']}', style: AppTypography.bodyMedium),
                    const SizedBox(height: 4),
                    Text(
                      '${job['currency'] ?? 'KES'} ${job['agreedPrice'] ?? ''}',
                      style: AppTypography.bodyMedium,
                    ),
                  ],
                ),
              ),
              if (assessments.isNotEmpty) ...[
                AppSectionHeader(title: l10n.assessmentReport),
                for (final a in assessments) ...[
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          (a as Map)['customerVisibleReport']?.toString() ??
                              a['findings']?.toString() ??
                              '',
                        ),
                        if ((a['safetyConcerns']?.toString() ?? '')
                            .isNotEmpty) ...[
                          const SizedBox(height: 4),
                          Text(
                            '${l10n.safetyConcerns}: ${a['safetyConcerns']}',
                            style: AppTypography.bodySmall,
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ],
              for (final a in pendingAmendments) ...[
                AppCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        a['reason']?.toString() ?? '',
                        style: AppTypography.bodyMedium,
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          Expanded(
                            child: PrimaryButton(
                              label: l10n.approve,
                              onPressed: () async {
                                await ref
                                    .read(
                                      cleaningOperationsRemoteDataSourceProvider,
                                    )
                                    .decideAmendment(
                                      jobId,
                                      a['id'] as String,
                                      approve: true,
                                    );
                                ref.invalidate(
                                  customerCleaningJobDetailProvider(jobId),
                                );
                              },
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: PrimaryButton(
                              label: l10n.reject,
                              onPressed: () async {
                                await ref
                                    .read(
                                      cleaningOperationsRemoteDataSourceProvider,
                                    )
                                    .decideAmendment(
                                      jobId,
                                      a['id'] as String,
                                      approve: false,
                                    );
                                ref.invalidate(
                                  customerCleaningJobDetailProvider(jobId),
                                );
                              },
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
              for (final material in materials.where(
                (item) => (item as Map)['approvalStatus'] == 'pending',
              )) ...[
                AppCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        material['description']?.toString() ?? '',
                        style: AppTypography.bodyMedium,
                      ),
                      if (material['proposedCost'] != null)
                        Text(
                          '${job['currency'] ?? 'KES'} ${material['proposedCost']}',
                          style: AppTypography.bodySmall,
                        ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          Expanded(
                            child: PrimaryButton(
                              label: l10n.approve,
                              onPressed: () async {
                                await ref
                                    .read(
                                      cleaningOperationsRemoteDataSourceProvider,
                                    )
                                    .decideMaterial(
                                      jobId,
                                      material['id'] as String,
                                      approve: true,
                                    );
                                ref.invalidate(
                                  customerCleaningJobDetailProvider(jobId),
                                );
                              },
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: OutlinedButton(
                              onPressed: () async {
                                await ref
                                    .read(
                                      cleaningOperationsRemoteDataSourceProvider,
                                    )
                                    .decideMaterial(
                                      jobId,
                                      material['id'] as String,
                                      approve: false,
                                    );
                                ref.invalidate(
                                  customerCleaningJobDetailProvider(jobId),
                                );
                              },
                              child: const Text('Reject'),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
              if (attachments.isNotEmpty) ...[
                AppSectionHeader(title: 'Completion evidence'),
                for (final attachment in attachments)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.attach_file),
                    title: Text(
                      (attachment as Map)['fileName']?.toString() ??
                          attachment['kind']?.toString() ??
                          'Evidence',
                    ),
                    onTap: () async {
                      final result = await ref
                          .read(cleaningOperationsRemoteDataSourceProvider)
                          .getEvidenceDownloadUrl(
                            jobId,
                            attachment['id'] as String,
                          );
                      final uri = Uri.tryParse(result['url']?.toString() ?? '');
                      if (uri != null) {
                        await launchUrl(
                          uri,
                          mode: LaunchMode.externalApplication,
                        );
                      }
                    },
                  ),
              ],
              if (canConfirm) ...[
                const SizedBox(height: 8),
                PrimaryButton(
                  label: l10n.confirmCompletion,
                  onPressed: () async {
                    await ref
                        .read(cleaningOperationsRemoteDataSourceProvider)
                        .confirmCompletion(jobId, confirm: true);
                    ref.invalidate(customerCleaningJobDetailProvider(jobId));
                  },
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: () async {
                    await ref
                        .read(cleaningOperationsRemoteDataSourceProvider)
                        .confirmCompletion(jobId, confirm: false);
                    ref.invalidate(customerCleaningJobDetailProvider(jobId));
                  },
                  child: const Text('Reject completion'),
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
              ref.invalidate(customerCleaningJobDetailProvider(jobId)),
        ),
      ),
    );
  }
}
