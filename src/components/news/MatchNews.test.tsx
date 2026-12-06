import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import type { Club, NewsItem } from "@/lib/domain/types";
import { MatchNews } from "./MatchNews";

/** Sunday 2026-12-06 20:00 UTC. */
const NOW = Date.parse("2026-12-06T20:00:00Z");

const ARSENAL: Club = { id: 57, name: "Arsenal FC", shortName: "Arsenal", tla: "ARS", crestUrl: null };
const CHELSEA: Club = { id: 61, name: "Chelsea FC", shortName: "Chelsea", tla: "CHE", crestUrl: null };
const TOTTENHAM: Club = { id: 73, name: "Tottenham Hotspur FC", shortName: "Tottenham", tla: "TOT", crestUrl: null };

function item(id: string, overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id,
    title: `Headline of ${id}`,
    link: `https://publisher.example/${id}`,
    publishedAt: new Date(NOW - 30 * 60_000).toISOString(),
    source: { id: "publisher", name: "BBC Sport" },
    summary: null,
    category: "news",
    clubIds: [],
    ...overrides,
  };
}

/** The clubs an article is tagged with. Each chip holds a crest, whose fallback spells out the club code, before the name. */
function clubsNamedIn(article: HTMLElement): Array<string | null | undefined> {
  return [...article.querySelectorAll<HTMLElement>("p:last-child > span")].map((chip) => chip.lastChild?.textContent);
}

describe("MatchNews", () => {
  it("lists the articles in the order given, each linked to the publisher in a new tab", () => {
    const { container } = render(
      <MatchNews
        now={NOW}
        clubs={[ARSENAL, CHELSEA]}
        items={[item("first", { clubIds: [57] }), item("second", { clubIds: [61], category: "preview" })]}
      />,
    );

    const headings = screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);
    expect(headings[0]).toContain("Headline of first");
    expect(headings[1]).toContain("Headline of second");
    expect(headings[1]).toContain("(mở ở tab mới)");
    for (const link of within(container).getAllByRole("link")) {
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
      expect(link.getAttribute("href")).toMatch(/^https:\/\/publisher\.example\//);
    }
    // The preview is labelled and every article is credited.
    expect(screen.getByText("Trước trận")).toBeTruthy();
    expect(screen.getAllByText("BBC Sport")).toHaveLength(2);
  });

  it("shows which of the two clubs each article is about", () => {
    render(
      <MatchNews
        now={NOW}
        clubs={[ARSENAL, CHELSEA]}
        items={[item("derby", { clubIds: [57, 61] }), item("arsenal-only", { clubIds: [57] })]}
      />,
    );
    const [derby, arsenalOnly] = screen.getAllByRole("article");
    expect(clubsNamedIn(derby)).toEqual(["Arsenal", "Chelsea"]);
    expect(clubsNamedIn(arsenalOnly)).toEqual(["Arsenal"]);
    expect(screen.queryByText("Tottenham")).toBeNull();
  });

  it("says there is nothing rather than filling the space with articles about other clubs", () => {
    render(<MatchNews now={NOW} clubs={[ARSENAL, CHELSEA]} items={[]} />);

    expect(screen.getByText("Chưa có bài viết nào trong 7 ngày nhắc tới Arsenal FC hoặc Chelsea FC.")).toBeTruthy();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("names the one club when a match somehow has only one to show", () => {
    render(<MatchNews now={NOW} clubs={[TOTTENHAM]} items={[]} />);
    expect(screen.getByText("Chưa có bài viết nào trong 7 ngày nhắc tới Tottenham Hotspur FC.")).toBeTruthy();
  });
});
