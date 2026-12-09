import { describe, expect, it } from "vitest";
import {
  MATCH_NEWS_LIMIT,
  NEWS_CATEGORY_LABELS_VI,
  NEWS_FEED_LIMIT,
  NEWS_FRESHNESS_MS,
  NEWS_PER_SOURCE_FRESH,
  NEWS_PER_SOURCE_OLD,
  buildNewsFeed,
  categorizeArticle,
  isAboutLeague,
  isFreshNews,
  newestFirst,
  newsForMatch,
  publishedAtTitleVi,
  relativeTimeVi,
} from "./news";
import type { NewsItem } from "./types";

/** Sunday 2026-12-06 20:00 UTC, i.e. 03:00 on Monday the 7th in Vietnam. */
const NOW = Date.parse("2026-12-06T20:00:00Z");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** An article of `source`, published `ageMs` before NOW (null: no date at all). Its title is how assertions name it. */
function item(source: string, ageMs: number | null, title: string, extra: Partial<NewsItem> = {}): NewsItem {
  return {
    id: `${source}:${title}`,
    title,
    articleKey: `${source}:${title}`.slice(0, 16),
    originalTitle: title,
    link: `https://${source}.example/${encodeURIComponent(title)}`,
    publishedAt: ageMs === null ? null : new Date(NOW - ageMs).toISOString(),
    source: { id: source, name: source.toUpperCase() },
    summary: null,
    category: "news",
    clubIds: [],
    language: "en",
    translated: false,
    ...extra,
  };
}

describe("categorizeArticle", () => {
  it.each([
    // Plain news, including words that only sometimes mean more
    ["Arsenal 2-1 Chelsea", [], "news"],
    ["Tottenham v Arsenal LIVE: Gunners winless streak goes on", [], "news"],
    ["Premier League reveals full decision of guilty verdict", [], "news"],
    ["Star at odds with manager after defeat", [], "news"],
    ["Predictably, Arsenal won again", [], "news"],
    ["Vì sao Rashford 'biến mất' khỏi đội hình MU?", [], "news"],
    ["27 trường đấu loại trực tiếp giải Esports", [], "news"],
    // Previews, in the sources' three languages
    ["How to watch Tottenham vs Arsenal: TV channel and live stream", [], "preview"],
    ["Serie A official line-ups: Milan vs. Parma", [], "preview"],
    ["Probabili formazioni Serie A, le ultime sulla 14ª giornata", [], "preview"],
    ["Milan-Parma, le formazioni ufficiali", [], "preview"],
    ["Link xem trực tiếp Arsenal vs Chelsea", [], "preview"],
    ["Trước trận derby: đội hình dự kiến của Arsenal", [], "preview"],
    // Punditry
    ["Arsenal player ratings vs Tottenham: Dismal 2/10s", [], "analysis"],
    ["Man Utd protests explained: background and what's next", [], "analysis"],
    ["Juventus-Udinese 4-0, le pagelle", [], "analysis"],
    ["Nhận định trận Lazio vs Atalanta", [], "analysis"],
    ["Phân tích: Vì sao Chelsea thắng đậm", [], "analysis"],
    ["Nhan dinh tran derby viet khong dau", [], "analysis"],
    // Predictions, which outrank the rest
    ["Dự đoán tỷ số Man City vs Arsenal", [], "prediction"],
    ["Soi kèo trận Liverpool tiếp đón Leeds", [], "prediction"],
    ["Tottenham vs Arsenal: prediction and team news", [], "prediction"],
    ["Napoli-Juve: pronostico e probabili formazioni", [], "prediction"],
    // The feed's own category counts like a word in the title
    ["The Big Interview", ["Preview"], "preview"],
    ["Untitled", ["Pronostico", "Serie A"], "prediction"],
  ])("labels %j as %s", (title, categories, expected) => {
    expect(categorizeArticle(title, categories)).toBe(expected);
  });
});

