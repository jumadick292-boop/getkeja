// Task 16.1 — map notifier: filter forwarding, empty/error states, coords.
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/house_seeker/domain/entities/house_seeker_models.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/state/house_seeker_state.dart';

import 'house_seeker_test_utils.dart';

ListingCardModel _card(String id, {double? lat, double? lng}) =>
    ListingCardModel.fromJson(<String, dynamic>{
      'listingId': id,
      'propertyId': 'p',
      'title': 't$id',
      'propertyType': 'apartment',
      'city': 'Nairobi',
      'county': 'Nairobi',
      'rentAmount': 100,
      'images': <String>[],
      'amenities': <String>[],
      'videos': <dynamic>[],
      'latitude': lat,
      'longitude': lng,
    });

class _MapRepo extends FakeHouseSeekerRepository {
  _MapRepo({this.items = const <ListingCardModel>[], this.error})
      : super.data(const <ListingCardModel>[]);

  final List<ListingCardModel> items;
  final Object? error;
  HouseSeekerFilter? lastFilter;
  int calls = 0;

  @override
  Future<List<ListingCardModel>> getMapListings({
    required double north,
    required double south,
    required double east,
    required double west,
    String? q,
    String? intent,
    String? marketCategory,
    String? intendedAudience,
    String? propertyType,
    String? furnished,
    num? rentMin,
    num? rentMax,
    int? bedrooms,
    num? floorAreaMin,
    num? landAreaMin,
    num? landAreaMax,
    String? landAreaUnit,
    num? floorAreaMax,
    int? maxGuestsMin,
    int? maxGuestsMax,
    int? minAvailableBeds,
    String? studentPriceBasis,
    String? shortStayPriceBasis,
    String? facilities,
    int limit = 100,
  }) async {
    calls++;
    lastFilter = HouseSeekerFilter(
      intent: intent,
      marketCategory: marketCategory,
      intendedAudience: intendedAudience,
      propertyType: propertyType,
      furnished: furnished,
      rentMin: rentMin,
      rentMax: rentMax,
      bedrooms: bedrooms,
      floorAreaMin: floorAreaMin,
      floorAreaMax: floorAreaMax,
      maxGuestsMin: maxGuestsMin,
      maxGuestsMax: maxGuestsMax,
      minAvailableBeds: minAvailableBeds,
      studentPriceBasis: studentPriceBasis,
      shortStayPriceBasis: shortStayPriceBasis,
      facilities: facilities,
    );
    if (error != null) throw error!;
    return items;
  }
}

ProviderContainer _container(_MapRepo repo) {
  final container = ProviderContainer(
    overrides: [
      houseSeekerRepositoryProvider.overrideWithValue(repo),
    ],
  );
  addTearDown(container.dispose);
  return container;
}

void main() {
  test('forwards the active filter to the map endpoint', () async {
    final repo = _MapRepo(items: <ListingCardModel>[
      _card('a', lat: -1.29, lng: 36.82),
      _card('b', lat: null, lng: null),
    ]);
    final container = _container(repo);
    await container.read(houseSeekerMapProvider.notifier).search(
          north: 0,
          south: -5,
          east: 40,
          west: 30,
          filter: const HouseSeekerFilter(
            intent: 'rent',
            marketCategory: 'commercial',
            floorAreaMin: 50,
          ),
        );
    final state = container.read(houseSeekerMapProvider);
    expect(repo.calls, 1);
    expect(repo.lastFilter!.marketCategory, 'commercial');
    expect(repo.lastFilter!.intent, 'rent');
    expect(repo.lastFilter!.floorAreaMin, 50);
    expect(state.items.length, 2);
    expect(mappableListings(state.items).length, 1);
    expect(state.isLoading, isFalse);
    expect(state.error, isNull);
  });

  test('empty result yields no items and no error', () async {
    final container = _container(_MapRepo());
    await container.read(houseSeekerMapProvider.notifier).search(
          north: 0, south: -5, east: 40, west: 30,
          filter: const HouseSeekerFilter(),
        );
    final state = container.read(houseSeekerMapProvider);
    expect(state.items, isEmpty);
    expect(state.error, isNull);
  });

  test('error is surfaced in state', () async {
    final container = _container(_MapRepo(error: Exception('boom')));
    await container.read(houseSeekerMapProvider.notifier).search(
          north: 0, south: -5, east: 40, west: 30,
          filter: const HouseSeekerFilter(),
        );
    final state = container.read(houseSeekerMapProvider);
    expect(state.error, isNotNull);
    expect(state.isLoading, isFalse);
  });
}