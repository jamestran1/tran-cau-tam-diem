import { describe, expect, it } from "vitest";
import { LEAGUES } from "./leagues";
import { FEATURED_MAX, FEATURED_WINDOW_MS, selectFeatured, type FeaturedCandidate } from "./featured";
import type { Club, LeagueCode, Match, MatchStatus, Standing } from "./types";

const club = (id: number): Club => ({ id, name: `Club ${id}`, shortName: `Club ${id}`, tla: `C${id}`, crestUrl: null });

function match(
  id: number,
  league: LeagueCode,
  utcDate: string,
  status: MatchStatus = "TIMED",
  homeId = id * 10,
  awayId = id * 10 + 1,
): Match {
  return {
    id,
    league,
    seasonStartYear: 2026,
    matchday: 14,
    stage: "LEAGUE_STAGE",
    utcDate,
    status,
    lastUpdated: null,
    home: club(homeId),
    away: club(awayId),
    score: status === "FINISHED" || status === "IN_PLAY" ? { home: 1, away: 0 } : { home: null, away: null },
    halfTimeScore: { home: null, away: null },
    winner: status === "FINISHED" ? "HOME" : null,
  };
}

/** A table where position is the club id: lower id = higher place, so hotness is easy to steer. */
function table(ids: readonly number[], league: LeagueCode): Standing[] {
  return ids.map((id, index) => ({
    position: index + 1,
    club: club(id),
    played: 10,
    won: 6,
    drawn: 2,
    lost: 2,
    goalsFor: 18,
    goalsAgainst: 9,
    goalDifference: 9,
    points: 20,
    form: ["W", "W", "D", "W", "L"],
    cleanSheets: 3,
    ...(league === "CL" ? {} : {}),
  }));
}

/** Friday 4 December 2026, noon UTC. */
const NOW = Date.parse("2026-12-04T12:00:00Z");
const HOURS = 60 * 60_000;

/** PL candidate: ids 1–6 lead the table, so matches between them score hottest. */
const premierLeague: FeaturedCandidate = {
  league: "PL",
  matches: [
    match(1, "PL", new Date(NOW + 3 * HOURS).toISOString()), // tonight, leaders 1–10? clubs 10 & 11
    match(2, "PL", new Date(NOW + 4 * HOURS).toISOString()),
    match(3, "PL", new Date(NOW + 30 * HOURS).toISOString()),
    match(4, "PL", new Date(NOW + 40 * HOURS).toISOString()),
  ],
  table: table([10, 11, 20, 21, 30, 31, 40, 41, 50, 51], "PL"),
};
const serieA: FeaturedCandidate = {
  league: "SA",
  matches: [match(5, "SA", new Date(NOW + 5 * HOURS).toISOString(), "TIMED", 200, 201)],
  table: table([200, 201, 210, 211, 220, 221], "SA"),
};
const championsLeague: FeaturedCandidate = {
  league: "CL",
  matches: [match(6, "CL", new Date(NOW + 6 * HOURS).toISOString(), "TIMED", 300, 301)],
  table: table([300, 301, 310, 311, 320, 321], "CL"),
};

