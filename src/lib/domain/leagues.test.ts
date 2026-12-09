import { describe, expect, it } from "vitest";
import { LEAGUES, LEAGUE_LIST, isLeagueCode, knockoutRoundBySlug, knockoutRoundByStage, leagueByCode, leagueBySlug } from "./leagues";
import { PROXIMITY_SPAN_PLACES, TITLE_RACE_PLACES } from "./hotness";

describe("the competition registry", () => {
  it("covers the Premier League, Serie A and the Champions League, in display order", () => {
    expect(LEAGUE_LIST.map((league) => league.code)).toEqual(["PL", "SA", "CL"]);
  });

  it("answers lookups by slug and by code, and rejects everything else", () => {
    expect(leagueBySlug("champions-league")?.code).toBe("CL");
    expect(leagueByCode("CL")?.slug).toBe("champions-league");
    expect(leagueBySlug("la-liga")).toBeUndefined();
    expect(isLeagueCode("PD")).toBe(false);
  });

  it("keeps the two domestic leagues as round-robin leagues without zones", () => {
    for (const code of ["PL", "SA"] as const) {
      expect(LEAGUES[code].format).toBe("league");
      expect(LEAGUES[code].matchdayCount).toBe(38);
      expect(LEAGUES[code].knockoutRounds).toEqual([]);
      expect(LEAGUES[code].standingsZones).toBeNull();
      expect(LEAGUES[code].hotnessProfile).toEqual({
        hotZonePlaces: TITLE_RACE_PLACES,
        hotZoneLabel: "Tranh vô địch",
        proximitySpanPlaces: PROXIMITY_SPAN_PLACES,
        distinctDomesticTable: false,
        domesticLeagueCode: code,
      });
    }
  });

  it("describes the Champions League as a cup: 8 league-phase rounds, then knockouts, with zones", () => {
    const cl = LEAGUES.CL;
    expect(cl.format).toBe("cup");
    expect(cl.matchdayCount).toBe(8);
    expect(cl.knockoutRounds.map((round) => round.label)).toEqual([
      "Vòng play-off",
      "Vòng 1/8",
      "Tứ kết",
      "Bán kết",
      "Chung kết",
    ]);
    // Slugs are unique and URL-safe, so every round has exactly one address.
    expect(new Set(cl.knockoutRounds.map((round) => round.slug)).size).toBe(cl.knockoutRounds.length);
    for (const round of cl.knockoutRounds) {
      expect(round.slug).toMatch(/^[a-z0-9-]+$/);
    }
    expect(cl.standingsZones).toEqual({ direct: 8, playoff: 24 });
    // The hot zone is the direct-qualification places, named for what they mean here.
    expect(cl.hotnessProfile.hotZonePlaces).toBe(cl.standingsZones?.direct);
    expect(cl.hotnessProfile.hotZoneLabel).toBe("Tranh vé trực tiếp");
    expect(cl.hotnessProfile.proximitySpanPlaces).toBeGreaterThan(PROXIMITY_SPAN_PLACES);
  });

  it("finds a cup's knockout round by slug and by provider stage", () => {
    expect(knockoutRoundBySlug("CL", "tu-ket")?.stage).toBe("QUARTER_FINALS");
    expect(knockoutRoundByStage("CL", "QUARTER_FINALS")?.slug).toBe("tu-ket");
    expect(knockoutRoundBySlug("CL", "vong-39")).toBeUndefined();
    expect(knockoutRoundBySlug("PL", "tu-ket")).toBeUndefined();
    expect(knockoutRoundByStage("CL", "LEAGUE_STAGE")).toBeUndefined();
  });
});
