const PERSONAL_CATEGORIES_BY_DOMAIN: Record<string, ReadonlySet<string>> = {
  moving: new Set([
    "moving_household",
    "moving_apartment",
    "moving_local",
    "moving_long_distance",
    "moving_furniture",
    "moving_appliance",
    "moving_packing",
    "moving_loading",
  ]),
  cleaning: new Set(["clean_home", "clean_deep"]),
  laundry: new Set([
    "laundry_washing",
    "laundry_drying",
    "laundry_ironing",
    "laundry_dry_cleaning",
    "laundry_folding",
    "laundry_bedding",
    "laundry_household",
    "laundry_pickup_delivery",
    "laundry_wash_fold",
    "laundry_dry_clean",
    "laundry_iron_only",
    "laundry_textile",
  ]),
};

export function isHouseSeekerPersonalRequest(
  categoryId: string,
  domain: string,
  details: unknown,
): boolean {
  if (PERSONAL_CATEGORIES_BY_DOMAIN[domain]?.has(categoryId)) return true;

  const values =
    details !== null && typeof details === "object" && !Array.isArray(details)
      ? (details as Record<string, unknown>)
      : {};

  if (
    categoryId === "wifi_installation" ||
    categoryId === "internet_installation"
  ) {
    return values.jobType === "troubleshooting";
  }

  return (
    categoryId === "tv_installation" &&
    (values.installationType === "stand" ||
      values.installationType === "repositioning")
  );
}
