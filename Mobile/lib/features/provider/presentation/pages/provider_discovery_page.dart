import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/core/widgets/design_widgets.dart';
import 'package:get_keja_mobile/core/widgets/dashboard_card_family.dart';
import 'package:get_keja_mobile/features/provider/presentation/state/provider_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

/// Customer-facing service-provider discovery from Marketplace categories.
/// Reuses the existing /api/v1/provider/discovery endpoint and the existing
/// category request flows. Does not create a second provider subsystem.
class ProviderDiscoveryPage extends ConsumerStatefulWidget {
  const ProviderDiscoveryPage({
    this.initialCategory = 'moving_service_provider',
    this.categoryId,
    this.domain,
    this.categoryName,
    super.key,
  });

  final String initialCategory;
  final String? categoryId;
  final String? domain;
  final String? categoryName;

  @override
  ConsumerState<ProviderDiscoveryPage> createState() =>
      _ProviderDiscoveryPageState();
}

class _ProviderDiscoveryPageState extends ConsumerState<ProviderDiscoveryPage> {
  final _countyController = TextEditingController();
  final _cityController = TextEditingController();
  final _searchController = TextEditingController();
  String _category = 'moving_service_provider';
  String _sortBy = 'recommended';
  double? _minRating;
  ProviderDiscoveryQuery? _query;
  String? _activeCategory;

  @override
  void initState() {
    super.initState();
    _category = widget.initialCategory;
  }

  @override
  void dispose() {
    _countyController.dispose();
    _cityController.dispose();
    _searchController.dispose();
    super.dispose();
  }

