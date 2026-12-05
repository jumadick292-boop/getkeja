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
import AdminAuditPage from "./page";

const { apiFetchMock, authState } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
  authState: {
    id: "admin-1",
    roles: ["platform_operator"],
    permissions: ["admin.roles.manage", "admin.audit.view"],
  },
}));
const ACTOR_ID = "11111111-1111-4111-8111-111111111111";
const SESSION_ID = "22222222-2222-4222-8222-222222222222";
const RESOURCE_ID = "33333333-3333-4333-8333-333333333333";
const ORGANIZATION_ID = "44444444-4444-4444-8444-444444444444";

vi.mock("@/lib/api/client", () => ({
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
}));

vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => ({ user: authState }),
}));

function success<T>(data: T): ApiResult<T> {
  return { ok: true, data, status: 200 };
}

function failure(status: number): ApiResult<never> {
  return {
    ok: false,
    status,
    message: `Failure ${status}`,
  };
}

function auditEvent(id: string, values: Record<string, unknown> = {}) {
  return {
    id,
    userId: "actor-1",
    sessionId: "session-1",
    organizationId: "org-1",
    decision: "allow",
    permissionId: "admin.roles.manage",
    action: "role_updated",
    resourceType: "role",
    resourceId: "role-1",
    createdAt: "2026-03-01T10:00:00.000Z",
    metadata: {
      action: "role_updated",
      roleId: "role-1",
      permissionId: "admin.roles.manage",
      password: "do-not-render",
      accessToken: "secret-token",
      recoveryCode: "recovery-secret",
      changes: { email: "private@example.test" },
      ...values,
    },
  };
}

