import Link from "next/link";
import { ArticleLink, ArticleMeta, NewsBadge } from "@/components/news/Article";
import { isFreshNews } from "@/lib/domain/news";
import { paths } from "@/lib/domain/routes";
import type { LeagueCode, NewsItem } from "@/lib/domain/types";

function FeedArticle({ item, league, now }: { item: NewsItem; league: LeagueCode; now: number }) {
  return (
    <li>
      <article className="flex h-full flex-col gap-2 rounded-xl border border-border bg-surface p-4 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          <NewsBadge category={item.category} />
          <ArticleMeta item={item} now={now} />
          {item.translated && <span className="text-[11px] text-muted">· Đã dịch tự động</span>}
        </div>
        <h2 className="text-[15px] font-semibold leading-snug sm:text-base">
          <Link href={paths.article(league, item.articleKey)} className="transition-colors hover:text-accent hover:underline">
            {item.title}
          </Link>
        </h2>
        {item.summary && <p className="line-clamp-3 text-sm leading-relaxed text-muted">{item.summary}</p>}
        <p className="mt-auto text-xs">
          <ArticleLink href={item.link} className="text-muted hover:text-accent hover:underline">
            Bài gốc
          </ArticleLink>
        </p>
      </article>
    </li>
  );
}

/**
 * The league's articles. The week's come first; anything older sits under a
 * heading that says so, because an old article is only honest when its age is
 * visible. A headline opens the in-app Vietnamese reader; the outbound link
 * beside it goes to the publisher's own page.
 */
export function NewsFeedList({ items, league, now }: { items: readonly NewsItem[]; league: LeagueCode; now: number }) {
  const fresh = items.filter((item) => isFreshNews(item, now));
  const older = items.filter((item) => !isFreshNews(item, now));
  return (
    <div className="flex flex-col gap-4">
      <ol aria-label="Tin trong 7 ngày" className="grid gap-3 md:grid-cols-2">
        {fresh.map((item) => (
          <FeedArticle key={item.id} item={item} league={league} now={now} />
        ))}
      </ol>
      {older.length > 0 && (
        <>
          <p className="text-sm font-semibold text-muted">Cũ hơn 7 ngày</p>
          <ol aria-label="Tin cũ hơn 7 ngày" className="grid gap-3 md:grid-cols-2">
            {older.map((item) => (
              <FeedArticle key={item.id} item={item} league={league} now={now} />
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
