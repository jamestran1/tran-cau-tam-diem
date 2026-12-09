import { describe, expect, it, vi } from "vitest";
import { domesticLeagueOf } from "@/lib/clubs/league-stature";
import type { Match, Standing } from "@/lib/domain/types";
import { TtlCache } from "../cache";
import type { FootballDataClient } from "./client";
import { ProviderError } from "./errors";
import { AUXILIARY_DOMESTIC_LEAGUES, getDomesticStandingIndex } from "./index";
import { TTL_MS } from "./policy";
import type { FdStandingsResponse, FdStandingRow, FdTeam } from "./wire";

const ARSENAL = 57; // PL
const JUVENTUS = 109; // SA
const BARCELONA = 81; // PD
const BAYERN = 5; // BL1
const LILLE = 521; // FL1
const PORTO = 503; // PPL
const PSV = 674; // DED
const FEYENOORD = 675; // DED
const GALATASARAY = 610; // Türkiye: no free-tier table
const REAL_MADRID = 86; // PD

const team = (id: number): FdTeam => ({ id, name: `Club ${id}`, shortName: `Club ${id}`, tla: `C${id}`, crest: null });

function standingsResponse(code: string, rows: Array<[teamId: number, position: number]>): FdStandingsResponse {
  const table: FdStandingRow[] = rows.map(([teamId, position]) => ({
    position,
    team: team(teamId),
    playedGames: 10,
    form: null,
    won: 5,
    draw: 3,
    lost: 2,
    points: 18,
    goalsFor: 15,
    goalsAgainst: 10,
    goalDifference: 5,
  }));
  return { competition: { id: 0, name: code, code, emblem: null }, season: { id: 0, startDate: null, endDate: null, currentMatchday: null }, standings: [{ stage: "TOTAL", type: "TOTAL", group: null, table }] };
}

/** A plain 20-row table whose club ids are the positions themselves (safe: outside the curated registries). */
function plainTable(): Standing[] {
  return Array.from({ length: 20 }, (_, index) => {
    const position = index + 1;
    return {
      position,
      club: { id: 2000 + position, name: `Synthetic ${position}`, shortName: `S${position}`, tla: `S${position}`, crestUrl: null },
      played: 10,
      won: 5,
      drawn: 3,
      lost: 2,
      goalsFor: 15,
      goalsAgainst: 10,
      goalDifference: 5,
      points: 18,
      form: [],
      cleanSheets: 0,
    };
  });
}

/** A short table of named clubs, as a caller would hand over its own league's standings. */
function tableOf(clubs: Array<[clubId: number, position: number]>): Standing[] {
  return clubs.map(([clubId, position]) => ({
    position,
    club: { id: clubId, name: `Club ${clubId}`, shortName: `C${clubId}`, tla: `C${clubId}`, crestUrl: null },
    played: 10,
    won: 5,
    drawn: 3,
    lost: 2,
    goalsFor: 15,
    goalsAgainst: 10,
    goalDifference: 5,
    points: 18,
    form: [],
    cleanSheets: 0,
  }));
}

const clMatch = (id: number, homeId: number, awayId: number): Match => ({
  id,
  league: "CL",
  seasonStartYear: 2026,
  matchday: 4,
  stage: "LEAGUE_STAGE",
  utcDate: "2026-12-09T20:00:00Z",
  status: "TIMED",
  lastUpdated: null,
  home: { id: homeId, name: `Club ${homeId}`, shortName: `C${homeId}`, tla: `C${homeId}`, crestUrl: null },
  away: { id: awayId, name: `Club ${awayId}`, shortName: `C${awayId}`, tla: `C${awayId}`, crestUrl: null },
  score: { home: null, away: null },
  halfTimeScore: { home: null, away: null },
  winner: null,
});

/** A client that answers standings per league, counting calls and tracking in-flight requests. */
function fakeClient(payloads: Record<string, FdStandingsResponse>, failures: Record<string, unknown> = {}) {
  const calls: string[] = [];
  let inFlight = 0;
  let peakInFlight = 0;
  const get = vi.fn(async (path: string) => {
    calls.push(path);
    inFlight += 1;
    peakInFlight = Math.max(peakInFlight, inFlight);
    try {
      const failure = failures[path];
      if (failure !== undefined) {
        throw failure;
      }
      return payloads[path];
    } finally {
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;
    }
  });
  // The fake answers standings only; the generic signature is cast away.
  const typed = get as unknown as FootballDataClient["get"];
  return { get: typed, calls, peak: () => peakInFlight };
}

describe("AUXILIARY_DOMESTIC_LEAGUES", () => {
  it("names the five free-tier leagues beyond the app's own two", () => {
    expect([...AUXILIARY_DOMESTIC_LEAGUES]).toEqual(["PD", "BL1", "FL1", "DED", "PPL"]);
    expect(TTL_MS.auxiliaryStandings).toBe(60 * 60_000);
  });
});

