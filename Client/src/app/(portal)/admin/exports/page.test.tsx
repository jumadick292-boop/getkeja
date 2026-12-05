import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ApiResult, DownloadResult } from "@/lib/api/client";
import AdminExportsPage from "./page";

const { apiFetchMock, apiDownloadMock } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
  apiDownloadMock: vi.fn(),
}));

vi.mock("@/lib/api/client", () => ({
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
  apiDownload: (...args: unknown[]) => apiDownloadMock(...args),
}));

const report = {
  id: "users",
  label: "User accounts",
  description: "Account records",
  filters: ["search"],
  columns: [{ key: "id", header: "User ID" }],
};

function success<T>(data: T): ApiResult<T> {
  return { ok: true, data, status: 200 };
}

describe("Admin exports page", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    apiDownloadMock.mockReset();
    apiFetchMock.mockImplementation((path: string) =>
      Promise.resolve(
        path.includes("/reports") ? success([report]) : success([]),
      ),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("downloads the selected export and refreshes audit history", async () => {
    const blob = new Blob(["id\r\nuser-1"], { type: "text/csv" });
    const downloadResult: DownloadResult = {
      ok: true,
      blob,
      filename: "get-keja-users.csv",
      status: 200,
    };
    apiDownloadMock.mockResolvedValue(downloadResult);
    const createObjectURL = vi.fn(() => "blob:export");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);

    render(<AdminExportsPage />);
    await screen.findByText("No export activity is available yet.");
    fireEvent.click(
      screen.getByRole("button", { name: "Generate and download" }),
    );

    await waitFor(() => expect(apiDownloadMock).toHaveBeenCalledOnce());
    const [path, init] = apiDownloadMock.mock.calls[0] as [string, RequestInit];
    expect(path).toBe("/auth/admin/exports");
    expect(JSON.parse(String(init.body))).toEqual({
      report: "users",
      format: "csv",
      filters: {},
      columns: ["id"],
    });
    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(click).toHaveBeenCalledOnce();
    expect(await screen.findByRole("status")).toHaveTextContent(
      "User accounts downloaded",
    );
    expect(apiFetchMock).toHaveBeenCalledWith(
      "/auth/admin/exports/history?limit=30",
    );
  });

  it("reports history access failures instead of showing a false empty state", async () => {
    const forbidden: ApiResult<never> = {
      ok: false,
      status: 403,
      message: "Forbidden",
    };
    apiFetchMock.mockImplementation((path: string) =>
      Promise.resolve(
        path.includes("/reports") ? success([report]) : forbidden,
      ),
    );

    render(<AdminExportsPage />);

    expect(
      await screen.findByText(
        "Export history could not be loaded: HTTP 403: Forbidden",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("No export activity is available yet."),
    ).not.toBeInTheDocument();
  });
});
