import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as honoursModule from "../clubs/honours";
import * as leagueStatureModule from "../clubs/league-stature";
import * as rivalriesModule from "../clubs/rivalries";
import { LEAGUES } from "./leagues";
import type { FormResult, MatchStatus, Standing } from "./types";
import {
  ATTACK_FULL_GOALS_PER_TEAM,
  DOMESTIC_HOTNESS_PROFILE,
  HOTNESS_TIERS,
  HOTNESS_WEIGHTS,
  LEAGUE_STATURE_NOTABLE,
  PROXIMITY_SPAN_PLACES,
  REASON_LIMIT,
  REASON_MIN_CONTRIBUTION,
  TIER_LABELS_VI,
  TITLE_RACE_PLACES,
  hotnessTier,
  rankMatches,
  scoreMatch,
  type DomesticStanding,
  type Fixture,
  type HotnessContext,
} from "./hotness";
import * as hotnessModule from "./hotness";

const club = (id: number) => ({ id, name: `Club ${id}`, shortName: `Club ${id}`, tla: `C${id}`, crestUrl: null });

/** A mid-table side in steady form: 15 goals in 10 games (1.5 a game), 11 of the last 15 points. */
function row(position: number, overrides: Partial<Standing> = {}): Standing {
  return {
    position,
    club: club(1000 + position),
    played: 10,
    won: 5,
    drawn: 3,
    lost: 2,
    goalsFor: 15,
    goalsAgainst: 10,
    goalDifference: 5,
    points: 18,
    form: ["W", "W", "D", "W", "L"],
    cleanSheets: 2,
    ...overrides,
  };
}

/** A full league of steady mid-table sides; positions are what separate them. */
function tableOf(size = 20, overrides: (position: number) => Partial<Standing> = () => ({})): Standing[] {
  return Array.from({ length: size }, (_, index) => {
    const position = index + 1;
    return { ...row(position, overrides(position)), club: club(position) };
  });
}

function fixture(id: number, homeId: number, awayId: number, utcDate = "2026-12-12T15:00:00Z", status: MatchStatus = "TIMED"): Fixture {
  return { id, home: club(homeId), away: club(awayId), utcDate, status };
}

const wonFive: FormResult[] = ["W", "W", "W", "W", "W"];
const lostFive: FormResult[] = ["L", "L", "L", "L", "L"];

const ARSENAL = 57;
const CHELSEA = 61;
const FULHAM = 63;
const TOTTENHAM = 73;
const BAYERN = 5;
const REAL_MADRID = 86;
const COVENTRY = 1076;
const COMO = 7397;

describe("weights and tiers", () => {
  it("spreads the whole score over the eight factors, as designed (D1)", () => {
    expect(Object.values(HOTNESS_WEIGHTS).reduce((sum, weight) => sum + weight, 0)).toBeCloseTo(1, 10);
    expect(HOTNESS_WEIGHTS).toEqual({
      title: 0.22,
      domestic: 0.12,
      form: 0.16,
      proximity: 0.08,
      attack: 0.08,
      rivalry: 0.14,
      honours: 0.12,
      leagueStature: 0.08,
    });
  });

  it("maps scores to the three verdict tiers", () => {
    expect(HOTNESS_TIERS).toEqual({ mustWatch: 70, worthWatching: 45 });
    expect(hotnessTier(100)).toBe("must-watch");
    expect(hotnessTier(70)).toBe("must-watch");
    expect(hotnessTier(69)).toBe("worth-watching");
    expect(hotnessTier(45)).toBe("worth-watching");
    expect(hotnessTier(44)).toBe("casual");
    expect(hotnessTier(0)).toBe("casual");
    expect(TIER_LABELS_VI).toEqual({ "must-watch": "Nhất định phải xem", "worth-watching": "Đáng xem", casual: "Xem cho vui" });
  });
});

