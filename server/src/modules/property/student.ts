// Central student-accommodation listing attribute source (Task 15.4).
// Single source of truth for student-specific taxonomy: student facilities,
// gender accommodation policies, furnished/condition/availability, stay units,
// pricing units/frequencies, room occupancy types and bed statuses. Also defines
// per-property-type room-characteristic applicability and validation.
//
// Persisted as JSONB on the property (student_details) and validated
// server-side regardless of client validation. Room and bed-space inventory is
// persisted in dedicated tables (student_rooms, student_beds) that reference
// the property; the existing units/tenancies architecture is left untouched.
// Adding a facility or option requires only an entry here.
//
// Architectural note (Task 15.4): the existing `units` table carries tenancy
// meaning (rent, deposit, status, meter). A hostel room is finer-grained than a
// unit and an individual bed is finer still. To avoid compromising tenancy
// semantics, student inventory uses dedicated student_rooms/student_beds tables
// that reference property_id (and may later reference a unit_id for RMS linkage
// in Task 15.6). No duplicate property/listing/tenant/tenancy/payment system is
// introduced.

import { getPropertyType } from './classification.js';

export type GenderPolicy = 'any' | 'male' | 'female' | 'mixed';
export type FurnishedStatus = 'unfurnished' | 'semi_furnished' | 'furnished';
export type StudentCondition = 'new' | 'excellent' | 'good' | 'fair' | 'poor' | 'under_renovation';
export type AvailabilityStatus = 'available' | 'occupied' | 'reserved' | 'under_maintenance' | 'unavailable';
export type StayUnit = 'nightly' | 'weekly' | 'monthly' | 'semester' | 'academic_term';
export type PriceUnit = 'per_property' | 'per_room' | 'per_person' | 'per_bed';
export type PriceFrequency = 'monthly' | 'weekly' | 'semester' | 'academic_term' | 'one_time';
export type RoomOccupancyType = 'single' | 'shared';
export type BedStatus = 'available' | 'occupied' | 'reserved' | 'under_maintenance' | 'unavailable';

export interface Option<K extends string = string> {
  key: K;
  label: string;
}

export const GENDER_POLICIES: Option<GenderPolicy>[] = [
  { key: 'any', label: 'Open to all students' },
  { key: 'male', label: 'Male students' },
  { key: 'female', label: 'Female students' },
  { key: 'mixed', label: 'Mixed (separate wings/rooms)' },
];

export const FURNISHED_STATUSES: Option<FurnishedStatus>[] = [
  { key: 'unfurnished', label: 'Unfurnished' },
  { key: 'semi_furnished', label: 'Semi-furnished' },
  { key: 'furnished', label: 'Furnished' },
];

export const STUDENT_CONDITIONS: Option<StudentCondition>[] = [
  { key: 'new', label: 'New' },
  { key: 'excellent', label: 'Excellent' },
  { key: 'good', label: 'Good' },
  { key: 'fair', label: 'Fair' },
  { key: 'poor', label: 'Poor' },
  { key: 'under_renovation', label: 'Under renovation' },
];

export const AVAILABILITY_STATUSES: Option<AvailabilityStatus>[] = [
  { key: 'available', label: 'Available' },
  { key: 'occupied', label: 'Occupied' },
  { key: 'reserved', label: 'Reserved' },
  { key: 'under_maintenance', label: 'Under maintenance' },
  { key: 'unavailable', label: 'Unavailable' },
];

export const STAY_UNITS: Option<StayUnit>[] = [
  { key: 'nightly', label: 'Per night' },
  { key: 'weekly', label: 'Per week' },
  { key: 'monthly', label: 'Per month' },
  { key: 'semester', label: 'Per semester' },
  { key: 'academic_term', label: 'Per academic term' },
];

// Pricing unit: the inventory level the advertised price applies to. A room
// priced per month must not be shown as a per-bed price when four students
// share it.
export const PRICE_UNITS: Option<PriceUnit>[] = [
  { key: 'per_property', label: 'Entire property' },
  { key: 'per_room', label: 'Per room' },
  { key: 'per_person', label: 'Per person' },
  { key: 'per_bed', label: 'Per bed space' },
];

export const PRICE_FREQUENCIES: Option<PriceFrequency>[] = [
  { key: 'monthly', label: 'Per month' },
  { key: 'weekly', label: 'Per week' },
  { key: 'semester', label: 'Per semester' },
  { key: 'academic_term', label: 'Per academic term' },
  { key: 'one_time', label: 'One-time' },
];