describe("getDomesticStandingIndex", () => {
  it("reuses the caller's PL and SA tables without a provider request", async () => {
    const { get, calls } = fakeClient({
      "/competitions/PD/standings": standingsResponse("PD", [[REAL_MADRID, 6]]),
      "/competitions/BL1/standings": standingsResponse("BL1", [[BAYERN, 3]]),
    });
    const matches = [clMatch(1, ARSENAL, JUVENTUS), clMatch(2, REAL_MADRID, BAYERN)];

    const index = await getDomesticStandingIndex(
      matches,
      { PL: tableOf([[ARSENAL, 1]]), SA: tableOf([[JUVENTUS, 3]]) },
      { get },
      new TtlCache(),
    );

    // Only the two auxiliary leagues are asked for; PL and SA came from the caller.
    expect(calls).toEqual(["/competitions/PD/standings", "/competitions/BL1/standings"]);
    expect(index.get(ARSENAL)).toEqual({ position: 1, tableSize: 1, leagueCode: "PL" });
    expect(index.get(JUVENTUS)).toEqual({ position: 3, tableSize: 1, leagueCode: "SA" });
    expect(index.get(REAL_MADRID)).toEqual({ position: 6, tableSize: 1, leagueCode: "PD" });
    expect(index.get(BAYERN)).toEqual({ position: 3, tableSize: 1, leagueCode: "BL1" });
  });

  it("fetches only the leagues the matches actually name", async () => {
    const { get, calls } = fakeClient({
      "/competitions/PD/standings": standingsResponse("PD", [[BARCELONA, 1]]),
      "/competitions/BL1/standings": standingsResponse("BL1", [[BAYERN, 2]]),
    });
    const matches = [clMatch(1, BARCELONA, BAYERN)];

    const index = await getDomesticStandingIndex(matches, {}, { get }, new TtlCache());

    expect(calls).toEqual(["/competitions/PD/standings", "/competitions/BL1/standings"]);
    expect(index.get(BARCELONA)).toEqual({ position: 1, tableSize: 1, leagueCode: "PD" });
    expect(index.get(BAYERN)).toEqual({ position: 2, tableSize: 1, leagueCode: "BL1" });
  });

  it("fetches nothing when no match names a covered domestic league", async () => {
    const { get, calls } = fakeClient({});
    // Galatasaray's domestic table is not on the free tier; a Turkish pairing asks for nothing.
    const matches = [clMatch(1, GALATASARAY, 613)];

    const index = await getDomesticStandingIndex(matches, {}, { get }, new TtlCache());

    expect(calls).toEqual([]);
    expect(index.size).toBe(0);
    expect(domesticLeagueOf(GALATASARAY)).toBeNull();
  });

  it("serves repeated reads from the 60-minute cache", async () => {
    let now = 1_000_000;
    const cache = new TtlCache({ now: () => now });
    const { get, calls } = fakeClient({
      "/competitions/PD/standings": standingsResponse("PD", [
        [BARCELONA, 1],
        [REAL_MADRID, 2],
      ]),
    });
    // Both clubs from the same league, so the test watches exactly one request.
    const matches = [clMatch(1, BARCELONA, REAL_MADRID)];

    await getDomesticStandingIndex(matches, {}, { get }, cache);
    await getDomesticStandingIndex(matches, {}, { get }, cache);
    expect(calls).toEqual(["/competitions/PD/standings"]);

    // Just inside the hour: still cached.
    now += TTL_MS.auxiliaryStandings - 1_000;
    await getDomesticStandingIndex(matches, {}, { get }, cache);
    expect(calls).toEqual(["/competitions/PD/standings"]);

    // Past the hour: read once more.
    now += 2_000;
    await getDomesticStandingIndex(matches, {}, { get }, cache);
    expect(calls).toEqual(["/competitions/PD/standings", "/competitions/PD/standings"]);
  });

  it("degrades neutrally on HTTP 429 or a network failure", async () => {
    const { get } = fakeClient(
      { "/competitions/PD/standings": standingsResponse("PD", [[BARCELONA, 1]]) },
      {
        "/competitions/PD/standings": new ProviderError("rate_limited", { status: 429 }),
        "/competitions/BL1/standings": new Error("network down"),
      },
    );
    const matches = [clMatch(1, BARCELONA, BAYERN), clMatch(2, ARSENAL, 2001)];

    const index = await getDomesticStandingIndex(
      matches,
      { PL: plainTable() },
      { get },
      new TtlCache(),
    );

    // No throw: the covered table is there, the failed leagues simply leave their clubs out.
    expect(index.get(2001)).toEqual({ position: 1, tableSize: 20, leagueCode: "PL" });
    expect(index.has(BARCELONA)).toBe(false);
    expect(index.has(BAYERN)).toBe(false);
  });

  it("issues auxiliary requests at most two at a time", async () => {
    const { get, peak } = fakeClient({
      "/competitions/PD/standings": standingsResponse("PD", [[BARCELONA, 1]]),
      "/competitions/BL1/standings": standingsResponse("BL1", [[BAYERN, 1]]),
      "/competitions/FL1/standings": standingsResponse("FL1", [[LILLE, 1]]),
      "/competitions/PPL/standings": standingsResponse("PPL", [[PORTO, 1]]),
      "/competitions/DED/standings": standingsResponse("DED", [
        [PSV, 1],
        [FEYENOORD, 2],
      ]),
    });
    const matches = [clMatch(1, BARCELONA, BAYERN), clMatch(2, LILLE, PORTO), clMatch(3, PSV, FEYENOORD)];

    const index = await getDomesticStandingIndex(matches, {}, { get }, new TtlCache());

    expect(peak()).toBeLessThanOrEqual(2);
    expect(index.size).toBe(6);
    expect(index.get(FEYENOORD)).toEqual({ position: 2, tableSize: 2, leagueCode: "DED" });
  });

  it("answers an empty matchweek with an empty index and zero requests", async () => {
    const { get, calls } = fakeClient({});

    const index = await getDomesticStandingIndex([], {}, { get }, new TtlCache());

    expect(calls).toEqual([]);
    expect(index.size).toBe(0);
  });
});
