// Task 16.2 — inventory-aware listing model, price label, and card rendering.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/house_seeker/domain/entities/house_seeker_models.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/widgets/listing_card.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/widgets/price_label_logic.dart';

String _fmt(num? v) => v == null ? 'Price on request' : 'KES ${v.toStringAsFixed(0)}';

ListingCardModel _model(Map<String, dynamic> extra) => ListingCardModel.fromJson(
      <String, dynamic>{
        'listingId': 'l1',
        'propertyId': 'p1',
        'title': 'Unit A',
        'propertyType': 'apartment',
        'city': 'Nairobi',
        'county': 'Nairobi',
        'rentAmount': 45000,
        'images': <String>[],
        'amenities': <String>[],
        'videos': <dynamic>[],
        ...extra,
      },
    );

void main() {
  group('ListingCardModel inventory parsing', () {
    test('parses unit scope + inventory label + category', () {
      final m = _model(<String, dynamic>{
        'listingScope': 'unit',
        'inventoryUnitId': 'inv1',
        'inventoryLabel': 'Apt 1A',
        'effectiveCategory': 'commercial',
        'inventoryCategory': 'commercial',
      });
      expect(m.listingScope, 'unit');
      expect(m.inventoryLabel, 'Apt 1A');
      expect(m.effectiveCategory, 'commercial');
      expect(m.inventoryUnitId, 'inv1');
    });

    test('parses bed identity and price', () {
      final m = _model(<String, dynamic>{
        'listingScope': 'bed',
        'bedLabel': 'B1',
        'bedPrice': 8000,
        'bedPriceUnit': 'per_bed',
        'roomLabel': 'R1',
      });
      expect(m.listingScope, 'bed');
      expect(m.bedLabel, 'B1');
      expect(m.bedPrice, 8000);
      expect(m.roomLabel, 'R1');
    });

    test('legacy listing has null inventory fields', () {
      final m = _model(<String, dynamic>{});
      expect(m.listingScope, isNull);
      expect(m.inventoryLabel, isNull);
      expect(m.bedPrice, isNull);
    });
  });

  group('inventoryPriceLabel', () {
    test('bed price uses per-bed basis', () {
      expect(
        inventoryPriceLabel(bedPrice: 8000, bedPriceUnit: 'per_bed', format: _fmt),
        'KES 8000/bed',
      );
    });

    test('room price uses basis + frequency', () {
      expect(
        inventoryPriceLabel(
          roomPrice: 25000,
          roomPriceUnit: 'per_room',
          roomPriceFrequency: 'semester',
          format: _fmt,
        ),
        'KES 25000/room/semester',
      );
    });

    test('structured pricing wins over room/bed/legacy', () {
      expect(
        inventoryPriceLabel(
          pricing: PriceLabelInput(amount: 15000, priceBasis: 'per_property', priceFrequency: 'monthly'),
          roomPrice: 25000,
          bedPrice: 8000,
          rentAmount: 45000,
          format: _fmt,
        ),
        'KES 15000/month',
      );
    });

    test('falls back to legacy rent', () {
      expect(inventoryPriceLabel(rentAmount: 45000, format: _fmt), 'KES 45000/mo');
    });
  });

  group('ListingCard rendering', () {
    testWidgets('shows inventory label and bed price', (tester) async {
      final model = _model(<String, dynamic>{
        'listingScope': 'bed',
        'bedLabel': 'Bed B1',
        'bedPrice': 8000,
        'bedPriceUnit': 'per_bed',
        'rentAmount': null,
      });
      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            home: Scaffold(
              body: SizedBox(
                width: 400,
                height: 900,
                child: HouseSeekerListingCard(listing: model, onTap: () {}),
              ),
            ),
          ),
        ),
      );
      expect(find.textContaining('Bed B1'), findsOneWidget);
      expect(find.textContaining('8,000'), findsOneWidget);
      expect(find.textContaining('/bed'), findsOneWidget);
    });
  });
}