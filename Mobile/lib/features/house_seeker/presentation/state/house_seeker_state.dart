library features.house_seeker.presentation.state.house_seeker_state;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:get_keja_mobile/core/api/api_client.dart';
import 'package:get_keja_mobile/core/errors/app_exceptions.dart';
import 'package:get_keja_mobile/features/house_seeker/data/datasources/house_seeker_remote_datasource.dart';
import 'package:get_keja_mobile/features/house_seeker/data/repositories/house_seeker_repository_impl.dart';
import 'package:get_keja_mobile/features/house_seeker/domain/entities/house_seeker_models.dart';
import 'package:get_keja_mobile/features/house_seeker/domain/repositories/house_seeker_repository.dart';

final houseSeekerRemoteDataSourceProvider =
    Provider<HouseSeekerRemoteDataSource>((ref) {
      final apiClient = ref.watch(apiClientProvider);
      return HouseSeekerRemoteDataSource(apiClient.dio);
    });

final houseSeekerRepositoryProvider = Provider<HouseSeekerRepository>((ref) {
  return HouseSeekerRepositoryImpl(
    ref.watch(houseSeekerRemoteDataSourceProvider),
  );
});

enum HouseSeekerFilterField {
  q,
  city,
  county,
  neighbourhood,
  intent,
  marketCategory,
  intendedAudience,
  propertyType,
  rentMin,
  rentMax,
  bedrooms,
  bathrooms,
  furnished,
  amenities,
  floorAreaMin,
  floorAreaMax,
  maxGuestsMin,
  maxGuestsMax,
  minAvailableBeds,
  studentPriceBasis,
  shortStayPriceBasis,
  facilities,
  landAreaMin,
  landAreaMax,
  landAreaUnit,
}

/// Active search filters, preserved when navigating back from details.
class HouseSeekerFilter {
  const HouseSeekerFilter({
    this.q,
    this.city,
    this.county,
    this.neighbourhood,
    this.intent,
    this.marketCategory,
    this.intendedAudience,
    this.propertyType,
    this.rentMin,
    this.rentMax,
    this.bedrooms,
    this.bathrooms,
    this.furnished,
    this.amenities,
    this.floorAreaMin,
    this.floorAreaMax,
    this.maxGuestsMin,
    this.maxGuestsMax,
    this.minAvailableBeds,
    this.studentPriceBasis,
    this.shortStayPriceBasis,
    this.facilities,
    this.landAreaMin,
    this.landAreaMax,
    this.landAreaUnit,
    this.sort = 'relevance',
  });

  final String? q;
  final String? city;
  final String? county;
  final String? neighbourhood;
  final String? intent;
  final String? marketCategory;
  final String? intendedAudience;
  final String? propertyType;
  final num? rentMin;
  final num? rentMax;
  final int? bedrooms;
  final int? bathrooms;
  final String? furnished;
  final String? amenities;
  final num? floorAreaMin;
  final num? floorAreaMax;
  final int? maxGuestsMin;
  final int? maxGuestsMax;
  final int? minAvailableBeds;
  final String? studentPriceBasis;
  final String? shortStayPriceBasis;
  final String? facilities;
  final num? landAreaMin;
  final num? landAreaMax;
  final String? landAreaUnit;
  final String sort;

  bool get isActive =>
      (q != null && q!.isNotEmpty) ||
      (city != null && city!.isNotEmpty) ||
      (county != null && county!.isNotEmpty) ||
      (neighbourhood != null && neighbourhood!.isNotEmpty) ||
      intent != null ||
      marketCategory != null ||
      intendedAudience != null ||
      propertyType != null ||
      rentMin != null ||
      rentMax != null ||
      bedrooms != null ||
      bathrooms != null ||
      furnished != null ||
      (amenities != null && amenities!.isNotEmpty) ||
      floorAreaMin != null ||
      floorAreaMax != null ||
      maxGuestsMin != null ||
      maxGuestsMax != null ||
      minAvailableBeds != null ||
      studentPriceBasis != null ||
      shortStayPriceBasis != null ||
      (facilities != null && facilities!.isNotEmpty) ||
      landAreaMin != null ||
      landAreaMax != null;

