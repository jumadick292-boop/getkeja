import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/features/messaging/presentation/state/messaging_state.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/marketplace_request_access.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/state/marketplace_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class ProviderPublicProfilePage extends ConsumerWidget {
  const ProviderPublicProfilePage({
    required this.provider,
    required this.categoryName,
    this.categoryId,
    this.domain,
    super.key,
  });

  final Map<String, dynamic> provider;
  final String categoryName;
  final String? categoryId;
  final String? domain;

  Future<void> _message(
    BuildContext context,
    WidgetRef ref,
    String profileId,
  ) async {
    try {
      final conversation = await ref
          .read(messagingRemoteDataSourceProvider)
          .startConversation(
            type: 'provider_profile',
            providerProfileId: profileId,
          );
      final id = conversation['id']?.toString();
      if (id != null && context.mounted) {
        await context.push('/messaging/conversations/$id');
      }
    } on AppException {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(AppLocalizations.of(context)!.providerMessageError),
          ),
        );
      }
    }
  }

  Future<void> _call(BuildContext context, String phone) async {
    var launched = false;
    try {
      launched = await launchUrl(Uri(scheme: 'tel', path: phone));
    } on PlatformException {
      launched = false;
    }
    if (!launched && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(AppLocalizations.of(context)!.providerCallError),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final roles = ref.watch(marketplaceUserRolesProvider);
    final requestRestriction = categoryId == null
        ? l10n.marketplaceRoleNotSupported
        : MarketplaceRequestAccess.restrictionMessage(categoryId!, roles, l10n);
    final organizationId = provider['organizationId']?.toString();
    final isOrganizationProfile =
        organizationId != null && organizationId.isNotEmpty;
    final verifiedLabel = isOrganizationProfile
        ? l10n.providerOrganizationVerified
        : l10n.providerIndividualVerified;
    final isVerified = isOrganizationProfile
        ? provider['organizationVerified'] == true
        : provider['providerProfileVerified'] == true;
    final name = (provider['businessName'] ?? provider['providerName'] ?? '')
        .toString()
        .trim();
    final description = provider['description']?.toString().trim() ?? '';
    final phone = provider['publicCallPhone']?.toString().trim() ?? '';
    final profileId = provider['profileId']?.toString();
    final image = provider['profilePhotoUrl']?.toString();
    final coverImage = provider['coverImageUrl']?.toString();
    final portfolioPhotos =
        (provider['portfolioPhotos'] as List<dynamic>? ?? const <dynamic>[])
            .whereType<Map>()
            .toList(growable: false);
    final portfolioVideos =
        (provider['portfolioVideos'] as List<dynamic>? ?? const <dynamic>[])
            .whereType<Map>()
            .toList(growable: false);
    final area = [
      provider['city']?.toString(),
      provider['county']?.toString(),
      provider['areaDescription']?.toString(),
    ].where((part) => part != null && part.isNotEmpty).join(' · ');
    final offerings =
        (provider['offerings'] as List<dynamic>? ?? const <dynamic>[])
            .whereType<Map>()
            .toList(growable: false);

    return Scaffold(
      appBar: AppBar(
        title: Text(
          name.isEmpty ? l10n.providerDiscoveryGenericProvider : name,
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (coverImage != null && coverImage.startsWith('https://'))
                  ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: Image.network(
                      coverImage,
                      height: 210,
                      width: double.infinity,
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) => const SizedBox.shrink(),
                    ),
                  ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    if (image != null && image.startsWith('https://'))
                      CircleAvatar(
                        radius: 30,
                        backgroundImage: NetworkImage(image),
                        onBackgroundImageError: (_, _) {},
                      )
                    else
                      CircleAvatar(
                        radius: 30,
                        child: Text(
                          name.isEmpty
                              ? '?'
                              : name.characters.first.toUpperCase(),
                        ),
                      ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        name.isEmpty
                            ? l10n.providerDiscoveryGenericProvider
                            : name,
                        style: Theme.of(context).textTheme.headlineSmall,
                      ),
                    ),
                    if (isVerified)
                      Tooltip(
                        message: verifiedLabel,
                        child: Icon(
                          Icons.verified_rounded,
                          color: Theme.of(context).colorScheme.primary,
                          semanticLabel: verifiedLabel,
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(categoryName),
                if (area.isNotEmpty) ...[const SizedBox(height: 6), Text(area)],
                if (description.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  Text(description),
                ],
                if ((provider['reviewCount'] as num?)?.toInt() case final count?
                    when count > 0) ...[
                  const SizedBox(height: 12),
                  Text(
                    '${(provider['averageRating'] as num?)?.toDouble().toStringAsFixed(1) ?? '0.0'} · $count ${l10n.providerDiscoveryReviews}',
                  ),
                ],
              ],
            ),
          ),
          if (categoryId != null && requestRestriction != null) ...[
            const SizedBox(height: 12),
            AppCard(
              child: Semantics(
                liveRegion: true,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Icon(Icons.lock_outline_rounded),
                    const SizedBox(width: 12),
                    Expanded(child: Text(requestRestriction)),
                  ],
                ),
              ),
            ),
          ],
          if (portfolioPhotos.isNotEmpty) ...[
            const SizedBox(height: 20),
            AppSectionHeader(title: l10n.portfolio),
            const SizedBox(height: 8),
            GridView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                crossAxisSpacing: 8,
                mainAxisSpacing: 8,
                childAspectRatio: 1,
              ),
              itemCount: portfolioPhotos.length,
              itemBuilder: (context, index) {
                final photo = portfolioPhotos[index];
                final url =
                    photo['thumbnailUrl']?.toString() ??
                    photo['url']?.toString() ??
                    '';
                final caption = photo['caption']?.toString();
                return ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      if (url.startsWith('https://'))
                        Image.network(
                          url,
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) =>
                              const ColoredBox(color: Color(0xFFE8ECEF)),
                        )
                      else
                        const ColoredBox(color: Color(0xFFE8ECEF)),
                      if (caption != null && caption.isNotEmpty)
                        Align(
                          alignment: Alignment.bottomLeft,
                          child: Container(
                            width: double.infinity,
                            color: const Color(0x99000000),
                            padding: const EdgeInsets.all(8),
                            child: Text(
                              caption,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(color: Colors.white),
                            ),
                          ),
                        ),
                    ],
                  ),
                );
              },
            ),
          ],
          if (portfolioVideos.isNotEmpty) ...[
            const SizedBox(height: 20),
            AppSectionHeader(title: l10n.providerPortfolioVideos),
            const SizedBox(height: 8),
            ...portfolioVideos.map((video) {
              final url = video['url']?.toString() ?? '';
              final thumbnail = video['thumbnailUrl']?.toString();
              final caption = video['caption']?.toString();
              return Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: AppCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (thumbnail != null && thumbnail.startsWith('https://'))
                        ClipRRect(
                          borderRadius: BorderRadius.circular(12),
                          child: Image.network(
                            thumbnail,
                            height: 180,
                            width: double.infinity,
                            fit: BoxFit.cover,
                          ),
                        ),
                      if (caption != null && caption.isNotEmpty) ...[
                        const SizedBox(height: 8),
                        Text(caption),
                      ],
                      if (url.startsWith('https://'))
                        TextButton.icon(
                          onPressed: () => context.push(
                            '/services/providers/video',
                            extra: <String, dynamic>{
                              'url': url,
                              'caption': caption,
                            },
                          ),
                          icon: const Icon(Icons.play_circle_outline),
                          label: Text(l10n.providerPortfolioPlay),
                        ),
                    ],
                  ),
                ),
              );
            }),
          ],
          if (offerings.isNotEmpty) ...[
            const SizedBox(height: 20),
            AppSectionHeader(title: l10n.providerDiscoveryOfferings),
            const SizedBox(height: 8),
            ...offerings.map((offering) {
              final title =
                  offering['title']?.toString() ??
                  offering['categoryName']?.toString() ??
                  categoryName;
              final detail = offering['description']?.toString() ?? '';
              final pricing = offering['pricing'];
              final pricingParts = <String>[];
              if (pricing is Map) {
                final model = pricing['pricingModel']?.toString() ?? '';
                if (model.isNotEmpty) {
                  pricingParts.add(model.replaceAll('_', ' '));
                }
                if (pricing['baseAmount'] != null) {
                  pricingParts.add(
                    '${pricing['currency'] ?? 'KES'} ${pricing['baseAmount']}',
                  );
                }
                if (pricing['minimumCharge'] != null) {
                  pricingParts.add(
                    'minimum ${pricing['currency'] ?? 'KES'} ${pricing['minimumCharge']}',
                  );
                }
                final notes = pricing['priceNotes']?.toString();
                if (notes != null && notes.isNotEmpty) {
                  pricingParts.add(notes);
                }
              }
              final capabilities =
                  (offering['capabilities'] as List<dynamic>? ??
                          const <dynamic>[])
                      .whereType<Map>()
                      .toList(growable: false);
              return AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: Theme.of(context).textTheme.titleMedium),
                    if (detail.isNotEmpty) ...[
                      const SizedBox(height: 6),
                      Text(detail),
                    ],
                    for (final capability in capabilities) ...[
                      const SizedBox(height: 6),
                      Text(
                        '• ${capability['name']?.toString() ?? capability['id']?.toString() ?? 'Service capability'}'
                        '${(capability['detail']?.toString() ?? '').isEmpty ? '' : ' — ${capability['detail']}'}',
                      ),
                    ],
                    if (pricingParts.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Text(pricingParts.join(' · ')),
                    ],
                  ],
                ),
              );
            }),
          ],
        ],
      ),
      bottomNavigationBar: SafeArea(
        minimum: const EdgeInsets.all(16),
        child: Wrap(
          alignment: WrapAlignment.center,
          spacing: 8,
          runSpacing: 8,
          children: [
            OutlinedButton.icon(
              onPressed: profileId == null || profileId.isEmpty
                  ? null
                  : () => _message(context, ref, profileId),
              icon: const Icon(Icons.message_outlined),
              label: Text(l10n.providerMessage),
            ),
            if (phone.isNotEmpty)
              OutlinedButton.icon(
                onPressed: () => _call(context, phone),
                icon: const Icon(Icons.call_outlined),
                label: Text(l10n.providerCall),
              ),
            if (requestRestriction == null &&
                categoryId != null &&
                domain != null &&
                profileId != null &&
                profileId.isNotEmpty)
              FilledButton.icon(
                onPressed: () => context.push(
                  '/marketplace/request/new',
                  extra: <String, dynamic>{
                    'categoryId': categoryId,
                    'categoryName': categoryName,
                    'domain': domain,
                    'targetProviderProfileId': profileId,
                  },
                ),
                icon: const Icon(Icons.request_quote_outlined),
                label: Text(l10n.requestService),
              ),
          ],
        ),
      ),
    );
  }
}
