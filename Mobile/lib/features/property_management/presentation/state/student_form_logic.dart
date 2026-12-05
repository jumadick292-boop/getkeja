// Pure student-accommodation form logic (Task 15.4). Mirrors the backend
// applicableRoomCharacteristics rules so the Flutter form asks only for room
// characteristics that apply to the selected student property type. Free of
// Flutter dependencies so it is unit-testable.

const Set<String> _multiRoomTypes = <String>{
  'student_hostel',
  'student_residence',
  'student_apartment',
  'student_apartment_building',
};

const Set<String> _singleRoomTypes = <String>{
  'single_student_room',
  'shared_student_room',
  'student_studio',
  'student_bedsitter',
  'student_bed_space',
};

const Set<String> _studentTypes = <String>{
  ..._multiRoomTypes,
  ..._singleRoomTypes,
};

bool isStudentType(String? propertyTypeKey) =>
    propertyTypeKey != null && _studentTypes.contains(propertyTypeKey);

bool isMultiRoomStudentType(String? propertyTypeKey) =>
    propertyTypeKey != null && _multiRoomTypes.contains(propertyTypeKey);

/// Room characteristics that apply to a student property type. Empty for
/// non-student or unknown types so no fields are forced.
Set<String> applicableRoomCharacteristics(String? propertyTypeKey) {
  if (!isStudentType(propertyTypeKey)) return <String>{};
  const base = <String>{
    'occupancyType',
    'maxOccupancy',
    'totalBeds',
    'size',
    'floorOrBlock',
  };
  if (propertyTypeKey != null && _singleRoomTypes.contains(propertyTypeKey)) {
    return {
      ...base,
      'ensuiteBathroom',
      'sharedBathroom',
      'studyDesk',
      'wardrobe',
      'storage',
      'window',
    };
  }
  return {
    ...base,
    'ensuiteBathroom',
    'sharedBathroom',
    'privateKitchen',
    'sharedKitchen',
    'studyDesk',
    'wardrobe',
    'storage',
    'window',
  };
}