import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ApiResult } from "@/lib/api/client";
import AdminUsersPage from "./page";
import AdminUserDetailPage from "./[userId]/page";

const { apiFetchMock, routerReplace, searchState, authState } = vi.hoisted(
  () => ({
    apiFetchMock: vi.fn(),
    routerReplace: vi.fn(),
    searchState: { params: new URLSearchParams() },
    authState: {
      permissions: [
        "admin.users.view",
        "admin.users.suspend",
        "admin.roles.manage",
        "admin.audit.view",
      ],
    },
  }),
);
let showModalMock: ReturnType<typeof vi.fn>;

vi.mock("@/lib/api/client", () => ({
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));

vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => ({
    user: {
      id: "admin-1",
      email: "admin@example.test",
      roles: ["platform_operator"],
      permissions: authState.permissions,
    },
  }),
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ userId: "admin-1" }),
  useRouter: () => ({ replace: routerReplace, push: vi.fn() }),
  useSearchParams: () => searchState.params,
}));

function success<T>(data: T): ApiResult<T> {
  return { ok: true, data, status: 200 };
}

function user(id: number) {
  return {
    id: `user-${id}`,
    email: `user-${id}@example.test`,
    firstName: `User ${id}`,
    lastName: "Example",
    accountStatus: "active",
    emailVerified: true,
    phoneVerified: false,
    mfaEnabled: false,
    createdAt: "2026-01-02T03:04:05.000Z",
  };
}

function userDetail() {
  return {
    ...user(1),
    roles: ["tenant-role-id", "moderator-role-id"],
    loginMethods: [
      { provider: "email", identifier: "user-1@example.test", verified: true },
    ],
    updatedAt: "2026-02-02T03:04:05.000Z",
  };
}

