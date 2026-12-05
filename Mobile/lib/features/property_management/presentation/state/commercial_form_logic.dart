// Pure commercial form logic (Task 15.3). Mirrors the backend
// applicableSpaceFields rules so the Flutter form asks only for fields that
// apply to the selected commercial property type. Free of Flutter dependencies
// so it is unit-testable.

const Set<String> _officeLike = <String>{
  'office',
  'office_suite',
  'shared_office',
  'coworking_space',
};
const Set<String> _retailLike = <String>{'shop', 'retail_space', 'showroom'};
const Set<String> _industrialLike = <String>{
  'warehouse',
  'godown',
  'industrial_property',
  'workshop',
};

/// Space fields that apply to a commercial property type. Empty for
/// non-commercial or unknown types so no fields are forced.
Set<String> applicableSpaceFields(String? propertyTypeKey, String? marketCategory) {
  if (propertyTypeKey == null || marketCategory != 'commercial') return <String>{};
  const base = <String>{'floorArea', 'floors', 'toilets', 'layout'};
  if (_officeLike.contains(propertyTypeKey)) {
    return {
      ...base,
      'officeRooms',
      'privateOffices',
      'openPlan',
      'meetingRooms',
      'conferenceRooms',
      'reception',
      'boardroom',
      'kitchenette',
    };
  }
  if (_retailLike.contains(propertyTypeKey)) {
    return {...base, 'shopfront', 'displayArea', 'customerArea', 'storage', 'kitchenette'};
  }
  if (_industrialLike.contains(propertyTypeKey)) {
    return {...base, 'storage', 'loading', 'ceilingHeight'};
  }
  if (propertyTypeKey == 'hospitality_premises') {
    return {...base, 'kitchenette', 'customerArea', 'storage'};
  }
  return {...base, 'officeRooms', 'storage', 'loading'};
}

bool isCommercialType(String? propertyTypeKey) =>
    _officeLike.contains(propertyTypeKey) ||
    _retailLike.contains(propertyTypeKey) ||
    _industrialLike.contains(propertyTypeKey) ||
    propertyTypeKey == 'hospitality_premises' ||
    propertyTypeKey == 'commercial_building' ||
    propertyTypeKey == 'other_commercial';