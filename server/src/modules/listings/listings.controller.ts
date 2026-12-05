import type { NextFunction, Request, Response } from "express";
import * as repository from "./listings.repository.js";

export async function directions(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await repository.calculateRoute(req.body);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function nearby(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await repository.findNearbyListings(req.query as never);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

// ---- Property classification metadata (Task 15.1) ----
// Returns the authoritative classification taxonomy for clients (Flutter).
// Read-only; does not expose or modify any listing data.
export async function classification(_req: Request, res: Response) {
  const { MARKET_CATEGORIES, LISTING_INTENTS, PROPERTY_TYPES, AUDIENCES } = await import(
    '../property/classification.js'
  );
  const {
    AMENITIES,
    PROPERTY_CONDITIONS,
    CONSTRUCTION_STATUSES,
    AVAILABILITY_STATUSES,
    FURNISHED_STATUSES,
    SIZE_UNITS,
    PRICE_FREQUENCIES,
    KITCHEN_TYPES,
  } = await import('../property/residential.js');
  const {
    COMMERCIAL_FACILITIES,
    COMMERCIAL_CONDITIONS,
    PERMITTED_USES,
    SIZE_UNITS: COMMERCIAL_SIZE_UNITS,
    PRICE_FREQUENCIES: COMMERCIAL_PRICE_FREQUENCIES,
    LAYOUT_TYPES,
  } = await import('../property/commercial.js');
  const {
    STUDENT_FACILITIES,
    GENDER_POLICIES,
    FURNISHED_STATUSES: STUDENT_FURNISHED_STATUSES,
    STUDENT_CONDITIONS,
    AVAILABILITY_STATUSES: STUDENT_AVAILABILITY_STATUSES,
    STAY_UNITS,
    PRICE_UNITS,
    PRICE_FREQUENCIES: STUDENT_PRICE_FREQUENCIES,
    ROOM_OCCUPANCY_TYPES,
    BED_STATUSES,
    applicableRoomCharacteristics,
  } = await import('../property/student.js');
  const {
    SHORT_STAY_FACILITIES,
    FURNISHED_STATUSES: SHORT_STAY_FURNISHED_STATUSES,
    SHORT_STAY_CONDITIONS,
    AVAILABILITY_STATUSES: SHORT_STAY_AVAILABILITY_STATUSES,
    GUEST_SUITABILITY,
    KITCHEN_TYPES: SHORT_STAY_KITCHEN_TYPES,
    PRICE_UNITS: SHORT_STAY_PRICE_UNITS,
    PRICE_FREQUENCIES: SHORT_STAY_PRICE_FREQUENCIES,
    SERVICE_INCLUSIONS,
    SERVICE_KEYS,
    CANCELLATION_POLICIES,
  } = await import('../property/shortStay.js');
  res.json({
    listingIntents: LISTING_INTENTS,
    marketCategories: MARKET_CATEGORIES,
    propertyTypes: PROPERTY_TYPES,
    audiences: AUDIENCES,
    residential: {
      amenities: AMENITIES,
      conditions: PROPERTY_CONDITIONS,
      constructionStatuses: CONSTRUCTION_STATUSES,
      availabilityStatuses: AVAILABILITY_STATUSES,
      furnishedStatuses: FURNISHED_STATUSES,
      sizeUnits: SIZE_UNITS,
      priceFrequencies: PRICE_FREQUENCIES,
      kitchenTypes: KITCHEN_TYPES,
    },
    commercial: {
      facilities: COMMERCIAL_FACILITIES,
      conditions: COMMERCIAL_CONDITIONS,
      permittedUses: PERMITTED_USES,
      sizeUnits: COMMERCIAL_SIZE_UNITS,
      priceFrequencies: COMMERCIAL_PRICE_FREQUENCIES,
      layouts: LAYOUT_TYPES,
      availabilityStatuses: AVAILABILITY_STATUSES,
      furnishedStatuses: FURNISHED_STATUSES,
    },
    student: {
      facilities: STUDENT_FACILITIES,
      genderPolicies: GENDER_POLICIES,
      furnishedStatuses: STUDENT_FURNISHED_STATUSES,
      conditions: STUDENT_CONDITIONS,
      availabilityStatuses: STUDENT_AVAILABILITY_STATUSES,
      stayUnits: STAY_UNITS,
      priceUnits: PRICE_UNITS,
      priceFrequencies: STUDENT_PRICE_FREQUENCIES,
      roomOccupancyTypes: ROOM_OCCUPANCY_TYPES,
      bedStatuses: BED_STATUSES,
      roomCharacteristics: {
        student_hostel: applicableRoomCharacteristics('student_hostel'),
        student_residence: applicableRoomCharacteristics('student_residence'),
        student_apartment: applicableRoomCharacteristics('student_apartment'),
        single_student_room: applicableRoomCharacteristics('single_student_room'),
        shared_student_room: applicableRoomCharacteristics('shared_student_room'),
        student_studio: applicableRoomCharacteristics('student_studio'),
        student_bedsitter: applicableRoomCharacteristics('student_bedsitter'),
        student_bed_space: applicableRoomCharacteristics('student_bed_space'),
      },
    },
    shortStay: {
      facilities: SHORT_STAY_FACILITIES,
      furnishedStatuses: SHORT_STAY_FURNISHED_STATUSES,
      conditions: SHORT_STAY_CONDITIONS,
      availabilityStatuses: SHORT_STAY_AVAILABILITY_STATUSES,
      guestSuitability: GUEST_SUITABILITY,
      kitchenTypes: SHORT_STAY_KITCHEN_TYPES,
      priceUnits: SHORT_STAY_PRICE_UNITS,
      priceFrequencies: SHORT_STAY_PRICE_FREQUENCIES,
      serviceInclusions: SERVICE_INCLUSIONS,
      serviceKeys: SERVICE_KEYS,
      cancellationPolicies: CANCELLATION_POLICIES,
    },
  });
}
