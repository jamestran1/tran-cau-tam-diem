import { describe, expect, it } from "vitest";
import { boardBySlug, parseAppPath, paths, sectionHref } from "./routes";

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
    expect(parseAppPath("/do-nong/serie-a/14")).toMatchObject({ section: "hotness", league: "SA", matchday: 14 });
    expect(parseAppPath("/bang-xep-hang/premier-league")).toMatchObject({ section: "standings", league: "PL" });
    expect(parseAppPath("/doi-bong/serie-a/110")).toMatchObject({ section: "club", league: "SA", id: 110 });
    expect(parseAppPath("/tin-tuc/premier-league")).toMatchObject({ section: "news", league: "PL" });
    expect(parseAppPath("/khong-ro/premier-league")).toMatchObject({ section: null, league: "PL" });
  });

  it("keeps the league when switching leagues inside a section", () => {
    expect(sectionHref("schedule", "SA", 14)).toBe("/lich-tran/serie-a/14");
    expect(sectionHref("standings", "SA")).toBe("/bang-xep-hang/serie-a");
    expect(paths.club("PL", 57)).toBe("/doi-bong/premier-league/57");
  });
});
