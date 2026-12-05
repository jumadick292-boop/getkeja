import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:get_keja_mobile/app/theme/design_system.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/marketplace_category_families.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/marketplace_request_access.dart';
import 'package:get_keja_mobile/features/marketplace/presentation/state/marketplace_state.dart';
import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class MarketplaceFamilyPage extends ConsumerStatefulWidget {
  const MarketplaceFamilyPage({required this.familyId, super.key});

  final String familyId;

  @override
  ConsumerState<MarketplaceFamilyPage> createState() =>
      _MarketplaceFamilyPageState();
}

class _MarketplaceFamilyPageState extends ConsumerState<MarketplaceFamilyPage> {
  @override
  void initState() {
    super.initState();
    if (ref.read(marketplaceCategoriesProvider).isLoading) {
      Future<void>.microtask(
        () => ref.read(marketplaceCategoriesProvider.notifier).load(),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final family = MarketplaceCategoryFamilies.byId(widget.familyId);
    if (family == null) {
      return Scaffold(
        appBar: AppBar(title: Text(l10n.marketplace)),
        body: Center(child: Text(l10n.marketplaceCatalogUpdate)),
      );
    }
    final familyName = MarketplaceCategoryFamilies.label(family, l10n);
    final categories = ref.watch(marketplaceCategoriesProvider);
    final roles = ref.watch(marketplaceUserRolesProvider);

    return Scaffold(
      appBar: AppBar(title: Text(familyName)),
      body: categories.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, stackTrace) => _FamilyMessage(
          message: l10n.marketplaceCatalogError,
          actionLabel: l10n.marketplaceCatalogRetry,
          onAction: () =>
              ref.read(marketplaceCategoriesProvider.notifier).load(),
        ),
        data: (responseCategories) {
          final activeCategories = responseCategories
              .where((category) => category['isActive'] != false)
              .toList();
          final mappingErrors = MarketplaceCategoryFamilies.validateCategoryIds(
            activeCategories.map((category) => category['id'] as String? ?? ''),
          );
          if (mappingErrors.isNotEmpty) {
            return _FamilyMessage(
              message: l10n.marketplaceCatalogUpdate,
              actionLabel: l10n.marketplaceCatalogRetry,
              onAction: () =>
                  ref.read(marketplaceCategoriesProvider.notifier).load(),
            );
          }

          final visibleCategories = activeCategories
              .where((category) => family.categoryIds.contains(category['id']))
              .toList();
          if (visibleCategories.isEmpty) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text(
                  l10n.marketplaceCatalogEmpty,
                  textAlign: TextAlign.center,
                ),
              ),
            );
          }

          return ListView.separated(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
            itemCount: visibleCategories.length,
            separatorBuilder: (context, _) => Divider(
              height: 1,
              color: Theme.of(context).colorScheme.outlineVariant,
            ),
            itemBuilder: (context, index) {
              final category = visibleCategories[index];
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
              final subtitle = restriction ?? description;
              return Semantics(
                button: true,
                label: restriction == null
                    ? '$name, $familyName${conditionalHint == null ? '' : '. $conditionalHint'}'
                    : '$name, $familyName. $restriction',
                child: ListTile(
                  contentPadding: const EdgeInsets.symmetric(horizontal: 8),
                  minVerticalPadding: 12,
                  title: Text(name),
                  subtitle: Text(
                    [
                      if (subtitle.isNotEmpty) subtitle,
                      if (conditionalHint != null) conditionalHint,
                    ].join('\n'),
                    maxLines: 3,
                    overflow: TextOverflow.ellipsis,
                  ),
                  trailing: Icon(
                    restriction == null
                        ? Icons.chevron_right_rounded
                        : Icons.lock_outline_rounded,
                  ),
                  onTap: () => context.push(
                    '/services/providers',
                    extra: <String, dynamic>{
                      'categoryId': id,
                      'domain': category['domain'] as String? ?? '',
                      'categoryName': name,
                    },
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }
}

class _FamilyMessage extends StatelessWidget {
  const _FamilyMessage({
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
          const SizedBox(height: AppSpacing.md),
          FilledButton(onPressed: onAction, child: Text(actionLabel)),
        ],
      ),
    ),
  );
}
