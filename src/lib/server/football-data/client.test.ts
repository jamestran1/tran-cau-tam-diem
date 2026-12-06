// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { TtlCache } from "../cache";
import { getFootballDataApiKey, MissingApiKeyError } from "../env";
import { createFootballDataClient, type FootballDataClientConfig, ProviderError } from "./client";

afterEach(() => {
  vi.unstubAllEnvs();
});

const KEY = "unit-test-token-0123456789";
const BASE_URL = "https://provider.example/v4";

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

/** A fetch stand-in that answers with each response in order. */
function stubFetch(...responses: (Response | Error)[]) {
  const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
    const next = responses.shift();
    if (next instanceof Error) {
      throw next;
    }
    if (!next) {
      throw new Error("stubFetch ran out of responses");
    }
    void input;
    void init;
    return next;
  });
  return fetchImpl;
}

function client(overrides: Partial<FootballDataClientConfig> = {}) {
  return createFootballDataClient({
    getApiKey: () => KEY,
    getBaseUrl: () => BASE_URL,
    fetchImpl: stubFetch(jsonResponse({ ok: true })),
    ...overrides,
  });
}

describe("createFootballDataClient", () => {
  it("reads the token through the accessor and sends it only as a header", async () => {
    const getApiKey = vi.fn(() => KEY);
    const fetchImpl = stubFetch(jsonResponse({ matches: [] }));
    const api = client({ getApiKey, fetchImpl });

    await expect(api.get<{ matches: unknown[] }>("/competitions/PL/matches")).resolves.toEqual({ matches: [] });

    expect(getApiKey).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toBe(`${BASE_URL}/competitions/PL/matches`);
    expect(init?.headers).toEqual({ "X-Auth-Token": KEY });
    expect(init?.cache).toBe("no-store");
    expect(String(url).includes(KEY)).toBe(false);
  });

  it("maps a 429 to a rate-limited error carrying Retry-After", async () => {
    const api = client({
      fetchImpl: stubFetch(jsonResponse({ message: "Too many requests" }, { status: 429, headers: { "Retry-After": "30" } })),
    });

    const error = await api.get("/competitions/PL/standings").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ProviderError);
    expect(error).toMatchObject({ kind: "rate_limited", status: 429, retryAfterMs: 30_000 });
  });

  it("maps other HTTP failures to an http error", async () => {
    const api = client({ fetchImpl: stubFetch(jsonResponse({ message: "Server error" }, { status: 503 })) });

    await expect(api.get("/competitions/PL/standings")).rejects.toMatchObject({ kind: "http", status: 503 });
  });

  it("maps connection failures and timeouts", async () => {
    const offline = new TypeError("fetch failed");
    const timedOut = new Error("The operation was aborted due to timeout");
    timedOut.name = "TimeoutError";
    const network = client({ fetchImpl: stubFetch(offline) });
    const timeout = client({ fetchImpl: stubFetch(timedOut) });

    await expect(network.get("/x")).rejects.toMatchObject({ kind: "network", status: null });
    await expect(timeout.get("/x")).rejects.toMatchObject({ kind: "timeout", status: null });
  });

  it("rejects bodies that are not JSON", async () => {
    const api = client({ fetchImpl: stubFetch(new Response("<html>gateway</html>", { status: 200 })) });

    await expect(api.get("/x")).rejects.toMatchObject({ kind: "invalid_response" });
  });

  it("treats an error body delivered with status 200 as an http error", async () => {
    const api = client({ fetchImpl: stubFetch(jsonResponse({ message: "Not found", errorCode: 404 })) });

    await expect(api.get("/teams/999999")).rejects.toMatchObject({ kind: "http", status: 404, message: "Not found" });
  });

  it("never makes a request when the token is missing", async () => {
    vi.stubEnv("FOOTBALL_DATA_API_KEY", "");
    const fetchImpl = stubFetch(jsonResponse({}));
    const api = client({ getApiKey: getFootballDataApiKey, fetchImpl });

    await expect(api.get("/x")).rejects.toBeInstanceOf(MissingApiKeyError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("keeps the token out of every error it raises", async () => {
    const attempts = [
      client({ fetchImpl: stubFetch(jsonResponse({}, { status: 429 })) }),
      client({ fetchImpl: stubFetch(jsonResponse({ message: "boom" }, { status: 500 })) }),
      client({ fetchImpl: stubFetch(new TypeError("fetch failed")) }),
      client({ fetchImpl: stubFetch(new Response("not json")) }),
    ];
    const failures = await Promise.all(attempts.map((api) => api.get("/x").catch((caught: unknown) => caught)));

    expect(failures).toHaveLength(4);
    for (const failure of failures) {
      expect(failure).toBeInstanceOf(ProviderError);
      expect(String(failure)).not.toContain(KEY);
      expect(JSON.stringify(failure)).not.toContain(KEY);
    }
  });

  it("serves the stale payload through the cache when the provider starts answering 429", async () => {
    let now = Date.parse("2026-12-06T15:00:00Z");
    const cache = new TtlCache({ now: () => now });
    const fetchImpl = stubFetch(
      jsonResponse({ matches: [{ id: 1 }] }),
      jsonResponse({ message: "Too many requests" }, { status: 429, headers: { "Retry-After": "60" } }),
    );
    const api = client({ fetchImpl });
    const load = () => api.get<{ matches: { id: number }[] }>("/competitions/PL/matches?matchday=14");

    const first = await cache.get("matchday:PL:14", 45_000, load);
    now += 45_001;
    const second = await cache.get("matchday:PL:14", 45_000, load);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(first.data).toEqual({ matches: [{ id: 1 }] });
    expect(first.stale).toBe(false);
    expect(second.data).toEqual({ matches: [{ id: 1 }] });
    expect(second.stale).toBe(true);
  });
});
