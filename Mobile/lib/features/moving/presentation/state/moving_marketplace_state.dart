// Moving company marketplace state (Task 14.18).
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'moving_state.dart';

/// Customer discovery: published moving companies for a pickup/destination.
final movingCompanySearchProvider =
    FutureProvider.family<List<Map<String, dynamic>>, String>(
  (ref, key) => ref.read(movingRemoteDataSourceProvider).searchMovingCompanies(
        pickupCounty: key.split('|').first,
        destinationCounty: key.split('|').length > 1 ? key.split('|')[1] : null,
      ),
);

/// Provider pricing rules for a profile.
final providerPricingRulesProvider =
    FutureProvider.family<List<Map<String, dynamic>>, String>(
  (ref, profileId) => ref.read(movingRemoteDataSourceProvider).listPricingRules(profileId),
);

/// Provider coverage routes for a profile.
final providerCoverageRoutesProvider =
    FutureProvider.family<List<Map<String, dynamic>>, String>(
  (ref, profileId) => ref.read(movingRemoteDataSourceProvider).listCoverageRoutes(profileId),
);