import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/marketplace_category_families.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/marketplace_request_access.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/state/marketplace_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class MarketplaceBrowsePage extends ConsumerStatefulWidget {
  const MarketplaceBrowsePage({super.key});

  @override
  ConsumerState<MarketplaceBrowsePage> createState() =>
      _MarketplaceBrowsePageState();
}

class _MarketplaceBrowsePageState extends ConsumerState<MarketplaceBrowsePage> {
  final TextEditingController _searchController = TextEditingController();
  String _query = '';

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(
      () => ref.read(marketplaceCategoriesProvider.notifier).load(),
    );
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final categories = ref.watch(marketplaceCategoriesProvider);
    final roles = ref.watch(marketplaceUserRolesProvider);
    final l10n = AppLocalizations.of(context)!;
    final colors = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(title: Text(l10n.marketplace)),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(l10n.marketplaceWelcome, style: AppTypography.titleLarge),
                const SizedBox(height: 4),
                Text(
                  l10n.marketplaceBrowsePrompt,
                  style: AppTypography.bodyMedium.copyWith(
                    color: colors.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: 16),
                TextField(
                  controller: _searchController,
                  onChanged: (value) => setState(() => _query = value.trim()),
                  textInputAction: TextInputAction.search,
                  decoration: InputDecoration(
                    hintText: l10n.marketplaceSearchHint,
                    prefixIcon: const Icon(Icons.search_rounded),
                    suffixIcon: _query.isEmpty
                        ? null
                        : IconButton(
                            tooltip: l10n.marketplaceClearSearch,
                            onPressed: () {
                              _searchController.clear();
                              setState(() => _query = '');
                            },
                            icon: const Icon(Icons.close_rounded),
                          ),
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: categories.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (error, stackTrace) => _CatalogueMessage(
                message: l10n.marketplaceCatalogError,
                actionLabel: l10n.marketplaceCatalogRetry,
                onAction: () =>
                    ref.read(marketplaceCategoriesProvider.notifier).load(),
              ),
              data: (responseCategories) {
                final activeCategories = responseCategories
                    .where((category) => category['isActive'] != false)
                    .toList();
                if (activeCategories.isEmpty) {
                  return Center(
                    child: Text(
                      l10n.marketplaceCatalogEmpty,
                      textAlign: TextAlign.center,
                    ),
                  );
                }

                final mappingErrors =
                    MarketplaceCategoryFamilies.validateCategoryIds(
                      activeCategories.map(
                        (category) => category['id'] as String? ?? '',
                      ),
                    );
                if (mappingErrors.isNotEmpty) {
                  return _CatalogueMessage(
                    message: l10n.marketplaceCatalogUpdate,
                    actionLabel: l10n.marketplaceCatalogRetry,
                    onAction: () =>
                        ref.read(marketplaceCategoriesProvider.notifier).load(),
                  );
                }

                return _query.isEmpty
                    ? _FamilyGrid(families: MarketplaceCategoryFamilies.all)
                    : _SearchResults(
                        query: _query,
                        categories: activeCategories,
                        families: MarketplaceCategoryFamilies.all,
                        roles: roles,
                        onCategoryTap: _openCategory,
                        onClear: _clearSearch,
                      );
              },
            ),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push('/marketplace/requests'),
        icon: const Icon(Icons.list_alt),
        label: Text(l10n.marketplaceMyRequests),
      ),
    );
  }

  void _openCategory(BuildContext context, Map<String, dynamic> category) {
    final id = category['id'] as String? ?? '';
    final name = MarketplaceCategoryFamilies.categoryName(
      id,
      category['name'] as String? ?? id,
      AppLocalizations.of(context)!,
    );
    context.push(
      '/services/providers',
      extra: <String, dynamic>{
        'categoryId': id,
        'domain': category['domain'] as String? ?? '',
        'categoryName': name,
      },
    );
  }

  void _clearSearch() {
    _searchController.clear();
    setState(() => _query = '');
  }
}

class _FamilyGrid extends StatelessWidget {
  const _FamilyGrid({required this.families});

  final List<MarketplaceServiceFamily> families;

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width - 32;
    final textScale = MediaQuery.textScalerOf(context).scale(13) / 13;
    final minTileWidth = 112 * math.max(1, textScale / 1.15);
    final columns = ((width + 12) / (minTileWidth + 12))
        .floor()
        .clamp(1, 4)
        .toInt();
    final tileHeight = math.max(116, 54 + 51 * textScale).toDouble();

