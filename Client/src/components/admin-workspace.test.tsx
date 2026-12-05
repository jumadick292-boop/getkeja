import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { AuthProvider } from "@/providers/auth-provider";
import { AdminLayout } from "./admin-workspace";

const { replace, push, navigationState } = vi.hoisted(() => ({
  replace: vi.fn(),
  push: vi.fn(),
  navigationState: { pathname: "/admin" },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push }),
  usePathname: () => navigationState.pathname,
}));

function jsonResponse(body: unknown, status = 200, token?: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      ...(token ? { "x-access-token": token } : {}),
    },
  });
}

function renderAdmin(user: {
  id: string;
  email: string;
  roles: string[];
  globalRoles: string[];
  permissions: string[];
}) {
  const fetchMock = vi.mocked(fetch);
  fetchMock
    .mockResolvedValueOnce(
      jsonResponse({ success: true }, 200, "session-token"),
    )
    .mockResolvedValueOnce(jsonResponse({ data: { user } }));

  return render(
    <AuthProvider>
      <AdminLayout>
        <p>Administrator content</p>
      </AdminLayout>
    </AuthProvider>,
  );
}

describe("administrator workspace authorization and navigation", () => {
  beforeEach(() => {
    replace.mockReset();
    push.mockReset();
    navigationState.pathname = "/admin";
    vi.stubGlobal("fetch", vi.fn<typeof fetch>());
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("redirects an expired or unauthorized session to login", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse({ message: "Refresh session expired" }, 401),
    );

    render(
      <AuthProvider>
        <AdminLayout>
          <p>Administrator content</p>
        </AdminLayout>
      </AuthProvider>,
    );

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByText("Administrator content")).not.toBeInTheDocument();
  });

  it("redirects a moderation-only moderator from Admin root and hides administrator modules", async () => {
    navigationState.pathname = "/admin";
    renderAdmin({
      id: "moderator-1",
      email: "moderator@example.test",
      roles: ["moderator"],
      globalRoles: ["moderator"],
      permissions: ["property.moderate"],
    });

    expect(
      await screen.findByText("Administrator content"),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/admin/moderation"),
    );
    expect(
      screen.getByRole("navigation", { name: "Administrator navigation" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Listing moderation" }),
    ).toHaveAttribute("href", "/admin/moderation");
    expect(
      screen.queryByRole("link", { name: "User management" }),
    ).not.toBeInTheDocument();
  });

  it("gives the canonical administrator all existing Admin destinations", async () => {
    renderAdmin({
      id: "admin-1",
      email: "admin@example.test",
      roles: ["super_admin"],
      globalRoles: ["super_admin"],
      permissions: [
        "property.moderate",
        "admin.users.view",
        "admin.roles.manage",
        "admin.audit.view",
        "rental.operations.view",
        "finance.overview.view",
        "finance.transactions.view",
        "finance.invoices.view",
        "finance.receipts.view",
        "finance.reconciliation.view",
        "finance.deposits.view",
        "finance.audit.view",
        "finance.integrations.view",
      ],
    });

    expect(
      await screen.findByText("Administrator content"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "User management" }),
    ).toHaveAttribute("href", "/admin/users");
    expect(screen.getByRole("link", { name: "Analytics" })).toHaveAttribute(
      "href",
      "/admin/analytics",
    );
    expect(
      screen.getByRole("link", { name: "Roles & permissions" }),
    ).toHaveAttribute("href", "/admin/access");
    expect(
      screen.getByRole("link", { name: "Finance overview" }),
    ).toHaveAttribute("href", "/admin/finance");
    expect(
      screen.getByRole("link", { name: "Rental properties" }),
    ).toHaveAttribute("href", "/admin/rentals/properties");
    expect(
      screen.getByRole("link", { name: "Listing moderation" }),
    ).toHaveAttribute("href", "/admin/moderation");
    expect(
      screen.queryByRole("link", { name: "Moderator dashboard" }),
    ).not.toBeInTheDocument();
  });

  it.each([
    "platform_admin",
    "financial_admin",
    "support_admin",
    "security_admin",
    "compliance_officer",
  ])(
    "does not admit legacy or specialized role %s to the Admin workspace",
    async (role) => {
      renderAdmin({
        id: "noncanonical-admin",
        email: `${role}@example.test`,
        roles: [role],
        globalRoles: [role],
        permissions: [],
      });

      await waitFor(() => expect(replace).toHaveBeenCalledWith("/forbidden"));
      expect(
        screen.queryByRole("navigation", { name: "Administrator navigation" }),
      ).not.toBeInTheDocument();
    },
  );

  it("blocks a moderator from direct Admin user, role and finance URLs", async () => {
    navigationState.pathname = "/admin/users";
    renderAdmin({
      id: "moderator-1",
      email: "moderator@example.test",
      roles: ["moderator"],
      globalRoles: ["moderator"],
      permissions: ["property.moderate"],
    });

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/forbidden"));
    expect(screen.queryByText("Administrator content")).not.toBeInTheDocument();

    replace.mockClear();
    navigationState.pathname = "/admin/finance";
    renderAdmin({
      id: "moderator-1",
      email: "moderator@example.test",
      roles: ["moderator"],
      globalRoles: ["moderator"],
      permissions: ["property.moderate"],
    });
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/forbidden"));
  });

  it("allows staff only the module granted by effective permissions", async () => {
    navigationState.pathname = "/admin/finance/invoices";
    renderAdmin({
      id: "invoice-staff",
      email: "invoice@example.test",
      roles: ["finance_specialist"],
      globalRoles: ["finance_specialist"],
      permissions: ["finance.invoices.view"],
    });

    expect(
      await screen.findByText("Administrator content"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Finance overview" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Invoices" })).toHaveAttribute(
      "href",
      "/admin/finance/invoices",
    );
  });

  it("allows authorized user-management staff to open platform analytics", async () => {
    navigationState.pathname = "/admin/analytics";
    renderAdmin({
      id: "analytics-staff",
      email: "analytics@example.test",
      roles: ["staff"],
      globalRoles: ["staff"],
      permissions: ["admin.users.view"],
    });

    expect(
      await screen.findByText("Administrator content"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Analytics" })).toHaveAttribute(
      "href",
      "/admin/analytics",
    );
    expect(
      screen.queryByRole("link", { name: "Financial audit" }),
    ).not.toBeInTheDocument();
  });

  it("denies staff with no management permissions", async () => {
    renderAdmin({
      id: "staff-without-management-permissions",
      email: "staff@example.test",
      roles: ["staff"],
      globalRoles: ["staff"],
      permissions: [],
    });

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/forbidden"));
    expect(
      screen.queryByRole("navigation", { name: "Administrator navigation" }),
    ).not.toBeInTheDocument();
  });

  it.each([
    "/admin/users/user-123",
    "/admin/analytics",
    "/admin/access",
    "/admin/audit/events/event-123",
    "/admin/rentals/properties/property-123",
    "/admin/moderation/listings/listing-123/history",
    "/admin/finance/transactions/transaction-123",
  ])("blocks nested moderator route %s", async (pathname) => {
    navigationState.pathname = pathname;
    renderAdmin({
      id: "moderator-1",
      email: "moderator@example.test",
      roles: ["moderator"],
      globalRoles: ["moderator"],
      permissions: ["property.moderate"],
    });

    if (pathname === "/admin/moderation/listings/listing-123/history") {
      expect(
        await screen.findByText("Administrator content"),
      ).toBeInTheDocument();
    } else {
      await waitFor(() => expect(replace).toHaveBeenCalledWith("/forbidden"));
      expect(
        screen.queryByText("Administrator content"),
      ).not.toBeInTheDocument();
    }
  });

  it("searches user records through the existing Admin directory route", async () => {
    renderAdmin({
      id: "admin-1",
      email: "admin@example.test",
      roles: ["super_admin"],
      globalRoles: ["super_admin"],
      permissions: ["admin.users.view"],
    });

    const search = await screen.findByRole("searchbox", {
      name: "Search administrator user records",
    });
    screen.getByRole("search");
    fireEvent.change(search, { target: { value: "keja@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(push).toHaveBeenCalledWith(
      "/admin/users?search=keja%40example.test",
    );
  });

  it("opens and closes the administrator navigation drawer on narrow layouts", async () => {
    renderAdmin({
      id: "admin-1",
      email: "admin@example.test",
      roles: ["super_admin"],
      globalRoles: ["super_admin"],
      permissions: ["admin.users.view"],
    });

    const toggle = await screen.findByRole("button", {
      name: "Open administrator navigation",
    });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("navigation", { name: "Administrator navigation" }),
    ).toBeVisible();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.getByRole("button", { name: "Open administrator navigation" }),
    ).toHaveAttribute("aria-expanded", "false");
  });
});
