import { describe, expect, it } from "vitest";
import { crestInitials } from "./crest-fallback";

describe("crestInitials", () => {
  it("prefers the three-letter code the provider gives", () => {
    expect(crestInitials({ name: "Arsenal FC", shortName: "Arsenal", tla: "ARS" })).toBe("ARS");
  });

  it("derives initials from the name when there is no usable code", () => {
    // Words that only say what kind of club it is do not count.
    expect(crestInitials({ name: "AFC Bournemouth", shortName: "Bournemouth", tla: "" })).toBe("BO");
    expect(crestInitials({ name: "SS Lazio", shortName: "Lazio", tla: "" })).toBe("LA");
    expect(crestInitials({ name: "Brighton & Hove Albion FC", shortName: "Brighton Hove", tla: "" })).toBe("BH");
    expect(crestInitials({ name: "Como 1907", shortName: "Como 1907", tla: "" })).toBe("CO");
    expect(crestInitials({ name: "Crystal Palace FC", shortName: "Crystal Palace", tla: "" })).toBe("CP");
  });

  it("ignores a code that is too long or too short to be one", () => {
    expect(crestInitials({ name: "Everton FC", shortName: "Everton", tla: "E" })).toBe("EV");
    expect(crestInitials({ name: "Everton FC", shortName: "Everton", tla: "EVERTON" })).toBe("EV");
  });

  it("still has something to show for a name with no letters", () => {
    expect(crestInitials({ name: "1907", shortName: "", tla: "" })).toBe("?");
  });
});
