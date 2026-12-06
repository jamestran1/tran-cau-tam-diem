import { describe, expect, it } from "vitest";
import { CLUB_BADGE_COLORS } from "./colors";
import { DERBIES, derbyName } from "./derbies";

describe("DERBIES", () => {
  it("lists only pairings of clubs that play in the two leagues", () => {
    const knownClubs = new Set(Object.keys(CLUB_BADGE_COLORS).map(Number));

    for (const pair of Object.keys(DERBIES)) {
      const [a, b] = pair.split("-").map(Number);
      expect(knownClubs.has(a), pair).toBe(true);
      expect(knownClubs.has(b), pair).toBe(true);
      // Ascending, so a pairing can only be listed once.
      expect(a, pair).toBeLessThan(b);
    }
  });

  it("covers both leagues and gives every derby a name of its own", () => {
    // The examples the design names: North London, Milan, Rome and the "Derby d'Italia".
    expect(DERBIES["57-73"]).toBe("Derby Bắc London");
    expect(DERBIES["98-108"]).toBe("Derby Milan");
    expect(DERBIES["100-110"]).toBe("Derby Rome");
    expect(DERBIES["108-109"]).toBe("Derby nước Ý");
    for (const name of Object.values(DERBIES)) {
      expect(name).toMatch(/^Derby \S.+/);
    }
  });
});

describe("derbyName", () => {
  it("does not depend on which club is at home", () => {
    expect(derbyName(57, 73)).toBe("Derby Bắc London");
    expect(derbyName(73, 57)).toBe("Derby Bắc London");
    expect(derbyName(98, 108)).toBe("Derby Milan");
  });

  it("returns null for an ordinary fixture", () => {
    expect(derbyName(57, 1044)).toBeNull();
    expect(derbyName(57, 57)).toBeNull();
  });
});
