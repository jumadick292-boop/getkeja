// Central commercial listing attribute source (Task 15.3).
// Single source of truth for commercial-specific taxonomy: permitted-use /
// business-activity categories, commercial facilities, and per-property-type
// space-field applicability + validation. Persisted as JSONB on the property
// (commercial_details) and validated server-side regardless of client
// validation. Adding a new facility or use requires only an entry here.
//
// Commercial attributes are kept entirely separate from residential_details;
// a commercial listing never receives residential room requirements and vice
// versa.

import { getPropertyType } from './classification.js';

export type CommercialCondition = 'new' | 'excellent' | 'good' | 'fair' | 'poor' | 'under_renovation';
export type FurnishedStatus = 'unfurnished' | 'semi_furnished' | 'furnished';
export type SizeUnit = 'sqm' | 'sqft';
export type PriceFrequency = 'monthly' | 'annual' | 'sale' | 'per_sqm' | 'per_sqft' | 'one_time';
export type LayoutType = 'open_plan' | 'partitioned' | 'mixed';

export interface Option<K extends string = string> {
  key: K;
  label: string;
}

export const COMMERCIAL_CONDITIONS: Option<CommercialCondition>[] = [
  { key: 'new', label: 'New' },
  { key: 'excellent', label: 'Excellent' },
  { key: 'good', label: 'Good' },
  { key: 'fair', label: 'Fair' },
  { key: 'poor', label: 'Poor' },
  { key: 'under_renovation', label: 'Under renovation' },
];

export const FURNISHED_STATUSES: Option<FurnishedStatus>[] = [
  { key: 'unfurnished', label: 'Unfurnished' },
  { key: 'semi_furnished', label: 'Semi-furnished' },
  { key: 'furnished', label: 'Furnished' },
];

export const SIZE_UNITS: Option<SizeUnit>[] = [
  { key: 'sqm', label: 'Square metres (m²)' },
  { key: 'sqft', label: 'Square feet (ft²)' },
];

export const PRICE_FREQUENCIES: Option<PriceFrequency>[] = [
  { key: 'monthly', label: 'Per month' },
  { key: 'annual', label: 'Per year' },
  { key: 'sale', label: 'Sale price' },
  { key: 'per_sqm', label: 'Per square metre' },
  { key: 'per_sqft', label: 'Per square foot' },
  { key: 'one_time', label: 'One-time' },
];

export const LAYOUT_TYPES: Option<LayoutType>[] = [
  { key: 'open_plan', label: 'Open-plan' },
  { key: 'partitioned', label: 'Partitioned' },
  { key: 'mixed', label: 'Mixed layout' },
];

// Permitted business / usage categories (informational owner declarations).
export const PERMITTED_USES: Option[] = [
  { key: 'office_use', label: 'Office use' },
  { key: 'retail', label: 'Retail' },
  { key: 'showroom', label: 'Showroom' },
  { key: 'warehouse_storage', label: 'Warehouse / storage' },
  { key: 'industrial', label: 'Industrial' },
  { key: 'workshop', label: 'Workshop' },
  { key: 'food_hospitality', label: 'Food & hospitality' },
  { key: 'mixed_use', label: 'Mixed use' },
  { key: 'other', label: 'Other' },
];

export interface CommercialFacility {
  key: string;
  label: string;
  group: 'utilities' | 'safety' | 'security' | 'access' | 'amenity';
}

