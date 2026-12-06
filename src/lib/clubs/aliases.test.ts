import { describe, expect, it } from "vitest";
import type { LeagueCode } from "@/lib/domain/types";
import { CLUB_ALIASES, clubLeague, foldDiacritics, matchClubs } from "./aliases";

const nameOf = (alias: (typeof CLUB_ALIASES)[number]["aliases"][number]) => (typeof alias === "string" ? alias : alias.name);

describe("club aliases", () => {
  it("covers the twenty clubs of each league, each under one id and with at least one name", () => {
    const count = (league: LeagueCode) => CLUB_ALIASES.filter((club) => club.league === league).length;
    expect(count("PL")).toBe(20);
    expect(count("SA")).toBe(20);
    expect(new Set(CLUB_ALIASES.map((club) => club.id)).size).toBe(40);
    for (const club of CLUB_ALIASES) {
      expect(club.aliases.length, `club ${club.id}`).toBeGreaterThan(0);
    }
  });

  it("never gives one name to two clubs", () => {
    const ownerOf = new Map<string, number>();
    const shared: string[] = [];
    for (const club of CLUB_ALIASES) {
      for (const alias of club.aliases) {
        const name = foldDiacritics(nameOf(alias)).toLowerCase();
        if (ownerOf.has(name) && ownerOf.get(name) !== club.id) {
          shared.push(name);
        }
        ownerOf.set(name, club.id);
      }
    }
    expect(shared).toEqual([]);
  });

  it("leaves out the names that would mean two clubs at once", () => {
    const names = new Set(CLUB_ALIASES.flatMap((club) => club.aliases.map((alias) => foldDiacritics(nameOf(alias)).toLowerCase())));
    // `City` is also Hull and Coventry, `United` also Leeds and Newcastle, `The Blues` also Everton,
    // `Eagles` also Nigeria's national team, `Rossoblù` both Bologna and Genoa.
    for (const ambiguous of ["city", "united", "albion", "reds", "the blues", "eagles", "rossoblù"]) {
      expect(names.has(ambiguous), ambiguous).toBe(false);
    }
  });
});

describe("matchClubs", () => {
  it.each([
    // Two clubs named in full, with a hyphen between them
    ["Tottenham 1-1 Arsenal: Gabriel cancels out Kudus stunner", [57, 73]],
    // A wire dateline is a place, and a name inside a longer one is not a third club
    ["Hull City 1-0 Coventry City", [322, 1076]],
    ["Man City close in on Man Utd", [65, 66]],
    ["Aston Villa 3-3 Crystal Palace", [58, 354]],
    ["Nottingham Forest hold Brighton & Hove Albion", [351, 397]],
    ["Inter beat Milan in the derby", [98, 108]],
    // `Inter Milan` is Inter; the `Milan` inside it is not AC Milan
    ["Inter Milan announce a new coach", [108]],
    ["AC Milan v Inter Milan", [98, 108]],
    // A different club in another league that starts with the same word
    ["Inter Miami sign Suárez", []],
    // Ids come back in ascending order, whichever club was named first
    ["Como 3-0 Juventus", [109, 7397]],
    ["Juve and la Dea share the points", [102, 109]],
    // Abbreviations keep their case: `MU` is the club, `mu` is a syllable
    ["MU thua lại, mu mù mờ", [66]],
    ["M.U. và M.U đều là Manchester United", [66]],
    // Vietnamese with and without diacritics
    ["Chích chòe thắng; chich choe thang", [73]],
    ["Quỷ đỏ hòa, quy doan thua", [66]],
    // Possessives and hyphens are word boundaries; a longer word is not the club
    ["Chelsea's Palmer answers the Arsenal fans", [57, 61]],
    ["Arsene Wenger returns", []],
    ["Interim manager appointed", []],
    // Clubs the app does not cover
    ["Paris Saint-Germain beat West Ham", []],
    ["The Big Interview", []],
  ])("finds the clubs of %j", (text, expected) => {
    expect(matchClubs(text)).toEqual(expected);
  });

  it("looks only in the leagues it is given", () => {
    expect(matchClubs("Arsenal beat Juventus", ["PL"])).toEqual([57]);
    expect(matchClubs("Arsenal beat Juventus", ["SA"])).toEqual([109]);
  });

  it("folds diacritics", () => {
    expect(foldDiacritics("Dự đoán Ngoại hạng Anh — Đến Ý")).toBe("Du doan Ngoai hang Anh — Den Y");
  });

  it("names the league of a club, and nothing for a club it does not know", () => {
    expect(clubLeague(57)).toBe("PL");
    expect(clubLeague(108)).toBe("SA");
    expect(clubLeague(999_999)).toBeNull();
  });
});
