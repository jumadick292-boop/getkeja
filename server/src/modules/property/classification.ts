// Central property classification source (Task 15.1).
// Single source of truth for market categories, property types per category,
// listing intents and intended audiences. Used by validation, the API and
// tests. Adding a new property type requires only an entry here — no schema
// or architecture change.

export type ListingIntent = 'rent' | 'sale' | 'short_stay';
export type MarketCategory = 'residential' | 'commercial' | 'student' | 'short_stay' | 'land';
export type PropertyAudience = 'general' | 'students' | 'professionals' | 'families' | 'tourists';

export interface PropertyTypeDefinition {
  key: string;
  label: string;
  category: MarketCategory;
}

export interface MarketCategoryDefinition {
  key: MarketCategory;
  label: string;
  description: string;
}

export const LISTING_INTENTS: { key: ListingIntent; label: string }[] = [
  { key: 'rent', label: 'Rent' },
  { key: 'sale', label: 'Sale' },
  { key: 'short_stay', label: 'Short stay' },
];

export const MARKET_CATEGORIES: MarketCategoryDefinition[] = [
  { key: 'residential', label: 'Residential', description: 'Homes, apartments and shared residential property.' },
  { key: 'commercial', label: 'Commercial', description: 'Offices, shops, warehouses and business premises.' },
  { key: 'student', label: 'Student accommodation', description: 'Hostels, student rooms and bed spaces.' },
  { key: 'short_stay', label: 'Short-stay accommodation', description: 'Furnished and serviced stays for short periods.' },
  { key: 'land', label: 'Land and development', description: 'Plots and development land.' },
];

export const PROPERTY_TYPES: PropertyTypeDefinition[] = [
  // Residential
  { key: 'bedsitter', label: 'Bedsitter', category: 'residential' },
  { key: 'studio_apartment', label: 'Studio apartment', category: 'residential' },
  { key: 'single_room', label: 'Single room', category: 'residential' },
  { key: 'shared_room', label: 'Shared room', category: 'residential' },
  { key: 'one_bedroom_apartment', label: 'One-bedroom apartment', category: 'residential' },
  { key: 'two_bedroom_apartment', label: 'Two-bedroom apartment', category: 'residential' },
  { key: 'three_bedroom_apartment', label: 'Three-bedroom apartment', category: 'residential' },
  { key: 'four_plus_bedroom_apartment', label: 'Four-bedroom or larger apartment', category: 'residential' },
  { key: 'maisonette', label: 'Maisonette', category: 'residential' },
  { key: 'bungalow', label: 'Bungalow', category: 'residential' },
  { key: 'villa', label: 'Villa', category: 'residential' },
  { key: 'townhouse', label: 'Townhouse', category: 'residential' },
  { key: 'detached_house', label: 'Detached house', category: 'residential' },
  { key: 'semi_detached_house', label: 'Semi-detached house', category: 'residential' },
  { key: 'shared_house', label: 'Shared house', category: 'residential' },
  { key: 'other_residential', label: 'Other residential property', category: 'residential' },
  // Commercial
  { key: 'office', label: 'Office', category: 'commercial' },
  { key: 'office_suite', label: 'Office suite', category: 'commercial' },
  { key: 'shared_office', label: 'Shared office', category: 'commercial' },
  { key: 'coworking_space', label: 'Co-working space', category: 'commercial' },
  { key: 'shop', label: 'Shop', category: 'commercial' },
  { key: 'retail_space', label: 'Retail space', category: 'commercial' },
  { key: 'showroom', label: 'Showroom', category: 'commercial' },
  { key: 'warehouse', label: 'Warehouse', category: 'commercial' },
  { key: 'godown', label: 'Godown', category: 'commercial' },
  { key: 'industrial_property', label: 'Industrial property', category: 'commercial' },
  { key: 'workshop', label: 'Workshop', category: 'commercial' },
  { key: 'hospitality_premises', label: 'Restaurant or hospitality premises', category: 'commercial' },
  { key: 'commercial_building', label: 'Commercial building', category: 'commercial' },
  { key: 'other_commercial', label: 'Other commercial property', category: 'commercial' },
  // Student accommodation
  { key: 'student_hostel', label: 'Student hostel', category: 'student' },
  { key: 'student_residence', label: 'Student residence', category: 'student' },
  { key: 'single_student_room', label: 'Single-occupancy student room', category: 'student' },
  { key: 'shared_student_room', label: 'Shared student room', category: 'student' },
  { key: 'student_studio', label: 'Student studio', category: 'student' },
  { key: 'student_bedsitter', label: 'Student bedsitter', category: 'student' },
  { key: 'student_apartment', label: 'Student apartment', category: 'student' },
  { key: 'student_bed_space', label: 'Student bed space', category: 'student' },
  // Short-stay accommodation
  { key: 'furnished_apartment', label: 'Furnished apartment', category: 'short_stay' },
  { key: 'serviced_apartment', label: 'Serviced apartment', category: 'short_stay' },
  { key: 'holiday_home', label: 'Holiday home', category: 'short_stay' },
  { key: 'vacation_rental', label: 'Vacation rental', category: 'short_stay' },
  { key: 'guest_house', label: 'Guest house', category: 'short_stay' },
  { key: 'short_stay_room', label: 'Short-stay room', category: 'short_stay' },
  { key: 'private_guest_room', label: 'Private guest room', category: 'short_stay' },
  { key: 'furnished_studio', label: 'Furnished studio', category: 'short_stay' },
  { key: 'furnished_bedsitter', label: 'Furnished bedsitter', category: 'short_stay' },
  { key: 'cottage', label: 'Cottage', category: 'short_stay' },
  { key: 'short_stay_residence', label: 'Short-stay residence', category: 'short_stay' },
  { key: 'other_short_stay', label: 'Other short-stay accommodation', category: 'short_stay' },
  // Land and development
  { key: 'residential_plot', label: 'Residential plot', category: 'land' },
  { key: 'commercial_plot', label: 'Commercial plot', category: 'land' },
  { key: 'agricultural_land', label: 'Agricultural land', category: 'land' },
  { key: 'industrial_land', label: 'Industrial land', category: 'land' },
  { key: 'development_property', label: 'Development property', category: 'land' },
  { key: 'other_land', label: 'Other land', category: 'land' },
];