describe("Admin audit and activity workspace", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    authState.permissions = ["admin.roles.manage", "admin.audit.view"];
  });

  afterEach(() => {
    cleanup();
  });

  it("loads real authorization events, expands details, and excludes sensitive metadata", async () => {
    apiFetchMock.mockResolvedValue(
      success({ events: [auditEvent("event-1")] }),
    );
    render(<AdminAuditPage />);

    expect(
      await screen.findByText("role_updated", { selector: "td" }),
    ).toBeInTheDocument();
    expect(apiFetchMock.mock.calls[0]?.[0]).toBe(
      "/auth/admin/audit?limit=51&offset=0",
    );

    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    const details = screen.getByRole("region", {
      name: "Details for role_updated",
    });
    expect(within(details).getByText("Actor account ID")).toBeInTheDocument();
    expect(within(details).getByText("role-1")).toBeInTheDocument();
    expect(
      within(details).queryByText("do-not-render"),
    ).not.toBeInTheDocument();
    expect(within(details).queryByText("secret-token")).not.toBeInTheDocument();
    expect(
      within(details).queryByText("recovery-secret"),
    ).not.toBeInTheDocument();
    expect(
      within(details).queryByText("private@example.test"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /delete|edit|replay/i }),
    ).toBeNull();
    expect(
      within(details).getByText("Safe metadata fields"),
    ).toBeInTheDocument();
    expect(within(details).getByText("permissionId")).toBeInTheDocument();
    expect(within(details).getAllByText("admin.roles.manage")).toHaveLength(2);
  });

  it("applies only supported query filters and resets pagination", async () => {
    apiFetchMock.mockImplementation((path: string) => {
      const offset = new URLSearchParams(path.split("?")[1]).get("offset");
      return Promise.resolve(
        success({
          events: offset === "0" ? [auditEvent("event-1")] : [],
        }),
      );
    });
    render(<AdminAuditPage />);
    await screen.findByText("role_updated", { selector: "td" });

    fireEvent.change(screen.getByLabelText("Actor user ID"), {
      target: { value: ACTOR_ID },
    });
    fireEvent.change(screen.getByLabelText("Session ID"), {
      target: { value: SESSION_ID },
    });
    fireEvent.change(screen.getByLabelText("Action"), {
      target: { value: "role_updated" },
    });
    fireEvent.change(screen.getByLabelText("Permission ID"), {
      target: { value: "admin.roles.manage" },
    });
    fireEvent.change(screen.getByLabelText("Outcome"), {
      target: { value: "deny" },
    });
    fireEvent.change(screen.getByLabelText("Resource type"), {
      target: { value: "role" },
    });
    fireEvent.change(screen.getByLabelText("Target resource ID"), {
      target: { value: RESOURCE_ID },
    });
    fireEvent.change(screen.getByLabelText("Organization ID"), {
      target: { value: ORGANIZATION_ID },
    });
    fireEvent.change(screen.getByLabelText("From"), {
      target: { value: "2026-03-01T00:00" },
    });
    fireEvent.change(screen.getByLabelText("To"), {
      target: { value: "2026-03-02T00:00" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));

    await waitFor(() => {
      expect(apiFetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining(`userId=${ACTOR_ID}`),
      );
    });
    const requestedUrl = String(apiFetchMock.mock.calls.at(-1)?.[0]);
    const params = new URLSearchParams(requestedUrl.split("?")[1]);
    expect(params.get("sessionId")).toBe(SESSION_ID);
    expect(params.get("action")).toBe("role_updated");
    expect(params.get("permissionId")).toBe("admin.roles.manage");
    expect(params.get("decision")).toBe("deny");
    expect(params.get("resourceType")).toBe("role");
    expect(params.get("resourceId")).toBe(RESOURCE_ID);
    expect(params.get("organizationId")).toBe(ORGANIZATION_ID);
    expect(params.get("fromDate")).toBe(
      new Date("2026-03-01T00:00").toISOString(),
    );
    expect(params.get("toDate")).toBe(
      new Date("2026-03-02T00:00").toISOString(),
    );
    expect(params.get("offset")).toBe("0");
  });

  it("paginates using the sentinel event without requiring an unsupported total count", async () => {
    const firstPage = Array.from({ length: 51 }, (_, index) =>
      auditEvent(`event-${index}`),
    );
    apiFetchMock.mockImplementation((path: string) => {
      const offset = new URLSearchParams(path.split("?")[1]).get("offset");
      return Promise.resolve(
        success({
          events:
            offset === "0"
              ? firstPage
              : [{ ...auditEvent("next-event"), action: "next-page-action" }],
        }),
      );
    });
    render(<AdminAuditPage />);

    expect(await screen.findByText("50 events")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => {
      expect(apiFetchMock).toHaveBeenLastCalledWith(
        "/auth/admin/audit?limit=51&offset=50",
      );
    });
    expect(
      await screen.findByText("next-page-action", { selector: "td" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Showing 51–51")).toBeInTheDocument();
  });

  it("renders a clear empty state and allows retry after an API error", async () => {
    apiFetchMock
      .mockResolvedValueOnce(failure(503))
      .mockResolvedValueOnce(success({ events: [] }));
    render(<AdminAuditPage />);

    expect(
      await screen.findByText("HTTP 503: Failure 503"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(
      await screen.findByText(/No authorization events match these filters/),
    ).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledTimes(2);
  });

  it("reports a malformed successful response instead of treating it as empty", async () => {
    apiFetchMock.mockResolvedValue(success({ events: {} }));
    render(<AdminAuditPage />);

    expect(
      await screen.findByText(
        "The Admin audit API returned an unexpected response.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/No authorization events match/)).toBeNull();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it.each([401, 403, 404, 409, 422])(
    "keeps HTTP %i visible as an API outcome",
    async (status) => {
      apiFetchMock.mockResolvedValue(failure(status));
      render(<AdminAuditPage />);
      expect(
        await screen.findByText(`HTTP ${status}: Failure ${status}`),
      ).toBeInTheDocument();
    },
  );

  it("loads audit data with audit permission without requiring role management", async () => {
    authState.permissions = ["admin.audit.view"];
    apiFetchMock.mockResolvedValue(success({ events: [] }));
    render(<AdminAuditPage />);

    expect(
      await screen.findByText(/No authorization events match these filters/),
    ).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith(
      "/auth/admin/audit?limit=51&offset=0",
    );
  });
});
