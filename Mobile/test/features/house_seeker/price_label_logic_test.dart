// Task 15.9 — discovery card price label tests.
import 'package:flutter_test/flutter_test.dart';
import 'package:get_keja_mobile/features/house_seeker/presentation/widgets/price_label_logic.dart';

String _fmt(num? v) => v == null ? 'Price on request' : 'KES ${v.toStringAsFixed(0)}';

void main() {
  group('cardPriceLabel structured pricing', () {
    test('per bed per month', () {
      expect(
        cardPriceLabel(
          pricing: PriceLabelInput(amount: 8000, priceBasis: 'per_bed', priceFrequency: 'monthly'),
          format: _fmt,
        ),
        'KES 8000/bed/month',
      );
    });

    test('per room per semester', () {
      expect(
        cardPriceLabel(
          pricing: PriceLabelInput(amount: 25000, priceBasis: 'per_room', priceFrequency: 'semester'),
          format: _fmt,
        ),
        'KES 25000/room/semester',
      );
    });

    test('per night', () {
      expect(
        cardPriceLabel(
          pricing: PriceLabelInput(amount: 4000, priceBasis: 'per_property', priceFrequency: 'nightly'),
          format: _fmt,
        ),
        'KES 4000/night',
      );
    });

    test('per square metre per month', () {
      expect(
        cardPriceLabel(
          pricing: PriceLabelInput(amount: 12000, priceBasis: 'per_sqm', priceFrequency: 'monthly'),
          format: _fmt,
        ),
        'KES 12000/sqm/month',
      );
    });

    test('sale price is shown as sale, never as rent', () {
      expect(
        cardPriceLabel(
          pricing: PriceLabelInput(amount: 12000000, priceBasis: 'per_property', priceFrequency: 'sale'),
          format: _fmt,
        ),
        'KES 12000000 for sale',
      );
    });

    test('per acre', () {
      expect(
        cardPriceLabel(
          pricing: PriceLabelInput(amount: 3000000, priceBasis: 'per_acre', priceFrequency: 'one_time'),
          format: _fmt,
        ),
        'KES 3000000/acre',
      );
    });

    test('negotiable is disclosed', () {
      expect(
        cardPriceLabel(
          pricing: PriceLabelInput(amount: 15000, priceBasis: 'per_property', priceFrequency: 'monthly', negotiable: true),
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
          pricing: PriceLabelInput(amount: 15000, priceBasis: 'per_property', priceFrequency: 'monthly'),
          rentAmount: 45000,
          format: _fmt,
        ),
        'KES 15000/month',
      );
    });
  });
}