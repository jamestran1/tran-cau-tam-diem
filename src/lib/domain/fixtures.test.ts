import { describe, expect, it } from "vitest";
import { contradictsClock, isBehindSnapshot, isLaterState, matchProgressLevel, reconcileMatches, reconcileWithPrevious } from "./fixtures";
import { KICKOFF_GRACE_MS } from "./match-status";
import type { Match, MatchStatus } from "./types";

const club = (id: number) => ({ id, name: `Club ${id}`, shortName: `Club ${id}`, tla: `C${id}`, crestUrl: null });

function fixture(id: number, status: MatchStatus, overrides: Partial<Match> = {}): Match {
  const finished = status === "FINISHED";
  return {
    id,
    league: "PL",
    seasonStartYear: 2026,
    matchday: 14,
    stage: "LEAGUE_STAGE",
    utcDate: "2026-12-05T15:00:00Z",
    status,
    lastUpdated: "2026-11-01T10:00:00Z",
    home: club(id * 2),
    away: club(id * 2 + 1),
    score: finished ? { home: 2, away: 1 } : { home: null, away: null },
    halfTimeScore: { home: null, away: null },
    winner: finished ? "HOME" : null,
    ...overrides,
  };
}

describe("matchProgressLevel", () => {
  it("orders a match's life: not started, in play, finished", () => {
    expect(matchProgressLevel("TIMED")).toBeLessThan(matchProgressLevel("IN_PLAY"));
    expect(matchProgressLevel("PAUSED")).toBeLessThan(matchProgressLevel("FINISHED"));
    expect(matchProgressLevel("SCHEDULED")).toBe(matchProgressLevel("TIMED"));
    expect(matchProgressLevel("IN_PLAY")).toBe(matchProgressLevel("PAUSED"));
  });
});

describe("isLaterState", () => {
  it("prefers the further-along state whatever the timestamps say", () => {
    const staleFresh = fixture(1, "TIMED", { lastUpdated: "2026-12-06T16:08:00Z" });
    const played = fixture(1, "FINISHED", { lastUpdated: "2026-12-05T17:00:00Z" });

    expect(isLaterState(played, staleFresh)).toBe(true);
    expect(isLaterState(staleFresh, played)).toBe(false);
  });

  it("breaks ties within a stage by the most recent update", () => {
    const earlier = fixture(1, "IN_PLAY", { lastUpdated: "2026-12-06T14:50:00Z" });
    const later = fixture(1, "IN_PLAY", { lastUpdated: "2026-12-06T14:51:00Z" });

    expect(isLaterState(later, earlier)).toBe(true);
    expect(isLaterState(earlier, later)).toBe(false);
    expect(isLaterState(earlier, earlier)).toBe(false);
  });

  it("does not let an undated snapshot beat a dated one at the same stage", () => {
    const undated = fixture(1, "TIMED", { lastUpdated: null });
    const dated = fixture(1, "TIMED");

    expect(isLaterState(undated, dated)).toBe(false);
    expect(isLaterState(dated, undated)).toBe(true);
  });
});

describe("reconcileMatches", () => {
  it("undoes a stale pre-match listing with matches that have been played", () => {
    const staleListing = [fixture(1, "TIMED", { lastUpdated: "2026-12-06T16:08:33Z" }), fixture(2, "TIMED")];
    const season = [fixture(1, "FINISHED"), fixture(2, "IN_PLAY", { score: { home: 1, away: 0 } })];

    const merged = reconcileMatches(staleListing, season);

    expect(merged.map((match) => [match.id, match.status])).toEqual([
      [1, "FINISHED"],
      [2, "IN_PLAY"],
    ]);
    expect(merged[0].score).toEqual({ home: 2, away: 1 });
    expect(merged[0].winner).toBe("HOME");
  });

  it("keeps the fresh listing when it is ahead of the fallback", () => {
    const fresh = [fixture(1, "FINISHED")];
    const staleSeason = [fixture(1, "TIMED")];

    expect(reconcileMatches(fresh, staleSeason)).toEqual(fresh);
  });

  it("takes the newer score while a match is in play", () => {
    const older = [fixture(1, "IN_PLAY", { score: { home: 0, away: 0 }, lastUpdated: "2026-12-06T14:50:00Z" })];
    const newer = [fixture(1, "IN_PLAY", { score: { home: 0, away: 1 }, lastUpdated: "2026-12-06T14:52:00Z" })];

    expect(reconcileMatches(older, newer)[0].score).toEqual({ home: 0, away: 1 });
    expect(reconcileMatches(newer, older)[0].score).toEqual({ home: 0, away: 1 });
  });

  it("applies a rescheduled kickoff while the match has not started", () => {
    const fresh = [fixture(1, "TIMED", { utcDate: "2026-12-05T15:00:00Z", lastUpdated: "2026-11-01T10:00:00Z" })];
    const rescheduled = [
      fixture(1, "TIMED", { utcDate: "2026-12-09T19:30:00Z", lastUpdated: "2026-12-04T09:00:00Z" }),
    ];

    expect(reconcileMatches(fresh, rescheduled)[0].utcDate).toBe("2026-12-09T19:30:00Z");
  });

  it("keeps matches that exist in only one snapshot and leaves the inputs untouched", () => {
    const fresh = Object.freeze([fixture(1, "TIMED")]) as readonly Match[];
    const fallback = Object.freeze([fixture(1, "FINISHED"), fixture(99, "FINISHED")]) as readonly Match[];

    const merged = reconcileMatches(fresh, fallback);

    expect(merged).toHaveLength(1);
    expect(merged[0].status).toBe("FINISHED");
    expect(fresh[0].status).toBe("TIMED");
    expect(reconcileMatches(fresh, [])).not.toBe(fresh);
    expect(reconcileMatches(fresh, [])).toEqual(fresh);
  });
});