export const ROOM_OCCUPANCY_TYPES: Option<RoomOccupancyType>[] = [
  { key: 'single', label: 'Single occupancy' },
  { key: 'shared', label: 'Shared occupancy' },
];

export const BED_STATUSES: Option<BedStatus>[] = [
  { key: 'available', label: 'Available' },
  { key: 'occupied', label: 'Occupied' },
  { key: 'reserved', label: 'Reserved' },
  { key: 'under_maintenance', label: 'Under maintenance' },
  { key: 'unavailable', label: 'Unavailable' },
];

export interface StudentFacility {
  key: string;
  label: string;
  group: 'study' | 'utilities' | 'safety' | 'security' | 'convenience' | 'recreation' | 'accessibility';
}

// Structured, extensible student facility catalog. Stored as a key array in
// student_details.facilities and mirrored into the property amenities JSONB
// object for consistent discovery filtering.
export const STUDENT_FACILITIES: StudentFacility[] = [
  { key: 'study_room', label: 'Study room', group: 'study' },
  { key: 'reading_room', label: 'Reading room', group: 'study' },
  { key: 'common_room', label: 'Common room', group: 'study' },
  { key: 'wifi', label: 'Wi-Fi', group: 'utilities' },
  { key: 'electricity', label: 'Reliable electricity', group: 'utilities' },
  { key: 'backup_power', label: 'Backup power', group: 'utilities' },
  { key: 'water_supply', label: 'Water supply', group: 'utilities' },
  { key: 'hot_showers', label: 'Hot showers', group: 'utilities' },
  { key: 'shared_kitchen', label: 'Shared kitchen', group: 'utilities' },
  { key: 'laundry', label: 'Laundry facilities', group: 'convenience' },
  { key: 'cleaning', label: 'Cleaning services', group: 'convenience' },
  { key: 'waste_collection', label: 'Waste collection', group: 'convenience' },
  { key: 'security_guards', label: 'Security guards', group: 'security' },
  { key: 'cctv', label: 'CCTV', group: 'security' },
  { key: 'controlled_access', label: 'Controlled access', group: 'security' },
  { key: 'fire_safety', label: 'Fire safety equipment', group: 'safety' },
  { key: 'emergency_exits', label: 'Emergency exits', group: 'safety' },
  { key: 'parking', label: 'Parking', group: 'convenience' },
  { key: 'bicycle_parking', label: 'Bicycle parking', group: 'convenience' },
  { key: 'recreation_area', label: 'Recreation area', group: 'recreation' },
  { key: 'dining_area', label: 'Dining area', group: 'convenience' },
  { key: 'meal_services', label: 'Meal services', group: 'convenience' },
  { key: 'accessibility', label: 'Accessible facilities', group: 'accessibility' },
];

const FACILITY_KEYS = new Set(STUDENT_FACILITIES.map((f) => f.key));

export interface StudentDetails {
  // Basic information.
  name?: string;
  description?: string;
  genderPolicy?: GenderPolicy;
  furnishedStatus?: FurnishedStatus;
  condition?: StudentCondition;
  availabilityStatus?: AvailabilityStatus;
  minStay?: number;
  maxStay?: number;
  stayUnit?: StayUnit;
  // Institution / location proximity (provider-declared; never invented).
  institutionName?: string;
  campusName?: string;
  distanceToCampus?: number;
  distanceUnit?: 'km' | 'm' | 'miles';
  nearbyTransport?: string;
  nearbyLandmarks?: string;
  // Facilities and rules.
  facilities?: string[];
  rules?: Record<string, unknown>;
  // Property-level advertised pricing (inventory-level pricing lives on rooms).
  advertisedPrice?: number;
  priceUnit?: PriceUnit;
  priceFrequency?: PriceFrequency;
  currency?: string;
}

// Room characteristics that apply per student property type. Student types are
// inventory-bearing: a hostel/residence/apartment has many rooms; a single
// student room / bed space is itself one rentable room. Returns the set of
// characteristic keys the form may ask for; empty for non-student types.
export type RoomCharacteristicKey =
  | 'occupancyType'
  | 'maxOccupancy'
  | 'totalBeds'
  | 'ensuiteBathroom'
  | 'sharedBathroom'
  | 'privateKitchen'
  | 'sharedKitchen'
  | 'studyDesk'
  | 'wardrobe'
  | 'storage'
  | 'window'
  | 'size'
  | 'floorOrBlock';

