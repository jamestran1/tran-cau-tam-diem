import { connection } from "next/server";
import { MatchNews } from "@/components/news/MatchNews";
import { newsForMatch } from "@/lib/domain/news";
import type { Club, LeagueCode, NewsItem } from "@/lib/domain/types";
import { getNews } from "@/lib/server/news";

/**
 * The news block of a match page, streamed in on its own so that a slow feed
 * never holds back the score. The articles are the week's that mention either
 * club: news about the two teams, not pieces written about this particular
 * fixture, and the note underneath says as much.
 */
export async function MatchNewsSection({ league, clubs, now }: { league: LeagueCode; clubs: readonly Club[]; now: number }) {
  // Nothing below may run at build time: the feeds must only be read once a visitor is waiting.
  await connection();
  const names = clubs.map((club) => club.name).join(" hoặc ");

  let items: NewsItem[] | null = null;
  try {
    const news = await getNews(league);
    items = newsForMatch(news.data.items, clubs.map((club) => club.id), now);
  } catch {
    // Every source is down. The match itself is intact; say so and leave it at that.
  }

  return (
    <section aria-labelledby="match-news-heading" className="flex flex-col gap-2">
      <h2 id="match-news-heading" className="text-sm font-semibold text-muted">
        Tin về hai đội
      </h2>
      {items === null ? (
        <p className="rounded-xl border border-dashed border-border bg-surface-muted p-4 text-sm text-muted">
          Tin tức hiện chưa tải được.
        </p>
      ) : (
        <MatchNews items={items} clubs={clubs} league={league} now={now} />
      )}
      <p className="text-xs text-muted">
        Bài trong 7 ngày có nhắc tới {names}: bấm tiêu đề để đọc trong ứng dụng (tự dịch sang tiếng Việt), hoặc mở “Bài
        gốc” trên trang của báo. Đây là tin về hai đội, không phải bài dự riêng cho trận này.
      </p>
    </section>
  );
}
