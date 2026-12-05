"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { apiFetch, refreshAuthSession, registerAuth } from "@/lib/api/client";

export type AuthUser = {
  id: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  roles: string[];
  globalRoles: string[];
  permissions?: string[];
};

type LoginResult = {
  status: string;
  challengeId?: string;
  availableMethods?: string[];
  enrollmentToken?: string;
  error?: string;
};

type MfaEnrollment = {
  method: string;
  methodId: string;
  provisioningUri?: string;
  qrCodeDataUrl?: string;
  secret?: string;
};

type MfaOperationResult<T> = {
  ok: boolean;
  data?: T;
  error?: string;
};

type Ctx = {
  user: AuthUser | null;
  accessToken: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  startMfaEnrollment: (
    enrollmentToken: string,
  ) => Promise<MfaOperationResult<MfaEnrollment>>;
  verifyMfaEnrollment: (
    enrollmentToken: string,
    mfaMethodId: string,
    code: string,
  ) => Promise<MfaOperationResult<unknown>>;
  requestMfaChallengeCode: (
    challengeId: string,
    methodType: string,
  ) => Promise<MfaOperationResult<unknown>>;
  verifyMfa: (
    challengeId: string,
    code: string,
    methodType?: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  isModerator: boolean;
  isAdmin: boolean;
};

type CurrentUserResponse = {
  data?: {
    user?: {
      id?: string;
      email?: string;
      firstName?: string;
      lastName?: string;
      roles?: string[];
      globalRoles?: string[];
      permissions?: string[];
    };
  };
};

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
const AuthContext = createContext<Ctx | null>(null);

async function postMfaRequest<T>(
  path: string,
  body: Record<string, string>,
  enrollmentToken?: string,
): Promise<MfaOperationResult<T>> {
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(enrollmentToken
          ? { Authorization: `MFA-Enrollment ${enrollmentToken}` }
          : {}),
      },
      body: JSON.stringify(body),
    });
    const json = (await response.json().catch(() => null)) as {
      data?: T;
      message?: string;
    } | null;
    if (!response.ok) {
      return {
        ok: false,
        error: json?.message ?? response.statusText,
      };
    }
    if (!json || !("data" in json)) {
      return {
        ok: false,
        error: "The MFA API returned an unexpected response",
      };
    }
    return { ok: true, data: json.data };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "MFA request failed",
    };
  }
}

