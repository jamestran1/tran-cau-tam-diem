import { describe, expect, it } from "vitest";
import {
  RIVALRIES,
  RIVALRY_CLASSIC_INTENSITY,
  RIVALRY_FULL_INTENSITY,
  RIVALRY_REGIONAL_INTENSITY,
  rivalryFor,
  rivalryName,
} from "./rivalries";

const ARSENAL = 57;
const TOTTENHAM = 73;
const LIVERPOOL = 64;
const REAL_MADRID = 86;
const BAYERN = 5;
const COVENTRY = 1076;
const COMO = 7397;

/** Every pairing in the registry, split back into its two club ids. */
function pairs(): Array<[number, number]> {
  return Object.keys(RIVALRIES).map((key) => {
    const [a, b] = key.split("-").map(Number);
    return [a, b] as [number, number];
  });
}

describe("RIVALRIES", () => {
  it("keeps every intensity within (0, 1] and on one of the three curated tiers", () => {
    const tiers = [RIVALRY_FULL_INTENSITY, RIVALRY_CLASSIC_INTENSITY, RIVALRY_REGIONAL_INTENSITY];

    expect(Object.keys(RIVALRIES).length).toBeGreaterThanOrEqual(20);
    for (const { intensity } of Object.values(RIVALRIES)) {
      expect(intensity).toBeGreaterThan(0);
      expect(intensity).toBeLessThanOrEqual(RIVALRY_FULL_INTENSITY);
      expect(tiers).toContain(intensity);
    }
  });

  it("labels every pairing in Vietnamese and scopes it", () => {
    for (const { nameVi, scope } of Object.values(RIVALRIES)) {
      expect(nameVi.trim()).not.toBe("");
      expect(["derby", "domestic", "european"]).toContain(scope);
    }
  });

  it("keys every pair by the two ids in ascending order", () => {
    for (const [a, b] of pairs()) {
      expect(Number.isInteger(a)).toBe(true);
      expect(Number.isInteger(b)).toBe(true);
      expect(a).toBeLessThan(b);
    }
  });

  it("carries domestic derbies beyond the old PL/SA map and European feuds", () => {
    const scopes = Object.values(RIVALRIES).map((rivalry) => rivalry.scope);

    expect(scopes).toContain("derby");
    expect(scopes).toContain("domestic");
    expect(scopes).toContain("european");
    // Clubs from outside the two covered leagues prove the registry reaches European nights.
    const clubs = new Set(pairs().flat());
    expect(clubs.has(REAL_MADRID)).toBe(true);
    expect(clubs.has(BAYERN)).toBe(true);
  });

  it("keeps every Premier League and Serie A pairing on clubs the app actually names", () => {
    // 586 (Torino) is a Serie A club; the ids below come from the alias registry and the old derby map.
    const known = new Set([
      ARSENAL, TOTTENHAM, LIVERPOOL, 61, 62, 63, 65, 66, 67, 71, 354, 397,
      98, 100, 108, 109, 110, 113, 586,
      4, 5, 78, 81, REAL_MADRID, 524,
    ]);
    for (const [a, b] of pairs()) {
      expect(known.has(a), `${a}-${b}`).toBe(true);
      expect(known.has(b), `${a}-${b}`).toBe(true);
    }
  });
});

describe("rivalryFor", () => {
  it("looks a pair up symmetrically", () => {
    const rivalry = rivalryFor(ARSENAL, TOTTENHAM);

    expect(rivalry).toEqual({ nameVi: "Derby Bắc London", intensity: RIVALRY_FULL_INTENSITY, scope: "derby" });
    expect(rivalryFor(TOTTENHAM, ARSENAL)).toEqual(rivalry);
    expect(rivalryFor(BAYERN, REAL_MADRID)).toEqual(rivalryFor(REAL_MADRID, BAYERN));
  });

  it("returns null for clubs with no curated rivalry", () => {
    expect(rivalryFor(COVENTRY, COMO)).toBeNull();
    expect(rivalryFor(ARSENAL, LIVERPOOL)).toBeNull();
    expect(rivalryFor(COVENTRY, COVENTRY)).toBeNull();
  });
});

describe("rivalryName", () => {
  it("gives the Vietnamese label of a listed pairing", () => {
    expect(rivalryName(ARSENAL, TOTTENHAM)).toBe("Derby Bắc London");
    expect(rivalryName(BAYERN, REAL_MADRID)).toBe("Duyên nợ C1: Real Madrid – Bayern");
  });

  it("gives null for an unlisted pairing", () => {
    expect(rivalryName(COVENTRY, COMO)).toBeNull();
  });
});