  int get activeCount => [
    q != null && q!.isNotEmpty,
    city != null && city!.isNotEmpty,
    intent != null,
    marketCategory != null,
    intendedAudience != null,
    propertyType != null,
    rentMin != null || rentMax != null,
    bedrooms != null || bathrooms != null,
    furnished != null,
    amenities != null && amenities!.isNotEmpty,
    floorAreaMin != null || floorAreaMax != null,
    maxGuestsMin != null || maxGuestsMax != null,
    minAvailableBeds != null,
    studentPriceBasis != null,
    shortStayPriceBasis != null,
    facilities != null && facilities!.isNotEmpty,
    landAreaMin != null || landAreaMax != null,
    neighbourhood != null && neighbourhood!.isNotEmpty,
  ].where((e) => e).length;

  HouseSeekerFilter copyWith({
    String? q,
    String? city,
    String? county,
    String? neighbourhood,
    String? intent,
    String? marketCategory,
    String? intendedAudience,
    String? propertyType,
    num? rentMin,
    num? rentMax,
    int? bedrooms,
    int? bathrooms,
    String? furnished,
    String? amenities,
    num? floorAreaMin,
    num? floorAreaMax,
    int? maxGuestsMin,
    int? maxGuestsMax,
    int? minAvailableBeds,
    String? studentPriceBasis,
    String? shortStayPriceBasis,
    String? facilities,
    num? landAreaMin,
    num? landAreaMax,
    String? landAreaUnit,
    String? sort,
    bool clear = false,
    Set<HouseSeekerFilterField> clearFields = const {},
  }) {
    if (clear) {
      return const HouseSeekerFilter();
    }
    return HouseSeekerFilter(
      q: clearFields.contains(HouseSeekerFilterField.q) ? null : q ?? this.q,
      city: clearFields.contains(HouseSeekerFilterField.city)
          ? null
          : city ?? this.city,
      county: clearFields.contains(HouseSeekerFilterField.county)
          ? null
          : county ?? this.county,
      neighbourhood: clearFields.contains(HouseSeekerFilterField.neighbourhood)
          ? null
          : neighbourhood ?? this.neighbourhood,
      intent: clearFields.contains(HouseSeekerFilterField.intent)
          ? null
          : intent ?? this.intent,
      marketCategory:
          clearFields.contains(HouseSeekerFilterField.marketCategory)
          ? null
          : marketCategory ?? this.marketCategory,
      intendedAudience:
          clearFields.contains(HouseSeekerFilterField.intendedAudience)
          ? null
          : intendedAudience ?? this.intendedAudience,
      propertyType: clearFields.contains(HouseSeekerFilterField.propertyType)
          ? null
          : propertyType ?? this.propertyType,
      rentMin: clearFields.contains(HouseSeekerFilterField.rentMin)
          ? null
          : rentMin ?? this.rentMin,
      rentMax: clearFields.contains(HouseSeekerFilterField.rentMax)
          ? null
          : rentMax ?? this.rentMax,
      bedrooms: clearFields.contains(HouseSeekerFilterField.bedrooms)
          ? null
          : bedrooms ?? this.bedrooms,
      bathrooms: clearFields.contains(HouseSeekerFilterField.bathrooms)
          ? null
          : bathrooms ?? this.bathrooms,
      furnished: clearFields.contains(HouseSeekerFilterField.furnished)
          ? null
          : furnished ?? this.furnished,
      amenities: clearFields.contains(HouseSeekerFilterField.amenities)
          ? null
          : amenities ?? this.amenities,
      floorAreaMin: clearFields.contains(HouseSeekerFilterField.floorAreaMin)
          ? null
          : floorAreaMin ?? this.floorAreaMin,
      floorAreaMax: clearFields.contains(HouseSeekerFilterField.floorAreaMax)
          ? null
          : floorAreaMax ?? this.floorAreaMax,
      maxGuestsMin: clearFields.contains(HouseSeekerFilterField.maxGuestsMin)
          ? null
          : maxGuestsMin ?? this.maxGuestsMin,
      maxGuestsMax: clearFields.contains(HouseSeekerFilterField.maxGuestsMax)
          ? null
          : maxGuestsMax ?? this.maxGuestsMax,
      minAvailableBeds:
          clearFields.contains(HouseSeekerFilterField.minAvailableBeds)
          ? null
          : minAvailableBeds ?? this.minAvailableBeds,
      studentPriceBasis:
          clearFields.contains(HouseSeekerFilterField.studentPriceBasis)
          ? null
          : studentPriceBasis ?? this.studentPriceBasis,
      shortStayPriceBasis:
          clearFields.contains(HouseSeekerFilterField.shortStayPriceBasis)
          ? null
          : shortStayPriceBasis ?? this.shortStayPriceBasis,
      facilities: clearFields.contains(HouseSeekerFilterField.facilities)
          ? null
          : facilities ?? this.facilities,
      landAreaMin: clearFields.contains(HouseSeekerFilterField.landAreaMin)
          ? null
          : landAreaMin ?? this.landAreaMin,
      landAreaMax: clearFields.contains(HouseSeekerFilterField.landAreaMax)
          ? null
          : landAreaMax ?? this.landAreaMax,
      landAreaUnit: clearFields.contains(HouseSeekerFilterField.landAreaUnit)
          ? null
          : landAreaUnit ?? this.landAreaUnit,
      sort: sort ?? this.sort,
    );
  }