describe("selectFeatured", () => {
  it("lists live matches first, in kickoff order, then upcoming ones hottest first", () => {
    const liveEarly = match(7, "SA", new Date(NOW - 1 * HOURS).toISOString(), "IN_PLAY", 200, 210);
    const liveLate = match(8, "PL", new Date(NOW - 0.5 * HOURS).toISOString(), "IN_PLAY", 40, 50);
    const selection = selectFeatured(
      [{ ...premierLeague, matches: [...premierLeague.matches, liveLate] }, { ...serieA, matches: [...serieA.matches, liveEarly] }, championsLeague],
      NOW,
    );

    expect(selection.beyondWindow).toBe(false);
    expect(selection.entries[0].match.id).toBe(7);
    expect(selection.entries[1].match.id).toBe(8);
    // The remaining slots go to the hottest of the window's fixtures, not the soonest.
    const rest = selection.entries.slice(2).map((entry) => entry.match.id);
    expect(rest).toContain(1);
    expect(rest.length).toBeGreaterThan(0);
    for (let index = 3; index < selection.entries.length; index += 1) {
      expect(selection.entries[index - 1].hotness.score).toBeGreaterThanOrEqual(selection.entries[index].hotness.score);
    }
  });

  it("orders upcoming entries by hotness against each competition's own table", () => {
    const selection = selectFeatured([premierLeague, serieA, championsLeague], NOW);
    const scores = selection.entries.map((entry) => entry.hotness.score);

    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
    expect(selection.entries.map((entry) => entry.league)).toEqual(expect.arrayContaining(["PL", "SA", "CL"]));
  });

  it("caps the strip at the configured maximum, without ever cutting a live match", () => {
    const manyLive = Array.from({ length: 10 }, (_, index) =>
      match(100 + index, "PL", new Date(NOW + index * HOURS).toISOString(), "IN_PLAY", 10, 11),
    );
    const selection = selectFeatured([{ ...premierLeague, matches: manyLive }, championsLeague], NOW, { max: 4 });

    expect(selection.entries).toHaveLength(10);
    expect(selection.entries.every((entry) => entry.match.status === "IN_PLAY")).toBe(true);

    const capped = selectFeatured([premierLeague, championsLeague], NOW, { max: 2 });
    expect(capped.entries).toHaveLength(2);
    expect(FEATURED_MAX).toBe(8);
  });

  it("leaves out finished and off-schedule matches", () => {
    const finished = match(20, "PL", new Date(NOW - 3 * HOURS).toISOString(), "FINISHED", 10, 11);
    const postponed = match(21, "PL", new Date(NOW + 2 * HOURS).toISOString(), "POSTPONED", 20, 21);
    const selection = selectFeatured([{ ...premierLeague, matches: [finished, postponed] }], NOW);

    expect(selection.entries).toEqual([]);
    expect(selection.beyondWindow).toBe(false);
  });

  it("falls back to the nearest kickoffs, flagged, when the window holds nothing", () => {
    const far = [match(30, "PL", new Date(NOW + FEATURED_WINDOW_MS + 24 * HOURS).toISOString(), "TIMED", 10, 11)];
    const farther = [match(31, "SA", new Date(NOW + FEATURED_WINDOW_MS + 48 * HOURS).toISOString(), "TIMED", 200, 201)];
    const selection = selectFeatured(
      [
        { league: "PL", matches: far, table: premierLeague.table },
        { league: "SA", matches: farther, table: serieA.table },
      ],
      NOW,
    );

    expect(selection.beyondWindow).toBe(true);
    expect(selection.entries.map((entry) => entry.match.id)).toEqual([30, 31]);
  });

  it("gives the same strip for the same inputs, whatever order the candidates arrive in", () => {
    const one = selectFeatured([premierLeague, serieA, championsLeague], NOW);
    const two = selectFeatured([championsLeague, serieA, premierLeague], NOW);

    expect(one.entries.map((entry) => entry.match.id)).toEqual(two.entries.map((entry) => entry.match.id));
    expect(one.entries.map((entry) => entry.hotness)).toEqual(two.entries.map((entry) => entry.hotness));
  });

  it("scores each competition with its own profile", () => {
    // Same meeting of table places 1–2 under both profiles: the cup's wider race must not score lower.
    const meeting = (league: LeagueCode) => [match(40, league, new Date(NOW + 2 * HOURS).toISOString(), "TIMED", 1, 2)];
    const domestic = selectFeatured([{ league: "PL", matches: meeting("PL"), table: table([1, 2, 3, 4], "PL") }], NOW);
    const cup = selectFeatured([{ league: "CL", matches: meeting("CL"), table: table([1, 2, 3, 4], "CL") }], NOW);

    expect(domestic.entries[0].hotness.reasons).toContain("Tranh vô địch (hạng 1 – hạng 2)");
    expect(cup.entries[0].hotness.reasons).toContain("Tranh vé trực tiếp (hạng 1 – hạng 2)");
    expect(LEAGUES.CL.hotnessProfile.proximitySpanPlaces).toBeGreaterThan(LEAGUES.PL.hotnessProfile.proximitySpanPlaces);
  });

  it("ranks a top-league fixture above an identical fixture from a lower-stature league", () => {
    // Two fixtures that read exactly alike on their own tables, from clubs no registry lists.
    const premierLeagueFixture = {
      league: "PL" as const,
      matches: [match(1, "PL", new Date(NOW + 2 * HOURS).toISOString(), "TIMED", 400, 401)],
      table: table([400, 401, 410, 411, 420, 421], "PL"),
    };
    const serieAFixture = {
      league: "SA" as const,
      matches: [match(2, "SA", new Date(NOW + 2 * HOURS).toISOString(), "TIMED", 500, 501)],
      table: table([500, 501, 510, 511, 520, 521], "SA"),
    };

    const selection = selectFeatured([serieAFixture, premierLeagueFixture], NOW);

    expect(selection.entries[0].match.id).toBe(1);
    expect(selection.entries[0].league).toBe("PL");
    expect(selection.entries[0].hotness.score).toBeGreaterThan(selection.entries[1].hotness.score);
  });

  it("still scores Champions League matches when no auxiliary domestic table is available", () => {
    const selection = selectFeatured([championsLeague], NOW, { context: new Map() });

    expect(selection.entries).toHaveLength(1);
    expect(selection.entries[0].hotness.score).toBeGreaterThanOrEqual(0);
    expect(selection.entries[0].hotness.score).toBeLessThanOrEqual(100);
  });

  it("lets the auxiliary domestic tables lift a cup match", () => {
    const bare = selectFeatured([championsLeague], NOW, { context: new Map() }).entries[0].hotness.score;
    const leaders: NonNullable<Parameters<typeof selectFeatured>[2]>["context"] = new Map([
      [300, { position: 1, tableSize: 20, leagueCode: "PD" }],
      [301, { position: 2, tableSize: 20, leagueCode: "PD" }],
    ]);
    const enriched = selectFeatured([championsLeague], NOW, { context: leaders }).entries[0].hotness.score;

    expect(enriched).toBeGreaterThan(bare);
  });
});
