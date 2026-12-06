import { describe, expect, it } from "vitest";
import { currentMatchday, groupByVietnamDay, matchdaysWithFixtures } from "./matchweek";
import type { Club, Match, MatchStatus } from "./types";

const club = (id: number): Club => ({ id, name: `Club ${id}`, shortName: `Club ${id}`, tla: `C${id}`, crestUrl: null });

function fixture(id: number, matchday: number, utcDate: string, status: MatchStatus = "TIMED"): Match {
  return {
    id,
    league: "PL",
    seasonStartYear: 2026,
    matchday,
    utcDate,
    status,
    lastUpdated: null,
    home: club(id * 2),
    away: club(id * 2 + 1),
    score: status === "FINISHED" ? { home: 1, away: 0 } : { home: null, away: null },
    halfTimeScore: { home: null, away: null },
    winner: status === "FINISHED" ? "HOME" : null,
  };
}

/** Saturday 6 December 2026, 16:00 Vietnam time. */
const SATURDAY = Date.parse("2026-12-06T09:00:00Z");

function round(matchday: number, dates: string[], status: MatchStatus = "TIMED"): Match[] {
  return dates.map((date, index) => fixture(matchday * 100 + index, matchday, date, status));
}

const PAST = ["2026-12-01T19:30:00Z", "2026-12-02T19:30:00Z", "2026-12-03T19:30:00Z"];
const TONIGHT = ["2026-12-06T17:30:00Z", "2026-12-06T20:00:00Z"];
const NEXT_WEEK = ["2026-12-12T12:30:00Z", "2026-12-12T15:00:00Z"];

describe("currentMatchday", () => {
  it("shows the matchweek in progress when the visitor arrives mid-week", () => {
    const matches = [...round(13, PAST, "FINISHED"), ...round(14, PAST, "FINISHED"), ...round(14, TONIGHT), ...round(15, NEXT_WEEK)];

    expect(currentMatchday(matches, SATURDAY)).toBe(14);
    expect(currentMatchday(matches, SATURDAY, 14)).toBe(14);
  });

  it("prefers the matchweek with a match in play", () => {
    const playing = [...round(14, PAST, "FINISHED"), fixture(1408, 14, "2026-12-06T14:00:00Z", "IN_PLAY"), ...round(15, NEXT_WEEK)];

    expect(currentMatchday(playing, SATURDAY - 5 * 3600_000, 15)).toBe(14);
  });

  it("stays on a matchweek whose last match has just kicked off while the provider still lists it as not started", () => {
    // Sunday 23:35 in Vietnam: the derby is six minutes old, but the provider has moved on to matchday 15
    // and its copy of the match still reads "not started".
    const lagging = [...round(14, PAST, "FINISHED"), fixture(1408, 14, "2026-12-06T16:30:00Z", "TIMED"), ...round(15, NEXT_WEEK)];
    const fiveMinutesIn = Date.parse("2026-12-06T16:35:00Z");

    expect(currentMatchday(lagging, fiveMinutesIn, 15)).toBe(14);
  });

  it("does not wait on a postponed match, nor on one that is long overdue", () => {
    const next = [...round(15, NEXT_WEEK)];
    const fiveMinutesIn = Date.parse("2026-12-06T16:35:00Z");

    expect(currentMatchday([...round(14, PAST, "FINISHED"), fixture(1408, 14, "2026-12-06T16:30:00Z", "POSTPONED"), ...next], fiveMinutesIn, 15)).toBe(15);
    const hoursLater = Date.parse("2026-12-06T20:00:00Z");
    expect(currentMatchday([...round(14, PAST, "FINISHED"), fixture(1408, 14, "2026-12-06T16:30:00Z", "TIMED"), ...next], hoursLater, 15)).toBe(15);
  });

  it("moves on to the next matchweek when the reported one is fully played", () => {
    const between = [...round(14, PAST, "FINISHED"), ...round(15, NEXT_WEEK)];

    expect(currentMatchday(between, SATURDAY, 14)).toBe(15);
  });

  it("picks the earliest upcoming matchweek when the provider reports none", () => {
    const matches = [...round(14, PAST, "FINISHED"), ...round(16, NEXT_WEEK), ...round(15, NEXT_WEEK)];

    expect(currentMatchday(matches, SATURDAY)).toBe(15);
  });

  it("lands on the opening matchweek before the season starts", () => {
    const matches = [...round(2, NEXT_WEEK), ...round(1, ["2026-12-08T19:00:00Z"])];

    expect(currentMatchday(matches, SATURDAY)).toBe(1);
    expect(currentMatchday(matches, SATURDAY, 1)).toBe(1);
  });

  it("stays on the last matchweek after the season ends", () => {
    const finished = [...round(37, PAST, "FINISHED"), ...round(38, ["2026-12-04T19:00:00Z", "2026-12-05T19:00:00Z"], "FINISHED")];

    expect(currentMatchday(finished, SATURDAY, 38)).toBe(38);
  });

  it("returns null when nothing is published", () => {
    expect(currentMatchday([], SATURDAY, 1)).toBeNull();
  });
});

describe("matchdaysWithFixtures", () => {
  it("lists matchweeks ascending and without duplicates", () => {
    const matches = [...round(14, TONIGHT), ...round(12, PAST), ...round(13, PAST)];

    expect(matchdaysWithFixtures(matches)).toEqual([12, 13, 14]);
    expect(matchdaysWithFixtures([])).toEqual([]);
  });
});

describe("groupByVietnamDay", () => {
  it("groups by Vietnam date, so a late English kickoff lands on the next day", () => {
    // 12:30 and 15:00 UTC are still Saturday evening in Vietnam (19:30, 22:00); 20:00 UTC is 03:00 on Sunday.
    const groups = groupByVietnamDay(
      [
        fixture(1, 14, "2026-12-05T12:30:00Z", "FINISHED"),
        fixture(2, 14, "2026-12-05T20:00:00Z"),
        fixture(3, 14, "2026-12-05T15:00:00Z", "FINISHED"),
      ],
      "PL",
    );

    expect(groups.map((group) => [group.label, group.matches.map((match) => match.id)])).toEqual([
      ["Thứ 7, 05/12", [1, 3]],
      ["Chủ nhật, 06/12", [2]],
    ]);
  });

  it("orders days ascending", () => {
    const groups = groupByVietnamDay(
      [fixture(1, 15, "2026-12-08T19:30:00Z"), fixture(2, 14, "2026-12-05T12:30:00Z")],
      "PL",
    );

    expect(groups.map((group) => group.dateKey)).toEqual(["2026-12-05", "2026-12-09"]);
  });
});