describe("scoreMatch factors", () => {
  it("boosts a meeting of the top two far above one between two mid-table sides", () => {
    const table = tableOf();

    const topTwo = scoreMatch(fixture(1, 1, 2), table);
    const midTable = scoreMatch(fixture(2, 10, 11), table);

    expect(topTwo.factors.title).toBeCloseTo((1 + (TITLE_RACE_PLACES - 1) / TITLE_RACE_PLACES) / 2, 5);
    expect(midTable.factors.title).toBe(0);
    // The top two also sit at the top of the domestic reading, which widens the gap further.
    expect(topTwo.score - midTable.score).toBeGreaterThanOrEqual(100 * HOTNESS_WEIGHTS.title * topTwo.factors.title);
  });

  it("fades the title stakes with every place further from the top", () => {
    const table = tableOf();
    // Neighbours only, so that nothing but their place in the table differs.
    const titleOf = (position: number) => scoreMatch(fixture(position, position, position + 1), table).factors.title;

    expect(titleOf(1)).toBeGreaterThan(titleOf(3));
    expect(titleOf(3)).toBeGreaterThan(titleOf(6));
    expect(titleOf(TITLE_RACE_PLACES + 1)).toBe(0);
  });

  it("rewards a club's depth in the domestic table, from the leader's 1 to the last place's 0", () => {
    const table = tableOf();

    expect(scoreMatch(fixture(1, 1, 2), table).factors.domestic).toBeCloseTo((1 + 18 / 19) / 2, 5);
    expect(scoreMatch(fixture(1, 10, 11), table).factors.domestic).toBeCloseTo((10 / 19 + 9 / 19) / 2, 5);
    expect(scoreMatch(fixture(1, 1, 20), table).factors.domestic).toBeCloseTo((1 + 0) / 2, 5);
  });

  it("lifts a match by the points its clubs took from their last five", () => {
    const hot = tableOf(20, () => ({ form: wonFive }));
    const cold = tableOf(20, () => ({ form: lostFive }));
    // Eighth against eleventh: no title stakes, so form is what separates the two.
    const fixture_ = fixture(1, 8, 11);

    const onFire = scoreMatch(fixture_, hot);
    const outOfSorts = scoreMatch(fixture_, cold);

    expect(onFire.factors.form).toBe(1);
    expect(outOfSorts.factors.form).toBe(0);
    expect(onFire.score - outOfSorts.score).toBe(100 * HOTNESS_WEIGHTS.form);
    // The default rows took 10 of the last 15 points each, so they sit in between.
    expect(scoreMatch(fixture_, tableOf()).factors.form).toBeCloseTo((10 + 10) / 30, 5);
  });

  it("measures proximity by the places between the two clubs", () => {
    const table = tableOf(20);
    const proximityOf = (a: number, b: number) => scoreMatch(fixture(1, a, b), table).factors.proximity;

    expect(proximityOf(5, 6)).toBe(1);
    expect(proximityOf(5, 10)).toBeCloseTo((PROXIMITY_SPAN_PLACES - 5) / (PROXIMITY_SPAN_PLACES - 1), 5);
    expect(proximityOf(5, PROXIMITY_SPAN_PLACES + 5)).toBe(0);
    // It does not matter which club is at home.
    expect(proximityOf(10, 5)).toBe(proximityOf(5, 10));
  });

  it("rewards free-scoring sides, measured per club per game", () => {
    const table = tableOf(20, () => ({ goalsFor: 25 }));
    const lethal = scoreMatch(fixture(1, 10, 11), table);

    expect(ATTACK_FULL_GOALS_PER_TEAM).toBe(2.5);
    expect(lethal.factors.attack).toBe(1);
    expect(scoreMatch(fixture(1, 10, 11), tableOf(20, () => ({ goalsFor: 0 }))).factors.attack).toBe(0);
    expect(scoreMatch(fixture(1, 10, 11), tableOf()).factors.attack).toBeCloseTo(1.5 / 2.5, 5);
  });

  it("carries the curated rivalry's intensity instead of a binary flag", () => {
    expect(scoreMatch(fixture(1, ARSENAL, TOTTENHAM), tableOf()).factors.rivalry).toBe(1);
    expect(scoreMatch(fixture(1, ARSENAL, CHELSEA), tableOf()).factors.rivalry).toBe(0.75);
    expect(scoreMatch(fixture(1, CHELSEA, FULHAM), tableOf()).factors.rivalry).toBe(0.55);
    expect(scoreMatch(fixture(1, COVENTRY, COMO), tableOf()).factors.rivalry).toBe(0);
  });

  it("scores the giants' cabinets above a mid-tier club's and an unlisted club's zero", () => {
    const table = tableOf();

    const giants = scoreMatch(fixture(1, BAYERN, REAL_MADRID), table).factors.honours;
    const middling = scoreMatch(fixture(1, ARSENAL, TOTTENHAM), table).factors.honours;
    const unlisted = scoreMatch(fixture(1, 1010, 1011), table).factors.honours;

    expect(giants).toBeGreaterThan(middling);
    expect(middling).toBeGreaterThan(unlisted);
    expect(unlisted).toBe(0);
  });

  it("reads league stature from the competition for a league, and from the clubs' leagues in a cup", () => {
    const table = tableOf();
    const cupTable = tableOf(36);

    // Every Premier League meeting carries the league's own stature of one.
    expect(scoreMatch(fixture(1, 1010, 1011), table).factors.leagueStature).toBe(1);
    // A cup match reads each club's domestic league: Bundesliga against La Liga.
    expect(scoreMatch(fixture(1, BAYERN, REAL_MADRID), cupTable, LEAGUES.CL.hotnessProfile).factors.leagueStature).toBeCloseTo((0.85 + 0.9) / 2, 5);
    // A club from an uncovered league takes the fallback stature.
    expect(scoreMatch(fixture(1, 610, 613), cupTable, LEAGUES.CL.hotnessProfile).factors.leagueStature).toBe(0.35);
  });
});

