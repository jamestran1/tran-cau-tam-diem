import type { ReactNode } from "react";
import { connection } from "next/server";
import { LeagueLogo } from "@/components/brand/LeagueLogo";
import { EmptyState, StaleNotice } from "@/components/feedback/DataNotice";
import { CompetitionNotAvailable } from "@/components/feedback/CompetitionNotAvailable";
import { SectionHeader } from "@/components/feedback/LastRefreshed";
import { RetryButton } from "@/components/feedback/RetryButton";
import { NEWS_CATEGORY_LABELS_VI, buildNewsFeed } from "@/lib/domain/news";
import { LEAGUES } from "@/lib/domain/leagues";
import type { LeagueCode } from "@/lib/domain/types";
import { nowMs } from "@/lib/server/clock";
import { isCompetitionAvailable } from "@/lib/server/football-data";
import { getNews } from "@/lib/server/news";
import { newsSourcesFor } from "@/lib/server/news/sources";
import { NewsFeedList } from "./NewsFeedList";

const LABEL_NOTE = `Nhãn “${NEWS_CATEGORY_LABELS_VI.prediction}”, “${NEWS_CATEGORY_LABELS_VI.preview}”, “${NEWS_CATEGORY_LABELS_VI.analysis}” được gán tự động theo tiêu đề và chuyên mục của bài viết.`;

/** Shown when every source is down and there is no earlier copy to fall back on. */
function NewsLoadError() {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-border bg-surface p-4">
      <div>
        <p className="font-semibold">Không tải được tin tức</p>
        <p className="mt-1 text-sm text-muted">Các nguồn tin chưa phản hồi. Vui lòng thử lại sau ít phút.</p>
      </div>
      <RetryButton />
    </div>
  );
}

/** A league's news feed: the week's articles, newest first. */
export async function NewsFeedView({ league }: { league: LeagueCode }) {
  // Nothing below may run at build time: the feeds must only be read once a visitor is waiting.
  await connection();
  if (!(await isCompetitionAvailable(league)).data) {
    return <CompetitionNotAvailable league={league} />;
  }
  const definition = LEAGUES[league];
  const outletNames = newsSourcesFor(league)
    .map((source) => source.name)
    .join(", ");
  // One clock for sorting and for the ages shown, so an article never sits in the "week" list with an age of "8 ngày trước".
  const now = nowMs();

  // The service has already logged each source that failed; here only the outcome matters.
  const news = await getNews(league).catch(() => null);

  let body: ReactNode;
  let fetchedAt: string | null = null;
  if (news === null) {
    body = <NewsLoadError />;
  } else {
    fetchedAt = news.fetchedAt;
    const items = buildNewsFeed(news.data.items, now);
    body = (
      <>
        {news.stale && <StaleNotice fetchedAt={news.fetchedAt} />}
        {items.length === 0 ? (
          <EmptyState title={`Chưa có tin nào về ${definition.nameVi}`}>
            Các nguồn tin chưa đăng bài nào về giải trong thời gian gần đây.
          </EmptyState>
        ) : (
          <NewsFeedList items={items} league={league} now={now} />
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader title={`Tin tức ${definition.nameVi}`} emblem={<LeagueLogo league={league} alt="" size={40} />} fetchedAt={fetchedAt} />
      {body}
      <p className="text-xs text-muted">
        Bấm vào tiêu đề để đọc bài trong ứng dụng — bài nước ngoài được dịch tự động sang tiếng Việt. Liên kết “Bài gốc”
        mở trang của báo trong tab mới, không kèm thông tin bạn đến từ đâu. {LABEL_NOTE} Nguồn: {outletNames}.
      </p>
    </div>
  );
}
