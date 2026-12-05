import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ApiResult } from "@/lib/api/client";
import DashboardPage from "./dashboard/page";
import HistoryPage from "./history/page";
import ListingsPage from "./listings/page";
import ListingReviewPage from "./listings/[listingId]/page";
import ListingHistoryPage from "./listings/[listingId]/history/page";
import ReportsPage from "./reports/page";
import type {
  ModerationDetail,
  ModerationQueueItem,
  ModerationReview,
} from "./moderation-types";

const { apiFetchMock, params } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
  params: { listingId: "listing-1" },
}));

vi.mock("@/lib/api/client", () => ({
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));

vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => ({ accessToken: "test-token" }),
}));

vi.mock("next/navigation", () => ({
  useParams: () => params,
}));

function success<T>(data: T): ApiResult<T> {
  return { ok: true, data, status: 200 };
}

function failure<T>(
  status: number,
  message: string,
  details?: unknown,
): ApiResult<T> {
  return { ok: false, status, message, details };
}

function queueItem(listingId = "listing-1"): ModerationQueueItem {
  return {
    listingId,
    title: `Listing ${listingId}`,
    description: "Two bedroom apartment near transit.",
    status: "pending_review",
    rentAmount: 45000,
    pricingFrequency: "monthly",
    createdAt: "2026-11-30T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    propertyId: "property-1",
    propertyTitle: "Park View",
    city: "Nairobi",
    county: "Nairobi",
    marketCategory: "residential",
    propertyTypeKey: "two_bedroom_apartment",
    listingIntent: "rent",
    intendedAudience: "general",
    listingScope: "property",
    advertisedAmount: 45000,
    advertisedCurrency: "KES",
  };
}

function review(id = "review-1"): ModerationReview {
  return {
    id,
    listingId: "listing-1",
    reviewerId: "moderator-1",
    decision: "rejected",
    reason: "Please provide clearer photos.",
    createdAt: "2026-12-01T12:00:00.000Z",
  };
}

function detail(
  listingId = "listing-1",
  status = "pending_review",
): ModerationDetail {
  return {
    listing: {
      id: listingId,
      propertyId: "property-1",
      title: `Listing ${listingId}`,
      description: "Two bedroom apartment near transit.",
      status,
      rentAmount: 45000,
      depositAmount: 15000,
      pricingFrequency: "monthly",
      availableFrom: "2026-12-15T00:00:00.000Z",
      availableTo: null,
      furnished: true,
      petPolicy: "No pets",
      smokingAllowed: false,
      features: { bedrooms: 2 },
      amenities: { parking: true },
      createdAt: "2026-11-30T10:00:00.000Z",
      updatedAt: "2026-12-01T10:00:00.000Z",
      publishedAt: null,
    },
    property: {
      id: "property-1",
      title: "Park View",
      description: "Residential property",
      propertyType: "apartment",
      status: "published",
      address: "12 Main Road",
      city: "Nairobi",
      county: "Nairobi",
      country: "KE",
      listingIntent: "rent",
      marketCategory: "residential",
      propertyTypeKey: "two_bedroom_apartment",
      intendedAudience: "general",
    },
    pricing: [
      {
        id: "price-1",
        subjectType: "property",
        listingIntent: "rent",
        amount: 45000,
        currency: "KES",
        priceBasis: "per_property",
        priceFrequency: "monthly",
        negotiable: false,
        status: "active",
      },
    ],
    history: [],
    publication: { ok: true, details: [] },
  };
}

