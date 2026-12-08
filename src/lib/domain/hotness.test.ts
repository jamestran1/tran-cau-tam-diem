import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as derbiesModule from "../clubs/derbies";
import { LEAGUES } from "./leagues";
import type { FormResult, MatchStatus, Standing } from "./types";
import {
  ATTACK_FULL_GOALS_PER_TEAM,
  DOMESTIC_HOTNESS_PROFILE,
  HOTNESS_TIERS,
  HOTNESS_WEIGHTS,
  PROXIMITY_SPAN_PLACES,
  REASON_LIMIT,
  TIER_LABELS_VI,
  TITLE_RACE_PLACES,
  hotnessTier,
  rankMatches,
  scoreMatch,
  type Fixture,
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

describe("weights and tiers", () => {
  it("spreads the whole score over the five factors, as designed (D6)", () => {
    expect(Object.values(HOTNESS_WEIGHTS).reduce((sum, weight) => sum + weight, 0)).toBeCloseTo(1, 10);
    expect(HOTNESS_WEIGHTS).toEqual({ title: 0.35, form: 0.25, proximity: 0.15, attack: 0.15, derby: 0.1 });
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
    expect(topTwo.score - midTable.score).toBeCloseTo(100 * HOTNESS_WEIGHTS.title * topTwo.factors.title, 0);
  });

  it("fades the title stakes with every place further from the top", () => {
    const table = tableOf();
    // Neighbours only, so that nothing but their place in the table differs.
    const titleOf = (position: number) => scoreMatch(fixture(position, position, position + 1), table).factors.title;

    expect(titleOf(1)).toBeGreaterThan(titleOf(3));
    expect(titleOf(3)).toBeGreaterThan(titleOf(6));
    expect(titleOf(TITLE_RACE_PLACES + 1)).toBe(0);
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
    expect(onFire.score - outOfSorts.score).toBe(25);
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

  it("gives a listed derby a fixed bonus of ten points", () => {
    // Two tables that differ only in which clubs hold the top two places.
    const rivals: Standing[] = [
      { ...row(1), club: club(57) }, // Arsenal
      { ...row(2), club: club(73) }, // Tottenham Hotspur
    ];
    const strangers: Standing[] = [
      { ...row(1), club: club(1076) }, // Coventry City
      { ...row(2), club: club(7397) }, // Como 1907
    ];

    const derby = scoreMatch(fixture(1, 57, 73), rivals);
    const ordinary = scoreMatch(fixture(2, 1076, 7397), strangers);

    expect(derby.factors.derby).toBe(1);
    expect(ordinary.factors.derby).toBe(0);
    expect({ ...derby, factors: { ...derby.factors, derby: 0 }, score: 0, reasons: [] }).toEqual({
      ...ordinary,
      factors: { ...ordinary.factors, derby: 0 },
      score: 0,
      reasons: [],
    });
    expect(derby.score - ordinary.score).toBe(10);
    expect(derby.reasons).toContain("Derby Bắc London");
  });
});

describe("scoreMatch bounds", () => {
  it("scores an unranked fixture with nothing behind it at zero", () => {
    const bare = scoreMatch(fixture(1, 57, 1044), []);

    expect(bare.score).toBe(0);
    expect(bare.tier).toBe("casual");
    expect(bare.reasons).toEqual([]);
    // A derby still counts when nothing else is known, e.g. before a ball is kicked.
    expect(scoreMatch(fixture(1, 57, 73), []).score).toBe(10);
  });

  it("never leaves 0–100, however lopsided the inputs", () => {
    const runaway = [
      { ...row(1), club: club(57), goalsFor: 90, form: wonFive },
      { ...row(2), club: club(73), goalsFor: 90, form: wonFive },
    ];
    // First against second cannot take the full 35 for title stakes, since only one club can lead.
    expect(scoreMatch(fixture(1, 57, 73), runaway).score).toBe(97);
    expect(scoreMatch(fixture(1, 1, 2), runaway.map((standing) => ({ ...standing, club: club(standing.position) }))).score).toBe(87);

    for (const { hotness } of rankMatches([fixture(1, 1, 2), fixture(2, 1, 20), fixture(3, 57, 73)], [...runaway, ...tableOf().slice(2)])) {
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
    expect(reasons).toHaveLength(REASON_LIMIT);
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
      goalsFor: position === 11 ? 23 : 15,
    }));

    expect(scoreMatch(fixture(1, 10, 11), table).reasons).toContain("Phong độ: THBTT – BBHBT");
    expect(scoreMatch(fixture(1, 10, 11), table).reasons).toContain("Hàng công bật lửa (1,5 – 2,3 bàn/trận)");
  });

  it("cites only factors that add a meaningful share, at most three of them", () => {
    // Ninth against twentieth, both out of form and goal-shy: nothing drives this match.
    const dull = scoreMatch(fixture(1, 9, 20), tableOf(20, () => ({ form: lostFive, goalsFor: 3 })));

    expect(dull.reasons).toEqual([]);
    expect(scoreMatch(fixture(1, 1, 2), tableOf(20, () => ({ goalsFor: 30, form: wonFive }))).reasons).toHaveLength(3);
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
    const table = tableOf();
    const fixtures = [
      fixture(9, 10, 11, "2026-12-12T17:30:00Z"),
      fixture(3, 12, 13, "2026-12-12T15:00:00Z"),
      fixture(7, 14, 15, "2026-12-12T15:00:00Z"),
    ];
    const expected = [3, 7, 9];

    expect(rankMatches(fixtures, table).map((entry) => entry.match.id)).toEqual(expected);
    expect(rankMatches([...fixtures].reverse(), table).map((entry) => entry.match.id)).toEqual(expected);
  });

  it("gives the same scores and the same order when recomputed on unchanged inputs", () => {
    const table = tableOf(20, (position) => ({ form: wonFive.slice(0, 1 + (position % 5)) as FormResult[] }));
    const fixtures = [fixture(1, 57, 73), fixture(2, 1, 20), fixture(3, 4, 5), fixture(4, 9, 10)];

    expect(rankMatches(fixtures, table)).toEqual(rankMatches(fixtures, table));
    // Each entry carries exactly what scoring that fixture on its own gives.
    for (const entry of rankMatches(fixtures, table)) {
      expect(entry.hotness).toEqual(scoreMatch(entry.match, table));
    }
  });

  it("moves a match when the table underneath it changes", () => {
    const before = tableOf();
    // A round later, clubs 4 and 5 have climbed to the top two places and the old leaders dropped to 4th and 5th.
    const moved: Record<number, number> = { 4: 1, 5: 2, 1: 4, 2: 5 };
    const after = before.map((standing) => ({ ...standing, position: moved[standing.club.id] ?? standing.position }));
    const fixtures = [fixture(1, 4, 5), fixture(2, 2, 3)];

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
  const exported = { ...hotnessModule, ...derbiesModule };
  /** Table cells of the form "| `NAME.path` | `value` |", wherever they sit in a row. */
  const documented = [...doc.matchAll(/\|\s*`([A-Z][A-Z0-9_]*(?:\.[A-Za-z]+)*)`\s*\|\s*`([^`]+)`\s*\|/g)];

  it("names constants the way the code does, with the values the code has", () => {
    expect(documented.length).toBeGreaterThanOrEqual(12);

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

    expect(constants.length).toBeGreaterThanOrEqual(8);
    for (const name of constants) {
      expect(doc, name).toContain("`" + name);
    }
    expect(doc).toContain("`DERBIES`");
  });
});