export const AUDIENCES: { key: PropertyAudience; label: string }[] = [
  { key: 'general', label: 'General' },
  { key: 'students', label: 'Students' },
  { key: 'professionals', label: 'Professionals' },
  { key: 'families', label: 'Families' },
  { key: 'tourists', label: 'Tourists' },
];

// Category → compatible intended audiences (Task 16.7). `general` is always
// compatible. Intent does not further restrict the audience, but the mapping is
// expressed per category so the provider UI and server agree on the same set.
const AUDIENCE_COMPATIBILITY: Record<MarketCategory, PropertyAudience[]> = {
  residential: ['general', 'students', 'professionals', 'families', 'tourists'],
  commercial: ['general', 'professionals'],
  student: ['general', 'students'],
  short_stay: ['general', 'professionals', 'families', 'tourists'],
  land: ['general'],
};

/// Audiences compatible with a market category (and intent, reserved for future
/// intent-specific rules). Returns the full audience list when the category is
/// unknown so legacy/unclassified properties are never over-restricted.
export function allowedAudiencesFor(
  category: MarketCategory | string | null | undefined,
  _intent?: ListingIntent | string | null,
): PropertyAudience[] {
  if (!category) return AUDIENCES.map((a) => a.key);
  const list = AUDIENCE_COMPATIBILITY[category as MarketCategory];
  return list ? [...list] : AUDIENCES.map((a) => a.key);
}

const TYPE_MAP = new Map(PROPERTY_TYPES.map((t) => [t.key, t]));

export function getPropertyType(key: string): PropertyTypeDefinition | undefined {
  return TYPE_MAP.get(key);
}

export function typesForCategory(category: MarketCategory): PropertyTypeDefinition[] {
  return PROPERTY_TYPES.filter((t) => t.category === category);
}

export interface ClassificationInput {
  listingIntent: ListingIntent;
  marketCategory: MarketCategory;
  propertyTypeKey: string;
  intendedAudience?: PropertyAudience;
}

export interface ClassificationValidation {
  valid: boolean;
  errors: string[];
}

// Server-side validation of classification combinations. Enforced regardless
// of any client-side (Flutter) validation.
export function validateClassification(input: ClassificationInput): ClassificationValidation {
  const errors: string[] = [];

  if (!LISTING_INTENTS.some((i) => i.key === input.listingIntent)) {
    errors.push(`Unknown listing intent: ${input.listingIntent}`);
  }
  if (!MARKET_CATEGORIES.some((c) => c.key === input.marketCategory)) {
    errors.push(`Unknown market category: ${input.marketCategory}`);
  }

  const type = getPropertyType(input.propertyTypeKey);
  if (!type) {
    errors.push(`Unknown property type: ${input.propertyTypeKey}`);
  } else if (type.category !== input.marketCategory) {
    errors.push(
      `Property type "${type.key}" belongs to category "${type.category}", not "${input.marketCategory}"`,
    );
  }

  // A sale listing must not be a short stay.
  if (input.listingIntent === 'sale' && input.marketCategory === 'short_stay') {
    errors.push('Short-stay accommodation cannot be listed for sale');
  }
  // Short-stay intent requires the short-stay category.
  if (input.listingIntent === 'short_stay' && input.marketCategory !== 'short_stay') {
    errors.push('Short-stay intent requires the short-stay market category');
  }

  if (input.intendedAudience && !AUDIENCES.some((a) => a.key === input.intendedAudience)) {
    errors.push(`Unknown intended audience: ${input.intendedAudience}`);
  } else if (input.intendedAudience) {
    // Category/intent compatibility (Task 16.7). Only enforced when the
    // category is known; legacy/unclassified properties stay editable.
    const allowed = allowedAudiencesFor(input.marketCategory, input.listingIntent);
    if (!allowed.includes(input.intendedAudience)) {
      errors.push(
        `Intended audience "${input.intendedAudience}" is not compatible with category "${input.marketCategory}"`,
      );
    }
  }

  return { valid: errors.length === 0, errors };
}

// Map a legacy property_type value to a market category + type key where
// possible. Returns null when the legacy value cannot be confidently mapped
// (the row stays legacy/unclassified and is reported for safe resolution).
//
// Task 15.9 safety: never infer facts the legacy record never contained.
// `apartment` does not imply a bedroom count and `land` does not imply a
// residential plot, so those map to the category only (propertyTypeKey null)
// until the provider supplies the specific type. Ambiguous values stay null.
export function mapLegacyPropertyType(
  legacy: string,
): { marketCategory: MarketCategory; propertyTypeKey: string | null } | null {
  switch (legacy) {
    case 'apartment':
      return { marketCategory: 'residential', propertyTypeKey: null };
    case 'house':
      return { marketCategory: 'residential', propertyTypeKey: null };
    case 'commercial':
      return { marketCategory: 'commercial', propertyTypeKey: null };
    case 'land':
      return { marketCategory: 'land', propertyTypeKey: null };
    case 'mixed_use':
      return null; // ambiguous — leave legacy/unclassified
    case 'hostel':
      return { marketCategory: 'student', propertyTypeKey: 'student_hostel' };
    default:
      return null;
  }
}