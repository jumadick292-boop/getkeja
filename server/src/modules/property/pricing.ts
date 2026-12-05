// Central advertised-pricing source (Task 15.7).
// Single source of truth for pricing bases, frequencies, category-aware rules,
// structured additional charges and utility arrangements, plus validation for
// the advertised `property_pricing` records.
//
// This module describes ADVERTISED pricing only. It never represents
// contractual rent (tenancies.rent_amount), invoices, deposits held, payments
// or accounting entries. A configured charge is not an invoice; an advertised
// deposit is not money held.

import type { MarketCategory, ListingIntent } from './classification.js';

export type PriceBasis =
  | 'per_property'
  | 'per_unit'
  | 'per_room'
  | 'per_bed'
  | 'per_person'
  | 'per_sqm'
  | 'per_acre'
  | 'per_hectare'
  | 'custom';

export type PriceFrequency =
  | 'daily'
  | 'nightly'
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'half_yearly'
  | 'annually'
  | 'semester'
  | 'academic_term'
  | 'one_time'
  | 'sale';

export type PricingSubjectType =
  | 'property'
  | 'inventory_unit'
  | 'student_room'
  | 'student_bed'
  | 'short_stay'
  | 'commercial_space'
  | 'land';

export type ChargeType =
  | 'security_deposit'
  | 'rent_deposit'
  | 'booking_deposit'
  | 'service_charge'
  | 'utility_charge'
  | 'cleaning_fee'
  | 'maintenance_contribution'
  | 'parking'
  | 'extra_guest_charge'
  | 'other';

export type UtilityKey =
  | 'electricity'
  | 'water'
  | 'internet'
  | 'gas'
  | 'waste'
  | 'security'
  | 'cleaning'
  | 'common_area_maintenance';

export type UtilityArrangement =
  | 'included'
  | 'billed_separately'
  | 'metered'
  | 'shared_allocation'
  | 'fixed_charge'
  | 'not_applicable'
  | 'provider_defined';

export interface Option<K extends string = string> {
  key: K;
  label: string;
}

export const PRICE_BASES: Option<PriceBasis>[] = [
  { key: 'per_property', label: 'Per property' },
  { key: 'per_unit', label: 'Per unit' },
  { key: 'per_room', label: 'Per room' },
  { key: 'per_bed', label: 'Per bed' },
  { key: 'per_person', label: 'Per person' },
  { key: 'per_sqm', label: 'Per square metre' },
  { key: 'per_acre', label: 'Per acre' },
  { key: 'per_hectare', label: 'Per hectare' },
  { key: 'custom', label: 'Custom basis' },
];

export const PRICE_FREQUENCIES: Option<PriceFrequency>[] = [
  { key: 'daily', label: 'Per day' },
  { key: 'nightly', label: 'Per night' },
  { key: 'weekly', label: 'Per week' },
  { key: 'monthly', label: 'Per month' },
  { key: 'quarterly', label: 'Per quarter' },
  { key: 'half_yearly', label: 'Per half-year' },
  { key: 'annually', label: 'Per year' },
  { key: 'semester', label: 'Per semester' },
  { key: 'academic_term', label: 'Per academic term' },
  { key: 'one_time', label: 'One-time' },
  { key: 'sale', label: 'Sale price' },
];

export const CHARGE_TYPES: Option<ChargeType>[] = [
  { key: 'security_deposit', label: 'Security deposit' },
  { key: 'rent_deposit', label: 'Rent deposit' },
  { key: 'booking_deposit', label: 'Booking deposit' },
  { key: 'service_charge', label: 'Service charge' },
  { key: 'utility_charge', label: 'Utility charge' },
  { key: 'cleaning_fee', label: 'Cleaning fee' },
  { key: 'maintenance_contribution', label: 'Maintenance contribution' },
  { key: 'parking', label: 'Parking' },
  { key: 'extra_guest_charge', label: 'Extra guest charge' },
  { key: 'other', label: 'Other charge' },
];

export const UTILITY_KEYS: Option<UtilityKey>[] = [
  { key: 'electricity', label: 'Electricity' },
  { key: 'water', label: 'Water' },
  { key: 'internet', label: 'Internet' },
  { key: 'gas', label: 'Gas' },
  { key: 'waste', label: 'Waste' },
  { key: 'security', label: 'Security' },
  { key: 'cleaning', label: 'Cleaning' },
  { key: 'common_area_maintenance', label: 'Common-area maintenance' },
];

export const UTILITY_ARRANGEMENTS: Option<UtilityArrangement>[] = [
  { key: 'included', label: 'Included in rent' },
  { key: 'billed_separately', label: 'Billed separately' },
  { key: 'metered', label: 'Metered' },
  { key: 'shared_allocation', label: 'Shared allocation' },
  { key: 'fixed_charge', label: 'Fixed charge' },
  { key: 'not_applicable', label: 'Not applicable' },
  { key: 'provider_defined', label: 'Provider-defined' },
];

export interface AdvertisedCharge {
  type: ChargeType;
  name?: string;
  amount: number;
  currency?: string;
  frequency?: PriceFrequency | 'one_time';
  mandatory: boolean;
  includedInPrice: boolean;
  description?: string;
}

export interface UtilityArrangementEntry {
  arrangement: UtilityArrangement;
  fixedCharge?: number;
  currency?: string;
  notes?: string;
}

export interface PropertyPricingInput {
  subjectType: PricingSubjectType;
  subjectId?: string | null;
  listingIntent: ListingIntent;
  amount: number;
  currency?: string;
  priceBasis: PriceBasis;
  priceFrequency: PriceFrequency;
  negotiable?: boolean;
  charges?: AdvertisedCharge[];
  utilities?: Partial<Record<UtilityKey, UtilityArrangementEntry>>;
  notes?: string | null;
}

