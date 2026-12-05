// Central short-stay accommodation listing attribute source (Task 15.5).
// Single source of truth for short-stay taxonomy: furnished/condition/
// availability, guest suitability, kitchen types, accessibility, a structured
// amenity catalog, service-inclusion states, guest-rule policies, cancellation
// policies and pricing units/frequencies. Also defines validation for the
// structured short_stay_details JSONB and for short-stay availability ranges.
//
// Persisted as JSONB on the property (short_stay_details) and validated
// server-side regardless of client validation. Advertised availability is
// persisted in a dedicated short_stay_availability table that references the
// property; it is marketing availability only and never represents a confirmed
// booking. The existing units/tenancies/booking architecture is left untouched.
// Adding a facility, service or option requires only an entry here.
//
// Architectural note (Task 15.5): the existing `units` table carries tenancy
// meaning (rent, deposit, status, meter). A short-stay accommodation is a
// marketing listing over a physical property/unit, not a tenancy. To avoid
// compromising tenancy semantics or inventing fake reservations, short-stay
// details live in a JSONB column and advertised availability in a dedicated
// table that references property_id (and may later reference a unit_id for RMS
// linkage). No duplicate property/listing/tenant/tenancy/payment/booking system
// is introduced.

import { getPropertyType } from './classification.js';

export type FurnishedStatus = 'unfurnished' | 'semi_furnished' | 'furnished';
export type ShortStayCondition = 'new' | 'excellent' | 'good' | 'fair' | 'poor' | 'under_renovation';
// Advertised availability only — never a confirmed booking.
export type AvailabilityStatus =
  | 'available'
  | 'unavailable'
  | 'temporarily_unavailable'
  | 'under_maintenance';
export type GuestSuitability =
  | 'individuals'
  | 'couples'
  | 'families'
  | 'business_travellers'
  | 'groups'
  | 'students';
export type KitchenType = 'separate' | 'open_plan' | 'studioette' | 'none';
// The inventory level the advertised price applies to. A per-person rate must
// never be displayed as a per-property rate.
export type PriceUnit = 'per_property' | 'per_room' | 'per_person' | 'per_bed';
// The time basis for the advertised price.
export type PriceFrequency = 'nightly' | 'weekly' | 'monthly';
// Whether an included service/charge is bundled, optional (extra cost) or not
// offered. A facility existing does not imply the service is included.
export type ServiceInclusion = 'included' | 'optional' | 'unavailable';
export type CancellationPolicy = 'flexible' | 'moderate' | 'strict' | 'non_refundable' | 'custom';
export type DistanceUnit = 'km' | 'm' | 'miles';

export interface Option<K extends string = string> {
  key: K;
  label: string;
}

export const FURNISHED_STATUSES: Option<FurnishedStatus>[] = [
  { key: 'unfurnished', label: 'Unfurnished' },
  { key: 'semi_furnished', label: 'Semi-furnished' },
  { key: 'furnished', label: 'Furnished' },
];

export const SHORT_STAY_CONDITIONS: Option<ShortStayCondition>[] = [
  { key: 'new', label: 'New' },
  { key: 'excellent', label: 'Excellent' },
  { key: 'good', label: 'Good' },
  { key: 'fair', label: 'Fair' },
  { key: 'poor', label: 'Poor' },
  { key: 'under_renovation', label: 'Under renovation' },
];

export const AVAILABILITY_STATUSES: Option<AvailabilityStatus>[] = [
  { key: 'available', label: 'Available' },
  { key: 'unavailable', label: 'Unavailable' },
  { key: 'temporarily_unavailable', label: 'Temporarily unavailable' },
  { key: 'under_maintenance', label: 'Under maintenance' },
];

export const GUEST_SUITABILITY: Option<GuestSuitability>[] = [
  { key: 'individuals', label: 'Individuals' },
  { key: 'couples', label: 'Couples' },
  { key: 'families', label: 'Families' },
  { key: 'business_travellers', label: 'Business travellers' },
  { key: 'groups', label: 'Groups' },
  { key: 'students', label: 'Students' },
];

export const KITCHEN_TYPES: Option<KitchenType>[] = [
  { key: 'separate', label: 'Separate kitchen' },
  { key: 'open_plan', label: 'Open-plan kitchen' },
  { key: 'studioette', label: 'Studioette kitchenette' },
  { key: 'none', label: 'No kitchen' },
];

export const PRICE_UNITS: Option<PriceUnit>[] = [
  { key: 'per_property', label: 'Entire property / unit' },
  { key: 'per_room', label: 'Per room' },
  { key: 'per_person', label: 'Per person' },
  { key: 'per_bed', label: 'Per bed' },
];

