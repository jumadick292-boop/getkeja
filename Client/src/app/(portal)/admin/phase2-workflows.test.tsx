import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ApiResult } from "@/lib/api/client";
import ProviderVerificationPage from "./providers/verification/page";
import OrganisationVerificationPage from "./organisations/verification/page";
import ComplaintsPage from "./complaints/page";

const { apiFetchMock } = vi.hoisted(() => ({ apiFetchMock: vi.fn() }));

vi.mock("@/lib/api/client", () => ({
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));

function success<T>(data: T): ApiResult<T> {
  return { ok: true, data, status: 200 };
}

describe("Admin provider, organisation, and complaint workspaces", () => {
  beforeEach(() => apiFetchMock.mockReset());
  afterEach(() => cleanup());

  it("renders provider queue rows and submits an approval", async () => {
    apiFetchMock
      .mockResolvedValueOnce(
        success([
          {
            id: "11111111-1111-4111-8111-111111111111",
            profileCategory: "moving_service_provider",
            businessName: "Keja Movers",
            verificationStatus: "submitted",
            submittedAt: "2026-12-01T10:00:00.000Z",
            completionPercentage: 100,
          },
        ]),
      )
      .mockResolvedValueOnce(success([]))
      .mockResolvedValueOnce(success([]))
      .mockResolvedValueOnce(success({ reviewed: true }));

    render(<ProviderVerificationPage />);
    await screen.findByText("Keja Movers");
    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    expect(
      await screen.findByText("moving_service_provider"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save decision" }));
    await waitFor(() =>
      expect(apiFetchMock.mock.calls.at(-1)?.[1]).toMatchObject({
        method: "POST",
      }),
    );
  });

  it("renders organisation queue rows and private-document controls", async () => {
    apiFetchMock
      .mockResolvedValueOnce(
        success([
          {
            id: "22222222-2222-4222-8222-222222222222",
            name: "Keja Services Ltd",
            category: "company",
            verificationStatus: "in_review",
            createdAt: "2026-12-01T10:00:00.000Z",
          },
        ]),
      )
      .mockResolvedValueOnce(success([]));

    render(<OrganisationVerificationPage />);
    await screen.findByText("Keja Services Ltd");
    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    expect(await screen.findByText("No verification documents are available."));
  });

  it("renders complaint cases and loads the case detail", async () => {
    apiFetchMock
      .mockResolvedValueOnce(
        success([
          {
            id: "33333333-3333-4333-8333-333333333333",
            resourceDomain: "moving",
            resourceId: "44444444-4444-4444-8444-444444444444",
            customerUserId: "55555555-5555-4555-8555-555555555555",
            providerProfileId: "66666666-6666-4666-8666-666666666666",
            reasonId: "missed_appointment",
            description: "The provider did not arrive.",
            status: "submitted",
            createdAt: "2026-12-01T10:00:00.000Z",
            updatedAt: "2026-12-01T10:00:00.000Z",
          },
        ]),
      )
      .mockResolvedValueOnce(
        success({
          id: "33333333-3333-4333-8333-333333333333",
          resourceDomain: "moving",
          resourceId: "44444444-4444-4444-8444-444444444444",
          customerUserId: "55555555-5555-4555-8555-555555555555",
          providerProfileId: "66666666-6666-4666-8666-666666666666",
          reasonId: "missed_appointment",
          description: "The provider did not arrive.",
          status: "submitted",
          createdAt: "2026-12-01T10:00:00.000Z",
          updatedAt: "2026-12-01T10:00:00.000Z",
          messages: [],
          correctiveActions: [],
          history: [],
          internalNotes: [],
        }),
      );

    render(<ComplaintsPage />);
    await screen.findByText("missed_appointment");
    fireEvent.click(screen.getByRole("button", { name: "Open case" }));
    expect(await screen.findByText("The provider did not arrive."));
  });
});
