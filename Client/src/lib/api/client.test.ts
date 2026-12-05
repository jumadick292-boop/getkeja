import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch, registerAuth, type ApiResult } from "@/lib/api/client";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("apiFetch authentication", () => {
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;
  let unregister: (() => void) | undefined;

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    unregister = registerAuth(
      () => null,
      async () => null,
    );
  });

  afterEach(() => {
    unregister?.();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("uses the current token getter for each request", async () => {
    const token = { current: "current-token" };
    unregister?.();
    unregister = registerAuth(
      () => token.current,
      async () => null,
    );
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ data: { ok: true } }))
      .mockResolvedValueOnce(jsonResponse({ data: { ok: true } }));

    const first = await apiFetch<{ ok: boolean }>("/resource");
    token.current = "rotated-token";
    const second = await apiFetch<{ ok: boolean }>("/resource");

    expect(first).toMatchObject({ ok: true, data: { ok: true } });
    expect(second).toMatchObject({ ok: true, data: { ok: true } });
    expect(
      fetchMock.mock.calls.map((call) =>
        new Headers(call[1]?.headers).get("Authorization"),
      ),
    ).toEqual(["Bearer current-token", "Bearer rotated-token"]);
  });

  it("shares one refresh and retries concurrent 401 requests once with the fresh token", async () => {
    let token = "expired-token";
    let refreshCalls = 0;
    let resolveRefresh!: (value: string | null) => void;
    const refreshResult = new Promise<string | null>((resolve) => {
      resolveRefresh = resolve;
    });
    unregister?.();
    unregister = registerAuth(
      () => token,
      async () => {
        refreshCalls += 1;
        const freshToken = await refreshResult;
        if (freshToken) token = freshToken;
        return freshToken;
      },
    );

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ message: "expired" }, 401))
      .mockResolvedValueOnce(jsonResponse({ message: "expired" }, 401))
      .mockResolvedValueOnce(jsonResponse({ data: { ok: true } }))
      .mockResolvedValueOnce(jsonResponse({ data: { ok: true } }));

    const first = apiFetch<{ ok: boolean }>("/resource/one");
    const second = apiFetch<{ ok: boolean }>("/resource/two");
    await vi.waitFor(() => expect(refreshCalls).toBe(1));
    resolveRefresh("fresh-token");
    const results = await Promise.all([first, second]);

    expect(results.every((result) => result.ok)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(
      fetchMock.mock.calls.map((call) => {
        const headers = new Headers(call[1]?.headers);
        return headers.get("Authorization");
      }),
    ).toEqual([
      "Bearer expired-token",
      "Bearer expired-token",
      "Bearer fresh-token",
      "Bearer fresh-token",
    ]);
  });

  it("does not retry after refresh fails", async () => {
    const refresh = vi.fn(async () => null);
    unregister?.();
    unregister = registerAuth(() => "expired-token", refresh);
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: "expired" }, 401));

    const result = await apiFetch("/resource");

    expect(result).toMatchObject({ ok: false, status: 401 });
    expect(refresh).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("preserves structured backend error details", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          message: "Listing does not meet publication requirements",
          code: "PUBLICATION_VALIDATION_FAILED",
          details: [
            { code: "LAND_DETAILS_INCOMPLETE", message: "Area required" },
          ],
        },
        422,
      ),
    );

    const result = await apiFetch("/resource");

    expect(result).toMatchObject({
      ok: false,
      status: 422,
      code: "PUBLICATION_VALIDATION_FAILED",
      details: [{ code: "LAND_DETAILS_INCOMPLETE", message: "Area required" }],
    });
  });

  it("does not refresh on 403 or recursively refresh the refresh endpoint", async () => {
    const refresh = vi.fn(async () => "fresh-token");
    unregister?.();
    unregister = registerAuth(() => "access-token", refresh);
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ message: "forbidden" }, 403))
      .mockResolvedValueOnce(jsonResponse({ message: "unauthorized" }, 401));

    const forbidden: ApiResult<unknown> = await apiFetch("/protected");
    const refreshEndpoint = await apiFetch("/auth/refresh", { method: "POST" });

    expect(forbidden).toMatchObject({ ok: false, status: 403 });
    expect(refreshEndpoint).toMatchObject({ ok: false, status: 401 });
    expect(refresh).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries an original request at most once", async () => {
    const refresh = vi.fn(async () => "fresh-token");
    unregister?.();
    unregister = registerAuth(() => "expired-token", refresh);
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ message: "expired" }, 401))
      .mockResolvedValueOnce(jsonResponse({ message: "still expired" }, 401));

    const result = await apiFetch("/resource");

    expect(result).toMatchObject({ ok: false, status: 401 });
    expect(refresh).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