// Structured, extensible commercial facility catalog. Stored as a key array in
// commercial_details.facilities and mirrored into the property amenities JSONB
// object for consistent discovery filtering.
export const COMMERCIAL_FACILITIES: CommercialFacility[] = [
  { key: 'electricity', label: 'Reliable electricity', group: 'utilities' },
  { key: 'three_phase_power', label: 'Three-phase power', group: 'utilities' },
  { key: 'backup_generator', label: 'Backup generator', group: 'utilities' },
  { key: 'solar_power', label: 'Solar power', group: 'utilities' },
  { key: 'water_supply', label: 'Water supply', group: 'utilities' },
  { key: 'borehole', label: 'Borehole', group: 'utilities' },
  { key: 'water_storage', label: 'Water storage', group: 'utilities' },
  { key: 'high_speed_internet', label: 'High-speed internet', group: 'utilities' },
  { key: 'fibre', label: 'Fibre connectivity', group: 'utilities' },
  { key: 'air_conditioning', label: 'Air conditioning', group: 'amenity' },
  { key: 'ventilation', label: 'Ventilation', group: 'amenity' },
  { key: 'fire_detection', label: 'Fire detection', group: 'safety' },
  { key: 'fire_suppression', label: 'Fire suppression equipment', group: 'safety' },
  { key: 'emergency_exits', label: 'Emergency exits', group: 'safety' },
  { key: 'cctv', label: 'CCTV', group: 'security' },
  { key: 'security_guards', label: 'Security guards', group: 'security' },
  { key: 'controlled_access', label: 'Controlled access', group: 'security' },
  { key: 'electric_fencing', label: 'Electric fencing', group: 'security' },
  { key: 'lift', label: 'Lift or elevator', group: 'access' },
  { key: 'loading_unloading', label: 'Loading and unloading facilities', group: 'access' },
  { key: 'goods_access', label: 'Goods access', group: 'access' },
  { key: 'parking', label: 'Parking', group: 'access' },
  { key: 'customer_parking', label: 'Customer parking', group: 'access' },
  { key: 'staff_parking', label: 'Staff parking', group: 'access' },
  { key: 'accessibility', label: 'Accessibility facilities', group: 'access' },
  { key: 'waste_management', label: 'Waste management', group: 'amenity' },
  { key: 'drainage', label: 'Drainage', group: 'amenity' },
  { key: 'signage', label: 'Signage permissions', group: 'amenity' },
  { key: 'outdoor_advertising', label: 'Outdoor advertising space', group: 'amenity' },
];

const FACILITY_KEYS = new Set(COMMERCIAL_FACILITIES.map((f) => f.key));
const PERMITTED_USE_KEYS = new Set(PERMITTED_USES.map((u) => u.key));

export interface CommercialDetails {
  condition?: CommercialCondition;
  constructionStatus?: string;
  furnishedStatus?: FurnishedStatus;
  availabilityStatus?: string;
  permittedUses?: string[];
  suitableActivities?: string[];
  businessRestrictions?: string;
  // Space characteristics.
  floorArea?: number;
  sizeUnit?: SizeUnit;
  numberOfFloors?: number;
  floorNumber?: number;
  officeRooms?: number;
  privateOffices?: number;
  openPlanSpace?: number;
  meetingRooms?: number;
  conferenceRooms?: number;
  receptionArea?: boolean;
  boardroom?: boolean;
  storageRooms?: number;
  loadingAreas?: number;
  loadingDocks?: number;
  shopfront?: boolean;
  displayArea?: number;
  customerServiceArea?: boolean;
  kitchenette?: boolean;
  toilets?: number;
  staffFacilities?: boolean;
  ceilingHeight?: number;
  layout?: LayoutType;
  internalLayout?: string;
  // Infrastructure.
  facilities?: string[];
  // Access / location.
  businessDistrict?: string;
  roadFrontage?: boolean;
  mainRoadAccess?: boolean;
  publicTransportAccess?: boolean;
  nearbyLandmarks?: string;
  // Compliance (informational; not a compliance guarantee).
  zoning?: string;
  fireSafetyInfo?: string;
  accessibilityInfo?: string;
  complianceNotes?: string;
  // Pricing.
  advertisedPrice?: number;
  priceFrequency?: PriceFrequency;
  currency?: string;
  serviceCharge?: number;
  negotiable?: boolean;
}

// Space fields that apply per commercial property type. Types not listed get a
// general set; unknown/non-commercial types get an empty set.
export type SpaceFieldKey =
  | 'floorArea'
  | 'floors'
  | 'officeRooms'
  | 'privateOffices'
  | 'openPlan'
  | 'meetingRooms'
  | 'conferenceRooms'
  | 'reception'
  | 'boardroom'
  | 'storage'
  | 'loading'
  | 'shopfront'
  | 'displayArea'
  | 'customerArea'
  | 'kitchenette'
  | 'toilets'
  | 'ceilingHeight'
  | 'layout';

const OFFICE_LIKE = new Set(['office', 'office_suite', 'shared_office', 'coworking_space']);
const RETAIL_LIKE = new Set(['shop', 'retail_space', 'showroom']);
const INDUSTRIAL_LIKE = new Set(['warehouse', 'godown', 'industrial_property', 'workshop']);

