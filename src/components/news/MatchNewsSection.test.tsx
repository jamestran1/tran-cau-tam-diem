import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { connection } from "next/server";
import type { Club, NewsItem } from "@/lib/domain/types";
import { getNews } from "@/lib/server/news";
import { MatchNewsSection } from "./MatchNewsSection";

vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("@/lib/server/news", () => ({ getNews: vi.fn() }));

/** Sunday 2026-12-06 20:00 UTC. */
const NOW = Date.parse("2026-12-06T20:00:00Z");
const FETCHED_AT = "2026-12-06T19:00:00.000Z";

const ARSENAL: Club = { id: 57, name: "Arsenal FC", shortName: "Arsenal", tla: "ARS", crestUrl: null };
const CHELSEA: Club = { id: 61, name: "Chelsea FC", shortName: "Chelsea", tla: "CHE", crestUrl: null };
const CLUBS = [ARSENAL, CHELSEA];

function article(id: string, title: string, clubIds: number[], minutesAgo: number): NewsItem {
  return {
    id,
    title,
    articleKey: id.padEnd(16, "0").slice(0, 16),
    originalTitle: title,
    link: `https://publisher.example/${id}`,
    publishedAt: new Date(NOW - minutesAgo * 60_000).toISOString(),
    source: { id: "publisher", name: "BBC Sport" },
    summary: null,
    category: "news",
    clubIds,
    language: "en",
    translated: false,
  };
}

const feeds = (items: NewsItem[]) => ({
  data: {
    items,
    sources: [{ id: "publisher", name: "BBC Sport", state: "ok" as const, fetchedAt: FETCHED_AT, itemCount: items.length, error: null }],
  },
  fetchedAt: FETCHED_AT,
  stale: false,
});

async function renderSection() {
  render(await MatchNewsSection({ league: "PL", clubs: CLUBS, now: NOW }));
}

describe("MatchNewsSection", () => {
  beforeEach(() => {
    vi.mocked(connection).mockClear();
    vi.mocked(getNews).mockReset();
  });

  it("waits for a request, then lists the week's articles that name either club, newest first, five at most", async () => {
    vi.mocked(getNews).mockResolvedValue(
      feeds([
        article("spurs", "Tottenham end their winless run", [73], 5),
        article("old-arsenal", "Arsenal win the title in May", [57], 60 * 24 * 30),
        article("arsenal-4", "Arsenal fourth piece", [57], 80),
        article("chelsea-1", "Chelsea win again", [61], 15),
        article("both", "Arsenal and Chelsea agree a fee", [57, 61], 10),
        article("arsenal-3", "Arsenal third piece", [57], 30),
        article("arsenal-2", "Arsenal second piece", [57], 50),
        article("arsenal-1", "Arsenal lead the table", [57], 70),
      ]),
    );

    await renderSection();

    expect(connection).toHaveBeenCalledTimes(1);
    expect(getNews).toHaveBeenCalledWith("PL");
    expect(screen.getByRole("heading", { name: "Tin về hai đội" }).tagName).toBe("H2");
    expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent?.replace(/\s*\(mở ở tab mới\)\s*$/, "").trim())).toEqual([
      "Arsenal and Chelsea agree a fee",
      "Chelsea win again",
      "Arsenal third piece",
      "Arsenal second piece",
      "Arsenal lead the table",
    ]);
    // `Tottenham` is not one of this match's clubs; the month-old piece is outside the week.
    expect(screen.queryByText("Tottenham end their winless run")).toBeNull();
    expect(screen.queryByText("Arsenal win the title in May")).toBeNull();
    expect(screen.getByText("15 phút trước")).toBeTruthy();
  });

  it("says there is nothing, rather than showing articles about other clubs", async () => {
    vi.mocked(getNews).mockResolvedValue(feeds([article("spurs", "Tottenham end their winless run", [73], 5)]));

    await renderSection();

    expect(screen.getByText("Chưa có bài viết nào trong 7 ngày nhắc tới Arsenal FC hoặc Chelsea FC.")).toBeTruthy();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("keeps the match page intact when the news cannot be loaded", async () => {
    vi.mocked(getNews).mockRejectedValue(new Error("bbc-pl is down"));

    await renderSection();

    expect(screen.getByText("Tin tức hiện chưa tải được.")).toBeTruthy();
    // It is a quiet note, not an alarm: the score and the facts above are unaffected.
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("says what the articles are, so they are not taken for pieces about this fixture", async () => {
    vi.mocked(getNews).mockResolvedValue(feeds([]));

    await renderSection();

    const note = within(screen.getByRole("region", { name: "Tin về hai đội" })).getByText(/Bài trong 7 ngày/);
    expect(note.textContent).toBe(
      "Bài trong 7 ngày có nhắc tới Arsenal FC hoặc Chelsea FC: bấm tiêu đề để đọc trong ứng dụng (tự dịch sang tiếng Việt), hoặc mở “Bài gốc” trên trang của báo. Đây là tin về hai đội, không phải bài dự riêng cho trận này.",
    );
  });
});
