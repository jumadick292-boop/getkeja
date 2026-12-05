import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ApiResult } from "@/lib/api/client";
import AdminAccessPage from "./page";

const { apiFetchMock, authState } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
  authState: {
    id: "admin-1",
    roles: ["platform_operator"],
    permissions: ["admin.roles.manage", "admin.permissions.manage"],
  },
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

function role(
  id: string,
  name = id,
  values: Partial<{
    isSystem: boolean;
    isPubliclyAssignable: boolean;
  }> = {},
) {
  return {
    id,
    name,
    description: `${name} description`,
    isSystem: values.isSystem ?? false,
    isPubliclyAssignable: values.isPubliclyAssignable ?? false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
  };
}

function permission(
  id: string,
  category = "admin",
  values: Partial<{ isSystem: boolean }> = {},
) {
  return {
    id,
    name: id.replaceAll(".", " "),
    description: `${id} description`,
    category,
    isSystem: values.isSystem ?? id.startsWith("admin."),
  };
}

function mockAccessData(
  options: {
    roles?: ReturnType<typeof role>[];
    permissions?: ReturnType<typeof permission>[];
    assignments?: Record<string, string[]>;
  } = {},
) {
  const roles = options.roles ?? [role("support_agent", "Support agent")];
  const permissions = options.permissions ?? [
    permission("admin.roles.manage"),
    permission("listing.review", "moderation", { isSystem: false }),
  ];
  const assignments = options.assignments ?? { support_agent: [] };
  apiFetchMock.mockImplementation((path: string, init?: RequestInit) => {
    if (path === "/auth/admin/roles") {
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as {
          id: string;
          name: string;
          description: string | null;
          isSystem: boolean;
          isPubliclyAssignable: boolean;
        };
        return Promise.resolve(success({ role: role(body.id, body.name) }));
      }
      return Promise.resolve(success({ roles }));
    }
    if (path === "/auth/admin/permissions") {
      return Promise.resolve(success({ permissions }));
    }
    const match = String(path).match(
      /^\/auth\/admin\/roles\/([^/]+)\/permissions$/,
    );
    if (match) {
      if (init?.method === "PUT") {
        const body = JSON.parse(String(init.body)) as {
          permissionIds: string[];
        };
        return Promise.resolve(
          success({ success: true, permissionIds: body.permissionIds }),
        );
      }
      return Promise.resolve(
        success({
          permissions: (assignments[decodeURIComponent(match[1]!)] ?? []).map(
            (id) =>
              permissions.find((item) => item.id === id) ?? permission(id),
          ),
        }),
      );
    }
    if (
      typeof path === "string" &&
      path.startsWith("/auth/admin/roles/") &&
      init?.method === "PATCH"
    ) {
      const body = JSON.parse(String(init.body)) as {
        name: string;
        description: string | null;
      };
      return Promise.resolve(
        success({
          role: {
            ...roles[0],
            name: body.name,
            description: body.description,
          },
        }),
      );
    }
    return Promise.resolve(success({ success: true }));
  });
}

