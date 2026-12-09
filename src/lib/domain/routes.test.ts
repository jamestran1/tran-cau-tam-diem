import { describe, expect, it } from "vitest";
import { activeSectionOf } from "@/components/layout/nav-state";
import { boardBySlug, parseAppPath, paths, roundKeyFor, sectionHref } from "./routes";
import { leagueBySlug } from "./leagues";

describe("paths and parseAppPath", () => {
  it("gives both leaderboards a Vietnamese, ASCII-only segment and reads it back", () => {
    expect(paths.scorers("PL", "goals")).toBe("/vua-pha-luong/premier-league/pha-luoi");
    expect(paths.scorers("SA", "assists")).toBe("/vua-pha-luong/serie-a/kien-tao");
    expect(paths.scorers("PL")).toBe("/vua-pha-luong/premier-league");

    expect(parseAppPath("/vua-pha-luong/serie-a/kien-tao")).toMatchObject({ section: "scorers", league: "SA", board: "assists" });
    expect(parseAppPath("/vua-pha-luong/premier-league/pha-luoi")).toMatchObject({ section: "scorers", league: "PL", board: "goals" });
    expect(parseAppPath("/vua-pha-luong/premier-league")).toMatchObject({ section: "scorers", board: null });
    expect(parseAppPath("/vua-pha-luong/premier-league/assists")).toMatchObject({ section: "scorers", board: null });
    expect(boardBySlug("kien-tao")).toBe("assists");
    expect(boardBySlug("nope")).toBeUndefined();
  });

  it("reads every section back out of its own URL", () => {
    expect(parseAppPath("/lich-tran/premier-league/tran-dau/560672")).toMatchObject({ section: "match", league: "PL", id: 560672 });
    expect(parseAppPath("/do-nong/serie-a/14")).toMatchObject({ section: "hotness", league: "SA", round: "14" });
    expect(parseAppPath("/bang-xep-hang/premier-league")).toMatchObject({ section: "standings", league: "PL" });
    expect(parseAppPath("/doi-bong/serie-a/110")).toMatchObject({ section: "club", league: "SA", id: 110 });
    expect(parseAppPath("/tin-tuc/premier-league")).toMatchObject({ section: "news", league: "PL" });
    expect(parseAppPath("/tin-tuc/premier-league/bai-viet/abc123DEF-_")).toMatchObject({
      section: "article",
      league: "PL",
      articleKey: "abc123DEF-_",
    });
    expect(parseAppPath("/khong-ro/premier-league")).toMatchObject({ section: null, league: "PL" });
  });

  it("addresses an article inside the league's news section, and keeps its navigation on the news tab", () => {
    expect(paths.article("PL", "kNg3-uX9pQ0w_zAb")).toBe("/tin-tuc/premier-league/bai-viet/kNg3-uX9pQ0w_zAb");
    expect(parseAppPath(paths.article("SA", "kNg3-uX9pQ0w_zAb"))).toMatchObject({
      section: "article",
      league: "SA",
      articleKey: "kNg3-uX9pQ0w_zAb",
    });
    // The reader highlights the news tab, not some separate section.
    expect(activeSectionOf(parseAppPath(paths.article("PL", "kNg3-uX9pQ0w_zAb")))).toBe("news");
    // Switching league from the reader lands on the league's news feed.
    expect(sectionHref("article", "SA")).toBe("/tin-tuc/serie-a");
  });

  it("addresses a cup's rounds: matchdays by number, knockout rounds by Vietnamese slug", () => {
    expect(paths.schedule("CL", "6")).toBe("/lich-tran/champions-league/6");
    expect(paths.schedule("CL", "QUARTER_FINALS")).toBe("/lich-tran/champions-league/tu-ket");
    expect(paths.hotness("CL", "FINAL")).toBe("/do-nong/champions-league/chung-ket");
    expect(sectionHref("schedule", "CL", "ROUND_OF_16")).toBe("/lich-tran/champions-league/vong-1-8");

    expect(parseAppPath("/lich-tran/champions-league/6")).toMatchObject({ section: "schedule", league: "CL", round: "6" });
    expect(parseAppPath("/lich-tran/champions-league/tu-ket")).toMatchObject({ section: "schedule", league: "CL", round: "QUARTER_FINALS" });
    expect(parseAppPath("/do-nong/champions-league/chung-ket")).toMatchObject({ section: "hotness", league: "CL", round: "FINAL" });
  });

  it("names no round for a matchday beyond the league phase, a slug the cup does not have, or garbage", () => {
    expect(roundKeyFor(leagueBySlug("champions-league"), "9")).toBeNull();
    expect(roundKeyFor(leagueBySlug("champions-league"), "vong-39")).toBeNull();
    expect(roundKeyFor(leagueBySlug("premier-league"), "tu-ket")).toBeNull();
    expect(parseAppPath("/lich-tran/champions-league/9")).toMatchObject({ section: "schedule", league: "CL", round: null });
    expect(parseAppPath("/lich-tran/premier-league/tu-ket")).toMatchObject({ section: "schedule", league: "PL", round: null });
  });

  it("keeps the league when switching leagues inside a section", () => {
    expect(sectionHref("schedule", "SA", 14)).toBe("/lich-tran/serie-a/14");
    expect(sectionHref("standings", "SA")).toBe("/bang-xep-hang/serie-a");
    expect(paths.club("PL", 57)).toBe("/doi-bong/premier-league/57");
  });
});
