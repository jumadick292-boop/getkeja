import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ApiResult } from "@/lib/api/client";
import FinanceOverviewPage from "./page";
import FinanceTransactionsPage from "./transactions/page";
import FinanceReconciliationPage from "./reconciliation/page";
import FinanceIntegrationsPage from "./integrations/page";

const { apiFetchMock, authState } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
  authState: { permissions: ["finance.overview.view"] },
}));

vi.mock("@/lib/api/client", () => ({
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));
vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => ({ user: authState }),
}));

function success<T>(data: T): ApiResult<T> {
  return { ok: true, data, status: 200 };
}

describe("Admin finance workflows", () => {
  beforeEach(() => apiFetchMock.mockReset());
  afterEach(() => cleanup());

  it("renders evidence-backed overview metrics", async () => {
    apiFetchMock.mockResolvedValue(
      success({
        confirmedAmount: "120000.00",
        confirmedCount: 3,
        pendingCount: 2,
        failedCount: 1,
        outstandingInvoiceAmount: "45000.00",
        outstandingInvoiceCount: 2,
        unmatchedPaymentCount: 1,
        openReconciliationExceptionCount: 1,
        depositObligationAmount: "90000.00",
      }),
    );
    render(<FinanceOverviewPage />);
    expect(await screen.findByText("120000.00 KES")).toBeInTheDocument();
    expect(screen.getByText("Confirmed payments")).toBeInTheDocument();
    expect(
      screen.getByText(/Payment attempts, not confirmed revenue/),
    ).toBeInTheDocument();
  });

  it("filters transactions and keeps no mutation controls", async () => {
    apiFetchMock.mockResolvedValue(success({ items: [], total: 0 }));
    render(<FinanceTransactionsPage />);
    await screen.findByText("No transactions match these filters.");
    fireEvent.change(
      screen.getByPlaceholderText("Reference, provider reference or invoice"),
      { target: { value: "PAY-1" } },
    );
    expect(
      screen.queryByRole("button", { name: /refund|reverse|allocate/i }),
    ).not.toBeInTheDocument();
  });

  it("renders reconciliation evidence without mutation actions", async () => {
    apiFetchMock
      .mockResolvedValueOnce(success({ items: [], total: 0 }))
      .mockResolvedValueOnce(success({ items: [], total: 0 }));
    render(<FinanceReconciliationPage />);
    expect(await screen.findByText("No reconciliation batches."));
    expect(
      screen.queryByRole("button", {
        name: /import|run|resolve|reject|match/i,
      }),
    ).not.toBeInTheDocument();
  });

  it("shows integration configuration without exposing secrets", async () => {
    apiFetchMock.mockResolvedValue(
      success({
        providers: [
          {
            name: "Pesapal",
            type: "Hosted checkout",
            configurationPresent: false,
            runtimeVerified: false,
            capabilities: ["Order creation"],
          },
        ],
      }),
    );
    render(<FinanceIntegrationsPage />);
    expect(await screen.findByText("Pesapal")).toBeInTheDocument();
    expect(screen.getByText("Not verified")).toBeInTheDocument();
    expect(
      screen.queryByText(/consumerSecret|accessToken|passkey|privateKey/i),
    ).not.toBeInTheDocument();
  });
});
