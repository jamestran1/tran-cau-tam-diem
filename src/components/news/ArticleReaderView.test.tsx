import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { NewsItem } from "@/lib/domain/types";
import type { LoadedArticle } from "@/lib/server/news/article-loader";
import { ArticleReaderView } from "./ArticleReaderView";

/** Sunday 2026-12-06 20:00 UTC. */
const NOW = Date.parse("2026-12-06T20:00:00Z");
const OUTBOUND = "https://publisher.example/match-report";

function item(overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id: "bbc-pl:https://publisher.example/match-report",
    articleKey: "kNg3-uX9pQ0w_zAb",
    title: "Arsenal edge Bayern late",
    originalTitle: "Arsenal edge Bayern late",
    link: OUTBOUND,
    publishedAt: new Date(NOW - 45 * 60_000).toISOString(),
    source: { id: "bbc-pl", name: "BBC Sport" },
    summary: "A late winner settled a tense European night in London.",
    category: "news",
    clubIds: [57, 5],
    language: "en",
    translated: false,
    ...overrides,
  };
}

function article(overrides: Partial<LoadedArticle> = {}): LoadedArticle {
  return {
    item: item(),
    status: "ok",
    title: "Arsenal thắng Bayern ở những phút cuối",
    summary: "Một bàn thắng phút cuối khép lại đêm đấu kịch tính tại London.",
    blocks: [
      { type: "p", text: "Trận đấu mở màn với nhịp độ cao và không đội nào nhường đối phương hồi phục hồi." },
      { type: "h2", text: "Điều quyết định trận đấu" },
      { type: "p", text: "Lối pressing cao của đội chủ nhà đã tạo nên khác biệt trong hiệp hai." },
      { type: "blockquote", text: "Đội chơi tốt hơn thắng — đó là cách đọc công bằng nhất của trận đấu này." },
    ],
    translated: true,
    truncated: false,
    ...overrides,
  };
}

/** The prominent link back to the publisher, which every state must show safely. */
function outboundLink() {
  const link = screen.getByRole("link", { name: /Đọc bài gốc tại BBC Sport/ });
  return { link, href: link.getAttribute("href"), target: link.getAttribute("target"), rel: link.getAttribute("rel") };
}

describe("ArticleReaderView", () => {
  it("shows a translated article: headline, original title, translation note and the clean paragraphs", () => {
    render(<ArticleReaderView article={article()} league="PL" now={NOW} />);

    expect(screen.getByRole("heading", { name: "Arsenal thắng Bayern ở những phút cuối" })).toBeTruthy();
    expect(screen.getByText("Tiêu đề gốc: Arsenal edge Bayern late")).toBeTruthy();
    expect(screen.getByText(/Đã dịch tự động sang tiếng Việt/)).toBeTruthy();
    expect(screen.getByText("Điều quyết định trận đấu")).toBeTruthy();
    expect(screen.getByText("Lối pressing cao của đội chủ nhà đã tạo nên khác biệt trong hiệp hai.")).toBeTruthy();
    expect(screen.getByText("Đội chơi tốt hơn thắng — đó là cách đọc công bằng nhất của trận đấu này.")).toBeTruthy();

    const { href, target, rel } = outboundLink();
    expect(href).toBe(OUTBOUND);
    expect(target).toBe("_blank");
    expect(rel).toBe("noopener noreferrer");
    // Attribution: the publisher's name appears in the meta line and the footer.
    expect(screen.getAllByText("BBC Sport").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("link", { name: "← Tin tức" }).getAttribute("href")).toBe("/tin-tuc/premier-league");
  });

  it("shows a native Vietnamese article without any translation apparatus", () => {
    render(
      <ArticleReaderView
        article={article({
          item: item({ language: "vi", title: "Quỷ đỏ thắng thuyết phục", originalTitle: "Quỷ đỏ thắng thuyết phục" }),
          title: "Quỷ đỏ thắng thuyết phục",
          translated: false,
        })}
        league="PL"
        now={NOW}
      />,
    );

    expect(screen.queryByText(/Đã dịch tự động/)).toBeNull();
    expect(screen.queryByText(/Tiêu đề gốc/)).toBeNull();
    expect(screen.getByText("Điều quyết định trận đấu")).toBeTruthy();
    const { href, target, rel } = outboundLink();
    expect(href).toBe(OUTBOUND);
    expect(target).toBe("_blank");
    expect(rel).toBe("noopener noreferrer");
  });

  it("explains an extraction failure, keeps the headline and summary, and points out of the app", () => {
    render(
      <ArticleReaderView
        article={article({ status: "extraction_failed", blocks: [], translated: false, title: "Arsenal edge Bayern late" })}
        league="PL"
        now={NOW}
      />,
    );

    expect(screen.getByRole("note").textContent).toContain("Chưa đọc được nội dung bài gốc");
    expect(screen.getByText("Arsenal edge Bayern late")).toBeTruthy();
    expect(screen.getByText("Một bàn thắng phút cuối khép lại đêm đấu kịch tính tại London.")).toBeTruthy();
    expect(screen.queryByText("Điều quyết định trận đấu")).toBeNull();

    const { href, target, rel } = outboundLink();
    expect(href).toBe(OUTBOUND);
    expect(target).toBe("_blank");
    expect(rel).toBe("noopener noreferrer");
  });

  it("explains a translation failure the same way, with the original one click away", () => {
    render(
      <ArticleReaderView
        article={article({ status: "translation_unavailable", blocks: [], translated: false, title: "Arsenal edge Bayern late" })}
        league="PL"
        now={NOW}
      />,
    );

    expect(screen.getByRole("note").textContent).toContain("Bản dịch tự động chưa khả dụng");
    expect(screen.getByText("Arsenal edge Bayern late")).toBeTruthy();
    const { href, target, rel } = outboundLink();
    expect(href).toBe(OUTBOUND);
    expect(target).toBe("_blank");
    expect(rel).toBe("noopener noreferrer");
  });

  it("says when the article was cut short, and never marks a translated article's note on the original", () => {
    render(<ArticleReaderView article={article({ truncated: true })} league="PL" now={NOW} />);

    expect(screen.getByText(/Bài viết dài hơn phần hiển thị/)).toBeTruthy();
    const view = screen.getByRole("article");
    expect(within(view).getByText(/Đã dịch tự động/)).toBeTruthy();
  });
});
