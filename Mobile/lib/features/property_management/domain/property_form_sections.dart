// Task 16.12 — typed property-form sections for publication remediation.
// Maps stable publication codes to the form section that owns the fix, and
// distinguishes property-level sections (edited on the property form) from
// listing-level sections (edited on the listing form).

enum PropertyFormSection {
  classification,
  location,
  land,
  residential,
  commercial,
  student,
  shortStay,
}

/// Property-form section for a publication code, or null when the fix belongs
/// to the listing form (pricing/inventory) or the code is unknown.
PropertyFormSection? propertySectionForCode(String code) {
  switch (code) {
    case 'CLASSIFICATION_INCOMPLETE':
    case 'CLASSIFICATION_INVALID':
      return PropertyFormSection.classification;
    case 'LOCATION_INCOMPLETE':
      return PropertyFormSection.location;
    case 'LAND_DETAILS_INCOMPLETE':
      return PropertyFormSection.land;
    default:
      return null;
  }
}

/// True when the code is remediated on the listing form (not the property form).
bool isListingFormSection(String code) =>
    code == 'PRICE_MISSING' || code == 'INVENTORY_UNAVAILABLE';

/// Parse a section name from a route query parameter.
PropertyFormSection? propertySectionFromName(String? name) {
  if (name == null) return null;
  for (final s in PropertyFormSection.values) {
    if (s.name == name) return s;
  }
  return null;
}

/// Whether a section applies to a property of the given market category.
/// Classification and location always apply; category-specific sections only
/// apply to their matching category.
bool isPropertySectionApplicable(PropertyFormSection section, String? category) {
  switch (section) {
    case PropertyFormSection.classification:
    case PropertyFormSection.location:
      return true;
    case PropertyFormSection.land:
      return category == 'land';
    case PropertyFormSection.residential:
      return category == 'residential';
    case PropertyFormSection.commercial:
      return category == 'commercial';
    case PropertyFormSection.student:
      return category == 'student';
    case PropertyFormSection.shortStay:
      return category == 'short_stay';
  }
}