  void _search() {
    final county = _countyController.text.trim();
    final city = _cityController.text.trim();
    final serviceSearch = _searchController.text.trim();
    if (county.isEmpty && city.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            AppLocalizations.of(context)!.providerDiscoveryEnterLocation,
          ),
        ),
      );
      return;
    }
    if (serviceSearch.isNotEmpty && serviceSearch.length < 2) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            AppLocalizations.of(context)!.providerDiscoverySearchMinLength,
          ),
        ),
      );
      return;
    }
    setState(() {
      _activeCategory = _category;
      _query = ProviderDiscoveryQuery(
        categoryId: widget.categoryId,
        domain: widget.domain,
        category: widget.categoryId == null ? _category : null,
        county: county.isEmpty ? null : county,
        city: city.isEmpty ? null : city,
        search: serviceSearch.isEmpty ? null : serviceSearch,
        minRating: _minRating,
        sortBy: _sortBy,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final categoryLabels = <String, String>{
      'moving_service_provider': l10n.marketplaceFamilyMoving,
      'laundry_service_provider': l10n.marketplaceFamilyLaundry,
      'garbage_collection_provider': l10n.marketplaceFamilyGarbage,
      'cleaning_service_provider': l10n.marketplaceFamilyCleaning,
      'network_service_provider': l10n.marketplaceFamilyInternetWifi,
      'solar_service_provider': l10n.marketplaceFamilySolar,
      'finishing_service_provider': l10n.marketplaceFamilyFinishing,
      'technical_installation_service_provider': l10n.marketplaceFamilyTvCctv,
      'pest_control_service_provider': l10n.marketplaceFamilyPestControl,
    };
    return Scaffold(
      appBar: AppBar(title: Text(l10n.providerDiscoveryTitle)),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: PrimaryButton(
            label: AppLocalizations.of(context)!.providerDiscoveryFind,
            onPressed: _search,
          ),
        ),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (widget.categoryId == null)
                    DropdownButtonFormField<String>(
                      initialValue: _category,
                      decoration: InputDecoration(
                        labelText: AppLocalizations.of(
                          context,
                        )!.providerDiscoveryServiceType,
                      ),
                      items: categoryLabels.entries
                          .map(
                            (e) => DropdownMenuItem<String>(
                              value: e.key,
                              child: Text(e.value),
                            ),
                          )
                          .toList(growable: false),
                      onChanged: (v) =>
                          setState(() => _category = v ?? _category),
                    )
                  else
                    Text(
                      widget.categoryName ??
                          AppLocalizations.of(context)!.providerDiscoveryTitle,
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                  const SizedBox(height: 12),
                  AppTextField(
                    controller: _countyController,
                    label: AppLocalizations.of(
                      context,
                    )!.providerDiscoveryCounty,
                  ),
                  const SizedBox(height: 12),
                  AppTextField(
                    controller: _cityController,
                    label: AppLocalizations.of(context)!.providerDiscoveryCity,
                  ),
                  const SizedBox(height: 12),
                  AppTextField(
                    controller: _searchController,
                    label: AppLocalizations.of(
                      context,
                    )!.providerDiscoverySearch,
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    initialValue: _sortBy,
                    decoration: InputDecoration(
                      labelText: AppLocalizations.of(
                        context,
                      )!.providerDiscoverySortBy,
                    ),
                    items: [
                      DropdownMenuItem(
                        value: 'recommended',
                        child: Text(
                          AppLocalizations.of(
                            context,
                          )!.providerDiscoveryRecommended,
                        ),
                      ),
                      DropdownMenuItem(
                        value: 'highest_rated',
                        child: Text(
                          AppLocalizations.of(
                            context,
                          )!.providerDiscoveryHighestRated,
                        ),
                      ),
                      DropdownMenuItem(
                        value: 'name',
                        child: Text(
                          AppLocalizations.of(context)!.providerDiscoveryName,
                        ),
                      ),
                    ],
                    onChanged: (value) =>
                        setState(() => _sortBy = value ?? 'recommended'),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<double?>(
                    initialValue: _minRating,
                    decoration: InputDecoration(
                      labelText: AppLocalizations.of(
                        context,
                      )!.providerDiscoveryMinimumRating,
                    ),
                    items: [
                      DropdownMenuItem(
                        value: null,
                        child: Text(
                          AppLocalizations.of(
                            context,
                          )!.providerDiscoveryAnyRating,
                        ),
                      ),
                      for (final rating in [3.0, 4.0, 4.5])
                        DropdownMenuItem(
                          value: rating,
                          child: Text(rating.toStringAsFixed(1)),
                        ),
                    ],
                    onChanged: (value) => setState(() => _minRating = value),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            AppSectionHeader(
              title: AppLocalizations.of(
                context,
              )!.providerDiscoveryRequestTitle,
              subtitle: AppLocalizations.of(
                context,
              )!.providerDiscoveryRequestSubtitle,
            ),
            const SizedBox(height: 8),
            SecondaryButton(
              label: AppLocalizations.of(
                context,
              )!.providerDiscoveryBrowseMarketplace,
              onPressed: () => context.push('/marketplace'),
            ),
            const SizedBox(height: 24),
            if (_query != null)
              Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  AppSectionHeader(
                    title: AppLocalizations.of(
                      context,
                    )!.providerDiscoveryResults,
                    subtitle:
                        widget.categoryName ??
                        categoryLabels[_activeCategory] ??
                        '',
                  ),
                  const SizedBox(height: 8),
                  _Results(
                    query: _query!,
                    categoryName:
                        widget.categoryName ??
                        categoryLabels[_activeCategory] ??
                        '',
                    categoryId: widget.categoryId,
                    domain: widget.domain,
                    onRequestWithoutProvider:
                        widget.categoryId == null || widget.domain == null
                        ? null
                        : () => _openRequestFlow(
                            context,
                            categoryId: widget.categoryId,
                            domain: widget.domain,
                            categoryName: widget.categoryName,
                          ),
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

class _Results extends ConsumerStatefulWidget {
  const _Results({
    required this.query,
    required this.categoryName,
    this.categoryId,
    this.domain,
    this.onRequestWithoutProvider,
  });

  final ProviderDiscoveryQuery query;
  final String categoryName;
  final String? categoryId;
  final String? domain;
  final VoidCallback? onRequestWithoutProvider;

  @override
  ConsumerState<_Results> createState() => _ResultsState();
}

class _ResultsState extends ConsumerState<_Results> {
  final List<Map<String, dynamic>> _additionalProviders = [];
  bool _hasMore = false;
  bool _isLoadingMore = false;
  bool _loadMoreFailed = false;

  @override
  void didUpdateWidget(covariant _Results oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.query != oldWidget.query) {
      _additionalProviders.clear();
      _hasMore = false;
      _isLoadingMore = false;
      _loadMoreFailed = false;
    }
  }

  Future<void> _loadMore(int currentPageCount) async {
    setState(() {
      _isLoadingMore = true;
      _loadMoreFailed = false;
    });
    try {
      final nextPage = await ref.read(
        providerDiscoveryProvider(
          widget.query.withOffset(currentPageCount),
        ).future,
      );
      if (!mounted) return;
      setState(() {
        _additionalProviders.addAll(nextPage.providers);
        _hasMore = nextPage.hasMore;
        _isLoadingMore = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loadMoreFailed = true;
        _isLoadingMore = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final async = ref.watch(providerDiscoveryProvider(widget.query));
    final l10n = AppLocalizations.of(context)!;
    return async.when(
      data: (providers) {
        final canLoadMore = _additionalProviders.isEmpty
            ? providers.hasMore
            : _hasMore;
        final allProviders = [...providers.providers, ..._additionalProviders];
        if (providers.providers.isEmpty) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.all(16),
                child: Text(l10n.providerDiscoveryNoResults),
              ),
              if (widget.onRequestWithoutProvider != null)
                SecondaryButton(
                  label: l10n.requestService,
                  onPressed: widget.onRequestWithoutProvider,
                ),
            ],
          );
        }
        return Column(
          children: [
            ...allProviders.map((p) {
              final name = (p['businessName'] as String?)?.isNotEmpty == true
                  ? p['businessName'] as String
                  : l10n.providerDiscoveryGenericProvider;
              final category = widget.categoryName;
              final area = [
                p['city'] as String?,
                p['county'] as String?,
                p['areaDescription'] as String?,
              ].where((e) => e != null && e.toString().isNotEmpty).join(' · ');
              final distance = (p['distanceKm'] as num?)?.toDouble();
              final description = (p['description'] as String?)?.trim();
              final rating = (p['averageRating'] as num?)?.toDouble() ?? 0;
              final reviewCount = (p['reviewCount'] as num?)?.toInt() ?? 0;
              final photos =
                  (p['portfolioPhotos'] as List<dynamic>? ?? const <dynamic>[])
                      .whereType<Map>()
                      .take(3)
                      .toList(growable: false);
              final videos =
                  (p['portfolioVideos'] as List<dynamic>? ?? const <dynamic>[])
                      .whereType<Map>()
                      .take(3)
                      .toList(growable: false);
              final previews = <ServiceProviderPortfolioPreview>[
                for (final photo in photos)
                  ServiceProviderPortfolioPreview(
                    url:
                        photo['thumbnailUrl']?.toString() ??
                        photo['url']?.toString() ??
                        '',
                    onTap: () => context.push(
                      '/services/providers/portfolio/image',
                      extra: <String, dynamic>{
                        'url':
                            photo['url']?.toString() ??
                            photo['thumbnailUrl']?.toString() ??
                            '',
                        'caption': photo['caption']?.toString(),
                      },
                    ),
                  ),
                for (final video in videos)
                  ServiceProviderPortfolioPreview(
                    url: video['thumbnailUrl']?.toString() ?? '',
                    isVideo: true,
                    onTap: () => context.push(
                      '/services/providers/video',
                      extra: <String, dynamic>{
                        'url': video['url']?.toString() ?? '',
                        'caption': video['caption']?.toString(),
                      },
                    ),
                  ),
              ].take(3).toList(growable: false);
              final profileExtra = <String, dynamic>{
                'provider': p,
                'categoryName': category,
                'categoryId': widget.categoryId,
                'domain': widget.domain,
              };
              return ServiceProviderCard(
                name: name,
                category: category,
                imageUrl: (p['profilePhotoUrl'] as String?)?.trim(),
                portfolioPreviews: previews,
                photoCount: (p['portfolioPhotoCount'] as num?)?.toInt() ?? 0,
                videoCount: (p['portfolioVideoCount'] as num?)?.toInt() ?? 0,
                onViewProfile: () => context.push(
                  '/services/providers/profile',
                  extra: profileExtra,
                ),
                verified:
                    p['organizationVerified'] == true ||
                    p['providerProfileVerified'] == true,
                description: description?.isEmpty == true ? null : description,
                location: [
                  if (area.isNotEmpty) area,
                  if (distance != null)
                    '${distance.toStringAsFixed(1)} km away',
                ].join(' · '),
                rating: reviewCount > 0 ? rating : null,
                reviewCount: reviewCount > 0 ? reviewCount : null,
                availability: l10n.providerDiscoveryAvailabilityConfirm,
                onTap: () => context.push(
                  '/services/providers/profile',
                  extra: profileExtra,
                ),
                actionLabel: widget.categoryId != null && widget.domain != null
                    ? l10n.requestService
                    : null,
                onAction: widget.categoryId == null || widget.domain == null
                    ? null
                    : () => _openRequestFlow(
                        context,
                        categoryId: widget.categoryId,
                        domain: widget.domain,
                        profileCategory: p['profileCategory'] as String? ?? '',
                        categoryName: widget.categoryName,
                        targetProviderProfileId: p['profileId'] as String?,
                      ),
              );
            }),
            if (_loadMoreFailed)
              Padding(
                padding: const EdgeInsets.all(8),
                child: Text(l10n.providerDiscoveryLoadError),
              ),
            if (_isLoadingMore)
              const Padding(
                padding: EdgeInsets.all(16),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (canLoadMore)
              SecondaryButton(
                label: _loadMoreFailed
                    ? l10n.providerDiscoveryRetry
                    : l10n.providerDiscoveryLoadMore,
                onPressed: () => _loadMore(allProviders.length),
              ),
          ],
        );
      },
      loading: () => const Padding(
        padding: EdgeInsets.all(24),
        child: Center(child: CircularProgressIndicator()),
      ),
      error: (error, _) => Column(
        children: [
          Text(l10n.providerDiscoveryLoadError),
          const SizedBox(height: 8),
          SecondaryButton(
            label: l10n.providerDiscoveryRetry,
            onPressed: () =>
                ref.invalidate(providerDiscoveryProvider(widget.query)),
          ),
        ],
      ),
    );
  }
}

void _openRequestFlow(
  BuildContext context, {
  String? categoryId,
  String? domain,
  String? profileCategory,
  String? categoryName,
  String? targetProviderProfileId,
}) {
  if (categoryId != null && domain != null) {
    context.push(
      '/marketplace/request/new',
      extra: <String, dynamic>{
        'categoryId': categoryId,
        'categoryName': categoryName ?? '',
        'domain': domain,
        if (targetProviderProfileId != null)
          'targetProviderProfileId': targetProviderProfileId,
      },
    );
  } else if (profileCategory == 'moving_service_provider') {
    context.pushNamed('moving-request-wizard');
  } else {
    context.push('/marketplace');
  }
}
