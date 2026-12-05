import { describe, expect, it } from "vitest";
import {
  createSavedSearchSchema,
  searchQuerySchema,
  updateSavedSearchSchema,
} from "./house-seeker.schema.js";
import { listingMatchesSavedSearchCriteria } from "./search-alert-matcher.js";

describe("saved-search criteria contract", () => {
  it("accepts and preserves supported generic and commercial criteria", () => {
    const criteria = {
      q: "westlands",
      city: "Nairobi",
      county: "Nairobi",
      neighbourhood: "Riverside",
      intent: "rent",
      marketCategory: "commercial",
      intendedAudience: "professionals",
      propertyType: "office",
      rentMin: 50000,
      rentMax: 250000,
      bedrooms: 2,
      bathrooms: 1,
      furnished: "false",
      amenities: "parking,security",
      floorAreaMin: 80,
      floorAreaMax: 400,
      facilities: "lift,backup_power",
      sort: "price_asc",
    };
    const result = createSavedSearchSchema.safeParse({
      name: "Workspaces",
      criteria,
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.criteria).toEqual(criteria);
  });

  it.each([
    ["student", { minAvailableBeds: 3, studentPriceBasis: "per_bed" }],
    [
      "short_stay",
      { maxGuestsMin: 2, maxGuestsMax: 8, shortStayPriceBasis: "per_person" },
    ],
    ["land", { landAreaMin: 1, landAreaMax: 4, landAreaUnit: "acres" }],
  ])("accepts category-specific criteria for %s", (marketCategory, facets) => {
    const result = createSavedSearchSchema.safeParse({
      name: "Category search",
      criteria: { marketCategory, ...facets },
    });
    expect(result.success).toBe(true);
  });

  it.each([
    { floorAreaMin: 20 },
    { marketCategory: "residential", floorAreaMin: 20 },
    { marketCategory: "student", maxGuestsMin: 2 },
    { marketCategory: "short_stay", minAvailableBeds: 2 },
    { marketCategory: "land", facilities: "road_access" },
    { marketCategory: "commercial", intendedAudience: "families" },
    { marketCategory: "commercial", rentMin: 100, rentMax: 50 },
    { marketCategory: "commercial", unsupportedFacet: true },
  ])("rejects invalid or unknown criteria: %o", (criteria) => {
    expect(
      createSavedSearchSchema.safeParse({
        name: "Invalid",
        criteria,
      }).success,
    ).toBe(false);
  });

  it("rejects null and empty-string numeric criteria instead of coercing to zero", () => {
    for (const value of [null, ""]) {
      expect(
        createSavedSearchSchema.safeParse({
          name: "Invalid numeric input",
          criteria: { rentMin: value },
        }).success,
      ).toBe(false);
    }
  });

  it("validates update criteria with the same strict contract", () => {
    expect(
      updateSavedSearchSchema.safeParse({
        criteria: {
          marketCategory: "short_stay",
          maxGuestsMin: 2,
          shortStayPriceBasis: "per_person",
        },
      }).success,
    ).toBe(true);
    expect(
      updateSavedSearchSchema.safeParse({
        criteria: {
          marketCategory: "short_stay",
          floorAreaMin: 20,
        },
      }).success,
    ).toBe(false);
  });

  it("applies the same category validation to live list search", () => {
    expect(
      searchQuerySchema.safeParse({
        marketCategory: "commercial",
        floorAreaMin: 20,
        limit: 20,
        offset: 0,
      }).success,
    ).toBe(true);
    expect(
      searchQuerySchema.safeParse({
        marketCategory: "student",
        floorAreaMin: 20,
        limit: 20,
        offset: 0,
      }).success,
    ).toBe(false);
  });
});

describe("saved-search alert matching", () => {
  const listing = {
    title: "Riverside workspace",
    description: "Serviced office",
    address: "Riverside Drive, Westlands",
    city: "Nairobi",
    county: "Nairobi County",
    listingIntent: "rent",
    marketCategory: "commercial",
    intendedAudience: "professionals",
    propertyType: "office",
    rentAmount: 100000,
    bedrooms: 2,
    bathrooms: 2,
    furnished: false,
    amenities: ["parking", "security"],
    commercialDetails: {
      floorArea: "120",
      facilities: ["lift", "backup_power"],
    },
    studentDetails: {},
    shortStayDetails: {},
    landDetails: null,
    availableBeds: 0,
  };

  it("matches live search substring and exact/range semantics at boundaries", () => {
    expect(
      listingMatchesSavedSearchCriteria(listing, {
        q: "RIVERSIDE",
        city: "air",
        county: "nairobi",
        neighbourhood: "drive",
        intent: "rent",
        marketCategory: "commercial",
        intendedAudience: "professionals",
        propertyType: "office",
        rentMin: 100000,
        rentMax: 100000,
        bedrooms: 2,
        bathrooms: 2,
        furnished: "false",
        amenities: "parking,security",
        floorAreaMin: 120,
        floorAreaMax: 120,
        facilities: "lift,backup_power",
      }),
    ).toBe(true);
  });

  it("requires exact bedrooms and audience matching", () => {
    expect(listingMatchesSavedSearchCriteria(listing, { bedrooms: 1 })).toBe(
      false,
    );
    expect(
      listingMatchesSavedSearchCriteria(listing, {
        intendedAudience: "families",
      }),
    ).toBe(false);
  });

  it("matches land bounds in the same normalized units as live search", () => {
    const landListing = {
      ...listing,
      marketCategory: "land",
      landDetails: { area: 2, areaUnit: "acres" },
    };
    expect(
      listingMatchesSavedSearchCriteria(landListing, {
        marketCategory: "land",
        landAreaMin: 2,
        landAreaMax: 2,
        landAreaUnit: "acres",
      }),
    ).toBe(true);
    expect(
      listingMatchesSavedSearchCriteria(landListing, {
        marketCategory: "land",
        landAreaMin: 3,
        landAreaUnit: "acres",
      }),
    ).toBe(false);
  });

  it("matches student and short-stay persisted category attributes", () => {
    const studentListing = {
      ...listing,
      marketCategory: "student",
      availableBeds: 6,
      studentDetails: { priceUnit: "per_bed", facilities: ["study_area"] },
    };
    expect(
      listingMatchesSavedSearchCriteria(studentListing, {
        marketCategory: "student",
        minAvailableBeds: 6,
        studentPriceBasis: "per_bed",
        facilities: "study_area",
      }),
    ).toBe(true);

    const shortStayListing = {
      ...listing,
      marketCategory: "short_stay",
      shortStayDetails: { maxGuests: "4", priceUnit: "per_person" },
    };
    expect(
      listingMatchesSavedSearchCriteria(shortStayListing, {
        marketCategory: "short_stay",
        maxGuestsMin: 2,
        maxGuestsMax: 4,
        shortStayPriceBasis: "per_person",
      }),
    ).toBe(true);
  });
});
