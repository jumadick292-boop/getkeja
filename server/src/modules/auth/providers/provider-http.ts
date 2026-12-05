const PROVIDER_TIMEOUT_MS = 10_000;

/** Send provider requests with a bounded timeout and errors safe for logs/API responses. */
export async function fetchProviderResponse(
  provider: string,
  input: string | URL,
  init: RequestInit,
): Promise<Response> {
  try {
    return await fetch(input, {
      ...init,
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
  } catch {
    throw new Error(`${provider} request failed or timed out`);
  }
}

export async function readProviderJson(provider: string, response: Response): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await response.json();
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
  } catch {
    // Provider response bodies are intentionally not included in errors.
  }
  throw new Error(`${provider} returned an invalid response`);
}
