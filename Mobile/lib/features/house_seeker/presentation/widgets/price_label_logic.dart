// Task 15.9 — discovery card price label logic.
//
// Pure function so the correct advertised price + basis is shown on public
// listing cards without a device. Precedence: structured pricing (Task 15.7)
// when present, otherwise the legacy advertised rent. Never invents a price,
// never shows a sale price as rent, never divides a room price into a bed price,
// and always discloses the basis where it materially changes meaning.

const Map<String, String> _basisSuffix = <String, String>{
  'per_property': '',
  'per_unit': '/unit',
  'per_room': '/room',
  'per_bed': '/bed',
  'per_person': '/person',
  'per_sqm': '/sqm',
  'per_acre': '/acre',
  'per_hectare': '/hectare',
  'custom': '',
};

const Map<String, String> _frequencySuffix = <String, String>{
  'daily': '/day',
  'nightly': '/night',
  'weekly': '/week',
  'monthly': '/month',
  'quarterly': '/quarter',
  'half_yearly': '/half-year',
  'annually': '/year',
  'semester': '/semester',
  'academic_term': '/term',
  'one_time': '',
  'sale': ' for sale',
};

/// A minimal structured-pricing view used by the label helper (avoids importing
/// the entity layer into pure logic tests).
class PriceLabelInput {
  const PriceLabelInput({
    required this.amount,
    this.priceBasis,
    this.priceFrequency,
    this.negotiable = false,
  });

  final num amount;
  final String? priceBasis;
  final String? priceFrequency;
  final bool negotiable;
}

/// Build the advertised price label for a discovery card.
///
/// [format] renders a numeric amount (e.g. `KES 15,000`). When [pricing] is
/// present it is authoritative and the basis/frequency suffix is appended; the
/// legacy [rentAmount] is only used when there is no structured pricing.
String cardPriceLabel({
  PriceLabelInput? pricing,
  num? rentAmount,
  required String Function(num?) format,
}) {
  if (pricing != null) {
    final basis = _basisSuffix[pricing.priceBasis ?? ''] ?? '';
    final frequency = _frequencySuffix[pricing.priceFrequency ?? ''] ?? '';
    var suffix = '$basis$frequency';
    if (suffix.isEmpty && pricing.priceFrequency == 'sale') suffix = ' for sale';
    final base = format(pricing.amount);
    final negotiable = pricing.negotiable ? ' (negotiable)' : '';
    return '$base$suffix$negotiable';
  }
  if (rentAmount != null) {
    return '${format(rentAmount)}/mo';
  }
  return format(null);
}

/// Inventory-aware price label (Task 16.2). Resolves the advertised price for
/// the actual offering: structured pricing first, then a specific bed price, a
/// specific room price, and finally the legacy rent. Never shows a whole-
/// property price as a bed/room price or invents one.
String inventoryPriceLabel({
  PriceLabelInput? pricing,
  num? roomPrice,
  String? roomPriceUnit,
  String? roomPriceFrequency,
  num? bedPrice,
  String? bedPriceUnit,
  num? rentAmount,
  required String Function(num?) format,
}) {
  if (pricing != null) {
    return cardPriceLabel(pricing: pricing, format: format);
  }
  if (bedPrice != null) {
    final suffix = _basisSuffix[bedPriceUnit ?? ''] ?? '';
    return '${format(bedPrice)}$suffix';
  }
  if (roomPrice != null) {
    final basis = _basisSuffix[roomPriceUnit ?? ''] ?? '';
    final frequency = _frequencySuffix[roomPriceFrequency ?? ''] ?? '';
    return '${format(roomPrice)}$basis$frequency';
  }
  return cardPriceLabel(rentAmount: rentAmount, format: format);
}