export const PRICE_FREQUENCIES: Option<PriceFrequency>[] = [
  { key: 'nightly', label: 'Per night' },
  { key: 'weekly', label: 'Per week' },
  { key: 'monthly', label: 'Per month' },
];

export const SERVICE_INCLUSIONS: Option<ServiceInclusion>[] = [
  { key: 'included', label: 'Included' },
  { key: 'optional', label: 'Optional (extra cost)' },
  { key: 'unavailable', label: 'Not available' },
];

export const CANCELLATION_POLICIES: Option<CancellationPolicy>[] = [
  { key: 'flexible', label: 'Flexible' },
  { key: 'moderate', label: 'Moderate' },
  { key: 'strict', label: 'Strict' },
  { key: 'non_refundable', label: 'Non-refundable' },
  { key: 'custom', label: 'Custom (see description)' },
];

export const DISTANCE_UNITS: Option<DistanceUnit>[] = [
  { key: 'km', label: 'Kilometres (km)' },
  { key: 'm', label: 'Metres (m)' },
  { key: 'miles', label: 'Miles' },
];

// Service keys whose inclusion a provider declares (included/optional/unavailable).
export const SERVICE_KEYS = [
  'housekeeping',
  'laundry',
  'internet',
  'electricity',
  'water',
  'breakfast',
  'other_meals',
  'airport_transfers',
  'parking',
  'security',
  'linen_replacement',
  'guest_support',
] as const;
export type ServiceKey = (typeof SERVICE_KEYS)[number];

export interface ShortStayFacility {
  key: string;
  label: string;
  group: 'furniture' | 'appliances' | 'utilities' | 'safety' | 'security' | 'recreation' | 'convenience' | 'accessibility';
}

// Structured, extensible short-stay amenity catalog. Stored as a key array in
// short_stay_details.facilities and mirrored into the property amenities JSONB
// object for consistent discovery filtering.
export const SHORT_STAY_FACILITIES: ShortStayFacility[] = [
  { key: 'bed_mattress', label: 'Bed and mattress', group: 'furniture' },
  { key: 'wardrobe', label: 'Wardrobe and storage', group: 'furniture' },
  { key: 'sofa_seating', label: 'Sofa and seating', group: 'furniture' },
  { key: 'dining_furniture', label: 'Dining furniture', group: 'furniture' },
  { key: 'refrigerator', label: 'Refrigerator', group: 'appliances' },
  { key: 'cooker', label: 'Cooker and kitchen appliances', group: 'appliances' },
  { key: 'microwave', label: 'Microwave', group: 'appliances' },
  { key: 'washing_machine', label: 'Washing machine', group: 'appliances' },
  { key: 'television', label: 'Television', group: 'appliances' },
  { key: 'wifi', label: 'Wi-Fi', group: 'utilities' },
  { key: 'air_conditioning', label: 'Air conditioning', group: 'utilities' },
  { key: 'heating', label: 'Heating', group: 'utilities' },
  { key: 'hot_water', label: 'Hot water', group: 'utilities' },
  { key: 'water_supply', label: 'Water supply', group: 'utilities' },
  { key: 'electricity', label: 'Electricity', group: 'utilities' },
  { key: 'backup_power', label: 'Backup power', group: 'utilities' },
  { key: 'parking', label: 'Parking', group: 'convenience' },
  { key: 'security', label: 'Security', group: 'security' },
  { key: 'cctv', label: 'CCTV', group: 'security' },
  { key: 'swimming_pool', label: 'Swimming pool', group: 'recreation' },
  { key: 'gym', label: 'Gym', group: 'recreation' },
  { key: 'balcony', label: 'Balcony', group: 'recreation' },
  { key: 'garden', label: 'Garden', group: 'recreation' },
  { key: 'lift', label: 'Lift', group: 'convenience' },
  { key: 'cleaning_services', label: 'Cleaning services', group: 'convenience' },
  { key: 'linen_towels', label: 'Linen and towels', group: 'convenience' },
  { key: 'reception', label: 'Reception / guest support', group: 'convenience' },
  { key: 'step_free_access', label: 'Step-free access', group: 'accessibility' },
  { key: 'accessible_bathroom', label: 'Accessible bathroom', group: 'accessibility' },
  { key: 'accessible_parking', label: 'Accessible parking', group: 'accessibility' },
];

const FACILITY_KEYS = new Set(SHORT_STAY_FACILITIES.map((f) => f.key));
const SERVICE_KEY_SET = new Set<string>(SERVICE_KEYS);