describe("Admin role and permission workspace", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.open = true;
      },
    });
    Object.defineProperty(HTMLDialogElement.prototype, "close", {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.open = false;
      },
    });
    authState.id = "admin-1";
    authState.roles = ["platform_operator"];
    authState.permissions = ["admin.roles.manage", "admin.permissions.manage"];
    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("loads the role directory, searches by role name or ID, and opens role details", async () => {
    mockAccessData({
      roles: [
        role("support_agent", "Support agent"),
        role("listing_reviewer", "Listing reviewer"),
      ],
      assignments: {
        support_agent: ["listing.review"],
        listing_reviewer: [],
      },
    });
    render(<AdminAccessPage />);

    expect(
      await screen.findByRole("heading", { name: "Support agent" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText("Support agent description").length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("listing review").length).toBeGreaterThan(0);
    expect(screen.getByText("1 permissions")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search roles" }), {
      target: { value: "listing_reviewer" },
    });
    expect(
      screen.getByRole("button", { name: /Listing reviewer/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Support agent/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Listing reviewer/ }));
    expect(
      await screen.findByRole("heading", { name: "Listing reviewer" }),
    ).toBeInTheDocument();
  });

  it("groups permissions by actual API category and renders descriptions and assignment state", async () => {
    mockAccessData({
      permissions: [
        permission("listing.review", "moderation", { isSystem: false }),
        permission("admin.roles.manage", "admin"),
      ],
      assignments: { support_agent: ["admin.roles.manage"] },
    });
    render(<AdminAccessPage />);

    expect(
      await screen.findByRole("group", { name: "admin" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: "moderation" }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("group", { name: "admin" })).getByText(
        "Assigned",
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("group", { name: "moderation" }))
        .getByRole("checkbox", { name: /listing review/ })
        .closest("label"),
    ).toHaveTextContent("listing.review description");
  });

  it("requires permission-management permission for permission controls", async () => {
    authState.permissions = ["admin.roles.manage"];
    mockAccessData();
    render(<AdminAccessPage />);

    expect(await screen.findByText(/changes require/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Save permission set" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create role" })).toBeEnabled();
  });

  it.each([401, 403])(
    "shows a role-directory authorization failure (HTTP %i) and provides retry",
    async (status) => {
      apiFetchMock.mockImplementation((path: string) => {
        if (path === "/auth/admin/roles") {
          return Promise.resolve({
            ok: false,
            status,
            message: status === 401 ? "Authentication required" : "Forbidden",
          });
        }
        return Promise.resolve(success({ permissions: [] }));
      });
      render(<AdminAccessPage />);

      expect(
        await screen.findByText(
          `HTTP ${status}: ${status === 401 ? "Authentication required" : "Forbidden"}`,
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", {
          name: "Retry role and permission data",
        }),
      ).toBeEnabled();
    },
  );

  it("shows a forbidden response from the role detail endpoint and keeps edits disabled", async () => {
    apiFetchMock.mockImplementation((path: string) => {
      if (path === "/auth/admin/roles") {
        return Promise.resolve(success({ roles: [role("support_agent")] }));
      }
      if (path === "/auth/admin/permissions") {
        return Promise.resolve(
          success({ permissions: [permission("listing.review")] }),
        );
      }
      return Promise.resolve({
        ok: false,
        status: 403,
        message: "Insufficient permissions",
      });
    });
    render(<AdminAccessPage />);

    expect(
      await screen.findByText(
        /support_agent: HTTP 403: Insufficient permissions/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Retry role and permission data" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Save permission set" }),
    ).not.toBeInTheDocument();
  });

  it("updates role metadata only after confirmation and server success", async () => {
    mockAccessData();
    render(<AdminAccessPage />);

    const metadataForm = (
      await screen.findByRole("heading", {
        name: "Role metadata",
      })
    ).closest("form")!;
    const nameInput = within(metadataForm).getByLabelText("Name");
    fireEvent.change(nameInput, { target: { value: "Support lead" } });
    expect(nameInput).toHaveValue("Support lead");
    fireEvent.click(screen.getByRole("button", { name: "Save role details" }));
    expect(window.confirm).toHaveBeenCalledWith(
      "Save metadata changes for Support agent?",
    );
    expect(
      await screen.findByText("Role details were updated by the server."),
    ).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith(
      "/auth/admin/roles/support_agent",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          name: "Support lead",
          description: "Support agent description",
        }),
      }),
    );
    expect(
      screen.getByRole("heading", { name: "Support lead" }),
    ).toBeInTheDocument();
  });

  it("does not submit metadata changes when confirmation is cancelled", async () => {
    vi.mocked(window.confirm).mockReturnValue(false);
    mockAccessData();
    render(<AdminAccessPage />);

    const metadataForm = (
      await screen.findByRole("heading", { name: "Role metadata" })
    ).closest("form")!;
    fireEvent.change(within(metadataForm).getByLabelText("Name"), {
      target: { value: "Support lead" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save role details" }));

    await waitFor(() => {
      expect(
        apiFetchMock.mock.calls.some(
          ([path, init]) =>
            path === "/auth/admin/roles/support_agent" &&
            (init as RequestInit | undefined)?.method === "PATCH",
        ),
      ).toBe(false);
    });
    expect(
      screen.queryByText("Role details were updated by the server."),
    ).not.toBeInTheDocument();
  });

  it.each([404, 409, 422])(
    "shows metadata update failure HTTP %i without success",
    async (status) => {
      mockAccessData();
      apiFetchMock.mockImplementation((path: string, init?: RequestInit) => {
        if (path === "/auth/admin/roles") {
          return Promise.resolve(
            success({ roles: [role("support_agent", "Support agent")] }),
          );
        }
        if (path === "/auth/admin/permissions") {
          return Promise.resolve(success({ permissions: [] }));
        }
        if (path === "/auth/admin/roles/support_agent/permissions") {
          return Promise.resolve(success({ permissions: [] }));
        }
        if (
          path === "/auth/admin/roles/support_agent" &&
          init?.method === "PATCH"
        ) {
          return Promise.resolve({
            ok: false,
            status,
            message: "Role update rejected",
          });
        }
        return Promise.resolve(success({ success: true }));
      });
      render(<AdminAccessPage />);

      const metadataForm = (
        await screen.findByRole("heading", { name: "Role metadata" })
      ).closest("form")!;
      fireEvent.change(within(metadataForm).getByLabelText("Name"), {
        target: { value: "Support lead" },
      });
      fireEvent.click(
        screen.getByRole("button", { name: "Save role details" }),
      );
      expect(
        await screen.findByText(`HTTP ${status}: Role update rejected`),
      ).toBeInTheDocument();
      expect(
        screen.queryByText("Role details were updated by the server."),
      ).not.toBeInTheDocument();
    },
  );

  it("updates a permission set after explicit confirmation", async () => {
    mockAccessData({
      permissions: [
        permission("listing.review", "moderation", { isSystem: false }),
      ],
    });
    render(<AdminAccessPage />);

    const checkbox = await screen.findByRole("checkbox", {
      name: /listing review/,
    });
    fireEvent.click(checkbox);
    fireEvent.click(
      screen.getByRole("button", { name: "Save permission set" }),
    );

    expect(window.confirm).toHaveBeenCalledWith(
      "Replace the assigned permission set for Support agent?",
    );
    expect(
      await screen.findByText("Role permissions were updated by the server."),
    ).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith(
      "/auth/admin/roles/support_agent/permissions",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ permissionIds: ["listing.review"] }),
      }),
    );
  });

  it("shows a permission update conflict and does not claim success", async () => {
    apiFetchMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === "/auth/admin/roles") {
        return Promise.resolve(success({ roles: [role("support_agent")] }));
      }
      if (path === "/auth/admin/permissions") {
        return Promise.resolve(
          success({
            permissions: [
              permission("listing.review", "moderation", { isSystem: false }),
            ],
          }),
        );
      }
      if (path === "/auth/admin/roles/support_agent/permissions") {
        if (init?.method === "PUT") {
          return Promise.resolve({
            ok: false,
            status: 409,
            message: "Permission set changed",
          });
        }
        return Promise.resolve(success({ permissions: [] }));
      }
      return Promise.resolve(success({ success: true }));
    });
    render(<AdminAccessPage />);

    fireEvent.click(
      await screen.findByRole("checkbox", { name: /listing review/ }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Save permission set" }),
    );
    expect(
      await screen.findByText("HTTP 409: Permission set changed"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Role permissions were updated by the server."),
    ).not.toBeInTheDocument();
  });

  it("prevents removing the final configured role-management permission", async () => {
    mockAccessData({
      permissions: [permission("admin.roles.manage")],
      assignments: { support_agent: ["admin.roles.manage"] },
    });
    render(<AdminAccessPage />);

    expect(
      await screen.findByRole("checkbox", { name: /admin roles manage/ }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Save permission set" }),
    ).toBeDisabled();
  });

  it("disables editing a role assigned to the signed-in administrator", async () => {
    authState.roles = ["support_agent"];
    mockAccessData();
    render(<AdminAccessPage />);

    expect(
      await screen.findByText(/assigned to your current account/),
    ).toBeInTheDocument();
    const metadataForm = screen
      .getByRole("heading", {
        name: "Role metadata",
      })
      .closest("form")!;
    expect(within(metadataForm).getByLabelText("Name")).toBeDisabled();
    expect(
      screen.getByRole("checkbox", { name: /listing review/ }),
    ).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: "Save role details" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Save permission set" }),
    ).not.toBeInTheDocument();
  });

  it("creates only non-system, non-public roles through the supported API", async () => {
    mockAccessData();
    render(<AdminAccessPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Create role" }));
    const createDialog = await screen.findByRole("dialog", {
      name: "Create role",
    });
    fireEvent.change(createDialog.querySelector("input")!, {
      target: { value: "auditor_role" },
    });
    fireEvent.change(createDialog.querySelectorAll("input")[1]!, {
      target: { value: "Auditor" },
    });
    vi.mocked(window.confirm).mockReturnValue(true);
    fireEvent.click(
      screen.getAllByRole("button", { name: "Create role" }).at(-1)!,
    );

    await waitFor(() => {
      expect(apiFetchMock).toHaveBeenCalledWith(
        "/auth/admin/roles",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            id: "auditor_role",
            name: "Auditor",
            description: null,
            isSystem: false,
            isPubliclyAssignable: false,
          }),
        }),
      );
    });
    expect(
      await screen.findByText("Role created by the server."),
    ).toBeInTheDocument();
  });

  it("does not present malformed role data as an empty directory", async () => {
    apiFetchMock.mockImplementation((path: string) => {
      if (path === "/auth/admin/roles") {
        return Promise.resolve(success({ roles: {} }));
      }
      if (path === "/auth/admin/permissions") {
        return Promise.resolve(success({ permissions: [] }));
      }
      return Promise.resolve(success({ permissions: [] }));
    });
    render(<AdminAccessPage />);

    expect(
      await screen.findByText(
        "The Admin roles API returned an unexpected response.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Role and permission details are unavailable. Retry the request to review current data.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("No roles were returned by the API."),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Retry role and permission data" }),
    ).toBeInTheDocument();
  });
});
