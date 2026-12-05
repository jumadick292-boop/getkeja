import { areaInSqm, type LandAreaUnit } from "../property/land.js";

type SearchRecord = Record<string, unknown>;

function numberValue(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function includesIgnoreCase(value: unknown, search: string): boolean {
  return (
    typeof value === "string" &&
    value.toLowerCase().includes(search.toLowerCase())
  );
}

function matchesRange(
  value: number | null,
  minimum: unknown,
  maximum: unknown,
): boolean {
  if (value === null) return minimum === undefined && maximum === undefined;
  return (
    (minimum === undefined || value >= Number(minimum)) &&
    (maximum === undefined || value <= Number(maximum))
  );
}

function jsonbHasKey(value: unknown, key: string): boolean {
  if (Array.isArray(value)) return value.includes(key);
  return (
    typeof value === "object" && value !== null && Object.hasOwn(value, key)
  );
}

function details(value: unknown): SearchRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as SearchRecord)
    : {};
}

export function listingMatchesSavedSearchCriteria(
  listing: SearchRecord,
  criteria: SearchRecord,
): boolean {
  const q = typeof criteria.q === "string" ? criteria.q : "";
  if (
    q &&
    ![
      listing.title,
      listing.description,
      listing.address,
      listing.city,
      listing.county,
    ].some((value) => includesIgnoreCase(value, q))
  )
    return false;

  for (const field of ["city", "county", "neighbourhood"] as const) {
    const criterion = criteria[field];
    if (typeof criterion === "string" && criterion.length > 0) {
      const listingValue =
        field === "neighbourhood" ? listing.address : listing[field];
      if (!includesIgnoreCase(listingValue, criterion)) return false;
    }
  }

  const exactFields: Array<[string, string]> = [
    ["intent", "listingIntent"],
    ["marketCategory", "marketCategory"],
    ["intendedAudience", "intendedAudience"],
    ["propertyType", "propertyType"],
  ];
  for (const [criterionField, listingField] of exactFields) {
    if (
      criteria[criterionField] !== undefined &&
      listing[listingField] !== criteria[criterionField]
    )
      return false;
  }

  if (
    !matchesRange(
      numberValue(listing.rentAmount),
      criteria.rentMin,
      criteria.rentMax,
    )
  ) {
    return false;
  }
  if (
    criteria.bedrooms !== undefined &&
    numberValue(listing.bedrooms) !== Number(criteria.bedrooms)
  )
    return false;
  if (
    criteria.bathrooms !== undefined &&
    !matchesRange(numberValue(listing.bathrooms), criteria.bathrooms, undefined)
  )
    return false;
  if (
    criteria.furnished !== undefined &&
    listing.furnished !== (String(criteria.furnished) === "true")
  )
    return false;

  if (typeof criteria.amenities === "string" && criteria.amenities.length > 0) {
    const amenities = criteria.amenities
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    if (amenities.some((item) => !jsonbHasKey(listing.amenities, item)))
      return false;
  }

  const commercialDetails = details(listing.commercialDetails);
  const studentDetails = details(listing.studentDetails);
  const shortStayDetails = details(listing.shortStayDetails);
  const landDetails = details(listing.landDetails);

  if (
    !matchesRange(
      numberValue(commercialDetails.floorArea),
      criteria.floorAreaMin,
      criteria.floorAreaMax,
    )
  )
    return false;
  if (
    !matchesRange(
      numberValue(shortStayDetails.maxGuests),
      criteria.maxGuestsMin,
      criteria.maxGuestsMax,
    )
  )
    return false;
  if (
    criteria.minAvailableBeds !== undefined &&
    !matchesRange(
      numberValue(listing.availableBeds),
      criteria.minAvailableBeds,
      undefined,
    )
  ) {
    return false;
  }
  if (
    criteria.studentPriceBasis !== undefined &&
    studentDetails.priceUnit !== criteria.studentPriceBasis
  )
    return false;
  if (
    criteria.shortStayPriceBasis !== undefined &&
    shortStayDetails.priceUnit !== criteria.shortStayPriceBasis
  )
    return false;

  if (
    typeof criteria.facilities === "string" &&
    criteria.facilities.length > 0
  ) {
    const facilities = criteria.facilities
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    const listingFacilities = [
      commercialDetails.facilities,
      studentDetails.facilities,
      shortStayDetails.facilities,
    ];
    if (
      facilities.some(
        (facility) =>
          !listingFacilities.some((values) => jsonbHasKey(values, facility)),
      )
    )
      return false;
  }

  const landAreaMin = criteria.landAreaMin;
  const landAreaMax = criteria.landAreaMax;
  if (landAreaMin !== undefined || landAreaMax !== undefined) {
    const area = numberValue(landDetails.area);
    const storedUnit = landDetails.areaUnit;
    const requestedUnit = (criteria.landAreaUnit ?? "sqm") as LandAreaUnit;
    const supportedUnits: LandAreaUnit[] = ["acres", "hectares", "sqm", "sqft"];
    if (
      area === null ||
      typeof storedUnit !== "string" ||
      !supportedUnits.includes(storedUnit as LandAreaUnit)
    )
      return false;
    const areaInSquareMetres = areaInSqm(area, storedUnit as LandAreaUnit);
    const minimum =
      landAreaMin === undefined
        ? undefined
        : areaInSqm(Number(landAreaMin), requestedUnit);
    const maximum =
      landAreaMax === undefined
        ? undefined
        : areaInSqm(Number(landAreaMax), requestedUnit);
    if (!matchesRange(areaInSquareMetres, minimum, maximum)) return false;
  }

  return true;
}