export interface ShortStayDetails {
  // Accommodation information.
  name?: string;
  description?: string;
  furnishedStatus?: FurnishedStatus;
  condition?: ShortStayCondition;
  bedrooms?: number;
  bathrooms?: number;
  beds?: number;
  maxGuests?: number;
  minGuests?: number;
  maxChildren?: number;
  hasLivingRoom?: boolean;
  hasDiningArea?: boolean;
  kitchenType?: KitchenType;
  privateFacilities?: boolean;
  floorOrBuilding?: string;
  // Guest suitability.
  suitableFor?: GuestSuitability[];
  accessibilityFeatures?: string[];
  // Amenities and services.
  facilities?: string[];
  services?: Partial<Record<ServiceKey, ServiceInclusion>>;
  // Guest rules and policies.
  checkInTime?: string;
  checkOutTime?: string;
  earlyCheckIn?: boolean;
  lateCheckOut?: boolean;
  visitorPolicy?: string;
  smokingPolicy?: string;
  petsPolicy?: string;
  partyPolicy?: string;
  quietHours?: string;
  cancellationPolicy?: CancellationPolicy;
  minStay?: number;
  maxStay?: number;
  additionalGuestPolicy?: string;
  cleaningArrangements?: string;
  // Pricing (advertised; never a confirmed rate).
  advertisedPrice?: number;
  priceUnit?: PriceUnit;
  priceFrequency?: PriceFrequency;
  currency?: string;
  weekendRate?: number;
  seasonalRate?: number;
  cleaningFee?: number;
  serviceFee?: number;
  extraGuestCharge?: number;
  securityDeposit?: number;
  chargesIncluded?: boolean;
  // Advertised availability (marketing only).
  availabilityStatus?: AvailabilityStatus;
  availableFrom?: string;
}

