import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ApiResult } from "@/lib/api/client";
import AdminOverviewPage from "./page";

const { apiFetchMock, currentUser } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
  currentUser: {
    id: "admin-1",
    email: "admin@example.test",
    roles: ["super_admin"],
    permissions: [
      "admin.users.view",
      "admin.audit.view",
      "finance.overview.view",
    ],
  },
}));

vi.mock("@/lib/api/client", () => ({
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));

vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => ({ user: currentUser }),
}));

function success<T>(data: T): ApiResult<T> {
  return { ok: true, data, status: 200 };
}

const platformAnalytics = {
  period: {
    fromDate: "2026-01-01",
    toDate: "2026-01-03",
    previousFromDate: "2025-12-29",
    previousToDate: "2025-12-31",
  },
  updatedAt: "2026-01-04T00:00:00.000Z",
  totals: {
    registeredUsers: 120,
    activeAccounts: 90,
    houseSeekers: 40,
    serviceProviders: 25,
    properties: 30,
    rentalUnits: 45,
    occupiedRentalUnits: 30,
    vacantRentalUnits: 10,
    occupancyPercent: 75,
    listings: 35,
    enquiries: 12,
    rentalApplications: 8,
    openRentalApplications: 3,
    serviceRequests: 7,
    completedServiceRequests: 4,
    pendingProviderVerifications: 2,
    verifiedProviderProfiles: 18,
    newUsers: 6,
    newListings: 3,
    newProviders: 2,
    newRentalApplications: 1,
    newServiceRequests: 2,
  },
  growth: { usersPercent: 50, listingsPercent: null, providersPercent: 0 },
  providersByCategory: [{ category: "cleaning", providers: 10, verified: 8 }],
  profileComposition: [{ category: "landlord", users: 12 }],
  propertiesByCounty: [{ county: "Nairobi", properties: 20 }],
  listingsByStatus: [{ status: "published", count: 25 }],
  rentalApplicationsByStatus: [{ status: "submitted", count: 3 }],
  serviceRequestsByStatus: [{ status: "completed", count: 4 }],
  serviceRequestsByCategory: [
    { category: "cleaning", name: "Cleaning", requests: 5, completed: 3 },
  ],
  trends: [
    {
      date: "2026-01-01",
      registrations: 2,
      listings: 1,
      providers: 1,
      enquiries: 0,
      rentalApplications: 0,
      serviceRequests: 1,
    },
  ],
  recentBusinessActivity: [
    {
      source: "registration",
      label: "New account registration",
      createdAt: "2026-01-02T03:04:05.000Z",
    },
    {
      source: "listing_moderation",
      label: "Rental listing published",
      createdAt: "2026-01-03T03:04:05.000Z",
    },
  ],
};

const financeAnalytics = {
  period: { fromDate: "2026-01-01", toDate: "2026-01-03" },
  updatedAt: "2026-01-04T00:00:00.000Z",
  currencies: [
    {
      currency: "KES",
      completed: 4,
      pending: 1,
      failed: 1,
      reversed: 0,
      confirmedPaymentAmount: "2400.00",
    },
    {
      currency: "USD",
      completed: 1,
      pending: 0,
      failed: 0,
      reversed: 0,
      confirmedPaymentAmount: "20.00",
    },
  ],
  daily: [
    {
      date: "2026-01-01",
      currency: "KES",
      completed: 2,
      pending: 1,
      failed: 0,
      confirmedPaymentAmount: "1200.00",
    },
    {
      date: "2026-01-01",
      currency: "USD",
      completed: 1,
      pending: 0,
      failed: 0,
      confirmedPaymentAmount: "20.00",
    },
  ],
  recentPayments: [
    {
      status: "completed",
      currency: "KES",
      amount: "1200.00",
      paymentDate: "2026-01-01T10:00:00.000Z",
    },
  ],
};

