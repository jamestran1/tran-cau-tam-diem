import { describe, expect, it } from "vitest";
import { loadNewsFixture } from "../../../../tests/helpers/fixtures";
import { FeedParseError, parseFeed } from "./feed-parser";

const rss = (body: string) => `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Inline</title>${body}</channel></rss>\n`;

describe("parseFeed", () => {
  it("reads an RSS 2.0 feed with its text in CDATA, as BBC sends it", () => {
    const items = parseFeed(loadNewsFixture("bbc-pl"));
    expect(items).toHaveLength(3);
    expect(items[0]).toEqual({
      title: "Tottenham 1-1 Arsenal: Gabriel cancels out Kudus stunner in north London derby",
      link: "https://www.bbc.co.uk/sport/football/articles/c893abc1de2f?at_medium=RSS&at_campaign=rss",
      publishedAt: "2026-12-06T18:29:57.000Z",
      summary: "How Tottenham and Arsenal's players rated in their Premier League draw.",
      categories: [],
      guid: "https://www.bbc.co.uk/sport/football/articles/c893abc1de2f#0",
    });
  });

  it("turns HTML in a description into plain text, and reads the categories and namespaced extras beside it", () => {
    const items = parseFeed(loadNewsFixture("standard-pl"));
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      title: "How to watch Tottenham vs Arsenal: TV channel and live stream for north London derby",
      publishedAt: "2026-12-06T12:00:00.000Z",
      summary: "How to watch: Fans can watch the match on Sky Sports.",
      categories: ["Football", "Sport"],
      guid: "b1307001",
    });
  });

  it("decodes entities in titles and in HTML-escaped CDATA, and never takes the article body", () => {
    const items = parseFeed(loadNewsFixture("football-italia"));
    expect(items[0]).toMatchObject({
      title: "Serie A | Juventus 4-0 Udinese: Comfortable victory to boost confidence",
      summary: "Juventus swept sorry Udinese aside 4-0 in Turin. Read the rest on our site…",
      categories: ["News", "Frontpage", "Juventus", "Match Report", "Serie A", "Udinese"],
      guid: "https://football-italia.net/?p=990786",
    });
    expect(items[1]).toMatchObject({
      title: "Mancini on Italy’s Euro 2028 qualifying group: ‘It could have been worse’",
      summary: "Roberto Mancini believes Italy’s Euro 2028 qualifying group “could have been worse” and he sees reason for optimism.",
    });
    expect(JSON.stringify(items)).not.toContain("FULL-ARTICLE-BODY-SENTINEL");
  });

  it("reads a plain-text item and converts its own UTC offset", () => {
    const items = parseFeed(loadNewsFixture("tmw"));
    expect(items[0]).toMatchObject({
      publishedAt: "2026-12-06T18:01:00.000Z",
      summary: "(ANSA) - ROMA, 06 DIC - \"L'ho già detto tante volte, il sorteggio è quello che è.\"",
      categories: ["Altre notizie"],
    });
    expect(items[2].categories).toEqual(["Serie B"]);
  });

  it("strips the image link from a Vietnamese description and converts +0700 times", () => {
    const items = parseFeed(loadNewsFixture("znews"));
    expect(items[0]).toMatchObject({
      title: "MU lại xuống thứ 19",
      publishedAt: "2026-12-06T18:31:23.000Z",
      summary: "Đêm 6/12, Sunderland bất ngờ quật ngã Newcastle 1-0 trên sân khách ở vòng 14 giải Ngoại hạng Anh.",
    });
  });

  it("reads an Atom feed, taking the address from the alternate link only", () => {
    const items = parseFeed(loadNewsFixture("atom"));
    expect(items).toHaveLength(1);
    expect(items[0]).toEqual({
      title: "Arsenal agree new deal for Saka",
      link: "https://example.com/arsenal-saka-deal",
      publishedAt: "2026-12-06T19:00:00.000Z",
      summary: "Arsenal have tied Bukayo Saka to a new contract",
      categories: ["Transfers"],
      guid: "tag:example.com,2026:post-1",
    });
  });

  it("reads an RSS 1.0 feed, whose items sit beside the channel", () => {
    expect(parseFeed(loadNewsFixture("rss1"))).toEqual([
      {
        title: "Napoli weigh Allegri future ahead of European clash",
        link: "https://example.com/napoli-allegri",
        publishedAt: "2026-12-06T09:00:00.000Z",
        summary: "The Serie A champions decide after Tuesday's match.",
        categories: [],
        guid: null,
      },
    ]);
  });

  it("yields a list of one for a feed with a single item, and an empty list for a feed with none", () => {
    expect(parseFeed(loadNewsFixture("single-item")).map((item) => item.title)).toEqual(["Only article"]);
    expect(parseFeed(loadNewsFixture("empty"))).toEqual([]);
  });

  it("drops the items it cannot make sense of and keeps the rest", () => {
    const items = parseFeed(loadNewsFixture("bad-links"));
    expect(items.map((item) => item.title)).toEqual([
      "Relative address but a permanent guid: kept through the guid",
      "No usable date",
      "Date that says nothing about its time zone",
      "A title with markup and entities & ‘quotes’",
    ]);
    // The guid is the article's address when the link is not one; it then does not double as an identity.
    expect(items[0]).toMatchObject({ link: "https://example.com/stories/relative", guid: null });
    // A timestamp with no time zone would move with the server's settings: it is no timestamp at all.
    expect(items[1].publishedAt).toBeNull();
    expect(items[2].publishedAt).toBeNull();
    expect(items[3]).toMatchObject({
      link: "https://example.com/markup",
      guid: "https://example.com/markup#0",
      summary: "Five < ten & seven > three. Trailing text.…",
    });
  });

  it("refuses an HTML page served where a feed used to be", () => {
    expect(() => parseFeed(loadNewsFixture("not-a-feed.html"))).toThrow(FeedParseError);
    expect(() => parseFeed(loadNewsFixture("not-a-feed.html"))).toThrow(/Not a feed/);
  });

  it("refuses a document cut off before its end, so a dropped connection cannot pass for a quiet day", () => {
    expect(() => parseFeed(loadNewsFixture("truncated"))).toThrow(FeedParseError);
    expect(() => parseFeed(loadNewsFixture("truncated"))).toThrow(/cut off/);
  });

  it("leaves the entities a feed declares for itself unexpanded", () => {
    const items = parseFeed(loadNewsFixture("entity-attack"));
    expect(items[0].title).toBe("&d; & a real &amp; entity");
    expect(items[0].summary).toBe("&c;&c;&c; should stay exactly as written");
    expect(JSON.stringify(items)).not.toContain("aaaaaaaaaa");
  });

  it("clips a very long title and description instead of passing them on whole", () => {
    const long = "word ".repeat(120).trim();
    const [item] = parseFeed(
      rss(`<item><title>${long}</title><link>https://example.com/long</link><description>${long}</description></item>`),
    );
    expect(item.title.endsWith("…")).toBe(true);
    expect(item.title.length).toBeLessThan(302);
    expect(item.summary?.endsWith("…")).toBe(true);
    expect(item.summary?.length).toBeLessThan(242);
    // Cut at a word boundary: what is shown is the start of the original, not a half word.
    expect(long.startsWith(item.title.slice(0, -1))).toBe(true);
    expect(item.summary && long.startsWith(item.summary.slice(0, -1))).toBe(true);
  });

  it("shows no summary where the feed put a template token or a picture credit", () => {
    const [token, credit, shortButReal] = parseFeed(
      rss(
        '<item><title>Live blog</title><link>https://example.com/live</link><description>{rsn-live-v2}</description></item>' +
          '<item><title>Photo story</title><link>https://example.com/photo</link><description><![CDATA[Photo: Getty]]></description></item>' +
          '<item><title>Short excerpt</title><link>https://example.com/short</link><description>Juve win 4-0 at home to Udinese.</description></item>',
      ),
    );
    expect(token.summary).toBeNull();
    expect(credit.summary).toBeNull();
    // A brief but real sentence is still worth showing.
    expect(shortButReal.summary).toBe("Juve win 4-0 at home to Udinese.");
  });

  it("leaves a title that is only a number as text", () => {
    const [item] = parseFeed(rss(`<item><title>2026</title><link>https://example.com/year</link></item>`));
    expect(item.title).toBe("2026");
  });
});
