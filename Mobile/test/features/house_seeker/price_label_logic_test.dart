// Task 15.9 — discovery card price label tests.
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/house_seeker/domain/entities/house_seeker_models.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/widgets/listing_price_label.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/widgets/price_label_logic.dart';

String _fmt(num? v) =>
    v == null ? 'Price on request' : 'KES ${v.toStringAsFixed(0)}';

void main() {
  group('listingPriceLabel', () {
    ListingCardModel listing({
      StructuredPricing? pricing,
      num? roomPrice,
      num? bedPrice,
      num? rentAmount,
    }) => ListingCardModel(
      listingId: 'listing-1',
      propertyId: 'property-1',
      title: 'Test listing',
      propertyType: 'apartment',
      city: 'Nairobi',
      county: 'Nairobi',
      rentAmount: rentAmount,
      images: const <String>[],
      amenities: const <String>[],
      videos: const <ListingVideo>[],
      pricing: pricing,
      roomPrice: roomPrice,
      roomPriceUnit: roomPrice == null ? null : 'per_room',
      roomPriceFrequency: roomPrice == null ? null : 'monthly',
      bedPrice: bedPrice,
      bedPriceUnit: bedPrice == null ? null : 'per_bed',
    );

    test('prefers structured pricing over legacy rent', () {
      expect(
        listingPriceLabel(
          listing(
            pricing: StructuredPricing(
              amount: 8000,
              currency: 'KES',
              priceBasis: 'per_bed',
              priceFrequency: 'monthly',
              negotiable: false,
            ),
            rentAmount: 45000,
          ),
          format: _fmt,
        ),
        'KES 8000/bed/month',
      );
    });

    test('prefers a specific bed price over the whole-property rent', () {
      expect(
        listingPriceLabel(
          listing(bedPrice: 6000, rentAmount: 45000),
          format: _fmt,
        ),
        'KES 6000/bed',
      );
    });

    test('uses the room price when no bed or structured price exists', () {
      expect(
        listingPriceLabel(
          listing(roomPrice: 24000, rentAmount: 45000),
          format: _fmt,
        ),
        'KES 24000/room/month',
      );
    });

    test(
      'formats saved structured pricing instead of assuming monthly rent',
      () {
        final saved = SavedListingModel.fromJson(<String, dynamic>{
          'savedId': 'saved-1',
          'listingId': 'listing-1',
          'propertyId': 'property-1',
          'title': 'For-sale home',
          'rentAmount': 45000,
          'images': <String>[],
          'amenities': <String>[],
          'pricing': <String, dynamic>{
            'amount': 12000000,
            'currency': 'KES',
            'priceBasis': 'per_property',
            'priceFrequency': 'sale',
            'negotiable': false,
          },
        });

        expect(
          savedListingPriceLabel(saved, format: _fmt),
          'KES 12000000 for sale',
        );
      },
    );
  });

  group('cardPriceLabel structured pricing', () {
    test('per bed per month', () {
      expect(
        cardPriceLabel(
          pricing: PriceLabelInput(
            amount: 8000,
            priceBasis: 'per_bed',
            priceFrequency: 'monthly',
          ),
          format: _fmt,
        ),
        'KES 8000/bed/month',
      );
    });

    test('per room per semester', () {
      expect(
        cardPriceLabel(
          pricing: PriceLabelInput(
            amount: 25000,
            priceBasis: 'per_room',
            priceFrequency: 'semester',
          ),
          format: _fmt,
        ),
        'KES 25000/room/semester',
      );
    });

    test('per night', () {
      expect(
        cardPriceLabel(
          pricing: PriceLabelInput(
            amount: 4000,
            priceBasis: 'per_property',
            priceFrequency: 'nightly',
          ),
          format: _fmt,
        ),
        'KES 4000/night',
      );
    });

    test('per square metre per month', () {
      expect(
        cardPriceLabel(
          pricing: PriceLabelInput(
            amount: 12000,
            priceBasis: 'per_sqm',
            priceFrequency: 'monthly',
          ),
          format: _fmt,
        ),
        'KES 12000/sqm/month',
      );
    });

    test('sale price is shown as sale, never as rent', () {
      expect(
        cardPriceLabel(
          pricing: PriceLabelInput(
            amount: 12000000,
            priceBasis: 'per_property',
            priceFrequency: 'sale',
          ),
          format: _fmt,
        ),
        'KES 12000000 for sale',
      );
    });

    test('per acre', () {
      expect(
        cardPriceLabel(
          pricing: PriceLabelInput(
            amount: 3000000,
            priceBasis: 'per_acre',
            priceFrequency: 'one_time',
          ),
          format: _fmt,
        ),
        'KES 3000000/acre',
      );
    });

    test('negotiable is disclosed', () {
      expect(
        cardPriceLabel(
          pricing: PriceLabelInput(
            amount: 15000,
            priceBasis: 'per_property',
            priceFrequency: 'monthly',
            negotiable: true,
          ),
          format: _fmt,
        ),
        'KES 15000/month (negotiable)',
      );
    });
  });

  group('cardPriceLabel legacy + missing', () {
    test('falls back to legacy rent with /mo', () {
      expect(cardPriceLabel(rentAmount: 45000, format: _fmt), 'KES 45000/mo');
    });

    test('no price shows request label, never invents one', () {
      expect(cardPriceLabel(format: _fmt), 'Price on request');
    });

    test('structured price takes precedence over legacy rent', () {
      expect(
        cardPriceLabel(
          pricing: PriceLabelInput(
            amount: 15000,
            priceBasis: 'per_property',
            priceFrequency: 'monthly',
          ),
          rentAmount: 45000,
          format: _fmt,
        ),
        'KES 15000/month',
      );
    });
  });
}