describe("relativeTimeVi", () => {
  it.each([
    ["2026-12-06T20:00:00Z", "Vừa đăng"],
    ["2026-12-06T19:59:40Z", "Vừa đăng"],
    ["2026-12-06T20:05:00Z", "Vừa đăng"],
    ["2026-12-06T19:15:00Z", "45 phút trước"],
    ["2026-12-06T17:00:00Z", "3 giờ trước"],
    ["2026-12-05T21:00:00Z", "23 giờ trước"],
    // It is 03:00 on Monday the 7th in Vietnam: anything from 24 hours back that still falls on Sunday reads "yesterday",
    // and what is older than Sunday counts in days.
    ["2026-12-05T18:00:00Z", "Hôm qua"],
    ["2026-12-05T12:00:00Z", "2 ngày trước"],
    ["2026-12-04T20:00:00Z", "2 ngày trước"],
    ["2026-12-02T20:00:00Z", "4 ngày trước"],
    ["2026-11-29T20:00:00Z", "1 tuần trước"],
    ["2026-11-22T20:00:00Z", "2 tuần trước"],
    ["2026-11-08T20:00:00Z", "4 tuần trước"],
    ["2026-11-06T20:00:00Z", "1 tháng trước"],
    ["2025-12-06T20:00:00Z", "1 năm trước"],
    [null, "Chưa rõ thời gian"],
    ["not a date", "Chưa rõ thời gian"],
  ])("describes %j as %s", (instant, expected) => {
    expect(relativeTimeVi(instant, NOW)).toBe(expected);
  });

  it("gives the exact time behind the age, and nothing when there is none", () => {
    expect(publishedAtTitleVi("2026-12-06T18:29:57Z")).toBe("Đăng lúc 01:29 07/12/2026");
    expect(publishedAtTitleVi(null)).toBe("");
  });
});

describe("freshness", () => {
  it("counts the last seven days as fresh, and nothing undated", () => {
    const some = (ageMs: number | null) => item("a", ageMs, "article");
    expect(isFreshNews(some(6 * DAY), NOW)).toBe(true);
    expect(isFreshNews(some(NEWS_FRESHNESS_MS), NOW)).toBe(true);
    expect(isFreshNews(some(NEWS_FRESHNESS_MS + MINUTE), NOW)).toBe(false);
    expect(isFreshNews(some(10 * DAY), NOW)).toBe(false);
    expect(isFreshNews(some(null), NOW)).toBe(false);
    // A clock skew on the publisher's side is not a reason to hide an article.
    expect(isFreshNews(some(-5 * MINUTE), NOW)).toBe(true);
  });
});

describe("isAboutLeague", () => {
  const about = (title: string, clubIds: number[], summary: string | null = null) => ({ title, summary, clubIds });

  it("goes by the league's name, in any of its spellings", () => {
    expect(isAboutLeague(about("Serie A: la classifica aggiornata", []), "SA")).toBe(true);
    expect(isAboutLeague(about("Vòng 14 NHA: MU lại thua", []), "PL")).toBe(true);
    expect(isAboutLeague(about("EPL review", []), "PL")).toBe(true);
    expect(isAboutLeague(about("Cuộc đua Scudetto", []), "SA")).toBe(true);
    expect(isAboutLeague(about("Ngoại hạng Anh hôm nay", []), "PL")).toBe(true);
    expect(isAboutLeague(about("Ngoai hang Anh hom nay", []), "PL")).toBe(true);
  });

  it("goes by a club of the league, and not by a club of another league", () => {
    expect(isAboutLeague(about("Bianconeri win again", [109]), "SA")).toBe(true);
    expect(isAboutLeague(about("Bianconeri win again", [109]), "PL")).toBe(false);
    expect(isAboutLeague(about("Gunners held at home", [57]), "PL")).toBe(true);
  });

  it("reads the league's name in the summary or in a category", () => {
    expect(isAboutLeague(about("Dalla Bosnia all'Albania", [], "Le avversarie della Nazionale"), "SA", ["Serie A"])).toBe(true);
    expect(isAboutLeague(about("A quiet day", [], "Vòng 14 giải Ngoại hạng Anh"), "PL")).toBe(true);
  });

  it("says no for anything else, and for `nha` written as the ordinary word", () => {
    expect(isAboutLeague(about("Mancini on Italy's Euro 2028 qualifying group", []), "SA")).toBe(false);
    expect(isAboutLeague(about("Đội tuyển Việt Nam trở về nhà", []), "PL")).toBe(false);
    expect(isAboutLeague(about("CLB Hà Nội thắng Hải Phòng 2-0 ở vòng 10 V.League", []), "PL")).toBe(false);
  });
});

