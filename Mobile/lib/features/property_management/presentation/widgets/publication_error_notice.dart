// Task 16.11 — actionable, localized publication feedback for providers.
// Maps stable backend codes to a localized explanation and the relevant edit
// section. Unknown codes fall back to a safe generic message. Never parses
// arbitrary English server text.
import 'package:flutter/material.dart';

import '../../../../core/errors/app_exceptions.dart';
import '../../../../l10n/generated/app_localizations.dart';

/// The provider form section a publication issue maps to.
enum PublicationSection { classification, location, pricing, inventory, land }

class PublicationIssueView {
  const PublicationIssueView({required this.message, this.section});
  final String message;
  final PublicationSection? section;
}

/// Localized, actionable view for a single publication code, or null if unknown.
PublicationIssueView? publicationIssueView(AppLocalizations l10n, String code) {
  switch (code) {
    case 'CLASSIFICATION_INCOMPLETE':
      return PublicationIssueView(message: l10n.fixClassification, section: PublicationSection.classification);
    case 'CLASSIFICATION_INVALID':
      return PublicationIssueView(message: l10n.fixClassification, section: PublicationSection.classification);
    case 'LOCATION_INCOMPLETE':
      return PublicationIssueView(message: l10n.fixLocation, section: PublicationSection.location);
    case 'PRICE_MISSING':
      return PublicationIssueView(message: l10n.fixPricing, section: PublicationSection.pricing);
    case 'INVENTORY_UNAVAILABLE':
      return PublicationIssueView(message: l10n.fixInventory, section: PublicationSection.inventory);
    case 'LAND_DETAILS_INCOMPLETE':
      return PublicationIssueView(message: l10n.fixLandDetails, section: PublicationSection.land);
    default:
      return null;
  }
}

/// Renders the structured publication failure with per-issue guidance and an
/// optional navigation callback to the relevant edit section.
class PublicationErrorNotice extends StatelessWidget {
  const PublicationErrorNotice({
    super.key,
    required this.error,
    required this.l10n,
    this.onNavigate,
  });

  final AppException? error;
  final AppLocalizations l10n;
  final void Function(PublicationSection section)? onNavigate;

  @override
  Widget build(BuildContext context) {
    final details = error?.details ?? const <Map<String, dynamic>>[];
    if (details.isEmpty) return const SizedBox.shrink();
    final issues = <PublicationIssueView>[];
    for (final d in details) {
      final code = d['code'];
      if (code is! String) continue;
      issues.add(publicationIssueView(l10n, code) ??
          PublicationIssueView(message: l10n.pubErrorUnknown));
    }
    if (issues.isEmpty) return const SizedBox.shrink();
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
            l10n.publicationNeedsAttention,
            style: Theme.of(context).textTheme.titleSmall?.copyWith(
                  color: Theme.of(context).colorScheme.onErrorContainer,
                  fontWeight: FontWeight.w700,
                ),
          ),
          const SizedBox(height: 8),
          ...issues.map((issue) {
            final section = issue.section;
            return Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(Icons.error_outline, size: 16, color: Theme.of(context).colorScheme.error),
                  const SizedBox(width: 8),
                  Expanded(child: Text(issue.message)),
                  if (section != null && onNavigate != null)
                    TextButton(
                      onPressed: () => onNavigate!(section),
                      child: Text(l10n.editListing),
                    ),
                ],
              ),
            );
          }),
        ],
      ),
    );
  }
}