  Map<String, dynamic> toCriteria() => <String, dynamic>{
    if (q != null && q!.isNotEmpty) 'q': q,
    if (city != null && city!.isNotEmpty) 'city': city,
    if (county != null && county!.isNotEmpty) 'county': county,
    if (neighbourhood != null && neighbourhood!.isNotEmpty)
      'neighbourhood': neighbourhood,
    if (intent != null) 'intent': intent,
    if (marketCategory != null) 'marketCategory': marketCategory,
    if (intendedAudience != null) 'intendedAudience': intendedAudience,
    if (propertyType != null) 'propertyType': propertyType,
    if (rentMin != null) 'rentMin': rentMin,
    if (rentMax != null) 'rentMax': rentMax,
    if (bedrooms != null) 'bedrooms': bedrooms,
    if (bathrooms != null) 'bathrooms': bathrooms,
    if (furnished != null) 'furnished': furnished,
    if (amenities != null && amenities!.isNotEmpty) 'amenities': amenities,
    if (floorAreaMin != null) 'floorAreaMin': floorAreaMin,
    if (floorAreaMax != null) 'floorAreaMax': floorAreaMax,
    if (maxGuestsMin != null) 'maxGuestsMin': maxGuestsMin,
    if (maxGuestsMax != null) 'maxGuestsMax': maxGuestsMax,
    if (minAvailableBeds != null) 'minAvailableBeds': minAvailableBeds,
    if (studentPriceBasis != null) 'studentPriceBasis': studentPriceBasis,
    if (shortStayPriceBasis != null) 'shortStayPriceBasis': shortStayPriceBasis,
    if (facilities != null && facilities!.isNotEmpty) 'facilities': facilities,
    if (landAreaMin != null) 'landAreaMin': landAreaMin,
    if (landAreaMax != null) 'landAreaMax': landAreaMax,
    if (landAreaUnit != null) 'landAreaUnit': landAreaUnit,
    'sort': sort,
  };

