// Central residential listing attribute source (Task 15.2).
// Single source of truth for residential-specific taxonomy: property
// condition, construction status, availability, furnished status, amenities,
// size units, pricing frequencies, utility arrangements and property rules.
// Also defines per-property-type room-field applicability and validation so
// irrelevant fields are never forced (e.g. a bedsitter needs no bedroom count,
// a single room needs no living-room count, land needs no rooms at all).
//
// Adding a new amenity or rule requires only an entry here — no schema or
// architecture change. The structured detail is persisted as JSONB on the
// property (residential_details) and validated server-side regardless of any
// client-side (Flutter) validation.

import { getPropertyType } from './classification.js';

export type PropertyCondition = 'new' | 'excellent' | 'good' | 'fair' | 'poor' | 'under_renovation';
export type ConstructionStatus = 'completed' | 'under_construction' | 'renovation' | 'planned';
export type AvailabilityStatus = 'available' | 'occupied' | 'reserved' | 'under_maintenance' | 'unavailable';
export type FurnishedStatus = 'unfurnished' | 'semi_furnished' | 'furnished';
export type SizeUnit = 'sqm' | 'sqft' | 'acres' | 'hectares';
export type PriceFrequency = 'monthly' | 'weekly' | 'daily' | 'annual' | 'sale' | 'one_time';
export type KitchenType = 'separate' | 'open_plan' | 'none';

export interface Option<K extends string = string> {
  key: K;
  label: string;
}

export const PROPERTY_CONDITIONS: Option<PropertyCondition>[] = [
  { key: 'new', label: 'New' },
  { key: 'excellent', label: 'Excellent' },
  { key: 'good', label: 'Good' },
  { key: 'fair', label: 'Fair' },
  { key: 'poor', label: 'Poor' },
  { key: 'under_renovation', label: 'Under renovation' },
];

export const CONSTRUCTION_STATUSES: Option<ConstructionStatus>[] = [
  { key: 'completed', label: 'Completed' },
  { key: 'under_construction', label: 'Under construction' },
  { key: 'renovation', label: 'Under renovation' },
  { key: 'planned', label: 'Planned' },
];

export const AVAILABILITY_STATUSES: Option<AvailabilityStatus>[] = [
  { key: 'available', label: 'Available' },
  { key: 'occupied', label: 'Occupied' },
  { key: 'reserved', label: 'Reserved' },
  { key: 'under_maintenance', label: 'Under maintenance' },
  { key: 'unavailable', label: 'Unavailable' },
];

export const FURNISHED_STATUSES: Option<FurnishedStatus>[] = [
  { key: 'unfurnished', label: 'Unfurnished' },
  { key: 'semi_furnished', label: 'Semi-furnished' },
  { key: 'furnished', label: 'Furnished' },
];

export const SIZE_UNITS: Option<SizeUnit>[] = [
  { key: 'sqm', label: 'Square metres (m²)' },
  { key: 'sqft', label: 'Square feet (ft²)' },
  { key: 'acres', label: 'Acres' },
  { key: 'hectares', label: 'Hectares' },
];

export const PRICE_FREQUENCIES: Option<PriceFrequency>[] = [
  { key: 'monthly', label: 'Per month' },
  { key: 'weekly', label: 'Per week' },
  { key: 'daily', label: 'Per day' },
  { key: 'annual', label: 'Per year' },
  { key: 'sale', label: 'Sale price' },
  { key: 'one_time', label: 'One-time' },
];

export const KITCHEN_TYPES: Option<KitchenType>[] = [
  { key: 'separate', label: 'Separate kitchen' },
  { key: 'open_plan', label: 'Open-plan kitchen' },
  { key: 'none', label: 'No kitchen' },
];

export interface AmenityDefinition {
  key: string;
  label: string;
  group: 'utilities' | 'security' | 'safety' | 'recreation' | 'convenience' | 'accessibility';
}

