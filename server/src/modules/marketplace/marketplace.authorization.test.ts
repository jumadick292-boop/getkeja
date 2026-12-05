import { describe, expect, it } from "vitest";
import { isHouseSeekerPersonalRequest } from "./marketplace.authorization.js";

describe("house seeker marketplace request policy", () => {
  it.each([
    ["moving_household", "moving"],
    ["moving_apartment", "moving"],
    ["moving_local", "moving"],
    ["moving_long_distance", "moving"],
    ["moving_furniture", "moving"],
    ["moving_appliance", "moving"],
    ["moving_packing", "moving"],
    ["moving_loading", "moving"],
    ["clean_home", "cleaning"],
    ["clean_deep", "cleaning"],
    ["laundry_washing", "laundry"],
    ["laundry_drying", "laundry"],
    ["laundry_ironing", "laundry"],
    ["laundry_dry_cleaning", "laundry"],
    ["laundry_folding", "laundry"],
    ["laundry_bedding", "laundry"],
    ["laundry_household", "laundry"],
    ["laundry_pickup_delivery", "laundry"],
    ["laundry_wash_fold", "laundry"],
    ["laundry_dry_clean", "laundry"],
    ["laundry_iron_only", "laundry"],
    ["laundry_textile", "laundry"],
  ])("allows personal %s requests", (categoryId, domain) => {
    expect(isHouseSeekerPersonalRequest(categoryId, domain, {})).toBe(true);
  });

  it.each([
    ["moving_office", "moving"],
    ["moving_commercial", "moving"],
    ["clean_office", "cleaning"],
    ["laundry_commercial", "laundry"],
  ])("rejects commercial %s requests without an authorized business context", (categoryId, domain) => {
    expect(isHouseSeekerPersonalRequest(categoryId, domain, {})).toBe(false);
  });

  it.each(["wifi_installation", "internet_installation"])(
    "allows troubleshooting but not installation for %s",
    (categoryId) => {
      expect(
        isHouseSeekerPersonalRequest(categoryId, "networking", {
          jobType: "troubleshooting",
        }),
      ).toBe(true);
      expect(
        isHouseSeekerPersonalRequest(categoryId, "networking", {
          jobType: "new_installation",
        }),
      ).toBe(false);
    },
  );

  it("allows portable TV services but not fixed or CCTV installation", () => {
    expect(
      isHouseSeekerPersonalRequest(
        "tv_installation",
        "technical_installation",
        {
          installationType: "stand",
        },
      ),
    ).toBe(true);
    expect(
      isHouseSeekerPersonalRequest(
        "tv_installation",
        "technical_installation",
        {
          installationType: "wall_mount",
        },
      ),
    ).toBe(false);
    expect(
      isHouseSeekerPersonalRequest(
        "cctv_installation",
        "technical_installation",
        {},
      ),
    ).toBe(false);
  });

  it("does not allow property-dependent services without a verified context", () => {
    for (const [categoryId, domain] of [
      ["garbage_residential", "garbage"],
      ["solar_installation", "solar"],
      ["plumbing_general", "plumbing"],
      ["painting", "painting"],
      ["pest_control_general", "pest_control"],
      ["landscaping_general", "landscaping"],
    ] as const) {
      expect(isHouseSeekerPersonalRequest(categoryId, domain, {})).toBe(false);
    }
  });
});