const BASE_SET = new Set<string>(PRICE_BASES.map((b) => b.key));
const FREQ_SET = new Set<string>(PRICE_FREQUENCIES.map((f) => f.key));
const CHARGE_SET = new Set<string>(CHARGE_TYPES.map((c) => c.key));
const UTILITY_KEY_SET = new Set<string>(UTILITY_KEYS.map((u) => u.key));
const ARRANGEMENT_SET = new Set<string>(UTILITY_ARRANGEMENTS.map((a) => a.key));

// Category-aware allowed frequencies per listing intent. Only relevant
// frequencies are exposed for each category + intent.
const RENT_FREQUENCIES: Record<MarketCategory, PriceFrequency[]> = {
  residential: ['weekly', 'monthly', 'quarterly', 'half_yearly', 'annually', 'one_time'],
  commercial: ['monthly', 'quarterly', 'half_yearly', 'annually', 'one_time'],
  student: ['weekly', 'monthly', 'semester', 'academic_term', 'one_time'],
  short_stay: ['nightly', 'weekly', 'monthly', 'one_time'],
  land: ['one_time'],
};

const SALE_FREQUENCIES: PriceFrequency[] = ['sale', 'one_time'];

// Category-aware allowed bases per listing intent.
const RENT_BASES: Record<MarketCategory, PriceBasis[]> = {
  residential: ['per_property', 'per_unit', 'per_room'],
  commercial: ['per_property', 'per_unit', 'per_sqm'],
  student: ['per_property', 'per_room', 'per_bed', 'per_person'],
  short_stay: ['per_property', 'per_unit', 'per_room', 'per_person'],
  land: ['per_property', 'per_acre', 'per_hectare', 'per_sqm'],
};

const SALE_BASES: Record<MarketCategory, PriceBasis[]> = {
  residential: ['per_property', 'per_unit'],
  commercial: ['per_property', 'per_unit', 'per_sqm'],
  student: ['per_property'],
  short_stay: ['per_property', 'per_unit'],
  land: ['per_property', 'per_acre', 'per_hectare', 'per_sqm'],
};

export function allowedFrequenciesFor(
  category: MarketCategory,
  intent: ListingIntent,
): PriceFrequency[] {
  return intent === 'sale' ? SALE_FREQUENCIES : RENT_FREQUENCIES[category];
}

export function allowedBasesFor(
  category: MarketCategory,
  intent: ListingIntent,
): PriceBasis[] {
  return intent === 'sale' ? SALE_BASES[category] : RENT_BASES[category];
}

export interface PricingValidation {
  valid: boolean;
  errors: string[];
}

const CURRENCY_RE = /^[A-Z]{3}$/;

export function validatePropertyPricing(
  input: PropertyPricingInput,
  category: MarketCategory,
): PricingValidation {
  const errors: string[] = [];

  if (!Number.isFinite(input.amount) || input.amount < 0) {
    errors.push('Amount must be a non-negative number');
  }
  const currency = input.currency ?? 'KES';
  if (!CURRENCY_RE.test(currency)) {
    errors.push('Currency must be a 3-letter code');
  }
  if (!BASE_SET.has(input.priceBasis)) {
    errors.push(`Unknown price basis: ${input.priceBasis}`);
  }
  if (!FREQ_SET.has(input.priceFrequency)) {
    errors.push(`Unknown price frequency: ${input.priceFrequency}`);
  }

  // Sale intent must never use a rental frequency, and rent intent must never
  // use the sale frequency.
  if (input.listingIntent === 'sale' && input.priceFrequency !== 'sale' && input.priceFrequency !== 'one_time') {
    errors.push('Sale pricing must use the sale or one-time frequency');
  }
  if (input.listingIntent === 'rent' && input.priceFrequency === 'sale') {
    errors.push('Rental pricing must not use the sale frequency');
  }

  // Category-aware frequency + basis.
  const allowedFreq = allowedFrequenciesFor(category, input.listingIntent);
  if (!allowedFreq.includes(input.priceFrequency)) {
    errors.push(
      `Frequency ${input.priceFrequency} is not applicable to ${category} ${input.listingIntent}`,
    );
  }
  const allowedBasis = allowedBasesFor(category, input.listingIntent);
  if (!allowedBasis.includes(input.priceBasis)) {
    errors.push(
      `Basis ${input.priceBasis} is not applicable to ${category} ${input.listingIntent}`,
    );
  }

  // Charges.
  if (input.charges) {
    for (const [i, c] of input.charges.entries()) {
      if (!CHARGE_SET.has(c.type)) errors.push(`Charge ${i}: unknown type ${c.type}`);
      if (!Number.isFinite(c.amount) || c.amount < 0) {
        errors.push(`Charge ${i}: amount must be non-negative`);
      }
      if (c.currency && !CURRENCY_RE.test(c.currency)) {
        errors.push(`Charge ${i}: currency must be a 3-letter code`);
      }
    }
  }

  // Utilities.
  if (input.utilities) {
    for (const [key, entry] of Object.entries(input.utilities)) {
      if (!UTILITY_KEY_SET.has(key)) errors.push(`Unknown utility: ${key}`);
      if (!ARRANGEMENT_SET.has(entry.arrangement)) {
        errors.push(`Utility ${key}: unknown arrangement ${entry.arrangement}`);
      }
      if (entry.fixedCharge !== undefined && (!Number.isFinite(entry.fixedCharge) || entry.fixedCharge < 0)) {
        errors.push(`Utility ${key}: fixed charge must be non-negative`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}