import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { AuthProvider } from "@/providers/auth-provider";
import ModeratorLayout from "./layout";

const { replace, navigationState } = vi.hoisted(() => ({
  replace: vi.fn(),
  navigationState: { pathname: "/moderator/dashboard" },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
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

function renderWorkspace() {
  return render(
    <AuthProvider>
      <ModeratorLayout />
    </AuthProvider>,
  );
}

describe("Moderator compatibility redirect", () => {
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    replace.mockReset();
    navigationState.pathname = "/moderator/dashboard";
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("redirects legacy workspace access to Central Admin", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ success: true }, 200, "moderator-token"),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            user: {
              id: "moderator-1",
              roles: ["moderator"],
              globalRoles: ["moderator"],
              permissions: ["property.moderate"],
            },
          },
        }),
      );

    renderWorkspace();

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/admin/moderation"),
    );
    expect(screen.queryByText("Moderator workspace")).not.toBeInTheDocument();
  });

  it.each([
    ["/moderator", "/admin/moderation"],
    [
      "/moderator/listings/listing-123",
      "/admin/moderation/listings/listing-123",
    ],
    [
      "/moderator/listings/listing-123/history",
      "/admin/moderation/listings/listing-123/history",
    ],
    ["/moderator/history", "/admin/moderation/history"],
  ])(
    "redirects legacy URL %s to %s without rendering a separate workspace",
    async (legacyPath, canonicalPath) => {
      navigationState.pathname = legacyPath;
      fetchMock
        .mockResolvedValueOnce(
          jsonResponse({ success: true }, 200, "moderator-token"),
        )
        .mockResolvedValueOnce(
          jsonResponse({
            data: {
              user: {
                id: "moderator-1",
                roles: ["moderator"],
                globalRoles: ["moderator"],
                permissions: ["property.moderate"],
              },
            },
          }),
        );

      renderWorkspace();

      await waitFor(() => expect(replace).toHaveBeenCalledWith(canonicalPath));
      expect(screen.queryByText("Moderator workspace")).not.toBeInTheDocument();
    },
  );
});