describe("Admin user directory", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    routerReplace.mockReset();
    searchState.params = new URLSearchParams();
    authState.permissions = [
      "admin.users.view",
      "admin.users.suspend",
      "admin.roles.manage",
      "admin.audit.view",
    ];
    vi.spyOn(window, "confirm").mockReturnValue(true);
    showModalMock = vi.fn(function (this: HTMLDialogElement) {
      this.open = true;
    });
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true,
      value: showModalMock,
    });
    Object.defineProperty(HTMLDialogElement.prototype, "close", {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.open = false;
      },
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("uses the extra API row to paginate without exposing it in the current page", async () => {
    apiFetchMock
      .mockResolvedValueOnce(
        success(Array.from({ length: 51 }, (_, index) => user(index + 1))),
      )
      .mockResolvedValueOnce(success([user(51)]));
    render(<AdminUsersPage />);

    expect(await screen.findByText("user-1@example.test")).toBeInTheDocument();
    expect(screen.queryByText("user-51@example.test")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(await screen.findByText("user-51@example.test")).toBeInTheDocument();
    expect(apiFetchMock.mock.calls[1]?.[0]).toContain("offset=50");
    expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  }, 15000);

  it("preserves the current search and page when closing a user record", async () => {
    searchState.params = new URLSearchParams("search=tenant");
    apiFetchMock
      .mockResolvedValueOnce(
        success(Array.from({ length: 51 }, (_, index) => user(index + 1))),
      )
      .mockResolvedValueOnce(success([user(51)]))
      .mockResolvedValueOnce(
        success({
          ...userDetail(),
          id: "user-51",
          email: "user-51@example.test",
        }),
      );
    render(<AdminUsersPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Next" }));
    expect(await screen.findByText("user-51@example.test")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open record" }));
    expect(await screen.findByText("user-51@example.test")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close user record" }));

    expect(screen.getByText("user-51@example.test")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled();
    expect(apiFetchMock.mock.calls[0]?.[0]).toContain("search=tenant");
    expect(apiFetchMock.mock.calls[1]?.[0]).toContain("search=tenant");
    expect(apiFetchMock.mock.calls[1]?.[0]).toContain("offset=50");
  });

  it("shows loading instead of stale results when browser navigation changes the search route", async () => {
    let resolveSearch!: (result: ApiResult<ReturnType<typeof user>[]>) => void;
    const pendingSearch = new Promise<ApiResult<ReturnType<typeof user>[]>>(
      (resolve) => {
        resolveSearch = resolve;
      },
    );
    apiFetchMock
      .mockResolvedValueOnce(success([user(1)]))
      .mockReturnValueOnce(pendingSearch);
    const { rerender } = render(<AdminUsersPage />);

    expect(await screen.findByText("user-1@example.test")).toBeInTheDocument();
    searchState.params = new URLSearchParams("search=next");
    rerender(<AdminUsersPage />);

    expect(
      await screen.findByText("Loading account records…"),
    ).toBeInTheDocument();
    expect(screen.queryByText("user-1@example.test")).not.toBeInTheDocument();

    await act(async () => {
      resolveSearch(success([user(2)]));
    });
    expect(await screen.findByText("user-2@example.test")).toBeInTheDocument();
    expect(apiFetchMock.mock.calls[1]?.[0]).toContain("search=next");
  });

  it("opens the account drawer, switches tabs, and closes it", async () => {
    apiFetchMock
      .mockResolvedValueOnce(success([user(1)]))
      .mockResolvedValueOnce(success(userDetail()))
      .mockResolvedValueOnce(
        success({
          roles: [
            {
              id: "tenant-role-id",
              name: "Tenant",
              description: "Tenant account access",
              isPubliclyAssignable: true,
            },
            {
              id: "moderator-role-id",
              name: "Moderator",
              description: "Moderation access",
              isPubliclyAssignable: false,
            },
          ],
        }),
      )
      .mockResolvedValueOnce(success({ permissions: [] }))
      .mockResolvedValueOnce(
        success({
          permissions: [
            {
              id: "moderation.queue.view",
              name: "View moderation queue",
              category: "moderation",
            },
            {
              id: "admin.users.view",
              name: "View admin users",
              category: "administration",
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        success({
          events: [
            {
              id: "event-1",
              userId: "user-1",
              action: "queue_viewed",
              permissionId: "moderation.queue.view",
              decision: "allow",
              resourceType: "listing",
              resourceId: "listing-1",
              createdAt: "2026-02-02T03:04:05.000Z",
              ipAddress: "192.0.2.1",
              userAgent: "private client detail",
            },
          ],
        }),
      );
    render(<AdminUsersPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Open record" }));
    expect(await screen.findByText("user-1@example.test")).toBeInTheDocument();
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("open");
    expect(showModalMock).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("tab", { name: "Roles" }));
    expect(
      await screen.findByText("Tenant account access"),
    ).toBeInTheDocument();
    expect(screen.getByText("moderation.queue.view")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Privileged platform permissions",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("admin.users.view")).toBeInTheDocument();
    expect(screen.queryByText("192.0.2.1")).not.toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole("tab", { name: "Roles" }), {
      key: "ArrowRight",
    });
    expect(await screen.findByText("queue_viewed")).toBeInTheDocument();
    expect(screen.getByText("Actor: User 1 Example")).toBeInTheDocument();
    expect(apiFetchMock.mock.calls.at(-1)?.[0]).toContain("userId=user-1");

    fireEvent.click(screen.getByRole("button", { name: "Close user record" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("submits user-directory search to the existing API route", async () => {
    apiFetchMock
      .mockResolvedValueOnce(success([]))
      .mockResolvedValueOnce(success([]));
    render(<AdminUsersPage />);

    fireEvent.change(screen.getByLabelText("Search users"), {
      target: { value: "keja@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search accounts" }));

    expect(routerReplace).toHaveBeenCalledWith(
      "/admin/users?search=keja%40example.test",
    );
  });

  it("shows loading and empty states for the account directory", async () => {
    let resolveUsers:
      ((result: ApiResult<ReturnType<typeof user>[]>) => void) | undefined;
    apiFetchMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUsers = resolve;
        }),
    );
    render(<AdminUsersPage />);

    expect(screen.getByText("Loading account records…")).toBeInTheDocument();
    resolveUsers?.(success([]));
    expect(
      await screen.findByText("No accounts match these filters."),
    ).toBeInTheDocument();
  });

  it("retries a failed directory request without changing the current search", async () => {
    apiFetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        message: "Directory unavailable",
      })
      .mockResolvedValueOnce(success([user(1)]));
    render(<AdminUsersPage />);

    expect(
      await screen.findByText("HTTP 503: Directory unavailable"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("user-1@example.test")).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries a missing user record and then renders its profile", async () => {
    apiFetchMock
      .mockResolvedValueOnce(success([user(1)]))
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        message: "User not found",
      })
      .mockResolvedValueOnce(success(userDetail()));
    render(<AdminUsersPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Open record" }));
    expect(
      await screen.findByText("HTTP 404: User not found"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Email verification")).toBeInTheDocument();
  });

  it("shows account roles as unclassified when the Admin role permission is absent", async () => {
    authState.permissions = ["admin.users.view"];
    apiFetchMock
      .mockResolvedValueOnce(success([user(1)]))
      .mockResolvedValueOnce(success(userDetail()));
    render(<AdminUsersPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Open record" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Roles" }));

    expect(
      screen.getByText(/classification is unavailable without/),
    ).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not render raw login identifiers in the user drawer", async () => {
    apiFetchMock
      .mockResolvedValueOnce(success([user(1)]))
      .mockResolvedValueOnce(
        success({
          ...userDetail(),
          loginMethods: [
            {
              provider: "phone",
              identifier: "+254700000000",
              verified: true,
            },
          ],
        }),
      );
    render(<AdminUsersPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Open record" }));
    expect(await screen.findByText("phone: verified")).toBeInTheDocument();
    expect(screen.queryByText("+254700000000")).not.toBeInTheDocument();
  });

  it("does not render sensitive profile fields without the user-view permission", async () => {
    authState.permissions = ["admin.users.suspend"];
    apiFetchMock
      .mockResolvedValueOnce(success([user(1)]))
      .mockResolvedValueOnce(success(userDetail()));
    render(<AdminUsersPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Open record" }));
    expect(await screen.findByText("Email verification")).toBeInTheDocument();
    expect(
      screen.queryByText("Multi-factor authentication"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("user-1@example.test · verified"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Sensitive profile fields are shown only/),
    ).toBeInTheDocument();
  });

  it("gates the Activity endpoint when required audit permissions are absent", async () => {
    authState.permissions = ["admin.users.view", "admin.roles.manage"];
    apiFetchMock
      .mockResolvedValueOnce(success([user(1)]))
      .mockResolvedValueOnce(success(userDetail()));
    render(<AdminUsersPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Open record" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Activity" }));

    expect(
      screen.getByRole("tabpanel", { name: "Activity" }),
    ).toHaveTextContent("admin.roles.manage");
    expect(
      screen.getByRole("tabpanel", { name: "Activity" }),
    ).toHaveTextContent("admin.audit.view");
    expect(apiFetchMock).toHaveBeenCalledTimes(2);
  });

  it("requires a reason, confirms the status change, and refreshes the record and directory", async () => {
    apiFetchMock
      .mockResolvedValueOnce(success([user(1)]))
      .mockResolvedValueOnce(success(userDetail()))
      .mockResolvedValueOnce(success({ accountStatus: "suspended" }))
      .mockResolvedValueOnce(
        success({ ...userDetail(), accountStatus: "suspended" }),
      )
      .mockResolvedValueOnce(
        success([{ ...user(1), accountStatus: "suspended" }]),
      );
    render(<AdminUsersPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Open record" }));
    const suspendButton = await screen.findByRole("button", {
      name: "suspend",
    });
    expect(suspendButton).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Reason for status change"), {
      target: { value: "Policy violation" },
    });
    fireEvent.click(suspendButton);

    expect(window.confirm).toHaveBeenCalledWith(
      "Confirm suspend for user-1@example.test?",
    );
    expect(
      await screen.findByText("Account status update confirmed by the server."),
    ).toBeInTheDocument();
    expect(apiFetchMock.mock.calls[2]?.[0]).toContain("/status");
    expect(apiFetchMock.mock.calls[2]?.[1]).toMatchObject({
      method: "PATCH",
      body: JSON.stringify({ action: "suspend", reason: "Policy violation" }),
    });
    expect(apiFetchMock).toHaveBeenCalledTimes(5);
  });

  it.each([401, 403, 404, 409, 422])(
    "shows the API error for a failed account action (HTTP %i)",
    async (status) => {
      apiFetchMock
        .mockResolvedValueOnce(success([user(1)]))
        .mockResolvedValueOnce(success(userDetail()))
        .mockResolvedValueOnce({
          ok: false,
          status,
          message: "Account action rejected",
        });
      render(<AdminUsersPage />);

      fireEvent.click(
        await screen.findByRole("button", { name: "Open record" }),
      );
      fireEvent.change(
        await screen.findByLabelText("Reason for status change"),
        {
          target: { value: "Policy violation" },
        },
      );
      fireEvent.click(await screen.findByRole("button", { name: "suspend" }));

      expect(
        await screen.findByText(`HTTP ${status}: Account action rejected`),
      ).toBeInTheDocument();
      expect(
        screen.queryByText("Account status update confirmed by the server."),
      ).not.toBeInTheDocument();
    },
  );

  it("does not submit an account action for the signed-in administrator", async () => {
    apiFetchMock
      .mockResolvedValueOnce(success([user(1)]))
      .mockResolvedValueOnce(success({ ...userDetail(), id: "admin-1" }));
    render(<AdminUsersPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Open record" }));
    expect(
      screen.queryByRole("heading", { name: "Account actions" }),
    ).not.toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledTimes(2);
  });

  it("prevents duplicate account-action submissions while the request is pending", async () => {
    let resolveStatus:
      ((result: ApiResult<{ accountStatus: string }>) => void) | undefined;
    apiFetchMock.mockImplementation((path: string) => {
      if (path === "/auth/admin/users?limit=51&offset=0") {
        return Promise.resolve(success([user(1)]));
      }
      if (path === "/auth/admin/users/user-1/status") {
        return new Promise((resolve) => {
          resolveStatus = resolve;
        });
      }
      return Promise.resolve(success(userDetail()));
    });
    render(<AdminUsersPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Open record" }));
    fireEvent.change(await screen.findByLabelText("Reason for status change"), {
      target: { value: "Policy violation" },
    });
    const suspendButton = screen.getByRole("button", { name: "suspend" });
    fireEvent.click(suspendButton);
    expect(suspendButton).toBeDisabled();
    fireEvent.click(suspendButton);
    expect(
      apiFetchMock.mock.calls.filter(([path]) =>
        String(path).endsWith("/status"),
      ),
    ).toHaveLength(1);

    resolveStatus?.(success({ accountStatus: "suspended" }));
    expect(
      await screen.findByText("Account status update confirmed by the server."),
    ).toBeInTheDocument();
  });

  it("does not offer account-status actions on the direct record route for the signed-in Admin", async () => {
    apiFetchMock.mockResolvedValue(
      success({ ...userDetail(), id: "admin-1", email: "admin@example.test" }),
    );
    render(<AdminUserDetailPage />);

    expect(await screen.findByText("admin@example.test")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Change account status" }),
    ).not.toBeInTheDocument();
  });
});
