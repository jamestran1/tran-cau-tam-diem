import { createElement } from "react";
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { connection } from "next/server";
import type { NewsItem } from "@/lib/domain/types";
import { getNews } from "@/lib/server/news";

const { NewsFeedView } = await import("./NewsFeedView");

vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("@/lib/server/news", () => ({ getNews: vi.fn() }));
vi.mock("@/lib/server/clock", () => ({ nowMs: () => NOW }));
// The retry button needs a router; its label is all that matters here.
vi.mock("@/components/feedback/RetryButton", () => ({
  RetryButton: () => createElement("button", { type: "button" }, "Thử lại"),
}));

/** Sunday 2026-12-06 20:00 UTC. */
const NOW = Date.parse("2026-12-06T20:00:00Z");
const FETCHED_AT = "2026-12-06T19:00:00.000Z";

function article(id: string, title: string, minutesAgo = 30, category: NewsItem["category"] = "news"): NewsItem {
  return {
    id,
    title,
    articleKey: id.padEnd(16, "0").slice(0, 16),
    originalTitle: title,
    link: `https://publisher.example/${id}`,
    publishedAt: new Date(NOW - minutesAgo * 60_000).toISOString(),
    source: { id: "publisher", name: "BBC Sport" },
    summary: null,
    category,
    clubIds: [57],
    language: "en",
    translated: false,
  };
}

function feeds(items: NewsItem[], stale = false) {
  return { data: { items, sources: [] }, fetchedAt: FETCHED_AT, stale };
}

describe("NewsFeedView", () => {
  beforeEach(() => {
    vi.mocked(getNews).mockReset();
  });

  it("shows the league's articles, when they were last fetched, and which outlets feed the page", async () => {
    vi.mocked(getNews).mockResolvedValue(
      feeds([article("one", "Arsenal held by Tottenham"), article("two", "How to watch Arsenal vs Chelsea", 90, "preview")]),
    );

    render(await NewsFeedView({ league: "PL" }));

    expect(connection).toHaveBeenCalledTimes(1);
    expect(getNews).toHaveBeenCalledWith("PL");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Tin tức Ngoại hạng Anh");
    const headlineOf = (heading: HTMLElement) => (heading.textContent ?? "").replace(/\s*\(mở ở tab mới\)\s*$/, "").trim();
    expect(within(screen.getByRole("list", { name: "Tin trong 7 ngày" })).getAllByRole("heading", { level: 2 }).map(headlineOf)).toEqual([
      "Arsenal held by Tottenham",
      "How to watch Arsenal vs Chelsea",
    ]);
    expect(screen.getByText("Trước trận")).toBeTruthy();

    const fetched = screen.getByText(/Cập nhật lần cuối:/);
    expect(fetched.querySelector("time")?.getAttribute("datetime")).toBe(FETCHED_AT);
    expect(fetched.textContent).toContain("02:00 07/12/2026");

    // The Premier League's outlets, and not Serie A's.
    const credit = screen.getByText(/Nguồn:/);
    expect(credit.textContent).toContain("BBC Sport");
    expect(credit.textContent).toContain("VnExpress");
    expect(credit.textContent).not.toContain("Football Italia");
    expect(screen.queryByText(/Dữ liệu có thể chưa được cập nhật/)).toBeNull();
  });

  it("warns that the news may be out of date when an outlet could not be refreshed", async () => {
    vi.mocked(getNews).mockResolvedValue(feeds([article("one", "Arsenal held by Tottenham")], true));

    render(await NewsFeedView({ league: "PL" }));

    expect(screen.getByText(/Dữ liệu có thể chưa được cập nhật\./)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thử lại" })).toBeTruthy();
    expect(screen.getByText("Arsenal held by Tottenham")).toBeTruthy();
  });

  it("says the news cannot be loaded, with a way to try again, when every outlet is down", async () => {
    vi.mocked(getNews).mockRejectedValue(new Error("bbc-pl is down"));

    render(await NewsFeedView({ league: "SA" }));

    const alert = screen.getByRole("alert");
    expect(within(alert).getByText("Không tải được tin tức")).toBeTruthy();
    expect(within(alert).getByText("Các nguồn tin chưa phản hồi. Vui lòng thử lại sau ít phút.")).toBeTruthy();
    expect(within(alert).getByRole("button", { name: "Thử lại" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Tin tức Serie A");
    // No time can be shown, because nothing was fetched.
    expect(screen.queryByText(/Cập nhật lần cuối:/)).toBeNull();
  });

  it("says there is nothing yet when the outlets have published no article about the league", async () => {
    vi.mocked(getNews).mockResolvedValue(feeds([]));

    render(await NewsFeedView({ league: "PL" }));

    expect(screen.getByText("Chưa có tin nào về Ngoại hạng Anh")).toBeTruthy();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });
});
