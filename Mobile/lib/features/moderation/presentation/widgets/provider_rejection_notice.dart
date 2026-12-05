// Task 16.11 — provider-facing rejection notice (own listing history only).
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/generated/app_localizations.dart';
import '../state/moderation_state.dart';

class ProviderRejectionNotice extends ConsumerWidget {
  const ProviderRejectionNotice({super.key, required this.listingId});

  final String listingId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final history = ref.watch(moderationHistoryProvider(listingId));
    return history.maybeWhen(
      data: (reviews) {
        final rejected = reviews.where((r) => r.decision == 'rejected').toList();
        if (rejected.isEmpty) return const SizedBox.shrink();
        final latest = rejected.first;
        return Container(
          width: double.infinity,
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: Theme.of(context).colorScheme.errorContainer,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                l10n.listingRejectedNotice,
                style: Theme.of(context).textTheme.titleSmall?.copyWith(
                      color: Theme.of(context).colorScheme.onErrorContainer,
                      fontWeight: FontWeight.w700,
                    ),
              ),
              const SizedBox(height: 4),
              Text(latest.reason ?? l10n.noRejectionReason),
            ],
          ),
        );
      },
      orElse: () => const SizedBox.shrink(),
    );
  }
}