  factory HouseSeekerFilter.fromCriteria(Map<String, dynamic> criteria) {
    String? str(String key) {
      final v = criteria[key];
      return v is String && v.isNotEmpty ? v : null;
    }

    int? integer(String key) {
      final v = criteria[key];
      if (v is int) return v;
      if (v is num) return v.toInt();
      if (v is String) return int.tryParse(v);
      return null;
    }

    num? numeric(String key) {
      final v = criteria[key];
      if (v is num) return v;
      if (v is String) return num.tryParse(v);
      return null;
    }

    return HouseSeekerFilter(
      q: str('q'),
      city: str('city'),
      county: str('county'),
      neighbourhood: str('neighbourhood'),
      intent: str('intent'),
      marketCategory: str('marketCategory'),
      intendedAudience: str('intendedAudience'),
      propertyType: str('propertyType'),
      rentMin: numeric('rentMin'),
      rentMax: numeric('rentMax'),
      bedrooms: integer('bedrooms'),
      bathrooms: integer('bathrooms'),
      furnished: str('furnished'),
      amenities: str('amenities'),
      floorAreaMin: numeric('floorAreaMin'),
      floorAreaMax: numeric('floorAreaMax'),
      maxGuestsMin: integer('maxGuestsMin'),
      maxGuestsMax: integer('maxGuestsMax'),
      minAvailableBeds: integer('minAvailableBeds'),
      studentPriceBasis: str('studentPriceBasis'),
      shortStayPriceBasis: str('shortStayPriceBasis'),
      facilities: str('facilities'),
      landAreaMin: numeric('landAreaMin'),
      landAreaMax: numeric('landAreaMax'),
      landAreaUnit: str('landAreaUnit'),
      sort: str('sort') ?? 'relevance',
    );
  }
}

/// Holds the current filter and the loaded search results.
class HouseSeekerSearchState {
  const HouseSeekerSearchState({
    this.filter = const HouseSeekerFilter(),
    this.result,
    this.isLoading = false,
    this.isLoadingMore = false,
    this.error,
    this.selectedListingId,
  });

  final HouseSeekerFilter filter;
  final SearchResultModel? result;
  final bool isLoading;
  final bool isLoadingMore;
  final String? error;
  final String? selectedListingId;

  List<ListingCardModel> get items =>
      result?.items ?? const <ListingCardModel>[];
  int get total => result?.total ?? 0;
  bool get hasMore => result?.hasMore ?? false;
  bool get isEmpty => !isLoading && (result == null || result!.items.isEmpty);

  HouseSeekerSearchState copyWith({
    HouseSeekerFilter? filter,
    SearchResultModel? result,
    bool? isLoading,
    bool? isLoadingMore,
    String? error,
    String? selectedListingId,
  }) {
    return HouseSeekerSearchState(
      filter: filter ?? this.filter,
      result: result ?? this.result,
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      error: error,
      selectedListingId: selectedListingId ?? this.selectedListingId,
    );
  }
}

class HouseSeekerSearchNotifier extends Notifier<HouseSeekerSearchState> {
  bool _useLoadedSavedSearchResult = false;

  @override
  HouseSeekerSearchState build() => const HouseSeekerSearchState();

  HouseSeekerRepository get _repo => ref.read(houseSeekerRepositoryProvider);

