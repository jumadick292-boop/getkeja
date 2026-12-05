// Provider state management (foundation).
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/features/provider/data/datasources/provider_remote_datasource.dart';
import 'package:get_keja_mobile/features/provider/data/repositories/provider_repository_impl.dart';
import 'package:get_keja_mobile/features/provider/domain/entities/provider_dashboard.dart';
import 'package:get_keja_mobile/features/provider/domain/repositories/provider_repository.dart';

final providerRemoteDataSourceProvider = Provider<ProviderRemoteDataSource>((
  ref,
) {
  final apiClient = ref.watch(apiClientProvider);
  return ProviderRemoteDataSource(apiClient.dio);
});

final providerRepositoryProvider = Provider<ProviderRepository>((ref) {
  return ProviderRepositoryImpl(ref.watch(providerRemoteDataSourceProvider));
});

/// Customer-facing discovery inputs; the exact service category remains
/// separate from the provider's broad profile category.
class ProviderDiscoveryQuery {
  const ProviderDiscoveryQuery({
    this.categoryId,
    this.domain,
    this.category,
    this.county,
    this.city,
    this.search,
    this.minRating,
    this.sortBy = 'recommended',
    this.offset = 0,
    this.limit = 20,
  });

  final String? categoryId;
  final String? domain;
  final String? category;
  final String? county;
  final String? city;
  final String? search;
  final double? minRating;
  final String sortBy;
  final int offset;
  final int limit;

  ProviderDiscoveryQuery withOffset(int value) => ProviderDiscoveryQuery(
    categoryId: categoryId,
    domain: domain,
    category: category,
    county: county,
    city: city,
    search: search,
    minRating: minRating,
    sortBy: sortBy,
    offset: value,
    limit: limit,
  );

  @override
  bool operator ==(Object other) =>
      other is ProviderDiscoveryQuery &&
      other.categoryId == categoryId &&
      other.domain == domain &&
      other.category == category &&
      other.county == county &&
      other.city == city &&
      other.search == search &&
      other.minRating == minRating &&
      other.sortBy == sortBy &&
      other.offset == offset &&
      other.limit == limit;

  @override
  int get hashCode => Object.hash(
    categoryId,
    domain,
    category,
    county,
    city,
    search,
    minRating,
    sortBy,
    offset,
    limit,
  );
}

/// Reuses GET /api/v1/provider/discovery.
final providerDiscoveryProvider =
    FutureProvider.family<ProviderDiscoveryResponse, ProviderDiscoveryQuery>((
      ref,
      query,
    ) async {
      final ds = ref.watch(providerRemoteDataSourceProvider);
      return ds.discoverProviders(
        categoryId: query.categoryId,
        domain: query.domain,
        category: query.category,
        county: query.county,
        city: query.city,
        search: query.search,
        minRating: query.minRating,
        sortBy: query.sortBy,
        offset: query.offset,
        limit: query.limit,
      );
    }, retry: (retryCount, error) => null);