const MULTI_ROOM_TYPES = new Set([
  'student_hostel',
  'student_residence',
  'student_apartment',
  'student_apartment_building',
]);
const SINGLE_ROOM_TYPES = new Set([
  'single_student_room',
  'shared_student_room',
  'student_studio',
  'student_bedsitter',
  'student_bed_space',
]);

export function isStudentType(propertyTypeKey: string | null | undefined): boolean {
  if (!propertyTypeKey) return false;
  return getPropertyType(propertyTypeKey)?.category === 'student';
}

export function isMultiRoomStudentType(propertyTypeKey: string | null | undefined): boolean {
  return propertyTypeKey != null && MULTI_ROOM_TYPES.has(propertyTypeKey);
}

export function applicableRoomCharacteristics(propertyTypeKey: string | null | undefined): RoomCharacteristicKey[] {
  if (!isStudentType(propertyTypeKey)) return [];
  const base: RoomCharacteristicKey[] = ['occupancyType', 'maxOccupancy', 'totalBeds', 'size', 'floorOrBlock'];
  if (propertyTypeKey && SINGLE_ROOM_TYPES.has(propertyTypeKey)) {
    return [...base, 'ensuiteBathroom', 'sharedBathroom', 'studyDesk', 'wardrobe', 'storage', 'window'];
  }
  // Multi-room types (hostel/residence/apartment) and any future student type.
  return [
    ...base,
    'ensuiteBathroom',
    'sharedBathroom',
    'privateKitchen',
    'sharedKitchen',
    'studyDesk',
    'wardrobe',
    'storage',
    'window',
  ];
}

const COUNT_FIELDS = ['minStay', 'maxStay'] as const;

export interface StudentValidation {
  valid: boolean;
  errors: string[];
}

