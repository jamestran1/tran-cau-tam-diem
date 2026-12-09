import { describe, expect, it } from "vitest";
import { loadNewsFixture } from "../../../../tests/helpers/fixtures";
import { newsForMatch } from "@/lib/domain/news";
import type { LeagueCode, NewsItem } from "@/lib/domain/types";
import { parseFeed } from "./feed-parser";
import { belongsToLeague, toNewsItem } from "./mapper";

/** Sunday 2026-12-06 20:00 UTC: every fixture article is from that day. */
const NOW = Date.parse("2026-12-06T20:00:00Z");

import type { NewsSource } from "./sources";

type Source = Pick<NewsSource, "id" | "name" | "language" | "filter">;

const SOURCE: Record<string, Source> = {
  "bbc-pl": { id: "bbc-pl", name: "BBC Sport", language: "en", filter: "all" },
  "football-italia": { id: "football-italia", name: "Football Italia", language: "en", filter: "topic" },
  tmw: { id: "tmw", name: "TuttoMercatoWeb", language: "it", filter: "topic" },
  znews: { id: "znews", name: "Znews", language: "vi", filter: "topic" },
  example: { id: "example", name: "Example", language: "en", filter: "all" },
};

/** The articles of a recorded feed, mapped the way the news service maps them. */
function articlesOf(fixture: string): Array<{ raw: ReturnType<typeof parseFeed>[number]; item: NewsItem }> {
  const source = SOURCE[fixture] ?? SOURCE.example;
  return parseFeed(loadNewsFixture(fixture)).map((raw) => ({ raw, item: toNewsItem(raw, source) }));
}

const JUVENTUS = 109;
const UDINESE = 115;
const ROMA = 100;
const MILAN = 98;
const PARMA = 112;

describe("toNewsItem", () => {
  it("labels an article and notes the clubs it names, whether they are in the title, the excerpt or the category", () => {
    const bbc = articlesOf("bbc-pl");
    expect(bbc[0].item).toMatchObject({ category: "news", clubIds: [57, 73], source: { id: "bbc-pl", name: "BBC Sport" } });
    // `ratings` makes it punditry
    expect(bbc[1].item).toMatchObject({ category: "analysis", clubIds: [57, 73] });
    // `Coventry` is in the title, Manchester United only in the excerpt
    expect(bbc[2].item).toMatchObject({ clubIds: [66, 1076] });
    expect(articlesOf("standard-pl")[0].item).toMatchObject({ category: "preview" });
    // `MU` in the title, Sunderland and Newcastle in the excerpt
    expect(articlesOf("znews")[0].item).toMatchObject({ clubIds: [66, 67, 71] });
    expect(articlesOf("znews")[1].item).toMatchObject({ category: "analysis", clubIds: [102, 110] });
  });

  it("identifies an article by its source and guid, falling back to its address", () => {
    expect(articlesOf("bbc-pl")[0].item.id).toBe("bbc-pl:https://www.bbc.co.uk/sport/football/articles/c893abc1de2f#0");
    expect(articlesOf("rss1")[0].item.id).toBe("example:https://example.com/napoli-allegri");
  });

  it("carries the source's language, the original title, and an untranslated flag until the service says otherwise", () => {
    const bbc = articlesOf("bbc-pl");
    expect(bbc[0].item).toMatchObject({ language: "en", translated: false, originalTitle: bbc[0].item.title });
    expect(articlesOf("tmw")[0].item.language).toBe("it");
    expect(articlesOf("znews")[0].item.language).toBe("vi");
  });

  it("derives a URL-safe reader key from the id, deterministically and without collisions between sources", () => {
    const [first, second] = articlesOf("bbc-pl");

    for (const { item } of articlesOf("bbc-pl")) {
      expect(item.articleKey).toMatch(/^[A-Za-z0-9_-]{16}$/);
    }
    expect(first.item.articleKey).not.toBe(second.item.articleKey);
    // Re-mapping the same article gives the same key: the reader can rely on it.
    expect(toNewsItem(first.raw, SOURCE["bbc-pl"]).articleKey).toBe(first.item.articleKey);
  });

  it("does not mistake the city in a wire dateline for the club that plays there", () => {
    const [mancini, boga] = articlesOf("tmw");
    // `(ANSA) - ROMA, 06 DIC - …`: Roma is where the copy was filed.
    expect(mancini.item.clubIds).toEqual([]);
    // `Juvetus` in the title is a typo; Juventus is still named in the excerpt.
    expect(boga.item.clubIds).toEqual([JUVENTUS, UDINESE]);
  });

  it("leaves the excerpt as the feed wrote it, with no article body", () => {
    const [matchReport] = articlesOf("football-italia");
    expect(matchReport.item.summary).not.toContain("FULL-ARTICLE-BODY-SENTINEL");
    expect(matchReport.item.summary).toContain("Juventus swept sorry Udinese aside 4-0 in Turin.");
  });
});

describe("belongsToLeague", () => {
  const inLeague = (fixture: string, league: LeagueCode) => articlesOf(fixture).map(({ raw, item }) => belongsToLeague(raw, item, SOURCE[fixture], league));

  it("keeps everything from a feed devoted to the league", () => {
    // A league feed that wandered off the subject is still that league's feed.
    const [vLeague] = articlesOf("znews");
    expect(belongsToLeague(vLeague.raw, vLeague.item, SOURCE["bbc-pl"], "PL")).toBe(true);
  });

  it("keeps a general feed to the league's subject", () => {
    // Football Italia: the match report and the line-ups are Serie A; the national team piece is not.
    expect(inLeague("football-italia", "SA")).toEqual([true, false, true]);
    // TuttoMercatoWeb: the wire copy about the national team and the Serie B item are left out.
    expect(inLeague("tmw", "SA")).toEqual([false, true, false]);
    // Znews, which serves both leagues: each takes what is its own.
    expect(inLeague("znews", "PL")).toEqual([true, false, false]);
    expect(inLeague("znews", "SA")).toEqual([false, true, false]);
  });
});

describe("news under a match, from recorded feeds", () => {
  /** Serie A's feed as the news service would assemble it from the recorded sources. */
  const serieA = ["football-italia", "tmw", "znews"].flatMap((fixture) =>
    articlesOf(fixture).filter(({ raw, item }) => belongsToLeague(raw, item, SOURCE[fixture], "SA")).map(({ item }) => item),
  );
  const titles = (clubIds: number[]) => newsForMatch(serieA, clubIds, NOW).map((item) => item.title);

  it("attaches the articles that name either club, and nothing else", () => {
    expect(titles([JUVENTUS, UDINESE])).toEqual([
      "Serie A | Juventus 4-0 Udinese: Comfortable victory to boost confidence",
      "A Boga bastano due minuti per incidere: Juvetus-Udinese 4-0",
    ]);
    expect(titles([MILAN, PARMA])).toEqual(["Serie A official line-ups: Milan vs. Parma"]);
    expect(titles([110, 102])).toEqual(["Nhận định trận Lazio vs Atalanta: Cuộc chiến Top 4"]);
  });

  it("attaches nothing to a match when no article names either club", () => {
    // The feed carries four articles, all about Serie A, and not one of them is about these clubs:
    // Roma appears only as the city in a dateline.
    expect(serieA).toHaveLength(4);
    expect(titles([ROMA, 586])).toEqual([]);
    expect(titles([454, 471])).toEqual([]);
  });
});
