import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

class MarketplaceServiceFamily {
  const MarketplaceServiceFamily({required this.id, required this.categoryIds});

  final String id;
  final List<String> categoryIds;
}

abstract final class MarketplaceCategoryFamilies {
  static const List<MarketplaceServiceFamily> all = [
    MarketplaceServiceFamily(
      id: 'moving',
      categoryIds: [
        'moving_household',
        'moving_apartment',
        'moving_office',
        'moving_commercial',
        'moving_local',
        'moving_long_distance',
        'moving_furniture',
        'moving_appliance',
        'moving_packing',
        'moving_loading',
      ],
    ),
    MarketplaceServiceFamily(
      id: 'cleaning',
      categoryIds: ['clean_home', 'clean_deep', 'clean_office'],
    ),
    MarketplaceServiceFamily(
      id: 'garbage',
      categoryIds: [
        'garbage_residential',
        'garbage_commercial',
        'garbage_estate',
        'garbage_scheduled',
        'garbage_one_time',
        'garbage_bulk',
        'garbage_recycling',
        'garbage_household',
        'garbage_bulky',
        'garbage_organic',
      ],
    ),
    MarketplaceServiceFamily(
      id: 'laundry',
      categoryIds: [
        'laundry_washing',
        'laundry_drying',
        'laundry_ironing',
        'laundry_dry_cleaning',
        'laundry_folding',
        'laundry_bedding',
        'laundry_household',
        'laundry_commercial',
        'laundry_pickup_delivery',
        'laundry_wash_fold',
        'laundry_dry_clean',
        'laundry_iron_only',
        'laundry_textile',
      ],
    ),
    MarketplaceServiceFamily(
      id: 'internet_wifi',
      categoryIds: ['wifi_installation', 'internet_installation'],
    ),
    MarketplaceServiceFamily(id: 'solar', categoryIds: ['solar_installation']),
    MarketplaceServiceFamily(
      id: 'home_repairs',
      categoryIds: [
        'plumbing_general',
        'plumbing_emergency',
        'electrical_general',
        'electrical_wiring',
        'hvac_service',
        'carpentry',
        'appliance_repair',
        'handyman',
      ],
    ),
    MarketplaceServiceFamily(
      id: 'finishing',
      categoryIds: [
        'painting',
        'painting_decoration',
        'roofing',
        'flooring',
        'tiling',
      ],
    ),
    MarketplaceServiceFamily(
      id: 'tv_cctv',
      categoryIds: ['tv_installation', 'cctv_installation'],
    ),
    MarketplaceServiceFamily(
      id: 'pest_control',
      categoryIds: ['pest_control_general'],
    ),
    MarketplaceServiceFamily(
      id: 'landscaping',
      categoryIds: ['landscaping_general', 'gardening'],
    ),
  ];

  static String label(MarketplaceServiceFamily family, AppLocalizations l10n) {
    return switch (family.id) {
      'moving' => l10n.marketplaceFamilyMoving,
      'cleaning' => l10n.marketplaceFamilyCleaning,
      'garbage' => l10n.marketplaceFamilyGarbage,
      'laundry' => l10n.marketplaceFamilyLaundry,
      'internet_wifi' => l10n.marketplaceFamilyInternetWifi,
      'solar' => l10n.marketplaceFamilySolar,
      'home_repairs' => l10n.marketplaceFamilyHomeRepairs,
      'finishing' => l10n.marketplaceFamilyFinishing,
      'tv_cctv' => l10n.marketplaceFamilyTvCctv,
      'pest_control' => l10n.marketplaceFamilyPestControl,
      'landscaping' => l10n.marketplaceFamilyLandscaping,
      _ => family.id,
    };
  }

  static String categoryName(
    String id,
    String fallback,
    AppLocalizations l10n,
  ) => switch (id) {
    'wifi_installation' => l10n.categoryWifiInstallation,
    'internet_installation' => l10n.categoryInternetInstallation,
    'solar_installation' => l10n.categorySolarInstallation,
    'painting_decoration' => l10n.categoryPaintingDecoration,
    _ => fallback,
  };

  static MarketplaceServiceFamily? byId(String id) {
    for (final family in all) {
      if (family.id == id) return family;
    }
    return null;
  }

  static Map<String, String> validateCategoryIds(Iterable<String> categoryIds) {
    final actualIds = categoryIds.toList();
    final assignedIds = all.expand((family) => family.categoryIds).toList();
    final assignedCounts = <String, int>{};
    for (final id in assignedIds) {
      assignedCounts.update(id, (count) => count + 1, ifAbsent: () => 1);
    }
    final repeatedIds = assignedCounts.entries
        .where((entry) => entry.value > 1)
        .map((entry) => entry.key)
        .toSet();
    final catalogueIds = actualIds.toSet();
    final duplicateCatalogueIds = actualIds
        .where((id) => actualIds.indexOf(id) != actualIds.lastIndexOf(id))
        .toSet();
    final unassigned = catalogueIds.difference(assignedIds.toSet());
    return {
      if (repeatedIds.isNotEmpty) 'duplicate_mapping': repeatedIds.join(', '),
      if (duplicateCatalogueIds.isNotEmpty)
        'duplicate_catalogue': duplicateCatalogueIds.join(', '),
      if (unassigned.isNotEmpty) 'unassigned': unassigned.join(', '),
    };
  }
}
