// Pure residential form logic (Task 15.2). Mirrors the backend
// applicableRoomFields rules so the Flutter form asks only for fields that
// apply to the selected property type. Kept free of Flutter dependencies so it
// is unit-testable.

const Set<String> _apartmentLike = <String>{
  'studio_apartment',
  'one_bedroom_apartment',
  'two_bedroom_apartment',
  'three_bedroom_apartment',
  'four_plus_bedroom_apartment',
  'maisonette',
};
const Set<String> _houseLike = <String>{
  'bungalow',
  'villa',
  'townhouse',
  'detached_house',
  'semi_detached_house',
  'shared_house',
};
const Set<String> _roomOnly = <String>{'bedsitter', 'single_room', 'shared_room'};

/// Room/building fields that apply to a residential property type. Returns an
/// empty set for non-residential or unknown types so no room fields are forced.
Set<String> applicableRoomFields(String? propertyTypeKey, String? marketCategory) {
  if (propertyTypeKey == null || marketCategory != 'residential') return <String>{};
  if (_roomOnly.contains(propertyTypeKey)) return {'bathrooms', 'toilets', 'kitchens', 'floor'};
  if (_apartmentLike.contains(propertyTypeKey)) {
    return {
      'bedrooms',
      'bathrooms',
      'toilets',
      'livingRooms',
      'kitchens',
      'diningArea',
      'balcony',
      'study',
      'servantsQuarters',
      'storage',
      'floor',
    };
  }
  if (_houseLike.contains(propertyTypeKey)) {
    return {
      'bedrooms',
      'bathrooms',
      'toilets',
      'livingRooms',
      'kitchens',
      'diningArea',
      'balcony',
      'study',
      'servantsQuarters',
      'storage',
      'plot',
    };
  }
  return {'bedrooms', 'bathrooms', 'toilets', 'livingRooms', 'kitchens', 'floor', 'plot'};
}

/// Bedroom-bearing types must provide a bedroom count.
bool requiresBedrooms(String? propertyTypeKey) =>
    _apartmentLike.contains(propertyTypeKey) || _houseLike.contains(propertyTypeKey);