import 'package:get_keja_mobile/l10n/generated/app_localizations.dart';

abstract final class MarketplaceRequestAccess {
  static const _personalCategoryIds = {
    'moving_household',
    'moving_apartment',
    'moving_local',
    'moving_long_distance',
    'moving_furniture',
    'moving_appliance',
    'moving_packing',
    'moving_loading',
    'clean_home',
    'clean_deep',
    'laundry_washing',
    'laundry_drying',
    'laundry_ironing',
    'laundry_dry_cleaning',
    'laundry_folding',
    'laundry_bedding',
    'laundry_household',
    'laundry_pickup_delivery',
    'laundry_wash_fold',
    'laundry_dry_clean',
    'laundry_iron_only',
    'laundry_textile',
    'wifi_installation',
    'internet_installation',
    'tv_installation',
  };

  static bool canSubmitAsHouseSeeker(String categoryId) {
    return _personalCategoryIds.contains(categoryId);
  }

  static bool requiresSavedPersonalLocation(String categoryId) =>
      canSubmitAsHouseSeeker(categoryId);

  static String? conditionalHint(
    String categoryId,
    List<String> roles,
    AppLocalizations l10n,
  ) {
    if (!roles.contains('house_seeker')) return null;
    if (const {
      'wifi_installation',
      'internet_installation',
      'tv_installation',
    }.contains(categoryId)) {
      return l10n.marketplaceConditionalServiceHint;
    }
    return null;
  }

  static String? restrictionMessage(
    String categoryId,
    List<String> roles,
    AppLocalizations l10n,
  ) {
    if (roles.contains('house_seeker') && canSubmitAsHouseSeeker(categoryId)) {
      return null;
    }

    if (roles.contains('tenant')) {
      if (_requiresApproval(categoryId)) {
        return l10n.marketplaceApprovalWorkflowUnavailable;
      }
      return l10n.marketplaceTenantContextUnavailable;
    }

    if (roles.any(
      (role) => const {
        'landlord',
        'property_manager',
        'letting_agent',
      }.contains(role),
    )) {
      return l10n.marketplaceLandlordContextUnavailable;
    }

    if (roles.contains('house_seeker')) {
      if (_requiresApproval(categoryId)) {
        return l10n.marketplaceApprovalWorkflowUnavailable;
      }
      return l10n.marketplacePersonalServiceUnavailable;
    }

    return l10n.marketplaceRoleNotSupported;
  }

  static bool _requiresApproval(String categoryId) =>
      categoryId == 'solar_installation' ||
      categoryId == 'cctv_installation' ||
      categoryId == 'wifi_installation' ||
      categoryId == 'internet_installation' ||
      categoryId == 'tv_installation' ||
      categoryId == 'painting' ||
      categoryId == 'painting_decoration' ||
      categoryId == 'roofing' ||
      categoryId == 'flooring' ||
      categoryId == 'tiling' ||
      categoryId == 'plumbing_general' ||
      categoryId == 'plumbing_emergency' ||
      categoryId == 'electrical_general' ||
      categoryId == 'electrical_wiring' ||
      categoryId == 'hvac_service' ||
      categoryId == 'carpentry' ||
      categoryId == 'appliance_repair' ||
      categoryId == 'handyman';
}