  Future<void> search({bool append = false, HouseSeekerFilter? filter}) async {
    final activeFilter = filter ?? state.filter;
    if (append && !state.hasMore) return;
    final offset = append ? state.items.length : 0;
    state = state.copyWith(
      filter: activeFilter,
      isLoading: !append,
      isLoadingMore: append,
      error: null,
    );
    try {
      final result = await _repo.searchListings(
        q: activeFilter.q,
        city: activeFilter.city,
        county: activeFilter.county,
        neighbourhood: activeFilter.neighbourhood,
        intent: activeFilter.intent,
        marketCategory: activeFilter.marketCategory,
        intendedAudience: activeFilter.intendedAudience,
        propertyType: activeFilter.propertyType,
        rentMin: activeFilter.rentMin,
        rentMax: activeFilter.rentMax,
        bedrooms: activeFilter.bedrooms,
        bathrooms: activeFilter.bathrooms,
        furnished: activeFilter.furnished,
        amenities: activeFilter.amenities,
        floorAreaMin: activeFilter.floorAreaMin,
        landAreaMin: activeFilter.landAreaMin,
        landAreaMax: activeFilter.landAreaMax,
        landAreaUnit: activeFilter.landAreaUnit,
        floorAreaMax: activeFilter.floorAreaMax,
        maxGuestsMin: activeFilter.maxGuestsMin,
        maxGuestsMax: activeFilter.maxGuestsMax,
        minAvailableBeds: activeFilter.minAvailableBeds,
        studentPriceBasis: activeFilter.studentPriceBasis,
        shortStayPriceBasis: activeFilter.shortStayPriceBasis,
        facilities: activeFilter.facilities,
        sort: activeFilter.sort,
        limit: 20,
        offset: offset,
      );
      final merged = <ListingCardModel>[
        if (append) ...state.items,
        ...result.items,
      ];
      state = state.copyWith(
        filter: activeFilter,
        result: SearchResultModel(
          items: merged,
          total: result.total,
          limit: result.limit,
          offset: result.offset,
        ),
        isLoading: false,
        isLoadingMore: false,
      );
    } on AppException catch (error) {
      state = state.copyWith(
        isLoading: false,
        isLoadingMore: false,
        error: error.message,
      );
    } catch (error) {
      state = state.copyWith(
        isLoading: false,
        isLoadingMore: false,
        error: error.toString(),
      );
    }
  }

  void applyFilter(HouseSeekerFilter filter) {
    state = state.copyWith(filter: filter);
    search(filter: filter);
  }

  void clearFilter() {
    state = state.copyWith(filter: const HouseSeekerFilter());
    search(filter: const HouseSeekerFilter());
  }

  void showSavedSearchResult({
    required HouseSeekerFilter filter,
    required SearchResultModel result,
  }) {
    _useLoadedSavedSearchResult = true;
    state = HouseSeekerSearchState(
      filter: filter,
      result: result,
      selectedListingId: state.selectedListingId,
    );
  }

  bool consumeLoadedSavedSearchResult() {
    final loaded = _useLoadedSavedSearchResult;
    _useLoadedSavedSearchResult = false;
    return loaded;
  }

  void selectListing(String? listingId) {
    state = state.copyWith(selectedListingId: listingId);
  }
}

final houseSeekerSearchProvider =
    NotifierProvider<HouseSeekerSearchNotifier, HouseSeekerSearchState>(
      HouseSeekerSearchNotifier.new,
    );

/// Map-discovery state (Task 16.1). Reuses the same [HouseSeekerFilter] as list
/// search so switching between map and list never loses the active filters.
class HouseSeekerMapState {
  const HouseSeekerMapState({
    this.items = const <ListingCardModel>[],
    this.isLoading = false,
    this.error,
  });

  final List<ListingCardModel> items;
  final bool isLoading;
  final String? error;

  HouseSeekerMapState copyWith({
    List<ListingCardModel>? items,
    bool? isLoading,
    String? error,
  }) {
    return HouseSeekerMapState(
      items: items ?? this.items,
      isLoading: isLoading ?? this.isLoading,
      error: error,
    );
  }
}

class HouseSeekerMapNotifier extends Notifier<HouseSeekerMapState> {
  HouseSeekerRepository get _repo => ref.read(houseSeekerRepositoryProvider);

  @override
  HouseSeekerMapState build() => const HouseSeekerMapState();

  Future<void> search({
    required double north,
    required double south,
    required double east,
    required double west,
    required HouseSeekerFilter filter,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final items = await _repo.getMapListings(
        north: north,
        south: south,
        east: east,
        west: west,
        q: filter.q,
        intent: filter.intent,
        marketCategory: filter.marketCategory,
        intendedAudience: filter.intendedAudience,
        propertyType: filter.propertyType,
        furnished: filter.furnished,
        rentMin: filter.rentMin,
        rentMax: filter.rentMax,
        bedrooms: filter.bedrooms,
        floorAreaMin: filter.floorAreaMin,
        landAreaMin: filter.landAreaMin,
        landAreaMax: filter.landAreaMax,
        landAreaUnit: filter.landAreaUnit,
        floorAreaMax: filter.floorAreaMax,
        maxGuestsMin: filter.maxGuestsMin,
        maxGuestsMax: filter.maxGuestsMax,
        minAvailableBeds: filter.minAvailableBeds,
        studentPriceBasis: filter.studentPriceBasis,
        shortStayPriceBasis: filter.shortStayPriceBasis,
        facilities: filter.facilities,
      );
      state = state.copyWith(items: items, isLoading: false, error: null);
    } on AppException catch (error) {
      state = state.copyWith(isLoading: false, error: error.message);
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
    }
  }