describe("Moderator listing workflow", () => {
  beforeEach(() => {
    params.listingId = "listing-1";
    apiFetchMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("loads the queue and navigates to the selected listing", async () => {
    apiFetchMock.mockResolvedValue(
      success({ items: [queueItem()], total: 1, limit: 10, offset: 0 }),
    );
    render(<ListingsPage />);

    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    expect(await screen.findByText("Listing listing-1")).toBeInTheDocument();
    expect(screen.getByText(/Park View · Nairobi/)).toBeInTheDocument();
    expect(screen.getByText(/KES 45,000 \/ monthly/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: /Open full review for Listing listing-1/,
      }),
    ).toHaveAttribute("href", "/admin/moderation/listings/listing-1");
    expect(apiFetchMock).toHaveBeenCalledWith(
      "/landlord/moderation/queue?status=pending_review&limit=10&offset=0",
      {},
      "test-token",
    );
  });

  it("paginates using the backend queue offset and total", async () => {
    apiFetchMock
      .mockResolvedValueOnce(
        success({ items: [queueItem()], total: 11, limit: 10, offset: 0 }),
      )
      .mockResolvedValueOnce(
        success({
          items: [queueItem("listing-11")],
          total: 11,
          limit: 10,
          offset: 10,
        }),
      );
    render(<ListingsPage />);

    await screen.findByText("Listing listing-1");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(await screen.findByText("Listing listing-11")).toBeInTheDocument();
    expect(apiFetchMock.mock.calls[1]?.[0]).toContain("offset=10");
    expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("opens the selected listing in the workbench and returns to the queue", async () => {
    apiFetchMock
      .mockResolvedValueOnce(
        success({ items: [queueItem()], total: 1, limit: 10, offset: 0 }),
      )
      .mockResolvedValueOnce(success(detail()));
    render(<ListingsPage />);

    fireEvent.click(
      await screen.findByRole("button", { name: /Listing listing-1/ }),
    );
    expect(
      await screen.findByRole("heading", { name: "Listing listing-1" }),
    ).toBeInTheDocument();
    expect(apiFetchMock.mock.calls[1]?.[0]).toBe(
      "/landlord/moderation/listings/listing-1",
    );

    fireEvent.click(screen.getByRole("button", { name: "Back to queue" }));
    expect(
      screen.getByRole("heading", { name: "Moderation workbench" }),
    ).toBeInTheDocument();
  });

  it("shows a real empty queue state", async () => {
    apiFetchMock.mockResolvedValue(
      success({ items: [], total: 0, limit: 10, offset: 0 }),
    );
    render(<ListingsPage />);
    expect(
      await screen.findByText("There are no listings awaiting review."),
    ).toBeInTheDocument();
  });

  it.each([
    [401, "session has expired"],
    [403, "do not have permission"],
  ])(
    "handles queue HTTP %s distinctly and does not retain prior records",
    async (status, message) => {
      apiFetchMock
        .mockResolvedValueOnce(
          success({ items: [queueItem()], total: 1, limit: 10, offset: 0 }),
        )
        .mockResolvedValueOnce(failure(status, "request denied"));
      render(<ListingsPage />);
      await screen.findByText("Listing listing-1");
      fireEvent.click(
        screen.getByRole("button", {
          name: "Refresh pending listing queue",
        }),
      );

      expect(await screen.findByRole("alert")).toHaveTextContent(message);
      expect(screen.queryByText("Listing listing-1")).not.toBeInTheDocument();
    },
  );

  it("shows a loading state then a real pending count on the dashboard", async () => {
    let resolve!: (value: ApiResult<unknown>) => void;
    apiFetchMock.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    render(<DashboardPage />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    resolve(success({ items: [], total: 7, limit: 1, offset: 0 }));
    expect(await screen.findByText("7")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Open listing queue" }),
    ).toHaveAttribute("href", "/admin/moderation/listings");
  });

  it("shows dashboard error and empty states", async () => {
    apiFetchMock.mockResolvedValueOnce(failure(403, "forbidden"));
    const first = render(<DashboardPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "do not have permission",
    );
    first.unmount();

    apiFetchMock.mockResolvedValueOnce(
      success({ items: [], total: 0, limit: 1, offset: 0 }),
    );
    render(<DashboardPage />);
    expect(
      await screen.findByText("No listings are currently awaiting review."),
    ).toBeInTheDocument();
  });

  it("loads structured detail and links to this listing's history", async () => {
    apiFetchMock.mockResolvedValueOnce(success(detail()));
    render(<ListingReviewPage />);

    expect(
      await screen.findByRole("heading", { name: "Listing listing-1" }),
    ).toBeInTheDocument();
    expect(screen.getByText("12 Main Road")).toBeInTheDocument();
    expect(screen.getByText("Publication validation")).toBeInTheDocument();
    expect(screen.getByText("KES 45,000 · monthly")).toBeInTheDocument();
    expect(screen.getByText("Features and amenities")).toBeInTheDocument();
    expect(screen.getByText("bedrooms")).toBeInTheDocument();
    expect(screen.getByText("parking")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View history" })).toHaveAttribute(
      "href",
      "/admin/moderation/listings/listing-1/history",
    );
    expect(
      screen.queryByRole("heading", { name: "Listing photos" }),
    ).not.toBeInTheDocument();
  });

  it("renders only valid listing photo URLs returned by the detail API", async () => {
    const listingDetail = detail();
    listingDetail.listing.images = [
      "https://images.example/listing-photo.jpg",
      "javascript:alert(1)",
    ];
    apiFetchMock.mockResolvedValueOnce(success(listingDetail));
    render(<ListingReviewPage />);

    expect(
      await screen.findByRole("img", { name: "Listing listing-1 photo 1" }),
    ).toHaveAttribute("src", "https://images.example/listing-photo.jpg");
    expect(screen.getAllByRole("img")).toHaveLength(1);
  });

  it("shows a missing-listing response with a route back to the queue", async () => {
    apiFetchMock.mockResolvedValueOnce(failure(404, "Listing not found"));
    render(<ListingReviewPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This listing could not be found",
    );
    expect(
      screen.getByRole("link", { name: "Return to the moderation queue" }),
    ).toHaveAttribute("href", "/admin/moderation/listings");
  });

  it("clears the previous listing immediately when the route identifier changes", async () => {
    let resolveSecond!: (value: ApiResult<unknown>) => void;
    apiFetchMock
      .mockResolvedValueOnce(success(detail("listing-1")))
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveSecond = resolve;
        }),
      );
    const rendered = render(<ListingReviewPage />);
    await screen.findByRole("heading", { name: "Listing listing-1" });

    params.listingId = "listing-2";
    rendered.rerender(<ListingReviewPage />);
    expect(
      screen.queryByRole("heading", { name: "Listing listing-1" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Loading");

    resolveSecond(success(detail("listing-2")));
    expect(
      await screen.findByRole("heading", { name: "Listing listing-2" }),
    ).toBeInTheDocument();
  });

  it("does not submit when confirmation is cancelled and targets the loaded ID when approved", async () => {
    const confirm = vi
      .spyOn(window, "confirm")
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    apiFetchMock
      .mockResolvedValueOnce(success(detail()))
      .mockResolvedValueOnce(success(detail().listing))
      .mockResolvedValueOnce(
        success({ items: [], total: 0, limit: 10, offset: 0 }),
      )
      .mockResolvedValueOnce(success(detail("listing-1", "published")))
      .mockResolvedValueOnce(
        success([{ ...review(), decision: "approved", reason: null }]),
      );
    render(<ListingReviewPage />);
    await screen.findByRole("heading", { name: "Listing listing-1" });

    fireEvent.click(screen.getByRole("button", { name: "Approve listing" }));
    expect(apiFetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Approve listing" }));

    await screen.findByText("Listing approved successfully.");
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("listing-1"));
    expect(apiFetchMock.mock.calls[1]).toEqual([
      "/landlord/listings/listing-1/moderation/approve",
      { method: "POST", body: "{}" },
      "test-token",
    ]);
    expect(apiFetchMock.mock.calls.slice(2).map(([path]) => path)).toEqual([
      "/landlord/moderation/queue?status=pending_review&limit=10&offset=0",
      "/landlord/moderation/listings/listing-1",
      "/landlord/listings/listing-1/moderation",
    ]);
    expect(screen.getByText("published")).toBeInTheDocument();
  });

  it("requires a nonblank rejection reason and submits only after confirmation", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    apiFetchMock
      .mockResolvedValueOnce(success(detail()))
      .mockResolvedValueOnce(
        success({ ...detail().listing, status: "rejected" }),
      )
      .mockResolvedValueOnce(
        success({ items: [], total: 0, limit: 10, offset: 0 }),
      )
      .mockResolvedValueOnce(success(detail("listing-1", "rejected")))
      .mockResolvedValueOnce(success([review()]));
    render(<ListingReviewPage />);
    await screen.findByRole("heading", { name: "Listing listing-1" });

    fireEvent.click(screen.getByRole("button", { name: "Reject listing" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter a rejection reason",
    );
    expect(confirm).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Rejection reason"), {
      target: { value: "  Unclear photos  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Reject listing" }));
    await screen.findByText("Listing rejected successfully.");
    expect(confirm).toHaveBeenCalledWith(
      expect.stringContaining("Unclear photos"),
    );
    expect(apiFetchMock.mock.calls[1]).toEqual([
      "/landlord/listings/listing-1/moderation/reject",
      { method: "POST", body: JSON.stringify({ reason: "Unclear photos" }) },
      "test-token",
    ]);
  });

  it("prevents duplicate submissions while a decision is in progress", async () => {
    let resolveDecision!: (value: ApiResult<unknown>) => void;
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    apiFetchMock.mockResolvedValueOnce(success(detail())).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveDecision = resolve;
      }),
    );
    render(<ListingReviewPage />);
    await screen.findByRole("heading", { name: "Listing listing-1" });
    const approveButton = screen.getByRole("button", {
      name: "Approve listing",
    });
    fireEvent.click(approveButton);
    fireEvent.click(approveButton);

    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledTimes(2));
    expect(confirm).toHaveBeenCalledTimes(1);
    resolveDecision(success(detail().listing));
    apiFetchMock
      .mockResolvedValueOnce(
        success({ items: [], total: 0, limit: 10, offset: 0 }),
      )
      .mockResolvedValueOnce(success(detail("listing-1", "published")))
      .mockResolvedValueOnce(success([]));
    await screen.findByText("Listing approved successfully.");
  });

  it.each([
    [401, "session has expired"],
    [403, "do not have permission"],
    [409, "no longer pending review"],
    [422, "LAND_DETAILS_INCOMPLETE"],
  ])(
    "displays decision HTTP %s without claiming success",
    async (status, expected) => {
      const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
      const publicationFailure = status === 422;
      apiFetchMock
        .mockResolvedValueOnce(
          success({
            ...detail(),
            publication: publicationFailure
              ? {
                  ok: false,
                  details: [
                    {
                      code: "LAND_DETAILS_INCOMPLETE",
                      message: "Land area and unit are required",
                    },
                  ],
                }
              : detail().publication,
          }),
        )
        .mockResolvedValueOnce(
          failure(
            status,
            status === 422
              ? "Listing does not meet publication requirements"
              : "denied",
            status === 422
              ? [
                  {
                    code: "LAND_DETAILS_INCOMPLETE",
                    message: "Land area and unit are required",
                  },
                ]
              : undefined,
          ),
        );
      if (status === 409) {
        apiFetchMock.mockResolvedValueOnce(success(detail()));
      }
      render(<ListingReviewPage />);
      await screen.findByRole("heading", { name: "Listing listing-1" });
      fireEvent.click(screen.getByRole("button", { name: "Approve listing" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(expected);
      expect(
        screen.queryByText(/Listing approved successfully/),
      ).not.toBeInTheDocument();
      expect(confirm).toHaveBeenCalledOnce();
    },
  );

  it("renders audit history read-only with backend-provided fields", async () => {
    apiFetchMock.mockResolvedValueOnce(success([review()]));
    render(<ListingHistoryPage />);

    const record = await screen.findByText("Please provide clearer photos.");
    expect(record).toBeInTheDocument();
    expect(screen.getByText("moderator-1")).toBeInTheDocument();
    expect(screen.getByText("listing-1")).toBeInTheDocument();
    expect(
      screen.getByRole("list", { name: "Read-only moderation records" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("keeps the reports destination as an explicit not-implemented placeholder", () => {
    render(<ReportsPage />);
    expect(
      screen.getByRole("heading", { name: "Reports" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Report management is not available/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Go to listing review queue" }),
    ).toHaveAttribute("href", "/admin/moderation/listings");
  });

  it("keeps the history landing page read-only and links to the queue", () => {
    render(<HistoryPage />);
    expect(
      screen.getByRole("heading", { name: "Moderation history" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Browse listing review queue" }),
    ).toHaveAttribute("href", "/admin/moderation/listings");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });
});
