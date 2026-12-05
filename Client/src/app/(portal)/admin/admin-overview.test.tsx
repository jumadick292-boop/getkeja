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
    roles: ["platform_operator"],
    permissions: [
      "admin.users.view",
      "admin.roles.manage",
      "admin.audit.view",
      "admin.permissions.manage",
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

describe("administrator overview", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    currentUser.roles = ["platform_operator"];
    currentUser.permissions = [
      "admin.users.view",
      "admin.roles.manage",
      "admin.audit.view",
      "admin.permissions.manage",
    ];
  });

  afterEach(() => {
    cleanup();
  });

  it("uses permitted APIs, renders real records, and marks missing metrics unavailable", async () => {
    apiFetchMock
      .mockResolvedValueOnce(
        success([
          {
            id: "user-1",
            email: "person@example.test",
            firstName: "Keja",
            lastName: "Member",
            accountStatus: "active",
            createdAt: "2026-01-02T03:04:05.000Z",
          },
        ]),
      )
      .mockResolvedValueOnce(
        success({ roles: [{ id: "role-1", name: "platform_operator" }] }),
      )
      .mockResolvedValueOnce(
        success({
          events: [
            {
              id: "event-1",
              userId: "admin-1",
              action: "permission.check",
              decision: "allowed",
              createdAt: "2026-01-03T03:04:05.000Z",
            },
          ],
        }),
      );

    render(<AdminOverviewPage />);

    expect(await screen.findByText("Keja Member")).toBeInTheDocument();
    expect(screen.getByText("permission.check")).toBeInTheDocument();
    expect(
      screen.getAllByText("Unavailable", { selector: ".admin-metric-value" }),
    ).toHaveLength(5);
    expect(
      screen.getByText("Active users", { selector: ".admin-metric-label" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Recent accounts")).toBeInTheDocument();
    expect(
      screen.getByText("Recent authorization activity"),
    ).toBeInTheDocument();
    expect(apiFetchMock.mock.calls.map(([path]) => path)).toEqual([
      "/auth/admin/users?limit=5&offset=0",
      "/auth/admin/roles",
      "/auth/admin/audit?limit=5&offset=0",
    ]);
  });

  it("does not request or expose admin data outside the session permissions", () => {
    currentUser.permissions = [];
    render(<AdminOverviewPage />);

    expect(
      screen.getByRole("heading", { name: "Dashboard" }),
    ).toBeInTheDocument();
    expect(apiFetchMock).not.toHaveBeenCalled();
    expect(screen.queryByText("Recent accounts")).not.toBeInTheDocument();
    currentUser.permissions = [
      "admin.users.view",
      "admin.roles.manage",
      "admin.audit.view",
      "admin.permissions.manage",
    ];
  });

  it("keeps the Admin dashboard separate from Moderator-only listing routes", async () => {
    currentUser.roles = ["moderator"];
    currentUser.permissions = [
      "admin.users.view",
      "admin.roles.manage",
      "admin.audit.view",
      "property.moderate",
    ];
    apiFetchMock.mockImplementation((path: string) => {
      if (path.startsWith("/landlord/moderation/queue")) {
        return Promise.resolve(
          success({
            items: [
              {
                listingId: "listing-1",
                title: "Apartment",
                propertyTitle: "Central home",
                createdAt: "2026-03-01T10:00:00.000Z",
                status: "pending_review",
              },
            ],
            total: 1,
            limit: 10,
            offset: 0,
          }),
        );
      }
      if (path.startsWith("/auth/admin/users")) {
        return Promise.resolve(success([]));
      }
      if (path === "/auth/admin/roles") {
        return Promise.resolve(success({ roles: [] }));
      }
      return Promise.resolve(success({ events: [] }));
    });

    render(<AdminOverviewPage />);

    expect(await screen.findByText("Central home")).toBeInTheDocument();
    expect(
      screen.getByText("Review in the separate Moderator workspace"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", {
        name: /View listings|Open listing queue/,
      }),
    ).not.toBeInTheDocument();
  });

  it("offers a retry when a permitted API returns a malformed success payload", async () => {
    apiFetchMock
      .mockResolvedValueOnce(success({ users: [] }))
      .mockResolvedValueOnce(success({ roles: [] }))
      .mockResolvedValueOnce(success({ events: [] }))
      .mockResolvedValueOnce(success([]))
      .mockResolvedValueOnce(success({ roles: [] }))
      .mockResolvedValueOnce(success({ events: [] }));
    render(<AdminOverviewPage />);

    expect(
      await screen.findByText(
        "The Admin users API returned an unexpected response.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Retry dashboard data" }),
    );
    await waitFor(() => expect(apiFetchMock).toHaveBeenCalledTimes(6));
    expect(
      await screen.findByText("No accounts were returned."),
    ).toBeInTheDocument();
  });

  it("keeps the HTTP status visible for a denied API request", async () => {
    apiFetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        message: "Forbidden",
      })
      .mockResolvedValueOnce(success({ roles: [] }))
      .mockResolvedValueOnce(success({ events: [] }));
    render(<AdminOverviewPage />);

    expect(await screen.findByText("HTTP 403: Forbidden")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Retry dashboard data" }),
    ).toBeInTheDocument();
  });
});
