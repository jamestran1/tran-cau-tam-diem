import { describe, expect, it } from "vitest";
import { contrast } from "../../../tests/helpers/contrast";
import { CLUB_ALIASES } from "./aliases";
import { CLUB_BADGE_COLORS, LEAGUE_BADGE_COLORS, NEUTRAL_BADGE_COLORS, clubBadgeColors, type BadgeColors } from "./colors";

describe("club badge colours", () => {
  it("covers every club of both leagues, and nothing else", () => {
    const clubIds = CLUB_ALIASES.map((club) => club.id);
    for (const id of clubIds) {
      expect(CLUB_BADGE_COLORS[id], `club ${id}`).toBeDefined();
    }
    expect(Object.keys(CLUB_BADGE_COLORS)).toHaveLength(clubIds.length);
  });

  it("keeps the initials readable on every badge: the clubs', the leagues' and the neutral one", () => {
    const badges: Record<string, BadgeColors> = { ...CLUB_BADGE_COLORS, ...LEAGUE_BADGE_COLORS, neutral: NEUTRAL_BADGE_COLORS };
    for (const [id, colors] of Object.entries(badges)) {
      expect(colors.background).toMatch(/^#[0-9A-F]{6}$/i);
      expect(colors.foreground).toMatch(/^#[0-9A-F]{6}$/i);
      // The usual bar for text of its size. The initials are all a fallback badge has to say.
      expect(contrast(colors.foreground, colors.background), `badge ${id}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("lends a neutral badge to a club it does not know, such as a newly promoted side", () => {
    expect(clubBadgeColors(999_999)).toEqual(NEUTRAL_BADGE_COLORS);
    expect(clubBadgeColors(57)).toEqual(CLUB_BADGE_COLORS[57]);
  });
});
