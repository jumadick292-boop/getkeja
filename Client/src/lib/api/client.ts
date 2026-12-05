const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export type ApiResult<T> =
  | { ok: true; data: T; status: number }
  | {
      ok: false;
      status: number;
      message: string;
      code?: string;
      details?: unknown;
    };

export type DownloadResult =
  | { ok: true; blob: Blob; filename: string; status: number }
  | { ok: false; status: number; message: string };

type AuthRegistration = {
  getToken: () => string | null;
  refresh: () => Promise<string | null>;
};

let authRegistration: AuthRegistration | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function registerAuth(
  getToken: () => string | null,
  refresh: () => Promise<string | null>,
): () => void {
  const registration = { getToken, refresh };
  authRegistration = registration;

  return () => {
    if (authRegistration === registration) authRegistration = null;
  };
}

export function refreshAuthSession(): Promise<string | null> {
  if (!authRegistration) return Promise.resolve(null);
  if (refreshInFlight) return refreshInFlight;

  const registration = authRegistration;
  const request = Promise.resolve()
    .then(() => registration.refresh())
    .catch(() => null);
  refreshInFlight = request;

  void request.finally(() => {
    if (refreshInFlight === request) refreshInFlight = null;
  });

  return request;
}

async function fetchResult(
  path: string,
  init: RequestInit,
  token: string | null,
): Promise<{
  response: Response;
  json: {
    message?: string;
    code?: string;
    data?: unknown;
    details?: unknown;
  } | null;
}> {
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type"))
    headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers,
  });
  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  return {
    response,
    json: json as {
      message?: string;
      code?: string;
      data?: unknown;
      details?: unknown;
    } | null,
  };
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  accessToken?: string,
): Promise<ApiResult<T>> {
  try {
    const token = accessToken ?? authRegistration?.getToken() ?? null;
    let { response, json } = await fetchResult(path, init, token);

    if (
      response.status === 401 &&
      path.split("?")[0] !== "/auth/refresh" &&
      authRegistration
    ) {
      const refreshedToken = await refreshAuthSession();
      if (refreshedToken) {
        ({ response, json } = await fetchResult(path, init, refreshedToken));
      }
    }

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        message: json?.message ?? response.statusText,
        code: json?.code,
        details: json?.details,
      };
    }

    return {
      ok: true,
      data: (json?.data ?? json) as T,
      status: response.status,
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      message: error instanceof Error ? error.message : "Network error",
    };
  }
}

export async function apiDownload(
  path: string,
  init: RequestInit = {},
): Promise<DownloadResult> {
  try {
    const token = authRegistration?.getToken() ?? null;
    const send = async (accessToken: string | null) => {
      const headers = new Headers(init.headers);
      if (!headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
      return fetch(`${API_BASE}${path}`, {
        ...init,
        credentials: "include",
        headers,
      });
    };

    let response = await send(token);
    if (response.status === 401 && authRegistration) {
      const refreshedToken = await refreshAuthSession();
      if (refreshedToken) response = await send(refreshedToken);
    }

    if (!response.ok) {
      const text = await response.text();
      let message = response.statusText || "Download failed";
      try {
        const body = JSON.parse(text) as { message?: string };
        message = body.message ?? message;
      } catch {
        if (text) message = text;
      }
      return { ok: false, status: response.status, message };
    }

    const disposition = response.headers.get("Content-Disposition") ?? "";
    const encodedFilename = disposition.match(
      /filename\*=UTF-8''([^;]+)/i,
    )?.[1];
    const plainFilename = disposition.match(/filename="?([^";]+)"?/i)?.[1];
    const filename = encodedFilename
      ? decodeURIComponent(encodedFilename)
      : (plainFilename ?? "get-keja-export");
    return {
      ok: true,
      blob: await response.blob(),
      filename: filename.replace(/[\\/:*?"<>|]/g, "_"),
      status: response.status,
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      message: error instanceof Error ? error.message : "Network error",
    };
  }
}
