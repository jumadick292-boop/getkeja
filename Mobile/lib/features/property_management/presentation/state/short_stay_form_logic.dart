// Pure short-stay accommodation form logic (Task 15.5). Mirrors the backend
// shortStay.ts rules so the Flutter form asks only for fields that apply to the
// selected short-stay property type and validates pricing/capacity invariants
// before submission. Free of Flutter dependencies so it is unit-testable.

const Set<String> _shortStayTypes = <String>{
  'serviced_apartment',
  'furnished_apartment',
  'holiday_home',
  'vacation_rental',
  'guest_house',
  'short_stay_room',
  'private_guest_room',
  'furnished_studio',
  'furnished_bedsitter',
  'cottage',
  'short_stay_residence',
  'other_short_stay',
};

/// Types that are a self-contained accommodation (entire unit/property) and so
/// advertise a per-property price by default.
const Set<String> _selfContainedTypes = <String>{
  'serviced_apartment',
  'furnished_apartment',
  'holiday_home',
  'vacation_rental',
  'guest_house',
  'furnished_studio',
  'furnished_bedsitter',
  'cottage',
  'short_stay_residence',
};

/// Types that are a private room within a larger property (advertise per room).
const Set<String> _roomOnlyTypes = <String>{
  'short_stay_room',
  'private_guest_room',
};

bool isShortStayType(String? propertyTypeKey) =>
    propertyTypeKey != null && _shortStayTypes.contains(propertyTypeKey);

/// Whether the type is a self-contained accommodation (whole unit/property).
bool isSelfContainedShortStayType(String? propertyTypeKey) =>
    propertyTypeKey != null && _selfContainedTypes.contains(propertyTypeKey);

/// Whether the type is a private room within a larger property.
bool isRoomOnlyShortStayType(String? propertyTypeKey) =>
    propertyTypeKey != null && _roomOnlyTypes.contains(propertyTypeKey);

/// Suggested default price unit for a short-stay type. The provider may still
/// override it; this only sets a sensible initial value.
String defaultPriceUnit(String? propertyTypeKey) {
  if (isRoomOnlyShortStayType(propertyTypeKey)) return 'per_room';
  if (isSelfContainedShortStayType(propertyTypeKey)) return 'per_property';
  return 'per_property';
}

/// Room/capacity characteristic fields that apply to a short-stay type. All
/// short-stay types expose capacity; self-contained types additionally expose
/// living/dining/kitchen detail. Empty for non-short-stay types.
Set<String> applicableShortStayFields(String? propertyTypeKey) {
  if (!isShortStayType(propertyTypeKey)) return <String>{};
  const base = <String>{
    'maxGuests',
    'minGuests',
    'bedrooms',
    'bathrooms',
    'beds',
    'furnishedStatus',
    'condition',
  };
  if (isRoomOnlyShortStayType(propertyTypeKey)) {
    return {...base, 'maxChildren', 'privateFacilities'};
  }
  return {
    ...base,
    'maxChildren',
    'hasLivingRoom',
    'hasDiningArea',
    'kitchenType',
    'privateFacilities',
    'floorOrBuilding',
  };
}

/// Validate the core short-stay pricing/capacity invariants client-side. Mirrors
/// the backend validateShortStayDetails for the fields the form collects.
/// Returns a list of human-readable errors (empty when valid).
List<String> validateShortStayForm({
  required String? propertyTypeKey,
  int? maxGuests,
  int? minGuests,
  int? maxChildren,
  double? advertisedPrice,
  String? priceUnit,
  String? priceFrequency,
  double? cleaningFee,
  double? serviceFee,
  double? extraGuestCharge,
  double? securityDeposit,
  String? checkInTime,
  String? checkOutTime,
  int? minStay,
  int? maxStay,
}) {
  final errors = <String>[];
  if (!isShortStayType(propertyTypeKey)) {
    errors.add('Select a short-stay accommodation type');
    return errors;
  }
  if (maxGuests != null && maxGuests < 0) errors.add('Maximum guests must be a non-negative number');
  if (minGuests != null && minGuests < 0) errors.add('Minimum guests must be a non-negative number');
  if (maxChildren != null && maxChildren < 0) errors.add('Maximum children must be a non-negative number');
  if (minGuests != null && maxGuests != null && minGuests > maxGuests) {
    errors.add('Minimum guests cannot exceed maximum guests');
  }
  if (maxChildren != null && maxGuests != null && maxChildren > maxGuests) {
    errors.add('Maximum children cannot exceed maximum guests');
  }
  if (advertisedPrice != null) {
    if (advertisedPrice <= 0) errors.add('Advertised price must be a positive number');
    if (priceUnit == null || priceUnit.isEmpty) errors.add('Price unit is required when a price is set');
    if (priceFrequency == null || priceFrequency.isEmpty) errors.add('Price frequency is required when a price is set');
  }
  for (final fee in [cleaningFee, serviceFee, extraGuestCharge, securityDeposit]) {
    if (fee != null && fee < 0) errors.add('Fees and deposits must be non-negative');
  }
  final timeRe = RegExp(r'^([01]\d|2[0-3]):[0-5]\d$');
  if (checkInTime != null && checkInTime.isNotEmpty && !timeRe.hasMatch(checkInTime)) {
    errors.add('Check-in time must be in HH:MM (24-hour) format');
  }
  if (checkOutTime != null && checkOutTime.isNotEmpty && !timeRe.hasMatch(checkOutTime)) {
    errors.add('Check-out time must be in HH:MM (24-hour) format');
  }
  if (minStay != null && minStay < 1) errors.add('Minimum stay must be at least 1 night');
  if (maxStay != null && maxStay < 1) errors.add('Maximum stay must be at least 1 night');
  if (minStay != null && maxStay != null && minStay > maxStay) {
    errors.add('Minimum stay cannot exceed maximum stay');
  }
  return errors;
}