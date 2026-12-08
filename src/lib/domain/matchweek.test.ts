import { describe, expect, it } from "vitest";
import {
  currentMatchday,
  currentRound,
  fixturesOfRound,
  groupByVietnamDay,
  legLabels,
  matchdayOfRound,
  matchdaysWithFixtures,
  roundKeyOf,
  roundOptions,
} from "./matchweek";
import { LEAGUES } from "./leagues";
import type { Club, Match, MatchStatus } from "./types";

const club = (id: number): Club => ({ id, name: `Club ${id}`, shortName: `Club ${id}`, tla: `C${id}`, crestUrl: null });

function fixture(id: number, matchday: number, utcDate: string, status: MatchStatus = "TIMED"): Match {
  return {
    id,
    league: "PL",
    seasonStartYear: 2026,
    matchday,
    stage: "LEAGUE_STAGE",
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

/** A Champions League match: a league-phase matchday or a knockout stage. */
function cupFixture(id: number, options: { stage?: string; matchday?: number | null; utcDate: string; status?: MatchStatus; homeId?: number; awayId?: number }): Match {
  const base = fixture(id, options.matchday ?? 1, options.utcDate, options.status ?? "TIMED");
  return {
    ...base,
    league: "CL",
    stage: options.stage ?? "LEAGUE_STAGE",
    matchday: options.matchday ?? null,
    home: club(options.homeId ?? id * 2),
    away: club(options.awayId ?? id * 2 + 1),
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

describe("cup rounds", () => {
  const CL = LEAGUES.CL;
  /** The cup as it stands in December 2026: league-phase matchdays, no knockout published. */
  const leaguePhase = [
    ...Array.from({ length: 8 }, (_, index) => cupFixture(100 + index, { matchday: 6, utcDate: "2026-12-08T17:45:00Z" })),
    ...Array.from({ length: 8 }, (_, index) => cupFixture(200 + index, { matchday: 5, utcDate: "2026-11-26T17:45:00Z", status: "FINISHED" })),
  ];
  const DECEMBER = Date.parse("2026-12-07T12:00:00Z");

  it("keys a match by its knockout stage, falling back to its matchday in the league phase", () => {
    expect(roundKeyOf(cupFixture(1, { matchday: 6, utcDate: "2026-12-08T17:45:00Z" }))).toBe("6");
    expect(roundKeyOf(cupFixture(2, { stage: "QUARTER_FINALS", utcDate: "2027-04-07T19:00:00Z" }))).toBe("QUARTER_FINALS");
    expect(matchdayOfRound("6")).toBe(6);
    expect(matchdayOfRound("QUARTER_FINALS")).toBeNull();
  });

  it("lists every league-phase matchday, then each knockout round once its fixtures are published", () => {
    const options = roundOptions(leaguePhase, CL);
    expect(options).toHaveLength(8);
    expect(options[0]).toEqual({ key: "1", label: "Vòng 1", hasFixtures: false });
    expect(options.find((option) => option.key === "5")).toEqual({ key: "5", label: "Vòng 5", hasFixtures: true });
    expect(options[7]).toEqual({ key: "8", label: "Vòng 8", hasFixtures: false });

    const withKnockout = roundOptions([...leaguePhase, cupFixture(300, { stage: "ROUND_OF_16", utcDate: "2027-02-17T20:00:00Z" })], CL);
    expect(withKnockout).toHaveLength(9);
    expect(withKnockout[8]).toEqual({ key: "ROUND_OF_16", label: "Vòng 1/8", hasFixtures: true });
  });

  it("still gives an unnamed knockout stage an entry, so no published match is invisible", () => {
    const options = roundOptions([cupFixture(400, { stage: "SOMETHING_NEW", utcDate: "2027-03-01T20:00:00Z" })], CL);
    expect(options).toHaveLength(9);
    expect(options[8]).toEqual({ key: "SOMETHING_NEW", label: "Vòng knockout", hasFixtures: true });
  });

  it("cuts one round's fixtures out of a season", () => {
    expect(fixturesOfRound(leaguePhase, "6")).toHaveLength(8);
    expect(fixturesOfRound(leaguePhase, "QUARTER_FINALS")).toHaveLength(0);
  });

  it("defaults to the current league-phase matchday mid-phase", () => {
    expect(currentRound(leaguePhase, DECEMBER, 6, CL)).toBe("6");
  });

  it("defaults to a knockout round once one is in play, ahead of any league-phase leftovers", () => {
    const matches = [
      ...leaguePhase.map((match) => ({ ...match, status: "FINISHED" as MatchStatus })),
      cupFixture(310, { stage: "ROUND_OF_16", utcDate: "2027-02-16T20:00:00Z", status: "IN_PLAY" }),
    ];
    expect(currentRound(matches, Date.parse("2027-02-16T20:30:00Z"), 8, CL)).toBe("ROUND_OF_16");
  });

  it("defaults to the last league-phase matchday while no knockout match is published, never an error", () => {
    const finished = leaguePhase.map((match) => ({ ...match, status: "FINISHED" as MatchStatus }));
    expect(currentRound(finished, Date.parse("2027-01-28T12:00:00Z"), 8, CL)).toBe("6");
  });

  it("defaults to the earliest published knockout round once the league phase is over", () => {
    const matches = [
      ...leaguePhase.map((match) => ({ ...match, status: "FINISHED" as MatchStatus })),
      cupFixture(320, { stage: "ROUND_OF_16", utcDate: "2027-02-17T20:00:00Z" }),
      cupFixture(321, { stage: "QUARTER_FINALS", utcDate: "2027-04-07T19:00:00Z" }),
    ];
    expect(currentRound(matches, Date.parse("2027-02-01T12:00:00Z"), 8, CL)).toBe("ROUND_OF_16");
  });

  it("answers leagues exactly like currentMatchday, as a round key", () => {
    const matches = [...round(13, PAST, "FINISHED"), ...round(14, PAST, "FINISHED"), ...round(14, TONIGHT), ...round(15, NEXT_WEEK)];
    expect(currentRound(matches, SATURDAY, null, LEAGUES.PL)).toBe(String(currentMatchday(matches, SATURDAY)));
  });

  it("labels the two legs of a knockout tie and leaves one-off meetings alone", () => {
    const legs = [
      cupFixture(1, { stage: "QUARTER_FINALS", utcDate: "2027-04-07T19:00:00Z", homeId: 10, awayId: 20 }),
      cupFixture(2, { stage: "QUARTER_FINALS", utcDate: "2027-04-14T19:00:00Z", homeId: 20, awayId: 10 }),
      cupFixture(3, { stage: "QUARTER_FINALS", utcDate: "2027-04-08T19:00:00Z", homeId: 30, awayId: 40 }),
    ];
    const labels = legLabels(legs);
    expect(labels.get(1)).toBe("Lượt 1");
    expect(labels.get(2)).toBe("Lượt 2");
    expect(labels.has(3)).toBe(false);
  });
});
