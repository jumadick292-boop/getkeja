import { beforeEach, describe, expect, it, vi } from "vitest";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("../../db/pool.js", () => ({ pool: { query } }));

import { overview } from "./admin-analytics.repository.js";
import { trends } from "../admin-finance/admin-finance.repository.js";

describe("admin analytics aggregations", () => {
  beforeEach(() => {
    query.mockReset();
  });

  it("uses selected and equal-length comparison windows and returns empty datasets safely", async () => {
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('AS "registeredUsers"')) {
        return {
          rows: [
            {
              registeredUsers: 7,
              activeAccounts: 5,
              occupiedRentalUnits: 3,
              vacantRentalUnits: 1,
              newUsers: 2,
              previousNewUsers: 0,
              newListings: 0,
              previousNewListings: 0,
              newProviders: 0,
              previousNewProviders: 0,
            },
          ],
        };
      }
      return { rows: [] };
    });

    const result = await overview({
      fromDate: "2026-03-04",
      toDate: "2026-03-05",
    });

    expect(result.period).toEqual({
      fromDate: "2026-03-04",
      toDate: "2026-03-05",
      previousFromDate: "2026-03-02",
      previousToDate: "2026-03-03",
    });
    expect(result.totals.registeredUsers).toBe(7);
    expect(result.totals.occupancyPercent).toBe(75);
    expect(result.growth.usersPercent).toBeNull();
    expect(result.trends).toEqual([]);
    expect(result.recentBusinessActivity).toEqual([]);
    expect(query).toHaveBeenCalledTimes(10);
    expect(query.mock.calls[0]?.[1]).toEqual([
      "2026-03-04",
      "2026-03-05",
      "2026-03-02",
      "2026-03-03",
    ]);
    const activityQuery = String(query.mock.calls[9]?.[0]);
    expect(activityQuery).toContain("listing_status_history");
    expect(activityQuery).toContain("profile_verification_records");
    expect(activityQuery).toContain("rental_application_history");
    expect(activityQuery).toContain("service_request_history");
  });

  it("keeps financial payment summaries separated by currency and bounds trends to the requested dates", async () => {
    query.mockImplementation(async (sql: string) => {
      if (sql.includes("GROUP BY currency")) {
        return {
          rows: [
            {
              currency: "KES",
              completed: 2,
              pending: 1,
              failed: 0,
              reversed: 0,
              confirmedPaymentAmount: "1500.00",
            },
            {
              currency: "USD",
              completed: 1,
              pending: 0,
              failed: 0,
              reversed: 0,
              confirmedPaymentAmount: "25.00",
            },
          ],
        };
      }
      if (sql.includes("ORDER BY payment_date DESC")) {
        return {
          rows: [
            {
              status: "completed",
              currency: "KES",
              amount: "1500.00",
              paymentDate: "2026-03-04T10:00:00.000Z",
            },
          ],
        };
      }
      return {
        rows: [
          {
            date: "2026-03-04",
            currency: "KES",
            completed: 2,
            pending: 1,
            failed: 0,
            confirmedPaymentAmount: "1500.00",
          },
        ],
      };
    });

    const result = await trends({
      fromDate: "2026-03-04",
      toDate: "2026-03-05",
    });

    expect(result.currencies.map((row) => row.currency)).toEqual([
      "KES",
      "USD",
    ]);
    expect(result.currencies[0]?.confirmedPaymentAmount).toBe("1500.00");
    expect(result.currencies[1]?.confirmedPaymentAmount).toBe("25.00");
    expect(result.recentPayments[0]?.currency).toBe("KES");
    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls[0]?.[1]).toEqual(["2026-03-04", "2026-03-05"]);
    expect(query.mock.calls[1]?.[1]).toEqual(["2026-03-04", "2026-03-05"]);
    expect(query.mock.calls[2]?.[1]).toEqual(["2026-03-04", "2026-03-05"]);
  });
});
