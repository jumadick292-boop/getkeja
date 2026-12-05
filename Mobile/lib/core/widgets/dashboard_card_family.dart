import 'package:flutter/material.dart';

import '../../app/theme/design_system.dart';
import '../../l10n/generated/app_localizations.dart';
import 'design_widgets.dart';

/// Photo-led service business card. Optional claims (rating, price, verified,
/// availability) are only shown when the caller has real values for them.
class ServiceProviderPortfolioPreview {
  const ServiceProviderPortfolioPreview({
    required this.url,
    required this.onTap,
    this.isVideo = false,
  });

  final String url;
  final VoidCallback onTap;
  final bool isVideo;
}

class ServiceProviderCard extends StatelessWidget {
  const ServiceProviderCard({
    required this.name,
    required this.category,
    required this.onTap,
    this.description,
    this.location,
    this.imageUrl,
    this.rating,
    this.reviewCount,
    this.startingPrice,
    this.availability,
    this.portfolioPreviews = const <ServiceProviderPortfolioPreview>[],
    this.photoCount = 0,
    this.videoCount = 0,
    this.onViewProfile,
    this.verified = false,
    this.actionLabel,
    this.onAction,
    super.key,
  });

  final String name;
  final String category;
  final String? description;
  final String? location;
  final String? imageUrl;
  final double? rating;
  final int? reviewCount;
  final String? startingPrice;
  final String? availability;
  final List<ServiceProviderPortfolioPreview> portfolioPreviews;
  final int photoCount;
  final int videoCount;
  final VoidCallback? onViewProfile;
  final bool verified;
  final String? actionLabel;
  final VoidCallback? onAction;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return ClipRRect(
      borderRadius: AppBorderRadius.mediumRadius,
      child: AppCard(
        padding: EdgeInsets.zero,
        child: InkWell(
          onTap: onTap,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Stack(
                children: [
                  AspectRatio(
                    aspectRatio: 16 / 7,
                    child: imageUrl == null || imageUrl!.isEmpty
                        ? const _CardImagePlaceholder(
                            icon: Icons.storefront_outlined,
                          )
                        : Image.network(
                            imageUrl!,
                            fit: BoxFit.cover,
                            errorBuilder: (_, __, ___) =>
                                const _CardImagePlaceholder(
                                  icon: Icons.storefront_outlined,
                                ),
                          ),
                  ),
                  if (verified)
                    Positioned(
                      top: AppSpacing.sm,
                      left: AppSpacing.sm,
                      child: _Pill(
                        icon: Icons.verified_rounded,
                        label: l10n.verified,
                      ),
                    ),
                ],
              ),
              Padding(
                padding: AppSpacing.cardPadding,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: AppTypography.titleMedium.copyWith(
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        if (rating != null && reviewCount != null)
                          _Pill(
                            icon: Icons.star_rounded,
                            label:
                                '${rating!.toStringAsFixed(1)} · $reviewCount',
                          ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      category,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppTypography.bodySmall.copyWith(
                        color: AppColors.brand,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (description?.isNotEmpty == true) ...[
                      const SizedBox(height: AppSpacing.xs),
                      Text(
                        description!,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: AppTypography.bodySmall.copyWith(
                          color: AppColors.mutedText,
                        ),
                      ),
                    ],
                    if (location?.isNotEmpty == true ||
                        startingPrice?.isNotEmpty == true ||
                        availability?.isNotEmpty == true) ...[
                      const SizedBox(height: AppSpacing.sm),
                      Wrap(
                        spacing: AppSpacing.md,
                        runSpacing: AppSpacing.xs,
                        children: [
                          if (location?.isNotEmpty == true)
                            _Info(icon: Icons.place_outlined, label: location!),
                          if (startingPrice?.isNotEmpty == true)
                            _Info(
                              icon: Icons.payments_outlined,
                              label: startingPrice!,
                            ),
                          if (availability?.isNotEmpty == true)
                            _Info(
                              icon: Icons.schedule_outlined,
                              label: availability!,
                            ),
                        ],
                      ),
                    ],
                    if (portfolioPreviews.isNotEmpty) ...[
                      const SizedBox(height: AppSpacing.sm),
                      SizedBox(
                        height: 72,
                        child: ListView.separated(
                          scrollDirection: Axis.horizontal,
                          itemCount: portfolioPreviews.length,
                          separatorBuilder: (_, _) =>
                              const SizedBox(width: AppSpacing.sm),
                          itemBuilder: (context, index) {
                            final preview = portfolioPreviews[index];
                            return InkWell(
                              onTap: preview.onTap,
                              borderRadius: AppBorderRadius.mediumRadius,
                              child: ClipRRect(
                                borderRadius: AppBorderRadius.mediumRadius,
                                child: SizedBox(
                                  width: 96,
                                  height: 72,
                                  child: Stack(
                                    fit: StackFit.expand,
                                    children: [
                                      preview.url.isEmpty
                                          ? const _CardImagePlaceholder(
                                              icon: Icons.photo_outlined,
                                            )
                                          : Image.network(
                                              preview.url,
                                              fit: BoxFit.cover,
                                              errorBuilder: (_, _, _) =>
                                                  const _CardImagePlaceholder(
                                                    icon: Icons
                                                        .broken_image_outlined,
                                                  ),
                                            ),
                                      if (preview.isVideo)
                                        const Align(
                                          alignment: Alignment.center,
                                          child: CircleAvatar(
                                            radius: 16,
                                            backgroundColor: Color(0xCC000000),
                                            child: Icon(
                                              Icons.play_arrow_rounded,
                                              color: Colors.white,
                                              size: 20,
                                            ),
                                          ),
                                        ),
                                    ],
                                  ),
                                ),
                              ),
                            );
                          },
                        ),
                      ),
                      if (photoCount > 0 || videoCount > 0) ...[
                        const SizedBox(height: AppSpacing.xs),
                        Text(
                          [
                            if (photoCount > 0)
                              '$photoCount ${photoCount == 1 ? 'photo' : 'photos'}',
                            if (videoCount > 0)
                              '$videoCount ${videoCount == 1 ? 'video' : 'videos'}',
                          ].join(' · '),
                          style: AppTypography.bodySmall.copyWith(
                            color: AppColors.mutedText,
                          ),
                        ),
                      ],
                    ],
                    if (onViewProfile != null) ...[
                      const SizedBox(height: AppSpacing.xs),
                      Align(
                        alignment: Alignment.centerLeft,
                        child: TextButton(
                          onPressed: onViewProfile,
                          child: const Text('View profile'),
                        ),
                      ),
                    ],
                    if (actionLabel != null && onAction != null) ...[
                      const SizedBox(height: AppSpacing.sm),
                      Align(
                        alignment: Alignment.centerRight,
                        child: TextButton(
                          onPressed: onAction,
                          child: Text(actionLabel!),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Compact card for an actual service offering in a provider catalogue.
class ServiceCatalogueCard extends StatelessWidget {
  const ServiceCatalogueCard({
    required this.name,
    required this.onTap,
    this.description,
    this.imageUrl,
    this.pricing,
    this.duration,
    super.key,
  });
  final String name;
  final String? description;
  final String? imageUrl;
  final String? pricing;
  final String? duration;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => AppCard(
    onTap: onTap,
    child: Row(
      children: [
        ClipRRect(
          borderRadius: AppBorderRadius.mediumRadius,
          child: SizedBox(
            width: 72,
            height: 72,
            child: imageUrl == null || imageUrl!.isEmpty
                ? const _CardImagePlaceholder(
                    icon: Icons.home_repair_service_outlined,
                  )
                : Image.network(
                    imageUrl!,
                    fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => const _CardImagePlaceholder(
                      icon: Icons.home_repair_service_outlined,
                    ),
                  ),
          ),
        ),
        const SizedBox(width: AppSpacing.md),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppTypography.titleSmall.copyWith(
                  fontWeight: FontWeight.w700,
                ),
              ),
              if (description?.isNotEmpty == true) ...[
                const SizedBox(height: 3),
                Text(
                  description!,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: AppTypography.bodySmall.copyWith(
                    color: AppColors.mutedText,
                  ),
                ),
              ],
              if (pricing != null || duration != null) ...[
                const SizedBox(height: AppSpacing.xs),
                Text(
                  [
                    if (pricing != null) pricing!,
                    if (duration != null) duration!,
                  ].join(' · '),
                  style: AppTypography.labelSmall.copyWith(
                    color: AppColors.brand,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ],
          ),
        ),
        const Icon(Icons.chevron_right_rounded),
      ],
    ),
  );
}

/// Shared structure for real requests, bookings, jobs and financial records.
class WorkflowRecordCard extends StatelessWidget {
  const WorkflowRecordCard({
    required this.title,
    required this.status,
    this.onTap,
    this.subtitle,
    this.detail,
    this.icon = Icons.assignment_outlined,
    super.key,
  });
  final String title;
  final String status;
  final String? subtitle;
  final String? detail;
  final IconData icon;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final color = _statusColor(status);
    return AppCard(
      onTap: onTap,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 42,
            height: 42,
            decoration: BoxDecoration(
              color: color.withValues(alpha: .10),
              borderRadius: AppBorderRadius.mediumRadius,
            ),
            child: Icon(icon, color: color),
          ),
          const SizedBox(width: AppSpacing.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: AppTypography.titleSmall.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.xs),
                    _Pill(
                      label: status.replaceAll('_', ' ').toUpperCase(),
                      color: color,
                    ),
                  ],
                ),
                if (subtitle?.isNotEmpty == true) ...[
                  const SizedBox(height: 4),
                  Text(
                    subtitle!,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTypography.bodySmall.copyWith(
                      color: AppColors.mutedText,
                    ),
                  ),
                ],
                if (detail?.isNotEmpty == true) ...[
                  const SizedBox(height: 4),
                  Text(
                    detail!,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: AppTypography.bodySmall,
                  ),
                ],
              ],
            ),
          ),
          const Icon(Icons.chevron_right_rounded),
        ],
      ),
    );
  }
}

class FinancialRecordCard extends StatelessWidget {
  const FinancialRecordCard({
    required this.title,
    required this.amount,
    required this.status,
    this.onTap,
    this.reference,
    this.date,
    super.key,
  });
  final String title, amount, status;
  final String? reference, date;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => WorkflowRecordCard(
    title: title,
    status: status.toUpperCase(),
    subtitle: [
      if (reference?.isNotEmpty == true) reference!,
      if (date?.isNotEmpty == true) date!,
    ].join(' · '),
    detail: amount,
    icon: Icons.receipt_long_outlined,
    onTap: onTap,
  );
}

class DashboardQuickActionCard extends StatelessWidget {
  const DashboardQuickActionCard({
    required this.label,
    required this.icon,
    required this.onTap,
    this.description,
    super.key,
  });
  final String label;
  final String? description;
  final IconData icon;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => AppCard(
    onTap: onTap,
    child: Row(
      children: [
        Icon(icon, color: AppColors.brand),
        const SizedBox(width: AppSpacing.sm),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppTypography.labelLarge.copyWith(
                  fontWeight: FontWeight.w600,
                ),
              ),
              if (description != null)
                Text(
                  description!,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppTypography.bodySmall.copyWith(
                    color: AppColors.mutedText,
                  ),
                ),
            ],
          ),
        ),
        const Icon(Icons.arrow_forward_rounded, size: 18),
      ],
    ),
  );
}

