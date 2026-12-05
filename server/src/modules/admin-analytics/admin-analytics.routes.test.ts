import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAuth: vi.fn(),
  requirePermission: vi.fn(),
  validate: vi.fn(),
}));

vi.mock("../auth/authorization.middleware.js", () => ({
  requireAuth: mocks.requireAuth,
  requirePermission: mocks.requirePermission,
}));
vi.mock("../../middleware/validate.js", () => ({
  validate: mocks.validate,
}));

import { createAdminAnalyticsRouter } from "./admin-analytics.routes.js";
import { createAdminFinanceRouter } from "../admin-finance/admin-finance.routes.js";

describe("admin analytics route authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAuth.mockReturnValue(
      (_req: unknown, _res: unknown, next: () => void) => next(),
    );
    mocks.requirePermission.mockImplementation(
      () => (_req: unknown, _res: unknown, next: () => void) => next(),
    );
    mocks.validate.mockReturnValue(
      (_req: unknown, _res: unknown, next: () => void) => next(),
    );
  });

  it("requires admin user visibility for platform analytics", () => {
    createAdminAnalyticsRouter();
    expect(mocks.requirePermission).toHaveBeenCalledWith("admin.users.view");
  });

  it("requires finance overview permission for payment trends", () => {
    createAdminFinanceRouter();
    expect(mocks.requirePermission).toHaveBeenCalledWith(
      "finance.overview.view",
    );
  });
});