export function applicableSpaceFields(propertyTypeKey: string | null | undefined): SpaceFieldKey[] {
  if (!propertyTypeKey) return [];
  const type = getPropertyType(propertyTypeKey);
  if (!type || type.category !== 'commercial') return [];

  const base: SpaceFieldKey[] = ['floorArea', 'floors', 'toilets', 'layout'];
  if (OFFICE_LIKE.has(propertyTypeKey)) {
    return [...base, 'officeRooms', 'privateOffices', 'openPlan', 'meetingRooms', 'conferenceRooms', 'reception', 'boardroom', 'kitchenette'];
  }
  if (RETAIL_LIKE.has(propertyTypeKey)) {
    return [...base, 'shopfront', 'displayArea', 'customerArea', 'storage', 'kitchenette'];
  }
  if (INDUSTRIAL_LIKE.has(propertyTypeKey)) {
    return [...base, 'storage', 'loading', 'ceilingHeight'];
  }
  if (propertyTypeKey === 'hospitality_premises') {
    return [...base, 'kitchenette', 'customerArea', 'storage', 'toilets'];
  }
  // commercial_building, other_commercial and future types.
  return [...base, 'officeRooms', 'storage', 'loading', 'toilets'];
}

const COUNT_FIELDS = [
  'numberOfFloors',
  'floorNumber',
  'officeRooms',
  'privateOffices',
  'openPlanSpace',
  'meetingRooms',
  'conferenceRooms',
  'storageRooms',
  'loadingAreas',
  'loadingDocks',
  'toilets',
] as const;

export interface CommercialValidation {
  valid: boolean;
  errors: string[];
}

export function validateCommercialDetails(
  details: CommercialDetails,
  propertyTypeKey: string | null | undefined,
): CommercialValidation {
  const errors: string[] = [];

  if (details.condition && !COMMERCIAL_CONDITIONS.some((c) => c.key === details.condition)) {
    errors.push(`Unknown condition: ${details.condition}`);
  }
  if (details.furnishedStatus && !FURNISHED_STATUSES.some((f) => f.key === details.furnishedStatus)) {
    errors.push(`Unknown furnished status: ${details.furnishedStatus}`);
  }
  if (details.sizeUnit && !SIZE_UNITS.some((u) => u.key === details.sizeUnit)) {
    errors.push(`Unknown size unit: ${details.sizeUnit}`);
  }
  if (details.priceFrequency && !PRICE_FREQUENCIES.some((p) => p.key === details.priceFrequency)) {
    errors.push(`Unknown price frequency: ${details.priceFrequency}`);
  }
  if (details.layout && !LAYOUT_TYPES.some((l) => l.key === details.layout)) {
    errors.push(`Unknown layout: ${details.layout}`);
  }

  for (const field of COUNT_FIELDS) {
    const value = details[field];
    if (value !== undefined && value !== null) {
      if (!Number.isInteger(value) || value < 0) {
        errors.push(`${field} must be a non-negative integer`);
      }
    }
  }

  for (const [field, label] of [
    ['floorArea', 'floorArea'],
    ['displayArea', 'displayArea'],
    ['ceilingHeight', 'ceilingHeight'],
    ['serviceCharge', 'serviceCharge'],
  ] as const) {
    const value = details[field];
    if (value !== undefined && value !== null) {
      if (typeof value !== 'number' || value < 0) {
        errors.push(`${label} must be a non-negative number`);
      }
    }
  }

  if (details.advertisedPrice !== undefined && details.advertisedPrice !== null) {
    if (typeof details.advertisedPrice !== 'number' || details.advertisedPrice <= 0) {
      errors.push('advertisedPrice must be a positive number');
    }
    if (!details.priceFrequency) {
      errors.push('priceFrequency is required when advertisedPrice is provided');
    }
  }

  if (details.permittedUses) {
    if (!Array.isArray(details.permittedUses)) {
      errors.push('permittedUses must be an array of keys');
    } else {
      for (const key of details.permittedUses) {
        if (!PERMITTED_USE_KEYS.has(key)) errors.push(`Unknown permitted use: ${key}`);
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

  // A commercial property must be a commercial type.
  const type = propertyTypeKey ? getPropertyType(propertyTypeKey) : undefined;
  if (propertyTypeKey && (!type || type.category !== 'commercial')) {
    errors.push(`Property type "${propertyTypeKey}" is not a commercial type`);
  }

  return { valid: errors.length === 0, errors };
}