class _Info extends StatelessWidget {
  const _Info({required this.icon, required this.label});
  final IconData icon;
  final String label;
  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      Icon(icon, size: 15, color: AppColors.mutedText),
      const SizedBox(width: 4),
      Text(
        label,
        style: AppTypography.labelSmall.copyWith(color: AppColors.mutedText),
      ),
    ],
  );
}

class _Pill extends StatelessWidget {
  const _Pill({required this.label, this.icon, this.color});
  final String label;
  final IconData? icon;
  final Color? color;
  @override
  Widget build(BuildContext context) {
    final tint = color ?? AppColors.warning;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: tint.withValues(alpha: .12),
        borderRadius: BorderRadius.circular(AppBorderRadius.round),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 14, color: tint),
            const SizedBox(width: 3),
          ],
          Text(
            label,
            style: AppTypography.labelSmall.copyWith(
              color: tint,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}

class _CardImagePlaceholder extends StatelessWidget {
  const _CardImagePlaceholder({required this.icon});
  final IconData icon;
  @override
  Widget build(BuildContext context) => ColoredBox(
    color: AppColors.pageBackground,
    child: Center(child: Icon(icon, color: AppColors.mutedText, size: 30)),
  );
}

Color _statusColor(String status) => switch (status.toLowerCase()) {
  'completed' ||
  'confirmed' ||
  'published' ||
  'paid' ||
  'available' => AppColors.success,
  'in_progress' ||
  'in progress' ||
  'pending' ||
  'pending_review' ||
  'awaiting_confirmation' => AppColors.warning,
  'cancelled' || 'rejected' || 'failed' || 'overdue' => AppColors.error,
  _ => AppColors.inactive,
};