describe("buildNewsFeed", () => {
  it("lists the week first, newest first, then a few older ones behind everything fresh", () => {
    const feed = buildNewsFeed(
      [
        item("a", 9 * DAY, "a-old"),
        item("a", 3 * HOUR, "a-fresh"),
        item("b", 1 * HOUR, "b-fresh"),
        item("b", 8 * DAY, "b-old"),
        item("c", 2 * HOUR, "c-fresh"),
      ],
      NOW,
    );
    expect(feed.map((entry) => entry.title)).toEqual(["b-fresh", "c-fresh", "a-fresh", "b-old", "a-old"]);
  });

  it("lets no outlet contribute more than its share of the week", () => {
    const items = [
      ...Array.from({ length: 20 }, (_, index) => item("busy", index * MINUTE, `busy-${index}`)),
      item("quiet", 30 * MINUTE, "quiet"),
    ];
    const feed = buildNewsFeed(items, NOW);
    expect(feed.filter((entry) => entry.source.id === "busy")).toHaveLength(NEWS_PER_SOURCE_FRESH);
    expect(feed.filter((entry) => entry.source.id === "quiet")).toHaveLength(1);
  });

  it("keeps only a few old articles per outlet, the newest of them", () => {
    const dayOld = (days: number) => item("a", days * DAY, `${days} days`);
    const feed = buildNewsFeed([dayOld(12), dayOld(8), dayOld(30), dayOld(9), dayOld(10)], NOW);
    expect(feed).toHaveLength(NEWS_PER_SOURCE_OLD);
    expect(feed.map((entry) => entry.title)).toEqual(["8 days", "9 days", "10 days"]);
  });

  it("is capped at the feed size", () => {
    // Spread over enough outlets that the per-outlet ceiling is not what limits the count.
    const many = Array.from({ length: 60 }, (_, index) => item(`s${index % 5}`, index * MINUTE, `n${index}`));
    expect(buildNewsFeed(many, NOW)).toHaveLength(NEWS_FEED_LIMIT);
    expect(buildNewsFeed(many, NOW, 5)).toHaveLength(5);
  });

  it("puts an undated article after everything dated, as if it were old", () => {
    const feed = buildNewsFeed([item("a", null, "undated"), item("a", 20 * DAY, "old"), item("a", 2 * HOUR, "fresh")], NOW);
    expect(feed.map((entry) => entry.title)).toEqual(["fresh", "old", "undated"]);
  });
});

describe("newestFirst", () => {
  it("breaks a tie on time by source and id, so the order never moves between loads", () => {
    const at = "2026-12-06T18:00:00Z";
    const sameTime = (id: string, source: string) => item(source, 0, id, { id, publishedAt: at });
    expect([sameTime("b:2", "b"), sameTime("a:2", "a"), sameTime("a:1", "a")].sort(newestFirst).map((entry) => entry.id)).toEqual([
      "a:1",
      "a:2",
      "b:2",
    ]);
    // An article without a date loses to every dated one, whichever outlet it is from.
    const undated = item("a", null, "undated", { id: "a:0" });
    expect([undated, sameTime("z:9", "z")].sort(newestFirst).map((entry) => entry.id)).toEqual(["z:9", "a:0"]);
  });
});

describe("newsForMatch", () => {
  const ARSENAL = 57;
  const CHELSEA = 61;
  const TOTTENHAM = 73;

  it("takes the week's articles that mention either club, newest first, and only a handful", () => {
    // `tottenham` and `chelsea-older` are cut: the first names neither club, the second is past the limit.
    const items = [
      item("a", 4 * HOUR, "tottenham", { clubIds: [TOTTENHAM] }),
      item("b", 1 * HOUR, "both", { clubIds: [ARSENAL, CHELSEA] }),
      item("c", 2 * HOUR, "arsenal", { clubIds: [ARSENAL] }),
      item("d", 3 * HOUR, "chelsea", { clubIds: [CHELSEA] }),
      item("e", 3.5 * HOUR, "arsenal-older", { clubIds: [ARSENAL] }),
      item("f", 5 * HOUR, "arsenal-oldest", { clubIds: [ARSENAL] }),
      item("g", 6 * HOUR, "chelsea-older", { clubIds: [CHELSEA] }),
      item("h", 1 * HOUR, "club-of-another-league", { clubIds: [999_999] }),
      item("i", 2 * HOUR, "no-club", { clubIds: [] }),
    ];
    const news = newsForMatch(items, [ARSENAL, CHELSEA], NOW);
    expect(news).toHaveLength(MATCH_NEWS_LIMIT);
    expect(news.map((entry) => entry.title)).toEqual(["both", "arsenal", "chelsea", "arsenal-older", "arsenal-oldest"]);
  });

  it("lists nothing rather than articles about other clubs", () => {
    expect(
      newsForMatch([item("a", 1 * HOUR, "tottenham", { clubIds: [TOTTENHAM] }), item("b", 1 * HOUR, "no-club")], [ARSENAL, CHELSEA], NOW),
    ).toEqual([]);
  });

  it("leaves out articles older than the week, however well they match", () => {
    expect(
      newsForMatch([item("a", 8 * DAY, "old", { clubIds: [ARSENAL] }), item("a", null, "undated", { clubIds: [ARSENAL] })], [ARSENAL], NOW),
    ).toEqual([]);
  });
});

describe("labels", () => {
  it("names every category in Vietnamese", () => {
    expect(NEWS_CATEGORY_LABELS_VI).toEqual({ news: "Tin", prediction: "Dự đoán", preview: "Trước trận", analysis: "Nhận định" });
  });
});