class ProviderDashboardNotifier
    extends Notifier<AsyncValue<ProviderDashboard>> {
  @override
  AsyncValue<ProviderDashboard> build() {
    return const AsyncValue.loading();
  }

  ProviderRepository get _repo => ref.read(providerRepositoryProvider);

  Future<void> load({String? organizationId}) async {
    state = const AsyncValue.loading();
    try {
      final dashboard = await _repo.getDashboard(
        organizationId: organizationId,
      );
      state = AsyncValue.data(dashboard);
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }
}

final providerDashboardProvider =
    NotifierProvider<ProviderDashboardNotifier, AsyncValue<ProviderDashboard>>(
      ProviderDashboardNotifier.new,
    );

class ProviderOrganizationsNotifier
    extends Notifier<AsyncValue<List<Map<String, dynamic>>>> {
  @override
  AsyncValue<List<Map<String, dynamic>>> build() {
    return const AsyncValue.loading();
  }

  ProviderRepository get _repo => ref.read(providerRepositoryProvider);

  Future<void> load() async {
    state = const AsyncValue.loading();
    try {
      state = AsyncValue.data(await _repo.listOrganizations());
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }
}

final providerOrganizationsProvider =
    NotifierProvider<
      ProviderOrganizationsNotifier,
      AsyncValue<List<Map<String, dynamic>>>
    >(ProviderOrganizationsNotifier.new);

class ProviderProfilesNotifier
    extends Notifier<AsyncValue<List<Map<String, dynamic>>>> {
  @override
  AsyncValue<List<Map<String, dynamic>>> build() {
    return const AsyncValue.loading();
  }

  ProviderRepository get _repo => ref.read(providerRepositoryProvider);

  Future<void> load() async {
    state = const AsyncValue.loading();
    try {
      state = AsyncValue.data(await _repo.listProfiles());
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }
}

final providerProfilesProvider =
    NotifierProvider<
      ProviderProfilesNotifier,
      AsyncValue<List<Map<String, dynamic>>>
    >(ProviderProfilesNotifier.new);

class ProviderServicesNotifier
    extends Notifier<AsyncValue<List<Map<String, dynamic>>>> {
  @override
  AsyncValue<List<Map<String, dynamic>>> build() {
    return const AsyncValue.loading();
  }

  ProviderRepository get _repo => ref.read(providerRepositoryProvider);

  Future<void> load({
    String? organizationId,
    String? domain,
    String? status,
  }) async {
    state = const AsyncValue.loading();
    try {
      state = AsyncValue.data(
        await _repo.listOfferings(
          organizationId: organizationId,
          domain: domain,
          status: status,
        ),
      );
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }
}

final providerServicesProvider =
    NotifierProvider<
      ProviderServicesNotifier,
      AsyncValue<List<Map<String, dynamic>>>
    >(ProviderServicesNotifier.new);

class ProviderLocationsNotifier
    extends Notifier<AsyncValue<List<Map<String, dynamic>>>> {
  @override
  AsyncValue<List<Map<String, dynamic>>> build() {
    return const AsyncValue.loading();
  }

  ProviderRepository get _repo => ref.read(providerRepositoryProvider);

  Future<void> load({String? organizationId}) async {
    state = const AsyncValue.loading();
    try {
      state = AsyncValue.data(
        await _repo.listLocations(organizationId: organizationId),
      );
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }
}

final providerLocationsProvider =
    NotifierProvider<
      ProviderLocationsNotifier,
      AsyncValue<List<Map<String, dynamic>>>
    >(ProviderLocationsNotifier.new);

class ProviderServiceAreasNotifier
    extends Notifier<AsyncValue<List<Map<String, dynamic>>>> {
  @override
  AsyncValue<List<Map<String, dynamic>>> build() {
    return const AsyncValue.loading();
  }

  ProviderRepository get _repo => ref.read(providerRepositoryProvider);

  Future<void> load({String? profileId, String? offeringId}) async {
    state = const AsyncValue.loading();
    try {
      state = AsyncValue.data(
        await _repo.listServiceAreas(
          profileId: profileId,
          offeringId: offeringId,
        ),
      );
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }
}

final providerServiceAreasProvider =
    NotifierProvider<
      ProviderServiceAreasNotifier,
      AsyncValue<List<Map<String, dynamic>>>
    >(ProviderServiceAreasNotifier.new);

class ProviderAvailabilityNotifier
    extends Notifier<AsyncValue<List<Map<String, dynamic>>>> {
  @override
  AsyncValue<List<Map<String, dynamic>>> build() {
    return const AsyncValue.loading();
  }

  ProviderRepository get _repo => ref.read(providerRepositoryProvider);

  Future<void> load({String? profileId, String? offeringId}) async {
    state = const AsyncValue.loading();
    try {
      state = AsyncValue.data(
        await _repo.getAvailability(
          profileId: profileId,
          offeringId: offeringId,
        ),
      );
    } catch (error, stackTrace) {
      state = AsyncValue.error(error, stackTrace);
    }
  }
}

final providerAvailabilityProvider =
    NotifierProvider<
      ProviderAvailabilityNotifier,
      AsyncValue<List<Map<String, dynamic>>>
    >(ProviderAvailabilityNotifier.new);