describe("scoreMatch bounds", () => {
  it("scores an unranked fixture with nothing behind it at nearly nothing", () => {
    const bare = scoreMatch(fixture(1, ARSENAL, 1044), []);

    // Only the static registries (honours, stature) speak when no table is known.
    expect(bare.score).toBeGreaterThan(0);
    expect(bare.score).toBeLessThanOrEqual(20);
    expect(bare.tier).toBe("casual");
    expect(bare.reasons).toEqual([]);
    // A rivalry still counts when nothing else is known, e.g. before a ball is kicked.
    expect(scoreMatch(fixture(1, ARSENAL, TOTTENHAM), []).score).toBeGreaterThan(30);
  });

  it("never leaves 0–100, however lopsided the inputs", () => {
    const runaway = [
      { ...row(1), club: club(ARSENAL), goalsFor: 90, form: wonFive },
      { ...row(2), club: club(TOTTENHAM), goalsFor: 90, form: wonFive },
    ];

    for (const { hotness } of rankMatches(
      [fixture(1, 1, 2), fixture(2, 1, 20), fixture(3, ARSENAL, TOTTENHAM)],
      [...runaway, ...tableOf().slice(2)],
    )) {
      expect(Number.isInteger(hotness.score)).toBe(true);
      expect(hotness.score).toBeGreaterThanOrEqual(0);
      expect(hotness.score).toBeLessThanOrEqual(100);
    }
  });
});

describe("scoreMatch reasons", () => {
  it("cites the title race with both table positions when the top two meet", () => {
    const { reasons } = scoreMatch(fixture(1, 2, 1), tableOf());

    expect(reasons[0]).toBe("Tranh vô địch (hạng 1 – hạng 2)");
    expect(reasons).toContain("Sát nhau trên bảng (cách 1 bậc)");
    expect(reasons.length).toBeLessThanOrEqual(REASON_LIMIT);
  });

  it("cites recent form for a mid-table match between two sides on a run", () => {
    const table = tableOf(20, () => ({ form: wonFive }));
    const { reasons, factors } = scoreMatch(fixture(1, 8, 11), table);

    expect(factors.title).toBe(0);
    expect(reasons[0]).toBe("Phong độ: TTTTT – TTTTT");
    expect(reasons.join(" ")).not.toMatch(/vô địch/);
  });

  it("does not call a match a title race when only one club is in it", () => {
    expect(scoreMatch(fixture(1, 1, 7), tableOf()).reasons).toContain("Chạm trán đội tranh vô địch (hạng 1 – hạng 7)");
    expect(scoreMatch(fixture(1, 7, 1), tableOf()).reasons).toContain("Chạm trán đội tranh vô địch (hạng 1 – hạng 7)");
    expect(scoreMatch(fixture(1, 3, 6), tableOf()).reasons).toContain("Tranh vô địch (hạng 3 – hạng 6)");
  });

  it("writes form with Vietnamese letters and goals with a decimal comma", () => {
    const table = tableOf(20, (position) => ({
      form: position % 2 === 0 ? ["W", "D", "L", "W", "W"] : ["L", "L", "D", "L", "W"],
      goalsFor: position === 11 ? 30 : 15,
    }));

    expect(scoreMatch(fixture(1, 10, 11), table).reasons).toContain("Phong độ: THBTT – BBHBT");
    expect(scoreMatch(fixture(1, 10, 11), table).reasons).toContain("Hàng công bật lửa (1,5 – 3,0 bàn/trận)");
  });

  it("cites the rivalry by its Vietnamese name, however small its share of the score", () => {
    const { reasons } = scoreMatch(fixture(1, ARSENAL, TOTTENHAM), tableOf());

    expect(reasons).toContain("Derby Bắc London");
  });

  it("cites only factors that add a meaningful share, at most four of them", () => {
    // Ninth against twentieth, both out of form and goal-shy: nothing drives this match.
    const dull = scoreMatch(fixture(1, 9, 20), tableOf(20, () => ({ form: lostFive, goalsFor: 3 })));

    expect(dull.reasons).toEqual([]);
    expect(scoreMatch(fixture(1, 1, 2), tableOf(20, () => ({ goalsFor: 30, form: wonFive }))).reasons.length).toBeLessThanOrEqual(REASON_LIMIT);
    expect(REASON_MIN_CONTRIBUTION).toBe(0.065);
    expect(REASON_LIMIT).toBe(4);
  });

  it("does not cite domestic standings or league stature for a league's own matchweek", () => {
    const { reasons } = scoreMatch(fixture(1, 1, 2), tableOf());

    expect(reasons.join(" ")).not.toContain("Vị thế nội địa");
    expect(reasons.join(" ")).not.toContain("Vị thế giải đấu");
  });
});