  void clear() {
    state = const HouseSeekerMapState();
  }
}

final houseSeekerMapProvider =
    NotifierProvider<HouseSeekerMapNotifier, HouseSeekerMapState>(
      HouseSeekerMapNotifier.new,
    );

/// Listings that have valid stored coordinates and can be placed on the map.
/// Listings without coordinates are excluded (never fabricated).
List<ListingCardModel> mappableListings(List<ListingCardModel> items) => items
    .where((item) => item.latitude != null && item.longitude != null)
    .toList(growable: false);

final houseSeekerFeaturedProvider = FutureProvider<List<ListingCardModel>>((
  ref,
) async {
  final repo = ref.watch(houseSeekerRepositoryProvider);
  return repo.getFeatured();
});

final houseSeekerFacetsProvider = FutureProvider<FilterFacetsModel>((
  ref,
) async {
  final repo = ref.watch(houseSeekerRepositoryProvider);
  return repo.getFilterFacets();
});

final houseSeekerListingDetailProvider =
    FutureProvider.family<ListingDetailModel, String>((ref, listingId) async {
      final repo = ref.watch(houseSeekerRepositoryProvider);
      return repo.getListingDetail(listingId);
    });

final houseSeekerRelatedListingsProvider =
    FutureProvider.family<List<ListingCardModel>, String>((
      ref,
      listingId,
    ) async {
      final repo = ref.watch(houseSeekerRepositoryProvider);
      return repo.getRelatedListings(listingId);
    });

final houseSeekerSavedListingsProvider =
    FutureProvider<List<SavedListingModel>>((ref) async {
      final repo = ref.watch(houseSeekerRepositoryProvider);
      return repo.getSavedListings();
    });

final houseSeekerSavedSearchesProvider = FutureProvider<List<SavedSearchModel>>(
  (ref) async {
    final repo = ref.watch(houseSeekerRepositoryProvider);
    return repo.getSavedSearches();
  },
);

final houseSeekerEnquiriesProvider = FutureProvider<List<EnquiryModel>>((
  ref,
) async {
  final repo = ref.watch(houseSeekerRepositoryProvider);
  return repo.getEnquiries();
});

final houseSeekerPreferencesProvider =
    FutureProvider<HouseSeekerPreferencesModel?>((ref) async {
      final repo = ref.watch(houseSeekerRepositoryProvider);
      return repo.getPreferences();
    });

/// Tracks which listing ids the current user has saved, for quick toggle UI.
final houseSeekerSavedIdsProvider = FutureProvider<Set<String>>((ref) async {
  final repo = ref.watch(houseSeekerRepositoryProvider);
  final saved = await repo.getSavedListings();
  return saved.map((s) => s.listingId).toSet();
});

/// Optimistic save/unsave toggle for a single listing.
///
/// Maintains a local set of saved ids, applies optimistic updates, and
/// rolls back on failure. Invalidates [houseSeekerSavedIdsProvider] on success.
class HouseSeekerToggleSaveNotifier extends Notifier<Set<String>> {
  @override
  Set<String> build() => const <String>{};

  HouseSeekerRepository get _repo => ref.read(houseSeekerRepositoryProvider);

  bool isSaved(String listingId) => state.contains(listingId);