    return GridView.builder(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
      itemCount: families.length,
      gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: columns,
        crossAxisSpacing: 12,
        mainAxisSpacing: 12,
        mainAxisExtent: tileHeight,
      ),
      itemBuilder: (context, index) {
        final family = families[index];
        final l10n = AppLocalizations.of(context)!;
        final label = MarketplaceCategoryFamilies.label(family, l10n);
        final colors = Theme.of(context).colorScheme;
        return Semantics(
          button: true,
          label: label,
          child: Material(
            color: colors.surface,
            shape: RoundedRectangleBorder(
              side: BorderSide(color: colors.outlineVariant),
              borderRadius: AppBorderRadius.mediumRadius,
            ),
            child: InkWell(
              borderRadius: AppBorderRadius.mediumRadius,
              onTap: () => context.push('/marketplace/family/${family.id}'),
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 8,
                  vertical: 10,
                ),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(
                      _familyIcon(family.id),
                      size: 30,
                      color: colors.primary,
                    ),
                    const SizedBox(height: 8),
                    Text(
                      label,
                      textAlign: TextAlign.center,
                      maxLines: 3,
                      overflow: TextOverflow.ellipsis,
                      style: AppTypography.labelMedium.copyWith(
                        color: colors.onSurface,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}

class _SearchResults extends StatelessWidget {
  const _SearchResults({
    required this.query,
    required this.categories,
    required this.families,
    required this.roles,
    required this.onCategoryTap,
    required this.onClear,
  });

  final String query;
  final List<Map<String, dynamic>> categories;
  final List<MarketplaceServiceFamily> families;
  final List<String> roles;
  final void Function(BuildContext, Map<String, dynamic>) onCategoryTap;
  final VoidCallback onClear;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final normalizedQuery = query.toLowerCase();
    final matchingFamilies =
        <(MarketplaceServiceFamily, List<Map<String, dynamic>>)>[];
    for (final family in families) {
      final familyMatches = MarketplaceCategoryFamilies.label(
        family,
        l10n,
      ).toLowerCase().contains(normalizedQuery);
      final familyCategories = categories
          .where((category) => family.categoryIds.contains(category['id']))
          .where((category) {
            if (familyMatches) return true;
            final id = category['id'] as String? ?? '';
            final name = MarketplaceCategoryFamilies.categoryName(
              id,
              category['name'] as String? ?? id,
              l10n,
            );
            final description = category['description'] as String? ?? '';
            return name.toLowerCase().contains(normalizedQuery) ||
                description.toLowerCase().contains(normalizedQuery);
          })
          .toList();
      if (familyCategories.isNotEmpty) {
        matchingFamilies.add((family, familyCategories));
      }
    }

    if (matchingFamilies.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                l10n.marketplaceNoSearchResults,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 8),
              TextButton(
                onPressed: onClear,
                child: Text(l10n.marketplaceClearSearch),
              ),
            ],
          ),
        ),
      );
    }

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 96),
      children: [
        for (final (family, familyCategories) in matchingFamilies) ...[
          Padding(
            padding: const EdgeInsets.only(top: 8, bottom: 4),
            child: Text(
              MarketplaceCategoryFamilies.label(family, l10n),
              style: AppTypography.titleSmall,
            ),
          ),
          for (final category in familyCategories)
            _SearchCategoryTile(
              category: category,
              family: family,
              roles: roles,
              onTap: () => onCategoryTap(context, category),
            ),
        ],
      ],
    );
  }
}

class _SearchCategoryTile extends StatelessWidget {
  const _SearchCategoryTile({
    required this.category,
    required this.family,
    required this.roles,
    required this.onTap,
  });

  final Map<String, dynamic> category;
  final MarketplaceServiceFamily family;
  final List<String> roles;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colors = Theme.of(context).colorScheme;
    final id = category['id'] as String? ?? '';
    final name = MarketplaceCategoryFamilies.categoryName(
      id,
      category['name'] as String? ?? id,
      l10n,
    );
    final description = category['description'] as String? ?? '';
    final restriction = MarketplaceRequestAccess.restrictionMessage(
      id,
      roles,
      l10n,
    );
    final conditionalHint = MarketplaceRequestAccess.conditionalHint(
      id,
      roles,
      l10n,
    );
    return Semantics(
      button: true,
      label:
          '$name, ${MarketplaceCategoryFamilies.label(family, l10n)}'
          '${restriction == null ? '' : '. $restriction'}'
          '${conditionalHint == null ? '' : '. $conditionalHint'}',
      child: ListTile(
        contentPadding: EdgeInsets.zero,
        minVerticalPadding: 8,
        title: Text(name),
        subtitle: Text(
          [
            if (restriction != null)
              restriction
            else if (description.isNotEmpty)
              description,
            if (conditionalHint != null) conditionalHint,
          ].join('\n'),
          maxLines: 3,
          overflow: TextOverflow.ellipsis,
        ),
        trailing: Icon(
          restriction == null
              ? Icons.chevron_right_rounded
              : Icons.lock_outline_rounded,
          color: restriction == null ? colors.primary : colors.onSurfaceVariant,
        ),
        onTap: onTap,
      ),
    );
  }
}

class _CatalogueMessage extends StatelessWidget {
  const _CatalogueMessage({
    required this.message,
    required this.actionLabel,
    required this.onAction,
  });

  final String message;
  final String actionLabel;
  final VoidCallback onAction;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(message, textAlign: TextAlign.center),
          const SizedBox(height: 12),
          FilledButton(onPressed: onAction, child: Text(actionLabel)),
        ],
      ),
    ),
  );
}

IconData _familyIcon(String familyId) => switch (familyId) {
  'moving' => Icons.local_shipping_outlined,
  'cleaning' => Icons.cleaning_services_outlined,
  'garbage' => Icons.delete_outline_rounded,
  'laundry' => Icons.local_laundry_service_outlined,
  'internet_wifi' => Icons.wifi_outlined,
  'solar' => Icons.wb_sunny_outlined,
  'home_repairs' => Icons.handyman_outlined,
  'finishing' => Icons.format_paint_outlined,
  'tv_cctv' => Icons.live_tv_outlined,
  'pest_control' => Icons.pest_control_outlined,
  'landscaping' => Icons.yard_outlined,
  _ => Icons.home_repair_service_outlined,
};
