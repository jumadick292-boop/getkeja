// Task 16.1 — category filter model + map mappable-listing logic.
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/house_seeker/domain/entities/house_seeker_models.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/state/house_seeker_state.dart';

ListingCardModel _card({String id = 'a', double? lat, double? lng}) =>
    ListingCardModel.fromJson(<String, dynamic>{
      'listingId': id,
      'propertyId': 'p',
      'title': 't',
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

void main() {
  group('HouseSeekerFilter category fields', () {
    test('toCriteria includes intent and category-specific filters', () {
      const filter = HouseSeekerFilter(
        intent: 'rent',
        marketCategory: 'commercial',
        floorAreaMin: 50,
        floorAreaMax: 200,
        facilities: 'lift',
      );
      final criteria = filter.toCriteria();
      expect(criteria['intent'], 'rent');
      expect(criteria['marketCategory'], 'commercial');
      expect(criteria['floorAreaMin'], 50);
      expect(criteria['floorAreaMax'], 200);
      expect(criteria['facilities'], 'lift');
    });

    test('fromCriteria restores category fields (round-trip)', () {
      const original = HouseSeekerFilter(
        marketCategory: 'student',
        studentPriceBasis: 'per_bed',
        minAvailableBeds: 3,
      );
      final restored = HouseSeekerFilter.fromCriteria(original.toCriteria());
      expect(restored.marketCategory, 'student');
      expect(restored.studentPriceBasis, 'per_bed');
      expect(restored.minAvailableBeds, 3);
      const shortStay = HouseSeekerFilter(
        marketCategory: 'short_stay',
        maxGuestsMin: 2,
        maxGuestsMax: 6,
        shortStayPriceBasis: 'per_person',
      );
      final restoredShortStay = HouseSeekerFilter.fromCriteria(
        shortStay.toCriteria(),
      );
      expect(restoredShortStay.maxGuestsMin, 2);
      expect(restoredShortStay.maxGuestsMax, 6);
      expect(restoredShortStay.shortStayPriceBasis, 'per_person');
    });

    test('activeCount counts category and intent', () {
      const filter = HouseSeekerFilter(intent: 'sale', marketCategory: 'land');
      expect(filter.activeCount, 2);
      expect(filter.isActive, isTrue);
    });

    test('copyWith preserves unrelated category fields', () {
      const filter = HouseSeekerFilter(
        marketCategory: 'short_stay',
        maxGuestsMax: 8,
      );
      final updated = filter.copyWith(q: 'beach');
      expect(updated.marketCategory, 'short_stay');
      expect(updated.maxGuestsMax, 8);
      expect(updated.q, 'beach');
    });
  });

  group('mappableListings', () {
    test('keeps only listings with both coordinates', () {
      final items = <ListingCardModel>[
        _card(id: 'a', lat: -1.29, lng: 36.82),
        _card(id: 'b', lat: null, lng: 36.82),
        _card(id: 'c', lat: -1.29, lng: null),
      ];
      final mappable = mappableListings(items);
      expect(mappable.length, 1);
      expect(mappable.single.listingId, 'a');
    });
  });
}
