import { describe, expect, it } from "vitest";
import { overviewQuerySchema } from "./admin-analytics.schema.js";
import { trendsQuerySchema } from "../admin-finance/admin-finance.schema.js";

describe("analytics date range schemas", () => {
  it("accepts inclusive ranges up to 366 days", () => {
    expect(
      overviewQuerySchema.safeParse({
        fromDate: "2025-01-01",
        toDate: "2026-01-01",
      }).success,
    ).toBe(true);
  });

  it("rejects reversed, overlong, and extra query parameters", () => {
    expect(
      overviewQuerySchema.safeParse({
        fromDate: "2026-03-05",
        toDate: "2026-03-04",
      }).success,
    ).toBe(false);
    expect(
      trendsQuerySchema.safeParse({
        fromDate: "2024-01-01",
        toDate: "2025-01-02",
      }).success,
    ).toBe(false);
    expect(
      overviewQuerySchema.safeParse({
        fromDate: "2026-03-04",
        toDate: "2026-03-05",
        status: "completed",
      }).success,
    ).toBe(false);
  });
});