async function fetchCurrentUser(
  token: string,
): Promise<{ user: AuthUser | null; error?: string }> {
  const response = await fetch(`${API_BASE}/auth/me`, {
    credentials: "include",
    headers: { Authorization: `Bearer ${token}` },
  });
  const json = (await response.json().catch(() => null)) as
    CurrentUserResponse | { message?: string } | null;
  if (!response.ok) {
    return {
      user: null,
      error:
        json && "message" in json
          ? json.message
          : response.statusText || "Unable to verify session",
    };
  }

  const user = (json as CurrentUserResponse | null)?.data?.user;
  if (
    !user?.id ||
    !Array.isArray(user.roles) ||
    !Array.isArray(user.globalRoles)
  ) {
    return { user: null, error: "Current-user response was incomplete" };
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      roles: user.roles,
      globalRoles: user.globalRoles,
      permissions: Array.isArray(user.permissions) ? user.permissions : [],
    },
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const accessTokenRef = useRef<string | null>(null);
  const authEpoch = useRef(0);
  const authDisabled = useRef(false);
  const mounted = useRef(false);
  const startupPromise = useRef<Promise<string | null> | null>(null);

  const clearSession = useCallback(() => {
    accessTokenRef.current = null;
    setAccessToken(null);
    setUser(null);
  }, []);

  const establishSession = useCallback(
    (token: string, currentUser: AuthUser) => {
      accessTokenRef.current = token;
      setAccessToken(token);
      setUser(currentUser);
      authDisabled.current = false;
    },
    [],
  );

  const refresh = useCallback(async (): Promise<string | null> => {
    if (authDisabled.current) return null;

    const requestEpoch = authEpoch.current;
    try {
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) {
        if (requestEpoch === authEpoch.current) {
          authDisabled.current = true;
          clearSession();
        }
        return null;
      }

      const token = response.headers.get("x-access-token");
      if (!token) {
        if (requestEpoch === authEpoch.current) {
          authDisabled.current = true;
          clearSession();
        }
        return null;
      }

      const result = await fetchCurrentUser(token);
      if (
        !result.user ||
        requestEpoch !== authEpoch.current ||
        authDisabled.current ||
        !mounted.current
      ) {
        if (requestEpoch === authEpoch.current && !result.user) {
          authDisabled.current = true;
          clearSession();
        }
        return null;
      }

      establishSession(token, result.user);
      return token;
    } catch {
      if (requestEpoch === authEpoch.current) {
        authDisabled.current = true;
        clearSession();
      }
      return null;
    }
  }, [clearSession, establishSession]);

  useEffect(() => {
    mounted.current = true;
    const unregister = registerAuth(() => accessTokenRef.current, refresh);

    if (!startupPromise.current) {
      startupPromise.current = refreshAuthSession();
    }
    void startupPromise.current.finally(() => {
      if (mounted.current) setLoading(false);
    });

    return () => {
      mounted.current = false;
      unregister();
    };
  }, [refresh]);

  const login = useCallback(
    async (email: string, password: string): Promise<LoginResult> => {
      authEpoch.current += 1;
      authDisabled.current = true;
      clearSession();
      const requestEpoch = authEpoch.current;

      try {
        const response = await fetch(`${API_BASE}/auth/login/email`, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "x-client-platform": "web",
          },
          body: JSON.stringify({ email, password }),
        });
        const json = (await response.json().catch(() => null)) as {
          message?: string;
          data?: {
            authenticationStatus?: string;
            challengeId?: string;
            availableMethods?: string[];
            enrollmentToken?: string;
          };
        } | null;
        if (!response.ok) {
          return {
            status: "error",
            error: json?.message ?? response.statusText,
          };
        }

        const status = json?.data?.authenticationStatus ?? "complete";
        if (status === "mfa_required") {
          return {
            status,
            challengeId: json?.data?.challengeId,
            availableMethods: json?.data?.availableMethods,
          };
        }
        if (status === "mfa_enrollment_required") {
          return {
            status,
            enrollmentToken: json?.data?.enrollmentToken,
          };
        }

        const token = response.headers.get("x-access-token");
        if (!token) {
          return {
            status: "error",
            error: "Login did not establish a session",
          };
        }
        const result = await fetchCurrentUser(token);
        if (
          !result.user ||
          requestEpoch !== authEpoch.current ||
          !mounted.current
        ) {
          return {
            status: "error",
            error: result.error ?? "Unable to verify the authenticated user",
          };
        }

        establishSession(token, result.user);
        return { status: "complete" };
      } catch (error) {
        return {
          status: "error",
          error: error instanceof Error ? error.message : "Login failed",
        };
      }
    },
    [clearSession, establishSession],
  );

  const startMfaEnrollment = useCallback(
    (enrollmentToken: string) =>
      postMfaRequest<MfaEnrollment>(
        "/auth/mfa/enrollment/start",
        { methodType: "totp", methodName: "Authenticator app" },
        enrollmentToken,
      ),
    [],
  );

  const verifyMfaEnrollment = useCallback(
    (enrollmentToken: string, mfaMethodId: string, code: string) =>
      postMfaRequest(
        "/auth/mfa/enrollment/verify",
        { mfaMethodId, code },
        enrollmentToken,
      ),
    [],
  );

  const requestMfaChallengeCode = useCallback(
    (challengeId: string, methodType: string) =>
      postMfaRequest("/auth/mfa/challenge/request-code", {
        challengeId,
        methodType,
      }),
    [],
  );

  const verifyMfa = useCallback(
    async (
      challengeId: string,
      code: string,
      methodType = "totp",
    ): Promise<{ ok: boolean; error?: string }> => {
      authEpoch.current += 1;
      authDisabled.current = true;
      clearSession();
      const requestEpoch = authEpoch.current;
      const body: Record<string, string> = { challengeId, methodType };

      if (methodType === "recovery_codes") body.recoveryCode = code;
      else if (methodType === "totp") body.totpCode = code;
      else body.code = code;

      try {
        const response = await fetch(`${API_BASE}/auth/mfa/verify`, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "x-client-platform": "web",
          },
          body: JSON.stringify(body),
        });
        const json = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        if (!response.ok) {
          return { ok: false, error: json?.message ?? response.statusText };
        }

        const token = response.headers.get("x-access-token");
        if (!token) {
          return {
            ok: false,
            error: "Verification did not establish a session",
          };
        }

        const result = await fetchCurrentUser(token);
        if (
          !result.user ||
          requestEpoch !== authEpoch.current ||
          !mounted.current
        ) {
          return {
            ok: false,
            error: result.error ?? "Unable to verify the authenticated user",
          };
        }

        establishSession(token, result.user);
        return { ok: true };
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error ? error.message : "MFA verification failed",
        };
      }
    },
    [clearSession, establishSession],
  );

  const endSession = useCallback(
    async (path: "/auth/logout" | "/auth/logout-all") => {
      const token = accessTokenRef.current;
      authEpoch.current += 1;
      authDisabled.current = true;
      clearSession();

      try {
        await apiFetch(path, { method: "POST" }, token ?? undefined);
      } finally {
        clearSession();
      }
    },
    [clearSession],
  );

  const logout = useCallback(() => endSession("/auth/logout"), [endSession]);
  const logoutAll = useCallback(
    () => endSession("/auth/logout-all"),
    [endSession],
  );
  const isModerator = !!(
    user?.globalRoles.includes("moderator") &&
    user.permissions?.includes("property.moderate")
  );
  const isAdmin = !!user?.globalRoles.includes("super_admin");

  return (
    <AuthContext.Provider
      value={{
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
        isModerator,
        isAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("AuthProvider missing");
  return context;
}
