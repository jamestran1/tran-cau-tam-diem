import { describe, expect, it } from "vitest";
import { CLUB_ALIASES } from "./aliases";
import {
  DOMESTIC_LEAGUE_CODES,
  DOMESTIC_LEAGUE_NAMES_VI,
  DOMESTIC_LEAGUE_STATURE,
  OTHER_DOMESTIC_LEAGUE_STATURE,
  domesticLeagueOf,
  statureOf,
  statureOfClub,
} from "./league-stature";

const ARSENAL = 57;
const JUVENTUS = 109;
const REAL_MADRID = 86;
const BAYERN = 5;
const PSG = 524;
const AJAX = 6;
const PORTO = 503;
const GALATASARAY = 610; // Türkiye: outside the seven free-tier leagues
const UNLISTED = 999999;

describe("DOMESTIC_LEAGUE_STATURE", () => {
  it("rates every free-tier league within 0–1", () => {
    expect(DOMESTIC_LEAGUE_CODES).toHaveLength(7);
    for (const code of DOMESTIC_LEAGUE_CODES) {
      const stature = DOMESTIC_LEAGUE_STATURE[code];
      expect(stature).toBeGreaterThan(0);
      expect(stature).toBeLessThanOrEqual(1);
    }
    expect(Object.keys(DOMESTIC_LEAGUE_STATURE)).toHaveLength(DOMESTIC_LEAGUE_CODES.length);
  });

  it("puts the Premier League on top and the two flagship leagues above the rest", () => {
    expect(DOMESTIC_LEAGUE_STATURE.PL).toBe(1);
    expect(DOMESTIC_LEAGUE_STATURE.PL).toBeGreaterThan(DOMESTIC_LEAGUE_STATURE.PD);
    expect(DOMESTIC_LEAGUE_STATURE.PD).toBeGreaterThanOrEqual(DOMESTIC_LEAGUE_STATURE.SA);
    expect(DOMESTIC_LEAGUE_STATURE.SA).toBeGreaterThanOrEqual(DOMESTIC_LEAGUE_STATURE.BL1);
    expect(DOMESTIC_LEAGUE_STATURE.BL1).toBeGreaterThan(DOMESTIC_LEAGUE_STATURE.FL1);
    expect(DOMESTIC_LEAGUE_STATURE.FL1).toBeGreaterThan(DOMESTIC_LEAGUE_STATURE.DED);
    expect(DOMESTIC_LEAGUE_STATURE.DED).toBe(DOMESTIC_LEAGUE_STATURE.PPL);
    expect(DOMESTIC_LEAGUE_STATURE.DED).toBeGreaterThan(OTHER_DOMESTIC_LEAGUE_STATURE);
  });

  it("names every league in Vietnamese, and nothing else", () => {
    expect(Object.keys(DOMESTIC_LEAGUE_NAMES_VI)).toHaveLength(DOMESTIC_LEAGUE_CODES.length);
    for (const code of DOMESTIC_LEAGUE_CODES) {
      expect(DOMESTIC_LEAGUE_NAMES_VI[code].trim()).not.toBe("");
    }
    expect(DOMESTIC_LEAGUE_NAMES_VI.PL).toBe("Ngoại hạng Anh");
  });

  it("gives unknown leagues the fallback stature", () => {
    expect(OTHER_DOMESTIC_LEAGUE_STATURE).toBeGreaterThan(0);
    expect(OTHER_DOMESTIC_LEAGUE_STATURE).toBeLessThan(DOMESTIC_LEAGUE_STATURE.DED);
    expect(statureOf("TR1")).toBe(OTHER_DOMESTIC_LEAGUE_STATURE);
    expect(statureOf("")).toBe(OTHER_DOMESTIC_LEAGUE_STATURE);
    expect(statureOf("PD")).toBe(0.9);
  });
});

describe("CLUB_DOMESTIC_LEAGUE", () => {
  it("resolves known clubs to their league", () => {
    expect(domesticLeagueOf(ARSENAL)).toBe("PL");
    expect(domesticLeagueOf(JUVENTUS)).toBe("SA");
    expect(domesticLeagueOf(REAL_MADRID)).toBe("PD");
    expect(domesticLeagueOf(BAYERN)).toBe("BL1");
    expect(domesticLeagueOf(PSG)).toBe("FL1");
    expect(domesticLeagueOf(AJAX)).toBe("DED");
    expect(domesticLeagueOf(PORTO)).toBe("PPL");
    expect(domesticLeagueOf(GALATASARAY)).toBeNull();
    expect(domesticLeagueOf(UNLISTED)).toBeNull();
  });

  it("falls back to the other-league stature for unknown clubs and leagues", () => {
    expect(statureOfClub(REAL_MADRID)).toBe(0.9);
    expect(statureOfClub(ARSENAL)).toBe(1);
    expect(statureOfClub(GALATASARAY)).toBe(OTHER_DOMESTIC_LEAGUE_STATURE);
    expect(statureOfClub(UNLISTED)).toBe(OTHER_DOMESTIC_LEAGUE_STATURE);
  });

  it("agrees with the club alias registry on every covered PL and SA club", () => {
    for (const club of CLUB_ALIASES) {
      const league = domesticLeagueOf(club.id);
      const expected = club.league === "PL" || club.league === "SA" ? club.league : null;
      expect(league, `club ${club.id}`).toBe(expected);
    }
  });

  it("reaches every club of the current Champions League phase from a free-tier league, or leaves it out on purpose", () => {
    // The 2026/27 league-phase clubs whose domestic table the free tier can carry.
    const covered: Record<number, string> = {
      4: "BL1", 5: "BL1", 10: "BL1", 57: "PL", 58: "PL", 64: "PL", 65: "PL", 66: "PL",
      78: "PD", 81: "PD", 86: "PD", 90: "PD", 94: "PD", 100: "SA", 108: "SA", 113: "SA", 7397: "SA",
      498: "PPL", 503: "PPL", 521: "FL1", 524: "FL1", 546: "FL1", 674: "DED", 675: "DED",
    };
    for (const [clubId, league] of Object.entries(covered)) {
      expect(domesticLeagueOf(Number(clubId)), `club ${clubId}`).toBe(league);
    }
    // Turkish, Czech, Ukrainian, Norwegian, Slovak, Azerbaijani and Greek clubs have no free-tier table.
    for (const clubId of [610, 613, 930, 1887, 1899, 2016, 5720, 5721, 7509, 10233]) {
      expect(domesticLeagueOf(clubId), `club ${clubId}`).toBeNull();
    }
  });
});