  Future<void> toggle(String listingId) async {
    final wasSaved = state.contains(listingId);
    final next = Set<String>.from(state);
    if (wasSaved) {
      next.remove(listingId);
    } else {
      next.add(listingId);
    }
    state = next;
    try {
      if (wasSaved) {
        await _repo.removeSavedListing(listingId);
      } else {
        await _repo.saveListing(listingId);
      }
      ref.invalidate(houseSeekerSavedIdsProvider);
    } catch (error) {
      final rollback = Set<String>.from(state);
      if (wasSaved) {
        rollback.add(listingId);
      } else {
        rollback.remove(listingId);
      }
      state = rollback;
      rethrow;
    }
  }
}

final houseSeekerToggleSaveProvider =
    NotifierProvider<HouseSeekerToggleSaveNotifier, Set<String>>(
      HouseSeekerToggleSaveNotifier.new,
    );

// ---------------------------------------------------------------------------
// Saved searches state management
// ---------------------------------------------------------------------------

class HouseSeekerSavedSearchesNotifier
    extends Notifier<List<SavedSearchModel>> {
  HouseSeekerRepository get _repo => ref.read(houseSeekerRepositoryProvider);

  @override
  List<SavedSearchModel> build() => const [];

  Future<void> load() async {
    state = await _repo.getSavedSearches();
  }

  Future<SavedSearchModel> create({
    required String name,
    required Map<String, dynamic> criteria,
    bool alertsEnabled = true,
    String? alertFrequency,
  }) async {
    final created = await _repo.createSavedSearch(
      name: name,
      criteria: criteria,
      alertsEnabled: alertsEnabled,
      alertFrequency: alertFrequency,
    );
    state = [...state, created];
    return created;
  }

  Future<void> remove(String searchId) async {
    await _repo.deleteSavedSearch(searchId);
    state = state.where((s) => s.id != searchId).toList();
  }

  Future<SavedSearchModel> update({
    required String searchId,
    String? name,
    Map<String, dynamic>? criteria,
    bool? alertsEnabled,
    String? alertFrequency,
  }) async {
    final updated = await _repo.updateSavedSearch(
      searchId: searchId,
      name: name,
      criteria: criteria,
      alertsEnabled: alertsEnabled,
      alertFrequency: alertFrequency,
    );
    state = state.map((s) => s.id == searchId ? updated : s).toList();
    return updated;
  }

  Future<SearchResultModel> run(String searchId) =>
      _repo.runSavedSearch(searchId);
}

final houseSeekerSavedSearchesNotifierProvider =
    NotifierProvider<HouseSeekerSavedSearchesNotifier, List<SavedSearchModel>>(
      HouseSeekerSavedSearchesNotifier.new,
    );

// ---------------------------------------------------------------------------
// Engagement providers
// ---------------------------------------------------------------------------

final houseSeekerSiteVisitsProvider = FutureProvider<List<SiteVisitModel>>((
  ref,
) async {
  final repo = ref.watch(houseSeekerRepositoryProvider);
  return repo.getSiteVisits();
});

final houseSeekerConversationsProvider =
    FutureProvider<List<ConversationModel>>((ref) async {
      final repo = ref.watch(houseSeekerRepositoryProvider);
      return repo.getConversations();
    });

final houseSeekerMessagesProvider =
    FutureProvider.family<List<MessageModel>, String>((
      ref,
      conversationId,
    ) async {
      final repo = ref.watch(houseSeekerRepositoryProvider);
      return repo.getMessages(conversationId);
    });

final houseSeekerApplicationsProvider =
    FutureProvider<List<RentalApplicationModel>>((ref) async {
      final repo = ref.watch(houseSeekerRepositoryProvider);
      return repo.getApplications();
    });

final houseSeekerProposalsProvider = FutureProvider<List<RentalProposalModel>>((
  ref,
) async {
  final repo = ref.watch(houseSeekerRepositoryProvider);
  return repo.getProposals();
});

final houseSeekerJourneyProvider = FutureProvider<RentalJourneyModel>((
  ref,
) async {
  final repo = ref.watch(houseSeekerRepositoryProvider);
  return repo.getJourney();
});