describe("scoreMatch with a cup's profile (Champions League)", () => {
  const CL_PROFILE = LEAGUES.CL.hotnessProfile;
  /** A 36-row league-phase table of steady sides; positions are what separate them. */
  const cupTable = tableOf(36);

  it("races the direct-qualification places, not a six-place title race", () => {
    const clash = scoreMatch(fixture(1, 2, 5), cupTable, CL_PROFILE);

    expect(clash.factors.title).toBeCloseTo(((8 + 1 - 2) / 8 + (8 + 1 - 5) / 8) / 2, 5);
    // The same meeting under the domestic profile fades faster: five places of a six-place race.
    expect(scoreMatch(fixture(1, 2, 5), cupTable, DOMESTIC_HOTNESS_PROFILE).factors.title).toBeLessThan(clash.factors.title);
  });

  it("cites the direct-qualification race in the verdict's reasons", () => {
    expect(scoreMatch(fixture(1, 2, 5), cupTable, CL_PROFILE).reasons).toContain("Tranh vé trực tiếp (hạng 2 – hạng 5)");
    expect(scoreMatch(fixture(1, 3, 12), cupTable, CL_PROFILE).reasons).toContain(
      "Chạm trán đội tranh vé trực tiếp (hạng 3 – hạng 12)",
    );
  });

  it("scales table proximity to the 36-team league phase", () => {
    // Twelve places apart: out of reach in a league, still close in a 36-team phase.
    expect(scoreMatch(fixture(1, 1, 13), cupTable, DOMESTIC_HOTNESS_PROFILE).factors.proximity).toBe(0);
    expect(scoreMatch(fixture(1, 1, 13), cupTable, CL_PROFILE).factors.proximity).toBeCloseTo((18 - 12) / 17, 5);
  });

  it("cites domestic standings, honours and the rivalry when decorated clubs with tables meet", () => {
    // Bayern second in the Bundesliga, Real Madrid leading La Liga; no form yet, so those slots go to pedigree.
    const context: HotnessContext = new Map<number, DomesticStanding>([
      [BAYERN, { position: 2, tableSize: 18, leagueCode: "BL1" }],
      [REAL_MADRID, { position: 1, tableSize: 20, leagueCode: "PD" }],
    ]);
    const giantsTable = [...cupTable];
    giantsTable[1] = { ...giantsTable[1], club: club(BAYERN), form: [] };
    giantsTable[4] = { ...giantsTable[4], club: club(REAL_MADRID), form: [] };

    const { reasons } = scoreMatch(fixture(1, BAYERN, REAL_MADRID), giantsTable, CL_PROFILE, context);

    expect(reasons).toContain("Vị thế nội địa (Bundesliga: hạng 2 – La Liga: hạng 1)");
    expect(reasons).toContain("Bề dày danh hiệu (6 – 15 C1)");
    expect(reasons).toContain("Duyên nợ C1: Real Madrid – Bayern");
    expect(reasons.length).toBeLessThanOrEqual(REASON_LIMIT);
  });

  it("cites league stature when both clubs come from top leagues, in a cup only", () => {
    // Arsenal and Manchester United, parked mid-phase with nothing else to say: stature is what remains.
    const englishTable = [...cupTable];
    englishTable[14] = { ...englishTable[14], club: club(ARSENAL), form: [], goalsFor: 3 };
    englishTable[19] = { ...englishTable[19], club: club(66), form: [], goalsFor: 3 };

    const { reasons } = scoreMatch(fixture(1, ARSENAL, 66), englishTable, CL_PROFILE);

    expect(reasons).toContain("Vị thế giải đấu (Ngoại hạng Anh)");
    expect(reasons).toContain("Bề dày danh hiệu (0 – 3 C1)");
    expect(reasons).toContain("Kinh điển Anh: Arsenal – Man United");
    // The same meeting inside the Premier League names no stature pill.
    const domestic = scoreMatch(fixture(2, ARSENAL, 66), englishTable, DOMESTIC_HOTNESS_PROFILE);
    expect(domestic.reasons.join(" ")).not.toContain("Vị thế giải đấu");
  });

  it("renormalizes neutrally when neither, one, or both clubs have a domestic standing", () => {
    const giantsTable = [...cupTable];
    giantsTable[1] = { ...giantsTable[1], club: club(BAYERN) };
    giantsTable[4] = { ...giantsTable[4], club: club(REAL_MADRID) };
    const match = fixture(1, BAYERN, REAL_MADRID);
    const oneKnown: HotnessContext = new Map([[BAYERN, { position: 2, tableSize: 18, leagueCode: "BL1" }]]);
    const bothKnown: HotnessContext = new Map([
      [BAYERN, { position: 2, tableSize: 18, leagueCode: "BL1" }],
      [REAL_MADRID, { position: 1, tableSize: 20, leagueCode: "PD" }],
    ]);

    const none = scoreMatch(match, giantsTable, CL_PROFILE);
    const one = scoreMatch(match, giantsTable, CL_PROFILE, oneKnown);
    const both = scoreMatch(match, giantsTable, CL_PROFILE, bothKnown);

    // More domestic knowledge gives the domestic factor its share back, without inventing a position.
    expect(none.factors.domestic).toBe(0);
    expect(one.factors.domestic).toBeCloseTo((18 - 2) / 17, 5);
    expect(both.factors.domestic).toBeCloseTo(((18 - 2) / 17 + 1) / 2, 5);
    expect(none.score).toBe(80);
    expect(one.score).toBe(81);
    expect(both.score).toBe(82);
    for (const breakdown of [none, one, both]) {
      expect(breakdown.score).toBeGreaterThanOrEqual(0);
      expect(breakdown.score).toBeLessThanOrEqual(100);
    }
  });

  it("keeps determinism and ordering under the cup profile", () => {
    const fixtures = [fixture(1, 2, 5), fixture(2, 20, 21), fixture(3, 1, 8), fixture(4, 30, 31)];

    expect(rankMatches(fixtures, cupTable, CL_PROFILE)).toEqual(rankMatches(fixtures, cupTable, CL_PROFILE));
    expect(rankMatches(fixtures, cupTable, CL_PROFILE)[0].match.id).toBe(1);
  });
});

