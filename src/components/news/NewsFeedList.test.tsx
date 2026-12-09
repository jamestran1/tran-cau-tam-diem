import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { NEWS_FRESHNESS_MS } from "@/lib/domain/news";
import type { NewsItem } from "@/lib/domain/types";
import { NewsFeedList } from "./NewsFeedList";

/** Sunday 2026-12-06 20:00 UTC. */
const NOW = Date.parse("2026-12-06T20:00:00Z");

function item(id: string, overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id,
    title: `Headline of ${id}`,
    articleKey: id.padEnd(16, "0").slice(0, 16),
    originalTitle: `Headline of ${id}`,
    link: `https://publisher.example/${id}`,
    publishedAt: new Date(NOW - 30 * 60_000).toISOString(),
    source: { id: "publisher", name: "BBC Sport" },
    summary: null,
    category: "news",
    clubIds: [],
    language: "en",
    translated: false,
    ...overrides,
  };
}

/** Every outbound link of a container, as the browser sees them. */
function outboundLinks(container: HTMLElement) {
  return within(container)
    .getAllByRole("link")
    .map((link) => ({
      href: link.getAttribute("href"),
      target: link.getAttribute("target"),
      rel: new Set((link.getAttribute("rel") ?? "").split(/\s+/).filter(Boolean)),
      name: link.textContent ?? "",
    }));
}

/** A heading as it reads on screen: without the hint for screen readers that the link opens a new tab. */
function headlineOf(heading: HTMLElement): string {
  return (heading.textContent ?? "").replace(/\s*\(mở ở tab mới\)\s*$/, "").trim();
}

describe("NewsFeedList", () => {
  it("lists the week's articles: the headline opens the in-app reader, the outbound link opens the publisher", () => {
    const { container } = render(
      <NewsFeedList
        now={NOW}
        league="PL"
        items={[
          item("one", { title: "Arsenal held by Tottenham", summary: "Gabriel headed in a late equaliser." }),
          item("two", { title: "Chelsea thrash Liverpool", source: { id: "other", name: "The Independent" } }),
        ]}
      />,
    );

    const list = screen.getByRole("list", { name: "Tin trong 7 ngày" });
    expect(within(list).getAllByRole("heading", { level: 2 }).map(headlineOf)).toEqual([
      "Arsenal held by Tottenham",
      "Chelsea thrash Liverpool",
    ]);
    expect(within(list).getByText("BBC Sport")).toBeTruthy();
    expect(within(list).getByText("The Independent")).toBeTruthy();

    const links = outboundLinks(container);
    const readerLinks = links.filter((link) => link.href?.startsWith("/tin-tuc/"));
    const outbound = links.filter((link) => link.href?.startsWith("https://"));
    // Both headlines lead into the app's own reader, keyed by article.
    expect(readerLinks.map((link) => link.href)).toEqual([
      "/tin-tuc/premier-league/bai-viet/one0000000000000",
      "/tin-tuc/premier-league/bai-viet/two0000000000000",
    ]);
    for (const link of readerLinks) {
      expect(link.target).toBeNull();
    }
    // Each card keeps a safe outbound "Bài gốc" link.
    expect(outbound).toHaveLength(2);
    for (const link of outbound) {
      expect(link.href).toMatch(/^https:\/\/publisher\.example\//);
      // The publisher's own page, in a new tab, told nothing about where the reader came from.
      expect(link.target).toBe("_blank");
      expect(link.rel).toEqual(new Set(["noopener", "noreferrer"]));
      // A screen reader hears that the link leaves the app.
      expect(link.name).toContain("(mở ở tab mới)");
    }

    // Both articles are half an hour old; the first stands for all of them.
    const age = within(list).getAllByText("30 phút trước")[0];
    expect(age.tagName).toBe("TIME");
    expect(age.getAttribute("datetime")).toBe("2026-12-06T19:30:00.000Z");
    expect(age.getAttribute("title")).toBe("Đăng lúc 02:30 07/12/2026");
    expect(screen.getByText("Gabriel headed in a late equaliser.")).toBeTruthy();
  });

  it("sets predictions, previews and punditry apart with a label, and leaves plain news unlabelled", () => {
    render(
      <NewsFeedList
        now={NOW}
        league="PL"
        items={[
          item("prediction", { category: "prediction" }),
          item("preview", { category: "preview" }),
          item("analysis", { category: "analysis" }),
          item("plain", { category: "news" }),
        ]}
      />,
    );

    expect(screen.getByText("Dự đoán")).toBeTruthy();
    expect(screen.getByText("Trước trận")).toBeTruthy();
    expect(screen.getByText("Nhận định")).toBeTruthy();
    // The link inside adds "(mở ở tab mới)" to the heading's spoken name.
    const plain = screen.getByRole("heading", { name: /^Headline of plain/ }).closest("article");
    expect(plain).not.toBeNull();
    expect(within(plain as HTMLElement).queryByText(/Dự đoán|Trước trận|Nhận định/)).toBeNull();
  });

  it("keeps articles older than a week in a group of their own, with an age that gives them away", () => {
    const threeWeeksAgo = new Date(NOW - 3 * 7 * 24 * 60 * 60_000).toISOString();
    const fortyDaysAgo = new Date(NOW - 40 * 24 * 60 * 60_000).toISOString();
    render(<NewsFeedList now={NOW} league="PL" items={[item("old", { publishedAt: threeWeeksAgo }), item("older", { publishedAt: fortyDaysAgo })]} />);

    expect(screen.queryByRole("list", { name: "Tin trong 7 ngày" })).toBeTruthy();
    const old = screen.getByRole("list", { name: "Tin cũ hơn 7 ngày" });
    expect(within(old).getByText("3 tuần trước")).toBeTruthy();
    expect(within(old).getByText("1 tháng trước")).toBeTruthy();
    expect(screen.getByText("Cũ hơn 7 ngày")).toBeTruthy();
  });

  it("says so when an article came without a date", () => {
    render(<NewsFeedList now={NOW} league="PL" items={[item("undated", { publishedAt: null })]} />);
    expect(screen.getByText("Chưa rõ thời gian")).toBeTruthy();
    expect(screen.getByRole("list", { name: "Tin trong 7 ngày" }).children.length).toBe(0);
  });

  it("treats an article published just inside the window as this week's", () => {
    const justInside = new Date(NOW - NEWS_FRESHNESS_MS).toISOString();
    render(<NewsFeedList now={NOW} league="PL" items={[item("edge", { publishedAt: justInside })]} />);
    expect(within(screen.getByRole("list", { name: "Tin trong 7 ngày" })).getByRole("heading", { level: 2 })).toBeTruthy();
  });
});