describe("administrator overview", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    currentUser.roles = ["super_admin"];
    currentUser.permissions = [
      "admin.users.view",
      "admin.audit.view",
      "finance.overview.view",
    ];
  });

  afterEach(() => cleanup());

  it("renders real platform metrics, trends, and business activity", async () => {
    apiFetchMock.mockImplementation((path: string) => {
      if (path.startsWith("/auth/admin/analytics/overview")) {
        return Promise.resolve(success(platformAnalytics));
      }
      if (path.startsWith("/auth/admin/audit")) {
        return Promise.resolve(
          success({
            events: [
              {
                id: "audit-1",
                action: "provider.verification.approved",
                decision: "allowed",
                createdAt: "2026-01-03T03:04:05.000Z",
              },
            ],
          }),
        );
      }
      if (path.startsWith("/admin/finance/trends")) {
        return Promise.resolve(success(financeAnalytics));
      }
      return Promise.resolve(success({ total: 0 }));
    });

    render(<AdminOverviewPage />);

    expect(await screen.findByText("Executive overview")).toBeInTheDocument();
    expect(
      await screen.findByText("User, property and provider growth"),
    ).toBeInTheDocument();
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("Active accounts")).toBeInTheDocument();
    expect(screen.getByText("New account registration")).toBeInTheDocument();
    expect(screen.getByText("Rental listing published")).toBeInTheDocument();
    expect(
      await screen.findByText("Confirmed payment value (KES)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Confirmed payment value (USD)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Completed payment value (KES)"),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Recent payment outcomes"),
    ).toBeInTheDocument();
    expect(screen.getByText("Payment completed")).toBeInTheDocument();

    const analyticsPath = apiFetchMock.mock.calls
      .map(([path]) => String(path))
      .find((path) => path.startsWith("/auth/admin/analytics/overview"));
    expect(analyticsPath).toMatch(/fromDate=\d{4}-\d{2}-\d{2}/);
    expect(analyticsPath).toMatch(/toDate=\d{4}-\d{2}-\d{2}/);
  });

  it("requests a new bounded series when the selected period changes", async () => {
    currentUser.permissions = ["admin.users.view"];
    apiFetchMock.mockImplementation((path: string) =>
      Promise.resolve(
        path.startsWith("/auth/admin/analytics/overview")
          ? success(platformAnalytics)
          : success({ events: [] }),
      ),
    );
    render(<AdminOverviewPage />);

    fireEvent.change(await screen.findByLabelText("Analytics period"), {
      target: { value: "7" },
    });

    const today = new Date().toISOString().slice(0, 10);
    const sevenDaysAgo = new Date(
      Date.parse(`${today}T00:00:00.000Z`) - 6 * 86_400_000,
    )
      .toISOString()
      .slice(0, 10);
    await waitFor(() => {
      expect(
        apiFetchMock.mock.calls.some(([path]) =>
          String(path).includes(`fromDate=${sevenDaysAgo}&toDate=${today}`),
        ),
      ).toBe(true);
    });
  });

  it("does not fetch finance or audit data without those permissions", async () => {
    currentUser.permissions = ["admin.users.view"];
    apiFetchMock.mockImplementation((path: string) =>
      Promise.resolve(
        path.startsWith("/auth/admin/analytics/overview")
          ? success(platformAnalytics)
          : success({}),
      ),
    );

    render(<AdminOverviewPage />);

    expect(await screen.findByText("Executive overview")).toBeInTheDocument();
    await waitFor(() => {
      expect(
        apiFetchMock.mock.calls.some(([path]) =>
          String(path).startsWith("/auth/admin/analytics/overview"),
        ),
      ).toBe(true);
    });
    expect(
      apiFetchMock.mock.calls.some(([path]) =>
        String(path).startsWith("/admin/finance/trends"),
      ),
    ).toBe(false);
    expect(
      apiFetchMock.mock.calls.some(([path]) =>
        String(path).startsWith("/auth/admin/audit"),
      ),
    ).toBe(false);
    expect(
      screen.getByText(
        "Financial analytics are not available to this account.",
      ),
    ).toBeInTheDocument();
  });

  it("shows meaningful empty states instead of fabricated trend values", async () => {
    currentUser.permissions = ["admin.users.view"];
    apiFetchMock.mockImplementation((path: string) =>
      Promise.resolve(
        path.startsWith("/auth/admin/analytics/overview")
          ? success({
              ...platformAnalytics,
              trends: [],
              recentBusinessActivity: [],
              propertiesByCounty: [],
              providersByCategory: [],
              serviceRequestsByCategory: [],
            })
          : success({ events: [] }),
      ),
    );

    render(<AdminOverviewPage />);

    expect(
      await screen.findAllByText("No recorded activity in this period."),
    ).toHaveLength(2);
    expect(
      screen.getByText("No business activity in this date range."),
    ).toBeInTheDocument();
  });
});
