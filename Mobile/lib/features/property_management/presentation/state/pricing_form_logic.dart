library features.property_management.presentation.state.pricing_form_logic;

/// Category-aware advertised pricing logic (Task 15.7).
///
/// Pure functions mirroring the backend `pricing.ts` rules so the Flutter form
/// only exposes relevant bases/frequencies per category + listing intent and
/// validates before submission. Advertised pricing only — never contractual
/// rent, invoices, deposits held or payments.

const _rentFrequencies = <String, List<String>>{
  'residential': <String>['weekly', 'monthly', 'quarterly', 'half_yearly', 'annually', 'one_time'],
  'commercial': <String>['monthly', 'quarterly', 'half_yearly', 'annually', 'one_time'],
  'student': <String>['weekly', 'monthly', 'semester', 'academic_term', 'one_time'],
  'short_stay': <String>['nightly', 'weekly', 'monthly', 'one_time'],
  'land': <String>['one_time'],
};

const _saleFrequencies = <String>['sale', 'one_time'];

const _rentBases = <String, List<String>>{
  'residential': <String>['per_property', 'per_unit', 'per_room'],
  'commercial': <String>['per_property', 'per_unit', 'per_sqm'],
  'student': <String>['per_property', 'per_room', 'per_bed', 'per_person'],
  'short_stay': <String>['per_property', 'per_unit', 'per_room', 'per_person'],
  'land': <String>['per_property', 'per_acre', 'per_hectare', 'per_sqm'],
};

const _saleBases = <String, List<String>>{
  'residential': <String>['per_property', 'per_unit'],
  'commercial': <String>['per_property', 'per_unit', 'per_sqm'],
  'student': <String>['per_property'],
  'short_stay': <String>['per_property', 'per_unit'],
  'land': <String>['per_property', 'per_acre', 'per_hectare', 'per_sqm'],
};

const _allFrequencies = <String>[
  'daily', 'nightly', 'weekly', 'monthly', 'quarterly', 'half_yearly',
  'annually', 'semester', 'academic_term', 'one_time', 'sale',
];

const _allBases = <String>[
  'per_property', 'per_unit', 'per_room', 'per_bed', 'per_person',
  'per_sqm', 'per_acre', 'per_hectare', 'custom',
];

List<String> allowedFrequencies(String category, String intent) {
  if (intent == 'sale') return List<String>.from(_saleFrequencies);
  return List<String>.from(_rentFrequencies[category] ?? _allFrequencies);
}

List<String> allowedBases(String category, String intent) {
  if (intent == 'sale') return List<String>.from(_saleBases[category] ?? _allBases);
  return List<String>.from(_rentBases[category] ?? _allBases);
}

/// Default frequency for a category + intent (first allowed).
String defaultFrequency(String category, String intent) =>
    allowedFrequencies(category, intent).first;

/// Default basis for a category + intent (first allowed).
String defaultBasis(String category, String intent) =>
    allowedBases(category, intent).first;

/// Validate an advertised pricing form. Returns a list of error messages
/// (empty = valid). Mirrors backend `validatePropertyPricing`.
List<String> validatePricingForm({
  required String category,
  required String intent,
  required String amount,
  required String basis,
  required String frequency,
  String currency = 'KES',
  List<Map<String, dynamic>> charges = const <Map<String, dynamic>>[],
}) {
  final errors = <String>[];
  final parsed = num.tryParse(amount);
  if (parsed == null || parsed < 0) {
    errors.add('Amount must be a non-negative number');
  }
  if (currency.length != 3) {
    errors.add('Currency must be a 3-letter code');
  }
  if (intent == 'sale' && frequency != 'sale' && frequency != 'one_time') {
    errors.add('Sale pricing must use the sale or one-time frequency');
  }
  if (intent == 'rent' && frequency == 'sale') {
    errors.add('Rental pricing must not use the sale frequency');
  }
  if (!allowedFrequencies(category, intent).contains(frequency)) {
    errors.add('Frequency $frequency is not applicable to $category $intent');
  }
  if (!allowedBases(category, intent).contains(basis)) {
    errors.add('Basis $basis is not applicable to $category $intent');
  }
  for (var i = 0; i < charges.length; i++) {
    final c = charges[i];
    final amt = num.tryParse('${c['amount'] ?? ''}');
    if (amt == null || amt < 0) {
      errors.add('Charge ${i + 1}: amount must be non-negative');
    }
  }
  return errors;
}

/// Human-readable price label, e.g. "KSh 15,000 per month".
String formatPriceLabel({
  required num amount,
  required String frequency,
  String currency = 'KES',
  String basis = 'per_property',
}) {
  final symbol = switch (currency.toUpperCase()) {
    'KES' => 'KSh',
    'USD' => 'US\$',
    'EUR' => '€',
    'GBP' => '£',
    _ => currency,
  };
  final freqLabel = switch (frequency) {
    'daily' => 'per day',
    'nightly' => 'per night',
    'weekly' => 'per week',
    'monthly' => 'per month',
    'quarterly' => 'per quarter',
    'half_yearly' => 'per half-year',
    'annually' => 'per year',
    'semester' => 'per semester',
    'academic_term' => 'per academic term',
    'one_time' => 'one-time',
    'sale' => 'sale price',
    _ => frequency,
  };
  final basisLabel = switch (basis) {
    'per_property' => '',
    'per_unit' => ' per unit',
    'per_room' => ' per room',
    'per_bed' => ' per bed',
    'per_person' => ' per person',
    'per_sqm' => ' per square metre',
    'per_acre' => ' per acre',
    'per_hectare' => ' per hectare',
    _ => '',
  };
  final amountStr = amount
      .toStringAsFixed(0)
      .replaceAllMapped(
        RegExp(r'\B(?=(\d{3})+(?!\d))'),
        (m) => ',',
      );
  if (frequency == 'sale') return '$symbol $amountStr';
  return '$symbol $amountStr$basisLabel $freqLabel';
}