describe("contradictsClock", () => {
  /** Sunday 6 December 2026, 16:36 UTC: the derby kicked off six minutes ago. */
  const NOW = Date.parse("2026-12-06T16:36:00Z");
  const derby = fixture(2, "TIMED", { utcDate: "2026-12-06T16:30:00Z" });

  it("flags a snapshot that still lists as not started a match due to have ended long ago", () => {
    // The provider's stale copy of the round, served again the evening the round is being played.
    const stale = [fixture(1, "TIMED", { utcDate: "2026-12-05T15:00:00Z" }), derby];

    expect(contradictsClock(stale, NOW)).toBe(true);
  });

  it("accepts a snapshot that agrees with the clock", () => {
    const sane = [
      fixture(1, "FINISHED", { utcDate: "2026-12-05T15:00:00Z" }),
      fixture(2, "IN_PLAY", { utcDate: "2026-12-06T16:30:00Z" }),
      fixture(3, "TIMED", { utcDate: "2026-12-12T15:00:00Z" }),
    ];
    expect(contradictsClock(sane, NOW)).toBe(false);

    // A match that has only just kicked off may legitimately still read "not started"...
    expect(contradictsClock([derby], NOW)).toBe(false);
    expect(contradictsClock([derby], NOW + KICKOFF_GRACE_MS)).toBe(true);
    // ...and a postponed match is evidence of nothing.
    expect(contradictsClock([fixture(1, "POSTPONED", { utcDate: "2026-12-05T15:00:00Z" })], NOW)).toBe(false);
  });
});

describe("isBehindSnapshot", () => {
  it("tells an answer that undoes what is already known", () => {
    const held = [fixture(1, "FINISHED"), fixture(2, "IN_PLAY", { score: { home: 1, away: 0 } })];
    const stale = [fixture(1, "TIMED"), fixture(2, "TIMED")];

    expect(isBehindSnapshot(stale, held)).toBe(true);
    expect(isBehindSnapshot([fixture(1, "FINISHED"), fixture(2, "IN_PLAY", { score: { home: 1, away: 0 } })], held)).toBe(false);
    // A newer score is ahead, not behind.
    const ahead = [fixture(1, "FINISHED"), fixture(2, "IN_PLAY", { score: { home: 2, away: 0 }, lastUpdated: "2026-12-06T16:40:00Z" })];
    expect(isBehindSnapshot(ahead, held)).toBe(false);
  });

  it("has nothing to compare against on a cold cache", () => {
    expect(isBehindSnapshot([fixture(1, "TIMED")], undefined)).toBe(false);
    expect(isBehindSnapshot([fixture(1, "TIMED")], [])).toBe(false);
  });
});

describe("reconcileWithPrevious", () => {
  it("never moves a match backwards on refresh", () => {
    const previous = [fixture(1, "FINISHED")];
    const regressed = [fixture(1, "TIMED", { lastUpdated: "2026-12-07T00:00:00Z" })];

    expect(reconcileWithPrevious(previous, regressed)[0].status).toBe("FINISHED");
    expect(reconcileWithPrevious(undefined, regressed)[0].status).toBe("TIMED");
  });
});