describe("rankMatches", () => {
  it("orders matches hottest first and numbers them from one", () => {
    const table = tableOf();
    const ranked = rankMatches([fixture(1, 10, 11), fixture(2, 1, 2), fixture(3, 5, 6), fixture(4, 18, 19)], table);

    expect(ranked.map((entry) => entry.rank)).toEqual([1, 2, 3, 4]);
    expect(ranked.map((entry) => entry.match.id)).toEqual([2, 3, 1, 4]);
    for (let index = 1; index < ranked.length; index += 1) {
      expect(ranked[index - 1].hotness.score).toBeGreaterThanOrEqual(ranked[index].hotness.score);
    }
  });

  it("breaks ties by kickoff and then by match id, whatever order the fixtures arrive in", () => {
    // An empty table leaves nothing to separate the fixtures but their kickoff and id.
    const fixtures = [
      fixture(9, 1010, 1011, "2026-12-12T17:30:00Z"),
      fixture(3, 1012, 1013, "2026-12-12T15:00:00Z"),
      fixture(7, 1014, 1015, "2026-12-12T15:00:00Z"),
    ];
    const expected = [3, 7, 9];

    expect(rankMatches(fixtures, []).map((entry) => entry.match.id)).toEqual(expected);
    expect(rankMatches([...fixtures].reverse(), []).map((entry) => entry.match.id)).toEqual(expected);
  });

  it("gives the same scores and the same order when recomputed on unchanged inputs", () => {
    const table = tableOf(20, (position) => ({ form: wonFive.slice(0, 1 + (position % 5)) as FormResult[] }));
    const fixtures = [fixture(1, ARSENAL, TOTTENHAM), fixture(2, 1, 20), fixture(3, 4, 5), fixture(4, 9, 10)];

    expect(rankMatches(fixtures, table)).toEqual(rankMatches(fixtures, table));
    // Each entry carries exactly what scoring that fixture on its own gives.
    for (const entry of rankMatches(fixtures, table)) {
      expect(entry.hotness).toEqual(scoreMatch(entry.match, table));
    }
  });

  it("moves a match when the table underneath it changes", () => {
    const before = tableOf();
    // A round later, clubs 14 and 15 have climbed to the top two places and the old leaders dropped to 4th and 5th.
    const moved: Record<number, number> = { 14: 1, 15: 2, 12: 4, 13: 5 };
    const after = before.map((standing) => ({ ...standing, position: moved[standing.club.id] ?? standing.position }));
    const fixtures = [fixture(1, 14, 15), fixture(2, 12, 13)];

    expect(rankMatches(fixtures, before).map((entry) => entry.match.id)).toEqual([2, 1]);
    expect(rankMatches(fixtures, after).map((entry) => entry.match.id)).toEqual([1, 2]);
  });

  it("leaves out matches that are off their schedule", () => {
    expect(rankMatches([fixture(1, 1, 2, "2026-12-12T15:00:00Z", "POSTPONED"), fixture(2, 3, 4)], tableOf())).toHaveLength(1);
  });

  it("ranks an empty matchweek as empty", () => {
    expect(rankMatches([], tableOf())).toEqual([]);
  });
});

