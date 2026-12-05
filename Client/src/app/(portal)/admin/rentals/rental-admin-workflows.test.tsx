import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ApiResult } from "@/lib/api/client";
import RentalPropertiesPage from "./properties/page";
import RentalListingsPage from "./listings/page";
import RentalApplicationsPage from "./applications/page";
import RentalTenanciesPage from "./tenancies/page";

const { apiFetchMock } = vi.hoisted(() => ({ apiFetchMock: vi.fn() }));

vi.mock("@/lib/api/client", () => ({
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));

function success<T>(data: T): ApiResult<T> {
  return { ok: true, data, status: 200 };
}

describe("Rental operations Admin workspaces", () => {
  beforeEach(() => apiFetchMock.mockReset());
  afterEach(() => cleanup());

  it("renders property inventory counts and detail", async () => {
    apiFetchMock
      .mockResolvedValueOnce(
        success({
          items: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              title: "Park Estate",
              propertyType: "apartment",
              status: "published",
              address: "Main Road",
              city: "Nairobi",
              county: "Nairobi",
              unitCount: 4,
              vacantUnits: 2,
              occupiedUnits: 2,
              listingCount: 2,
            },
          ],
          total: 1,
        }),
      )
      .mockResolvedValueOnce(
        success({
          property: { title: "Park Estate", address: "Main Road" },
          units: [
            {
              id: "unit-1",
              unitNumber: "A1",
              status: "vacant",
              unitType: "2_bedroom",
            },
          ],
          listings: [],
          tenancies: [],
        }),
      );
    render(<RentalPropertiesPage />);
    expect(await screen.findByText("Park Estate")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open detail" }));
    expect(
      await screen.findByText("A1 · vacant · 2_bedroom"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close detail" }));
    expect(
      screen.queryByRole("region", { name: "Property detail" }),
    ).not.toBeInTheDocument();
  });

  it("applies rental directory filters only after submitting", async () => {
    apiFetchMock.mockResolvedValue(
      success({
        items: [],
        total: 0,
      }),
    );
    render(<RentalPropertiesPage />);
    expect(
      await screen.findByText("No rental properties match these filters."),
    ).toBeInTheDocument();
    fireEvent.change(
      screen.getByPlaceholderText("Search title, address or location"),
      { target: { value: "Park Estate" } },
    );
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "published" },
    });
    expect(apiFetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledTimes(2));
    expect(apiFetchMock).toHaveBeenLastCalledWith(
      "/rental-admin/properties?limit=20&offset=0&search=Park+Estate&status=published",
    );
  });

  it("renders listing moderation oversight without mutation controls", async () => {
    apiFetchMock.mockResolvedValue(
      success({
        items: [
          {
            id: "22222222-2222-4222-8222-222222222222",
            propertyId: "p-1",
            title: "Two Bedroom",
            status: "published",
            propertyTitle: "Park Estate",
            unitStatus: "vacant",
            updatedAt: "2026-12-01T10:00:00Z",
          },
        ],
        total: 1,
      }),
    );
    render(<RentalListingsPage />);
    expect(await screen.findByText("Two Bedroom")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /approve|reject|withdraw/i }),
    ).not.toBeInTheDocument();
  });

  it("renders application lifecycle and tenancy occupancy read-only views", async () => {
    apiFetchMock.mockResolvedValueOnce(
      success({
        items: [
          {
            id: "33333333-3333-4333-8333-333333333333",
            propertyId: "p-1",
            applicantName: "Jane Doe",
            applicantEmail: "jane@example.test",
            status: "under_review",
            propertyTitle: "Park Estate",
            unitStatus: "vacant",
            createdAt: "2026-12-01T10:00:00Z",
          },
        ],
        total: 1,
      }),
    );
    const applications = render(<RentalApplicationsPage />);
    expect(await screen.findByText("Jane Doe")).toBeInTheDocument();
    applications.unmount();

    apiFetchMock.mockResolvedValueOnce(
      success({
        items: [
          {
            id: "44444444-4444-4444-8444-444444444444",
            propertyId: "p-1",
            unitId: "u-1",
            status: "active",
            startDate: "2026-12-01",
            rentAmount: 45000,
            propertyTitle: "Park Estate",
            unitNumber: "A1",
            unitStatus: "occupied",
          },
        ],
        total: 1,
      }),
    );
    render(<RentalTenanciesPage />);
    expect(await screen.findByText("Park Estate")).toBeInTheDocument();
  });
});
