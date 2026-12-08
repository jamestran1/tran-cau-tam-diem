import { describe, expect, it, vi } from "vitest";
import type { Match } from "@/lib/domain/types";
import { GET } from "./route";

const footballData = vi.hoisted(() => ({
  availableLeagueCodes: vi.fn(),
  getSeasonMatches: vi.fn(),
}));

vi.mock("@/lib/server/football-data", () => footballData);

const club = (id: number) => ({ id, name: `Club ${id}`, shortName: `Club ${id}`, tla: `C${id}`, crestUrl: null });

/** A fixture whose kickoff just passed, so it counts as in play while the provider catches up. */
function liveMatch(id: number, league: "PL" | "SA" | "CL", status: "IN_PLAY" | "FINISHED" | "TIMED" = "IN_PLAY"): Match {
  return {
    id,
    league,
    seasonStartYear: 2026,
    matchday: 14,
    stage: "LEAGUE_STAGE",
    utcDate: "2026-12-08T20:00:00Z",
    status,
    lastUpdated: null,
    home: club(id * 2),
    away: club(id * 2 + 1),
    score: { home: 1, away: 0 },
    halfTimeScore: { home: null, away: null },
    winner: null,
  };
}

/** Saturday 12 December 2026, ten past the evening kickoff above. */
const NOW = Date.parse("2026-12-08T20:10:00Z");

vi.mock("@/lib/server/clock", () => ({ nowMs: () => NOW }));

const cached = (matches: Match[], fetchedAt: string) => ({ data: matches, fetchedAt, stale: false });

describe("GET /api/matches/live/featured", () => {
  it("serves every live match across the competitions, freshest fetch time on the payload", async () => {
    footballData.availableLeagueCodes.mockResolvedValue(["PL", "CL"]);
    footballData.getSeasonMatches.mockImplementation(async (league: string) =>
      league === "PL" ? cached([liveMatch(1, "PL"), liveMatch(2, "PL", "FINISHED")], "2026-12-08T20:05:00.000Z") : cached([liveMatch(3, "CL")], "2026-12-08T20:08:00.000Z"),
    );

    const response = await GET();
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({
      matches: [
        { id: 1, status: "IN_PLAY", score: { home: 1, away: 0 } },
        { id: 3, status: "IN_PLAY" },
      ],
      fetchedAt: "2026-12-08T20:08:00.000Z",
      stale: false,
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("keeps serving the other competitions when one listing fails, flagged stale", async () => {
    footballData.availableLeagueCodes.mockResolvedValue(["PL", "SA", "CL"]);
    footballData.getSeasonMatches.mockImplementation(async (league: string) => {
      if (league === "SA") {
        throw new Error("provider down");
      }
      return league === "PL" ? cached([liveMatch(1, "PL")], "2026-12-08T20:05:00.000Z") : cached([], "2026-12-08T20:06:00.000Z");
    });

    const response = await GET();
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.matches).toEqual([{ id: 1, status: "IN_PLAY", score: { home: 1, away: 0 }, winner: null }]);
    expect(payload.stale).toBe(true);
  });

  it("answers 503 when nothing could be loaded at all", async () => {
    footballData.availableLeagueCodes.mockResolvedValue(["PL", "CL"]);
    footballData.getSeasonMatches.mockRejectedValue(new Error("provider down"));

    const response = await GET();

    expect(response.status).toBe(503);
  });
});
