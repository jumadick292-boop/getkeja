import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { AuthProvider, useAuth } from "@/providers/auth-provider";
import { apiFetch, registerAuth } from "@/lib/api/client";

function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function currentUserResponse(
  user: Partial<{
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    roles: string[];
    globalRoles: string[];
    permissions: string[];
  }> = {},
) {
  return jsonResponse({
    success: true,
    data: {
      user: {
        id: "user-1",
        email: "mod@example.com",
        firstName: "Mod",
        lastName: "User",
        roles: ["moderator"],
        globalRoles: ["moderator"],
        permissions: ["property.moderate", "admin.users.view"],
        ...user,
      },
    },
  });
}

function Consumer() {
  const {
    user,
    accessToken,
    loading,
    login,
    startMfaEnrollment,
    verifyMfaEnrollment,
    requestMfaChallengeCode,
    verifyMfa,
    logout,
    logoutAll,
    isAdmin,
  } = useAuth();
  const [enrollmentToken, setEnrollmentToken] = React.useState("");

  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="user">{user?.id ?? "none"}</span>
      <span data-testid="moderator">
        {String(user?.roles.includes("moderator") ?? false)}
      </span>
      <span data-testid="admin">{String(isAdmin)}</span>
      <span data-testid="token">{accessToken ?? "none"}</span>
      <button
        data-testid="login"
        onClick={() =>
          void login("mod@example.com", "password").then((result) =>
            setEnrollmentToken(result.enrollmentToken ?? ""),
          )
        }
      >
        Login
      </button>
      <button
        data-testid="start-enrollment"
        onClick={() => void startMfaEnrollment(enrollmentToken)}
      >
        Start enrollment
      </button>
      <button
        data-testid="verify-enrollment"
        onClick={() =>
          void verifyMfaEnrollment(enrollmentToken, "method-1", "123456")
        }
      >
        Verify enrollment
      </button>
      <button
        data-testid="request-mfa-code"
        onClick={() => void requestMfaChallengeCode("challenge-1", "sms")}
      >
        Request MFA code
      </button>
      <button
        data-testid="verify-totp"
        onClick={() => void verifyMfa("challenge-1", "123456", "totp")}
      >
        Verify TOTP
      </button>
      <button
        data-testid="verify-recovery"
        onClick={() =>
          void verifyMfa("challenge-1", "ABCD-EFGH", "recovery_codes")
        }
      >
        Verify recovery
      </button>
      <button data-testid="logout" onClick={() => void logout()}>
        Logout
      </button>
      <button data-testid="logout-all" onClick={() => void logoutAll()}>
        Logout all
      </button>
    </div>
  );
}

