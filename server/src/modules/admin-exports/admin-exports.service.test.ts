import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createAuthorizationAuditEvent: vi.fn(),
  getAuthorizationAuditEvents: vi.fn(),
  hasPermission: vi.fn(),
  hasPlatformRole: vi.fn(),
  analyticsOverview: vi.fn(),
  listUsers: vi.fn(),
}));

vi.mock("../auth/auth.repository.js", () => ({
  createAuthorizationAuditEvent: mocks.createAuthorizationAuditEvent,
  getAuthorizationAuditEvents: mocks.getAuthorizationAuditEvents,
}));
vi.mock("../auth/authorization.service.js", () => ({
  hasPermission: mocks.hasPermission,
  hasPlatformRole: mocks.hasPlatformRole,
}));
vi.mock("../auth/account.service.js", () => ({
  listUsers: mocks.listUsers,
}));
vi.mock("../admin-finance/admin-finance.repository.js", () => ({}));
vi.mock("../admin-analytics/admin-analytics.repository.js", () => ({
  overview: mocks.analyticsOverview,
}));
vi.mock("../rental-admin/rental-admin.repository.js", () => ({}));
vi.mock("../profile/profile.service.js", () => ({}));
vi.mock("./admin-exports.repository.js", () => ({}));

import * as service from "./admin-exports.service.js";
import type { ExportRequest } from "./admin-exports.schema.js";

const requestMeta = { ipAddress: "127.0.0.1", userAgent: "test-client" };

describe("admin export service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createAuthorizationAuditEvent.mockResolvedValue({});
    mocks.hasPermission.mockResolvedValue(true);
    mocks.hasPlatformRole.mockResolvedValue(false);
  });

  it("rejects unauthorized exports and records the denied attempt", async () => {
    mocks.hasPermission.mockResolvedValue(false);
    const request: ExportRequest = {
      report: "transactions",
      format: "csv",
      filters: {},
    };

    await expect(
      service.createExport({ id: "admin-1" }, request, requestMeta),
    ).rejects.toMatchObject({ status: 403 });

    expect(mocks.createAuthorizationAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "admin_export",
        permission: "finance.transactions.view",
        allowed: false,
        metadata: expect.objectContaining({
          report: "transactions",
          format: "csv",
          status: "denied",
        }),
      }),
    );
    expect(mocks.listUsers).not.toHaveBeenCalled();
  });

  it("applies filters, excludes fields outside the report schema and audits completion", async () => {
    mocks.listUsers.mockResolvedValue([
      {
        id: "user-1",
        email: "person@example.test",
        firstName: "Test",
        lastName: "Person",
        accountStatus: "active",
        emailVerified: true,
        phoneVerified: false,
        createdAt: new Date("2025-01-02T00:00:00Z"),
        passwordHash: "never-export-this",
        mfaSecret: "never-export-this-either",
      },
    ]);
    const request: ExportRequest = {
      report: "users",
      format: "csv",
      filters: { search: "person@example.test" },
    };

    const result = await service.createExport(
      { id: "admin-1" },
      request,
      requestMeta,
    );
    const content = result.content.toString("utf8");

    expect(mocks.listUsers).toHaveBeenCalledWith(
      expect.objectContaining({
        search: "person@example.test",
        limit: 100,
        offset: 0,
      }),
    );
    expect(content).toContain("person@example.test");
    expect(content).not.toContain("never-export-this");
    expect(content).not.toContain("mfaSecret");
    expect(result.filename).toMatch(/^get-keja-users-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(mocks.createAuthorizationAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        allowed: true,
        metadata: expect.objectContaining({
          report: "users",
          status: "completed",
          rowCount: 1,
        }),
      }),
    );
  });

  it("rejects an invalid module filter before querying records", async () => {
    const request: ExportRequest = {
      report: "transactions",
      format: "csv",
      filters: { status: "not-a-transaction-status" },
    };

    await expect(
      service.createExport({ id: "admin-1" }, request, requestMeta),
    ).rejects.toMatchObject({ status: 400 });
    expect(mocks.hasPermission).not.toHaveBeenCalled();
  });

  it("passes the selected date range to platform analytics", async () => {
    mocks.analyticsOverview.mockResolvedValue({
      totals: { registeredUsers: 4 },
    });

    await service.createExport(
      { id: "admin-1" },
      {
        report: "platform-overview",
        format: "csv",
        filters: { fromDate: "2025-01-01", toDate: "2025-01-31" },
      },
      requestMeta,
    );

    expect(mocks.analyticsOverview).toHaveBeenCalledWith({
      fromDate: "2025-01-01",
      toDate: "2025-01-31",
    });
  });

  it("rejects exports exceeding the 5,000-row cap", async () => {
    mocks.listUsers.mockImplementation(({ limit }: { limit: number }) =>
      Promise.resolve(
        Array.from({ length: limit }, (_, index) => ({ id: `user-${index}` })),
      ),
    );

    await expect(
      service.createExport(
        { id: "admin-1" },
        { report: "users", format: "csv", filters: {} },
        requestMeta,
      ),
    ).rejects.toMatchObject({ status: 413 });

    expect(mocks.listUsers).toHaveBeenCalledTimes(51);
    expect(mocks.createAuthorizationAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        allowed: true,
        metadata: expect.objectContaining({ status: "failed" }),
      }),
    );
  });
});