// Structured amenity catalog. Stored as an array of keys in
// residential_details.amenities and mirrored into the property amenities JSONB
// object for consistent discovery filtering. Extend by adding an entry.
export const AMENITIES: AmenityDefinition[] = [
  { key: 'water', label: 'Water availability', group: 'utilities' },
  { key: 'electricity', label: 'Reliable electricity', group: 'utilities' },
  { key: 'backup_generator', label: 'Backup generator', group: 'utilities' },
  { key: 'solar_power', label: 'Solar power', group: 'utilities' },
  { key: 'borehole', label: 'Borehole', group: 'utilities' },
  { key: 'water_storage_tanks', label: 'Water storage tanks', group: 'utilities' },
  { key: 'backup_water_supply', label: 'Backup water supply', group: 'utilities' },
  { key: 'internet', label: 'Internet availability', group: 'utilities' },
  { key: 'wifi', label: 'Wi-Fi', group: 'utilities' },
  { key: 'security_guards', label: 'Security guards', group: 'security' },
  { key: 'cctv', label: 'CCTV', group: 'security' },
  { key: 'electric_fencing', label: 'Electric fencing', group: 'security' },
  { key: 'controlled_access', label: 'Controlled access', group: 'security' },
  { key: 'parking', label: 'Parking', group: 'convenience' },
  { key: 'swimming_pool', label: 'Swimming pool', group: 'recreation' },
  { key: 'gym', label: 'Gym', group: 'recreation' },
  { key: 'garden', label: 'Garden', group: 'recreation' },
  { key: 'playground', label: 'Playground', group: 'recreation' },
  { key: 'lift', label: 'Lift or elevator', group: 'convenience' },
  { key: 'laundry', label: 'Laundry facilities', group: 'convenience' },
  { key: 'waste_collection', label: 'Waste collection', group: 'convenience' },
  { key: 'fire_safety', label: 'Fire safety equipment', group: 'safety' },
  { key: 'accessibility', label: 'Accessibility features', group: 'accessibility' },
];

const AMENITY_KEYS = new Set(AMENITIES.map((a) => a.key));

export interface ResidentialDetails {
  condition?: PropertyCondition;
  constructionStatus?: ConstructionStatus;
  availabilityStatus?: AvailabilityStatus;
  furnishedStatus?: FurnishedStatus;
  bedrooms?: number;
  bathrooms?: number;
  toilets?: number;
  livingRooms?: number;
  kitchens?: number;
  kitchenType?: KitchenType;
  hasDiningArea?: boolean;
  hasBalcony?: boolean;
  hasStudy?: boolean;
  hasServantsQuarters?: boolean;
  hasStorage?: boolean;
  floorNumber?: number;
  totalFloors?: number;
  buildingName?: string;
  propertySize?: number;
  sizeUnit?: SizeUnit;
  plotSize?: number;
  amenities?: string[];
  utilities?: Record<string, unknown>;
  rules?: Record<string, unknown>;
  advertisedPrice?: number;
  priceFrequency?: PriceFrequency;
  currency?: string;
}

// Room/building fields that may apply, used to drive dynamic forms and to
// decide which fields a given property type should be asked for.
export type RoomFieldKey =
  | 'bedrooms'
  | 'bathrooms'
  | 'toilets'
  | 'livingRooms'
  | 'kitchens'
  | 'diningArea'
  | 'balcony'
  | 'study'
  | 'servantsQuarters'
  | 'storage'
  | 'floor'
  | 'plot';

const APARTMENT_LIKE = new Set([
  'studio_apartment',
  'one_bedroom_apartment',
  'two_bedroom_apartment',
  'three_bedroom_apartment',
  'four_plus_bedroom_apartment',
  'maisonette',
  'penthouse',
]);
const HOUSE_LIKE = new Set([
  'bungalow',
  'villa',
  'townhouse',
  'detached_house',
  'semi_detached_house',
  'shared_house',
]);
const ROOM_ONLY = new Set(['bedsitter', 'single_room', 'shared_room']);

// Returns the room/building fields that apply to a property type. Types that
// are not residential (or unknown) get an empty set so no room fields are
// forced on them.
export function applicableRoomFields(propertyTypeKey: string | null | undefined): RoomFieldKey[] {
  if (!propertyTypeKey) return [];
  const type = getPropertyType(propertyTypeKey);
  if (!type || type.category !== 'residential') return [];

  if (ROOM_ONLY.has(propertyTypeKey)) {
    // A bedsitter/single/shared room has a bathroom but no separate bedroom or
    // living room count.
    return ['bathrooms', 'toilets', 'kitchens', 'floor'];
  }
  if (APARTMENT_LIKE.has(propertyTypeKey)) {
    return [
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
    ];
  }
  if (HOUSE_LIKE.has(propertyTypeKey)) {
    return [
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
    ];
  }
  // other_residential and any future residential type: a general set.
  return ['bedrooms', 'bathrooms', 'toilets', 'livingRooms', 'kitchens', 'floor', 'plot'];
}