export function isShortStayType(propertyTypeKey: string | null | undefined): boolean {
  if (!propertyTypeKey) return false;
  return getPropertyType(propertyTypeKey)?.category === 'short_stay';
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface ShortStayValidation {
  valid: boolean;
  errors: string[];
}

export function validateShortStayDetails(
  details: ShortStayDetails,
  propertyTypeKey: string | null | undefined,
): ShortStayValidation {
  const errors: string[] = [];

  if (details.furnishedStatus && !FURNISHED_STATUSES.some((f) => f.key === details.furnishedStatus)) {
    errors.push(`Unknown furnished status: ${details.furnishedStatus}`);
  }
  if (details.condition && !SHORT_STAY_CONDITIONS.some((c) => c.key === details.condition)) {
    errors.push(`Unknown condition: ${details.condition}`);
  }
  if (details.kitchenType && !KITCHEN_TYPES.some((k) => k.key === details.kitchenType)) {
    errors.push(`Unknown kitchen type: ${details.kitchenType}`);
  }
  if (details.priceUnit && !PRICE_UNITS.some((p) => p.key === details.priceUnit)) {
    errors.push(`Unknown price unit: ${details.priceUnit}`);
  }
  if (details.priceFrequency && !PRICE_FREQUENCIES.some((p) => p.key === details.priceFrequency)) {
    errors.push(`Unknown price frequency: ${details.priceFrequency}`);
  }
  if (details.cancellationPolicy && !CANCELLATION_POLICIES.some((c) => c.key === details.cancellationPolicy)) {
    errors.push(`Unknown cancellation policy: ${details.cancellationPolicy}`);
  }
  if (details.availabilityStatus && !AVAILABILITY_STATUSES.some((a) => a.key === details.availabilityStatus)) {
    errors.push(`Unknown availability status: ${details.availabilityStatus}`);
  }

  if (details.suitableFor) {
    if (!Array.isArray(details.suitableFor)) {
      errors.push('suitableFor must be an array of guest-suitability keys');
    } else {
      for (const key of details.suitableFor) {
        if (!GUEST_SUITABILITY.some((g) => g.key === key)) errors.push(`Unknown guest suitability: ${key}`);
      }
    }
  }

  // Non-negative integer capacity / count fields.
  const countFields = ['bedrooms', 'bathrooms', 'beds', 'maxGuests', 'minGuests', 'maxChildren'] as const;
  for (const field of countFields) {
    const value = details[field];
    if (value !== undefined && value !== null) {
      if (!Number.isInteger(value) || value < 0) {
        errors.push(`${field} must be a non-negative integer`);
      }
    }
  }
  if (
    details.minGuests !== undefined &&
    details.maxGuests !== undefined &&
    details.minGuests !== null &&
    details.maxGuests !== null &&
    details.minGuests > details.maxGuests
  ) {
    errors.push('minGuests cannot exceed maxGuests');
  }
  if (
    details.maxChildren !== undefined &&
    details.maxGuests !== undefined &&
    details.maxChildren !== null &&
    details.maxGuests !== null &&
    details.maxChildren > details.maxGuests
  ) {
    errors.push('maxChildren cannot exceed maxGuests');
  }

  // Stay length.
  for (const field of ['minStay', 'maxStay'] as const) {
    const value = details[field];
    if (value !== undefined && value !== null) {
      if (!Number.isInteger(value) || value < 1) {
        errors.push(`${field} must be a positive integer`);
      }
    }
  }
  if (
    details.minStay !== undefined &&
    details.maxStay !== undefined &&
    details.minStay !== null &&
    details.maxStay !== null &&
    details.minStay > details.maxStay
  ) {
    errors.push('minStay cannot exceed maxStay');
  }

  // Time fields.
  if (details.checkInTime && !TIME_RE.test(details.checkInTime)) {
    errors.push('checkInTime must be in HH:MM (24-hour) format');
  }
  if (details.checkOutTime && !TIME_RE.test(details.checkOutTime)) {
    errors.push('checkOutTime must be in HH:MM (24-hour) format');
  }
  if (details.availableFrom && !DATE_RE.test(details.availableFrom)) {
    errors.push('availableFrom must be an ISO date (YYYY-MM-DD)');
  }

  // Pricing.
  if (details.advertisedPrice !== undefined && details.advertisedPrice !== null) {
    if (typeof details.advertisedPrice !== 'number' || details.advertisedPrice <= 0) {
      errors.push('advertisedPrice must be a positive number');
    }
    if (!details.priceUnit) errors.push('priceUnit is required when advertisedPrice is provided');
    if (!details.priceFrequency) errors.push('priceFrequency is required when advertisedPrice is provided');
  }
  const nonNegativeMoney = ['weekendRate', 'seasonalRate', 'cleaningFee', 'serviceFee', 'extraGuestCharge', 'securityDeposit'] as const;
  for (const field of nonNegativeMoney) {
    const value = details[field];
    if (value !== undefined && value !== null) {
      if (typeof value !== 'number' || value < 0) {
        errors.push(`${field} must be a non-negative number`);
      }
    }
  }

  if (details.facilities) {
    if (!Array.isArray(details.facilities)) {
      errors.push('facilities must be an array of facility keys');
    } else {
      for (const key of details.facilities) {
        if (!FACILITY_KEYS.has(key)) errors.push(`Unknown facility: ${key}`);
      }
    }
  }

  if (details.services) {
    if (typeof details.services !== 'object' || Array.isArray(details.services)) {
      errors.push('services must be a map of service key to inclusion state');
    } else {
      for (const [key, value] of Object.entries(details.services)) {
        if (!SERVICE_KEY_SET.has(key)) errors.push(`Unknown service: ${key}`);
        if (!SERVICE_INCLUSIONS.some((s) => s.key === value)) {
          errors.push(`Invalid inclusion state for service ${key}: ${value}`);
        }
      }
    }
  }

  // A short-stay listing must be a short-stay-category type.
  const type = propertyTypeKey ? getPropertyType(propertyTypeKey) : undefined;
  if (propertyTypeKey && (!type || type.category !== 'short_stay')) {
    errors.push(`Property type "${propertyTypeKey}" is not a short-stay accommodation type`);
  }

  return { valid: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// Advertised availability range validation (persisted in
// short_stay_availability). Marketing availability only — never a booking.
// ---------------------------------------------------------------------------

export interface AvailabilityRangeInput {
  startDate: string;
  endDate: string;
  status: AvailabilityStatus;
}

export function validateAvailabilityRange(input: AvailabilityRangeInput): ShortStayValidation {
  const errors: string[] = [];
  if (!DATE_RE.test(input.startDate)) errors.push('startDate must be an ISO date (YYYY-MM-DD)');
  if (!DATE_RE.test(input.endDate)) errors.push('endDate must be an ISO date (YYYY-MM-DD)');
  if (!AVAILABILITY_STATUSES.some((a) => a.key === input.status)) {
    errors.push(`Unknown availability status: ${input.status}`);
  }
  // End date must be on or after the start date (reject inverted ranges).
  if (DATE_RE.test(input.startDate) && DATE_RE.test(input.endDate)) {
    const start = Date.parse(input.startDate);
    const end = Date.parse(input.endDate);
    if (Number.isFinite(start) && Number.isFinite(end) && end < start) {
      errors.push('endDate must be on or after startDate');
    }
  }
  return { valid: errors.length === 0, errors };
}