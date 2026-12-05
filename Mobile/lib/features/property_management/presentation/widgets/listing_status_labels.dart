import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

/// Task 16.8 — localized listing status labels (single source of truth).
/// Covers the platform `listing_status` values plus the moderation states.
String listingStatusLabel(AppLocalizations l10n, String? status) {
  switch (status) {
    case 'published':
      return l10n.listingStatusPublished;
    case 'pending_review':
      return l10n.listingStatusPendingReview;
    case 'rejected':
      return l10n.listingStatusRejected;
    case 'paused':
      return l10n.listingStatusPaused;
    case 'withdrawn':
      return l10n.listingStatusWithdrawn;
    case 'archived':
      return l10n.listingStatusArchived;
    case 'draft':
    default:
      return l10n.listingStatusDraft;
  }
}