// Bedroom-bearing types must provide a bedroom count (>= 1). Room-only types
// must not be forced to provide one.
function requiresBedrooms(propertyTypeKey: string | null | undefined): boolean {
  if (!propertyTypeKey) return false;
  return APARTMENT_LIKE.has(propertyTypeKey) || HOUSE_LIKE.has(propertyTypeKey);
}

const COUNT_FIELDS = ['bedrooms', 'bathrooms', 'toilets', 'livingRooms', 'kitchens', 'floorNumber', 'totalFloors'] as const;

export interface ResidentialValidation {
  valid: boolean;
  errors: string[];
}

// Server-side validation of residential details. Enforced regardless of client
// validation. Only validates fields that are present; type-specific required
// fields are enforced via requiresBedrooms and applicableRoomFields.
export function validateResidentialDetails(
  details: ResidentialDetails,
  propertyTypeKey: string | null | undefined,
): ResidentialValidation {
  const errors: string[] = [];

  if (details.condition && !PROPERTY_CONDITIONS.some((c) => c.key === details.condition)) {
    errors.push(`Unknown property condition: ${details.condition}`);
  }
  if (details.constructionStatus && !CONSTRUCTION_STATUSES.some((c) => c.key === details.constructionStatus)) {
    errors.push(`Unknown construction status: ${details.constructionStatus}`);
  }
  if (details.availabilityStatus && !AVAILABILITY_STATUSES.some((a) => a.key === details.availabilityStatus)) {
    errors.push(`Unknown availability status: ${details.availabilityStatus}`);
  }
  if (details.furnishedStatus && !FURNISHED_STATUSES.some((f) => f.key === details.furnishedStatus)) {
    errors.push(`Unknown furnished status: ${details.furnishedStatus}`);
  }
  if (details.kitchenType && !KITCHEN_TYPES.some((k) => k.key === details.kitchenType)) {
    errors.push(`Unknown kitchen type: ${details.kitchenType}`);
  }
  if (details.sizeUnit && !SIZE_UNITS.some((u) => u.key === details.sizeUnit)) {
    errors.push(`Unknown size unit: ${details.sizeUnit}`);
  }
  if (details.priceFrequency && !PRICE_FREQUENCIES.some((p) => p.key === details.priceFrequency)) {
    errors.push(`Unknown price frequency: ${details.priceFrequency}`);
  }

  for (const field of COUNT_FIELDS) {
    const value = details[field];
    if (value !== undefined && value !== null) {
      if (!Number.isInteger(value) || value < 0) {
        errors.push(`${field} must be a non-negative integer`);
      }
    }
  }

  if (details.propertySize !== undefined && details.propertySize !== null) {
    if (typeof details.propertySize !== 'number' || details.propertySize <= 0) {
      errors.push('propertySize must be a positive number');
    }
  }
  if (details.plotSize !== undefined && details.plotSize !== null) {
    if (typeof details.plotSize !== 'number' || details.plotSize <= 0) {
      errors.push('plotSize must be a positive number');
    }
  }

  if (details.advertisedPrice !== undefined && details.advertisedPrice !== null) {
    if (typeof details.advertisedPrice !== 'number' || details.advertisedPrice <= 0) {
      errors.push('advertisedPrice must be a positive number');
    }
    if (!details.priceFrequency) {
      errors.push('priceFrequency is required when advertisedPrice is provided');
    }
    if (details.priceFrequency === 'sale' && (propertyTypeKey ? getPropertyType(propertyTypeKey)?.category === 'short_stay' : false)) {
      errors.push('Short-stay accommodation cannot be listed for sale');
    }
  }

  if (details.amenities) {
    if (!Array.isArray(details.amenities)) {
      errors.push('amenities must be an array of amenity keys');
    } else {
      for (const key of details.amenities) {
        if (!AMENITY_KEYS.has(key)) {
          errors.push(`Unknown amenity: ${key}`);
        }
      }
    }
  }

  // Type-specific required fields.
  if (requiresBedrooms(propertyTypeKey)) {
    const bedrooms = details.bedrooms;
    if (bedrooms === undefined || bedrooms === null || bedrooms < 1) {
      errors.push(`Property type "${propertyTypeKey}" requires at least one bedroom`);
    }
  }

  return { valid: errors.length === 0, errors };
}