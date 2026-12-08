// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { TtlCache } from "../cache";
import { createFootballDataClient, type FootballDataClientConfig } from "./client";
import { availableLeagueCodes, isCompetitionAvailable } from "./index";

const KEY = "unit-test-token-0123456789";

function response(status: number): Response {
  return new Response(JSON.stringify({ id: 1, code: "X", name: "Whatever" }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** A client whose every request answers with `status`. */
function clientWithStatus(status: number) {
  const config: FootballDataClientConfig = {
    getApiKey: () => KEY,
    getBaseUrl: () => "https://provider.example/v4",
    fetchImpl: vi.fn<typeof fetch>(async () => response(status)),
  };
  return createFootballDataClient(config);
}

/** A client that answers each competition by URL, so one league can be refused while the others are served. */
function clientRouting(statusByPath: Record<string, number>) {
  const fetchImpl = vi.fn<typeof fetch>(async (input) => {
    const path = String(input).replace("https://provider.example/v4", "");
    return response(statusByPath[path] ?? 200);
  });
  const client = createFootballDataClient({
    getApiKey: () => KEY,
    getBaseUrl: () => "https://provider.example/v4",
    fetchImpl,
  });
  return { client, fetchImpl };
}

describe("isCompetitionAvailable", () => {
  it("counts a competition the provider serves as available", async () => {
    await expect(isCompetitionAvailable("CL", clientWithStatus(200), new TtlCache())).resolves.toMatchObject({
      data: true,
    });
  });

  it("reads a 403 as: the API plan does not include this competition", async () => {
    await expect(isCompetitionAvailable("CL", clientWithStatus(403), new TtlCache())).resolves.toMatchObject({
      data: false,
    });
  });

  it("fails open on anything but 403, so an outage never hides a competition", async () => {
    const config: FootballDataClientConfig = {
      getApiKey: () => KEY,
      getBaseUrl: () => "https://provider.example/v4",
      fetchImpl: vi.fn<typeof fetch>(async () => {
        throw new TypeError("network is down");
      }),
    };
    const unreachable = createFootballDataClient(config);
    await expect(isCompetitionAvailable("PL", unreachable, new TtlCache())).resolves.toMatchObject({ data: true });
    await expect(isCompetitionAvailable("SA", clientWithStatus(429), new TtlCache())).resolves.toMatchObject({
      data: true,
    });
  });

  it("asks about the registry's provider code and caches the answer", async () => {
    const { client, fetchImpl } = clientRouting({ "/competitions/CL": 200 });
    const cache = new TtlCache();

    await isCompetitionAvailable("CL", client, cache);
    await isCompetitionAvailable("CL", client, cache);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0][0])).toBe("https://provider.example/v4/competitions/CL");
  });
});

describe("availableLeagueCodes", () => {
  it("lists the covered competitions in display order, without refused ones", async () => {
    const { client } = clientRouting({ "/competitions/CL": 403 });

    await expect(availableLeagueCodes(client, new TtlCache())).resolves.toEqual(["PL", "SA"]);
  });

  it("keeps every competition when the provider answers normally", async () => {
    await expect(availableLeagueCodes(clientWithStatus(200), new TtlCache())).resolves.toEqual(["PL", "SA", "CL"]);
  });
});