describe("docs/hotness.md", () => {
  const doc = readFileSync(join(process.cwd(), "docs/hotness.md"), "utf8");
  const exported = { ...hotnessModule, ...rivalriesModule, ...honoursModule, ...leagueStatureModule };
  /** Table cells of the form "| `NAME.path` | `value` |", wherever they sit in a row. */
  const documented = [...doc.matchAll(/\|\s*`([A-Z][A-Z0-9_]*(?:\.[A-Za-z0-9_-]+)*)`\s*\|\s*`([^`]+)`\s*\|/g)];

  it("names constants the way the code does, with the values the code has", () => {
    expect(documented.length).toBeGreaterThanOrEqual(20);

    for (const [, name, value] of documented) {
      const actual = name.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown>)?.[key], exported);
      expect(actual, name).not.toBeUndefined();
      if (typeof actual === "number") {
        expect(Number(value), name).toBe(actual);
      } else {
        expect(value, name).toBe(String(actual));
      }
    }
  });

  it("mentions every constant the scoring module exports", () => {
    const constants = Object.keys(hotnessModule).filter((name) => /^[A-Z][A-Z0-9_]*$/.test(name));

    expect(constants.length).toBeGreaterThanOrEqual(10);
    for (const name of constants) {
      expect(doc, name).toContain("`" + name);
    }
  });

  it("documents the curated registries the score draws on", () => {
    for (const registry of ["RIVALRIES", "CLUB_HONOURS", "DOMESTIC_LEAGUE_STATURE", "HONOURS_POINTS", "DOMESTIC_LEAGUE_NAMES_VI", "DOMESTIC_LEAGUE_CODES"]) {
      expect(doc, registry).toContain("`" + registry + "`");
    }
    expect(doc).toContain("cập nhật theo mùa");
    expect(doc).toMatch(/thiếu|không có bảng/i);
  });

  it("keeps LEAGUE_STATURE_NOTABLE inside the stature scale", () => {
    expect(LEAGUE_STATURE_NOTABLE).toBeGreaterThan(0);
    expect(LEAGUE_STATURE_NOTABLE).toBeLessThan(1);
  });
});
