import "server-only";

import { getFootballDataApiKey, getFootballDataBaseUrl } from "../env";
import { ProviderError } from "./errors";
import type { FdErrorBody } from "./wire";

export { ProviderError } from "./errors";
export type { ProviderErrorKind } from "./errors";

export interface FootballDataClient {
  /** GET a v4 resource (path starts with `/`) and return the parsed JSON body. */
  get<T>(path: string): Promise<T>;
}

export interface FootballDataClientConfig {
  /** Read on every call so the token is picked up from the environment lazily and never captured in a module constant. */
  getApiKey: () => string;
  getBaseUrl: () => string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 10_000;

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}

function isFdErrorBody(body: unknown): body is FdErrorBody {
  return typeof body === "object" && body !== null && "errorCode" in body;
}

function parseRetryAfter(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : null;
}

export function createFootballDataClient(config: FootballDataClientConfig): FootballDataClient {
  const fetchImpl = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  return {
    async get<T>(path: string): Promise<T> {
      const url = `${config.getBaseUrl()}${path}`;
      // Read outside the try: a missing token is a configuration error, not a provider failure.
      const apiKey = config.getApiKey();
      let response: Response;
      try {
        response = await fetchImpl(url, {
          // The token travels in a header only; it must never appear in a URL, log or error.
          headers: { "X-Auth-Token": apiKey },
          cache: "no-store",
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        throw new ProviderError(isTimeout(error) ? "timeout" : "network", { cause: error });
      }

      if (response.status === 429) {
        throw new ProviderError("rate_limited", {
          status: 429,
          retryAfterMs: parseRetryAfter(response.headers.get("Retry-After")),
        });
      }
      if (!response.ok) {
        throw new ProviderError("http", { status: response.status });
      }

      let body: unknown;
      try {
        body = await response.json();
      } catch (error) {
        throw new ProviderError("invalid_response", { cause: error });
      }
      if (isFdErrorBody(body)) {
        throw new ProviderError("http", { status: Number(body.errorCode) || null, message: body.message });
      }
      return body as T;
    },
  };
}

/** The app's provider client, wired to the server environment. */
export const footballData: FootballDataClient = createFootballDataClient({
  getApiKey: getFootballDataApiKey,
  getBaseUrl: getFootballDataBaseUrl,
});