export function validateStudentDetails(
  details: StudentDetails,
  propertyTypeKey: string | null | undefined,
): StudentValidation {
  const errors: string[] = [];

  if (details.genderPolicy && !GENDER_POLICIES.some((g) => g.key === details.genderPolicy)) {
    errors.push(`Unknown gender policy: ${details.genderPolicy}`);
  }
  if (details.furnishedStatus && !FURNISHED_STATUSES.some((f) => f.key === details.furnishedStatus)) {
    errors.push(`Unknown furnished status: ${details.furnishedStatus}`);
  }
  if (details.condition && !STUDENT_CONDITIONS.some((c) => c.key === details.condition)) {
    errors.push(`Unknown condition: ${details.condition}`);
  }
  if (details.availabilityStatus && !AVAILABILITY_STATUSES.some((a) => a.key === details.availabilityStatus)) {
    errors.push(`Unknown availability status: ${details.availabilityStatus}`);
  }
  if (details.stayUnit && !STAY_UNITS.some((s) => s.key === details.stayUnit)) {
    errors.push(`Unknown stay unit: ${details.stayUnit}`);
  }
  if (details.priceUnit && !PRICE_UNITS.some((p) => p.key === details.priceUnit)) {
    errors.push(`Unknown price unit: ${details.priceUnit}`);
  }
  if (details.priceFrequency && !PRICE_FREQUENCIES.some((p) => p.key === details.priceFrequency)) {
    errors.push(`Unknown price frequency: ${details.priceFrequency}`);
  }
  if (details.distanceUnit && !['km', 'm', 'miles'].includes(details.distanceUnit)) {
    errors.push(`Unknown distance unit: ${details.distanceUnit}`);
  }

  for (const field of COUNT_FIELDS) {
    const value = details[field];
    if (value !== undefined && value !== null) {
      if (!Number.isInteger(value) || value < 0) {
        errors.push(`${field} must be a non-negative integer`);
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

  if (details.distanceToCampus !== undefined && details.distanceToCampus !== null) {
    if (typeof details.distanceToCampus !== 'number' || details.distanceToCampus < 0) {
      errors.push('distanceToCampus must be a non-negative number');
    }
    if (!details.distanceUnit) {
      errors.push('distanceUnit is required when distanceToCampus is provided');
    }
  }

  if (details.advertisedPrice !== undefined && details.advertisedPrice !== null) {
    if (typeof details.advertisedPrice !== 'number' || details.advertisedPrice <= 0) {
      errors.push('advertisedPrice must be a positive number');
    }
    if (!details.priceUnit) {
      errors.push('priceUnit is required when advertisedPrice is provided');
    }
    if (!details.priceFrequency) {
      errors.push('priceFrequency is required when advertisedPrice is provided');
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

  // A student listing must be a student-category type.
  const type = propertyTypeKey ? getPropertyType(propertyTypeKey) : undefined;
  if (propertyTypeKey && (!type || type.category !== 'student')) {
    errors.push(`Property type "${propertyTypeKey}" is not a student accommodation type`);
  }

  return { valid: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// Room + bed-space inventory validation (persisted in student_rooms/beds).
// ---------------------------------------------------------------------------

export interface RoomInventoryInput {
  occupancyType: RoomOccupancyType;
  maxOccupancy: number;
  totalBeds: number;
  availableBeds: number;
  occupiedBeds: number;
  reservedBeds: number;
  priceUnit: PriceUnit;
  priceFrequency: PriceFrequency;
  pricePerRoom?: number | null;
  pricePerBed?: number | null;
}

export interface InventoryValidation {
  valid: boolean;
  errors: string[];
}

export function validateRoomInventory(input: RoomInventoryInput): InventoryValidation {
  const errors: string[] = [];

  if (!ROOM_OCCUPANCY_TYPES.some((o) => o.key === input.occupancyType)) {
    errors.push(`Unknown occupancy type: ${input.occupancyType}`);
  }
  if (!PRICE_UNITS.some((p) => p.key === input.priceUnit)) {
    errors.push(`Unknown price unit: ${input.priceUnit}`);
  }
  if (!PRICE_FREQUENCIES.some((p) => p.key === input.priceFrequency)) {
    errors.push(`Unknown price frequency: ${input.priceFrequency}`);
  }

  const counts = [input.maxOccupancy, input.totalBeds, input.availableBeds, input.occupiedBeds, input.reservedBeds];
  if (counts.some((c) => !Number.isInteger(c) || c < 0)) {
    errors.push('Occupancy and bed counts must be non-negative integers');
    return { valid: false, errors };
  }

  if (input.totalBeds < 1) {
    errors.push('A room must have at least one bed');
  }
  if (input.maxOccupancy < 1) {
    errors.push('maxOccupancy must be at least 1');
  }
  if (input.maxOccupancy > input.totalBeds) {
    errors.push('maxOccupancy cannot exceed totalBeds');
  }
  // available + occupied + reserved must not exceed total beds.
  if (input.availableBeds + input.occupiedBeds + input.reservedBeds > input.totalBeds) {
    errors.push('availableBeds + occupiedBeds + reservedBeds cannot exceed totalBeds');
  }
  if (input.availableBeds > input.totalBeds) {
    errors.push('availableBeds cannot exceed totalBeds');
  }

  // Price must be provided at the level matching the price unit.
  if (input.priceUnit === 'per_room' || input.priceUnit === 'per_property') {
    if (input.pricePerRoom === undefined || input.pricePerRoom === null || input.pricePerRoom <= 0) {
      errors.push('pricePerRoom must be a positive number when price is per room/property');
    }
  }
  if (input.priceUnit === 'per_bed' || input.priceUnit === 'per_person') {
    if (input.pricePerBed === undefined || input.pricePerBed === null || input.pricePerBed <= 0) {
      errors.push('pricePerBed must be a positive number when price is per bed/person');
    }
  }

  return { valid: errors.length === 0, errors };
}

export interface BedInventoryInput {
  status: BedStatus;
  price?: number | null;
  priceUnit?: PriceUnit | null;
  occupantRef?: string | null;
}

export function validateBedInventory(input: BedInventoryInput): InventoryValidation {
  const errors: string[] = [];
  if (!BED_STATUSES.some((b) => b.key === input.status)) {
    errors.push(`Unknown bed status: ${input.status}`);
  }
  if (input.price !== undefined && input.price !== null) {
    if (typeof input.price !== 'number' || input.price < 0) {
      errors.push('price must be a non-negative number');
    }
  }
  if (input.priceUnit && !PRICE_UNITS.some((p) => p.key === input.priceUnit)) {
    errors.push(`Unknown price unit: ${input.priceUnit}`);
  }
  // An occupied bed must reference an occupant; a non-occupied bed must not.
  if (input.status === 'occupied' && (!input.occupantRef || input.occupantRef.trim() === '')) {
    errors.push('An occupied bed must reference an occupant');
  }
  if (input.status !== 'occupied' && input.occupantRef && input.occupantRef.trim() !== '') {
    errors.push('Only an occupied bed may reference an occupant');
  }
  return { valid: errors.length === 0, errors };
}