// ---------------------------------------------------------------------------
// Property comparison state
// ---------------------------------------------------------------------------

const int kMaxComparisonItems = 4;

class ComparisonState {
  const ComparisonState({
    this.items = const <ComparisonListingModel>[],
    this.isLoading = false,
    this.error,
  });

  final List<ComparisonListingModel> items;
  final bool isLoading;
  final String? error;

  int get count => items.length;
  bool get isEmpty => items.isEmpty;
  bool get isAtMax => count >= kMaxComparisonItems;
  Set<String> get listingIds => items.map((i) => i.listingId).toSet();

  bool contains(String listingId) => listingIds.contains(listingId);

  ComparisonState copyWith({
    List<ComparisonListingModel>? items,
    bool? isLoading,
    String? error,
  }) {
    return ComparisonState(
      items: items ?? this.items,
      isLoading: isLoading ?? this.isLoading,
      error: error,
    );
  }
}

class ComparisonNotifier extends Notifier<ComparisonState> {
  HouseSeekerRepository get _repo => ref.read(houseSeekerRepositoryProvider);

  @override
  ComparisonState build() {
    Future.microtask(() => load());
    return const ComparisonState();
  }

  Future<void> load() async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final result = await _repo.getComparison();
      state = state.copyWith(items: result.items, isLoading: false);
    } on AppException catch (error) {
      state = state.copyWith(isLoading: false, error: error.message);
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
    }
  }

  Future<bool> add(String listingId) async {
    if (state.contains(listingId)) return false;
    if (state.isAtMax) return false;

    final wasLoading = state.isLoading;
    state = state.copyWith(isLoading: true, error: null);
    try {
      final result = await _repo.addToComparison(listingId);
      if (result.added) {
        // Reload to get full listing details from server.
        await load();
        return true;
      }
      state = state.copyWith(isLoading: wasLoading);
      return false;
    } on AppException catch (error) {
      state = state.copyWith(isLoading: wasLoading, error: error.message);
      return false;
    } catch (error) {
      state = state.copyWith(isLoading: wasLoading, error: error.toString());
      return false;
    }
  }

  Future<bool> remove(String listingId) async {
    if (!state.contains(listingId)) return false;

    final wasLoading = state.isLoading;
    state = state.copyWith(isLoading: true, error: null);
    try {
      final result = await _repo.removeFromComparison(listingId);
      if (result.removed) {
        state = state.copyWith(
          items: state.items.where((i) => i.listingId != listingId).toList(),
          isLoading: false,
        );
        return true;
      }
      state = state.copyWith(isLoading: wasLoading);
      return false;
    } on AppException catch (error) {
      state = state.copyWith(isLoading: wasLoading, error: error.message);
      return false;
    } catch (error) {
      state = state.copyWith(isLoading: wasLoading, error: error.toString());
      return false;
    }
  }

  Future<void> clear() async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      await _repo.clearComparison();
      state = const ComparisonState();
    } on AppException catch (error) {
      state = state.copyWith(isLoading: false, error: error.message);
    } catch (error) {
      state = state.copyWith(isLoading: false, error: error.toString());
    }
  }
}

final houseSeekerComparisonProvider =
    NotifierProvider<ComparisonNotifier, ComparisonState>(
      ComparisonNotifier.new,
    );

/// Quick read of which listing IDs are currently in comparison.
final houseSeekerComparisonIdsProvider = Provider<Set<String>>((ref) {
  final state = ref.watch(houseSeekerComparisonProvider);
  return state.listingIds;
});

/// Number of items in comparison.
final houseSeekerComparisonCountProvider = Provider<int>((ref) {
  final state = ref.watch(houseSeekerComparisonProvider);
  return state.count;
});

/// Whether comparison is at maximum capacity.
final houseSeekerComparisonIsAtMaxProvider = Provider<bool>((ref) {
  final state = ref.watch(houseSeekerComparisonProvider);
  return state.isAtMax;
});