describe("AuthProvider session foundation", () => {
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    vi.restoreAllMocks();
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    registerAuth(
      () => null,
      async () => null,
    );
  });

  it("does not treat a stale role name as an active global administrator assignment", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ success: true }, 200, {
          "x-access-token": "session-token",
        }),
      )
      .mockResolvedValueOnce(
        currentUserResponse({
          roles: ["super_admin"],
          globalRoles: [],
          permissions: ["admin.roles.manage", "finance.overview.view"],
        }),
      );

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );
    expect(screen.getByTestId("admin")).toHaveTextContent("false");
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    registerAuth(
      () => null,
      async () => null,
    );
  });

  it("restores a valid cookie session and loads authoritative identity once", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { expiresIn: 900 } }, 200, {
          "x-access-token": "restored-token",
        }),
      )
      .mockResolvedValueOnce(currentUserResponse());

    const view = render(
      <React.StrictMode>
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      </React.StrictMode>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("false");
      expect(screen.getByTestId("user")).toHaveTextContent("user-1");
    });
    expect(screen.getByTestId("moderator")).toHaveTextContent("true");
    expect(screen.getByTestId("admin")).toHaveTextContent("false");
    expect(screen.getByTestId("token")).toHaveTextContent("restored-token");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toContain("/auth/refresh");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      credentials: "include",
    });
    expect(fetchMock.mock.calls[0]?.[1]).not.toHaveProperty("body");
    expect(fetchMock.mock.calls[1]?.[0]).toContain("/auth/me");
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      headers: { Authorization: "Bearer restored-token" },
    });

    view.rerender(
      <React.StrictMode>
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      </React.StrictMode>,
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("finishes unauthenticated when the refresh cookie is expired or revoked", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ message: "Invalid or expired refresh token" }, 401),
    );

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );
    expect(screen.getByTestId("user")).toHaveTextContent("none");
    expect(screen.getByTestId("token")).toHaveTextContent("none");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("clears an established session when a later refresh fails", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ success: true }, 200, {
          "x-access-token": "initial-token",
        }),
      )
      .mockResolvedValueOnce(currentUserResponse())
      .mockResolvedValueOnce(
        jsonResponse({ message: "Access token expired" }, 401),
      )
      .mockResolvedValueOnce(jsonResponse({ message: "Session revoked" }, 401));

    let protectedRequest: Promise<unknown> | undefined;
    function RequestTrigger() {
      const { accessToken } = useAuth();
      return (
        <button
          data-testid="protected-request"
          onClick={() => {
            protectedRequest = apiFetch(
              "/protected",
              {},
              accessToken ?? undefined,
            );
          }}
        >
          Protected
        </button>
      );
    }

    render(
      <AuthProvider>
        <Consumer />
        <RequestTrigger />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("user")).toHaveTextContent("user-1"),
    );
    fireEvent.click(screen.getByTestId("protected-request"));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(4);
      expect(screen.getByTestId("user")).toHaveTextContent("none");
      expect(screen.getByTestId("token")).toHaveTextContent("none");
    });
    await protectedRequest;
  });

  it("keeps an MFA-required login unauthenticated until verification succeeds", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ message: "No refresh cookie" }, 401),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            authenticationStatus: "mfa_required",
            challengeId: "challenge-login",
            availableMethods: ["totp", "recovery_codes"],
          },
        }),
      );

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );
    fireEvent.click(screen.getByTestId("login"));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId("user")).toHaveTextContent("none");
    expect(screen.getByTestId("token")).toHaveTextContent("none");
  });

  it("uses the enrollment-token contract and does not establish a session during setup", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ message: "No refresh cookie" }, 401),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          data: {
            authenticationStatus: "mfa_enrollment_required",
            enrollmentToken: "short-lived-enrollment-token",
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          data: {
            method: "totp",
            methodId: "method-1",
            secret: "one-time-secret",
            provisioningUri: "otpauth://totp/test",
            qrCodeDataUrl: "data:image/png;base64,abc",
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { mfaStatus: "enabled" } }),
      );

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );
    fireEvent.click(screen.getByTestId("login"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByTestId("start-enrollment"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(fetchMock.mock.calls[2]?.[0]).toContain(
      "/auth/mfa/enrollment/start",
    );
    expect(fetchMock.mock.calls[2]?.[1]).toMatchObject({
      headers: {
        Authorization: "MFA-Enrollment short-lived-enrollment-token",
      },
    });

    fireEvent.click(screen.getByTestId("verify-enrollment"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    expect(fetchMock.mock.calls[3]?.[0]).toContain(
      "/auth/mfa/enrollment/verify",
    );
    expect(fetchMock.mock.calls[3]?.[1]).toMatchObject({
      headers: {
        Authorization: "MFA-Enrollment short-lived-enrollment-token",
      },
      body: JSON.stringify({ mfaMethodId: "method-1", code: "123456" }),
    });
    expect(screen.getByTestId("user")).toHaveTextContent("none");
    expect(screen.getByTestId("token")).toHaveTextContent("none");
  });

  it("requests a code using the selected SMS MFA challenge method", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ message: "No refresh cookie" }, 401),
      )
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { sent: true } }),
      );

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );
    fireEvent.click(screen.getByTestId("request-mfa-code"));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock.mock.calls[1]?.[0]).toContain(
      "/auth/mfa/challenge/request-code",
    );
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      body: JSON.stringify({ challengeId: "challenge-1", methodType: "sms" }),
    });
  });

  it("loads identity and roles from /auth/me instead of trusting login data", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ message: "No refresh cookie" }, 401),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            data: {
              authenticationStatus: "complete",
              user: { id: "forged", roles: ["moderator"] },
            },
          },
          200,
          { "x-access-token": "landlord-token" },
        ),
      )
      .mockResolvedValueOnce(
        currentUserResponse({
          id: "landlord-1",
          roles: ["landlord"],
          permissions: [],
        }),
      );

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );
    fireEvent.click(screen.getByTestId("login"));

    await waitFor(() =>
      expect(screen.getByTestId("user")).toHaveTextContent("landlord-1"),
    );
    expect(screen.getByTestId("moderator")).toHaveTextContent("false");
    expect(fetchMock.mock.calls[2]?.[0]).toContain("/auth/me");
  });

  it("establishes a session after TOTP using the backend TOTP field", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ message: "No refresh cookie" }, 401),
      )
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { user: {} } }, 200, {
          "x-access-token": "totp-token",
        }),
      )
      .mockResolvedValueOnce(currentUserResponse());

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );
    fireEvent.click(screen.getByTestId("verify-totp"));

    await waitFor(() =>
      expect(screen.getByTestId("user")).toHaveTextContent("user-1"),
    );
    const requestBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(requestBody).toEqual({
      challengeId: "challenge-1",
      methodType: "totp",
      totpCode: "123456",
    });
    expect(screen.getByTestId("token")).toHaveTextContent("totp-token");
  });

  it("submits recovery codes using the backend recoveryCode field", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ message: "No refresh cookie" }, 401),
      )
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { user: {} } }, 200, {
          "x-access-token": "recovery-token",
        }),
      )
      .mockResolvedValueOnce(currentUserResponse());

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );
    fireEvent.click(screen.getByTestId("verify-recovery"));

    await waitFor(() =>
      expect(screen.getByTestId("user")).toHaveTextContent("user-1"),
    );
    const requestBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(requestBody).toEqual({
      challengeId: "challenge-1",
      methodType: "recovery_codes",
      recoveryCode: "ABCD-EFGH",
    });
    expect(requestBody).not.toHaveProperty("code");
  });

  it("does not establish a session after failed MFA verification", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ message: "No refresh cookie" }, 401),
      )
      .mockResolvedValueOnce(
        jsonResponse({ message: "Invalid or already-used recovery code" }, 401),
      );

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );
    fireEvent.click(screen.getByTestId("verify-recovery"));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId("user")).toHaveTextContent("none");
    expect(screen.getByTestId("token")).toHaveTextContent("none");
  });

  it("clears local state when logout fails at the network layer", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ message: "No refresh cookie" }, 401),
      )
      .mockResolvedValueOnce(
        jsonResponse({ success: true }, 200, {
          "x-access-token": "login-token",
        }),
      )
      .mockResolvedValueOnce(currentUserResponse())
      .mockRejectedValueOnce(new Error("offline"));

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );
    fireEvent.click(screen.getByTestId("login"));
    await waitFor(() =>
      expect(screen.getByTestId("user")).toHaveTextContent("user-1"),
    );
    fireEvent.click(screen.getByTestId("logout"));

    await waitFor(() => {
      expect(screen.getByTestId("user")).toHaveTextContent("none");
      expect(screen.getByTestId("token")).toHaveTextContent("none");
    });
  });

  it("calls the supported logout-all endpoint and clears local state", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ success: true }, 200, {
          "x-access-token": "restored-token",
        }),
      )
      .mockResolvedValueOnce(currentUserResponse())
      .mockResolvedValueOnce(jsonResponse({ success: true }));

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("user")).toHaveTextContent("user-1"),
    );
    fireEvent.click(screen.getByTestId("logout-all"));

    await waitFor(() => {
      expect(screen.getByTestId("user")).toHaveTextContent("none");
      expect(screen.getByTestId("token")).toHaveTextContent("none");
    });
    expect(fetchMock.mock.calls[2]?.[0]).toContain("/auth/logout-all");
    expect(fetchMock.mock.calls[2]?.[1]?.method).toBe("POST");
    expect(
      new Headers(fetchMock.mock.calls[2]?.[1]?.headers).get("Authorization"),
    ).toBe("Bearer restored-token");
  });

  it("does not let a refresh completing after logout restore the session", async () => {
    let resolveRefresh!: (response: Response) => void;
    const delayedRefresh = new Promise<Response>((resolve) => {
      resolveRefresh = resolve;
    });
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ success: true }, 200, {
          "x-access-token": "initial-token",
        }),
      )
      .mockResolvedValueOnce(currentUserResponse())
      .mockResolvedValueOnce(jsonResponse({ message: "Expired" }, 401))
      .mockReturnValueOnce(delayedRefresh)
      .mockResolvedValueOnce(jsonResponse({ success: true }))
      .mockResolvedValueOnce(currentUserResponse({ id: "late-user" }));

    let protectedRequest: Promise<unknown> | undefined;
    function RequestTrigger() {
      const { accessToken } = useAuth();
      return (
        <button
          data-testid="protected-request"
          onClick={() => {
            protectedRequest = apiFetch(
              "/protected",
              {},
              accessToken ?? undefined,
            );
          }}
        >
          Protected
        </button>
      );
    }

    render(
      <AuthProvider>
        <Consumer />
        <RequestTrigger />
      </AuthProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("user")).toHaveTextContent("user-1"),
    );
    fireEvent.click(screen.getByTestId("protected-request"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    fireEvent.click(screen.getByTestId("logout"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5));

    resolveRefresh(
      jsonResponse({ success: true }, 200, { "x-access-token": "late-token" }),
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(6));
    await protectedRequest;

    expect(screen.getByTestId("user")).toHaveTextContent("none");
    expect(screen.getByTestId("token")).toHaveTextContent("none");
  });
});
