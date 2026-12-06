import { ArticleLink, ArticleMeta, NewsBadge } from "@/components/news/Article";
import { isFreshNews } from "@/lib/domain/news";
import type { NewsItem } from "@/lib/domain/types";

function FeedArticle({ item, now }: { item: NewsItem; now: number }) {
  return (
    <li>
      <article className="flex h-full flex-col gap-2 rounded-xl border border-border bg-surface p-4 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          <NewsBadge category={item.category} />
          <ArticleMeta item={item} now={now} />
        </div>
        <h2 className="text-[15px] font-semibold leading-snug sm:text-base">
          <ArticleLink href={item.link} className="transition-colors hover:text-accent hover:underline">
            {item.title}
          </ArticleLink>
        </h2>
        {item.summary && <p className="line-clamp-3 text-sm leading-relaxed text-muted">{item.summary}</p>}
      </article>
    </li>
  );
}

/**
 * The league's articles. The week's come first; anything older sits under a
 * heading that says so, because an old article is only honest when its age is
 * visible.
 */
export function NewsFeedList({ items, now }: { items: readonly NewsItem[]; now: number }) {
  const fresh = items.filter((item) => isFreshNews(item, now));
  const older = items.filter((item) => !isFreshNews(item, now));
  return (
    <div className="flex flex-col gap-4">
      <ol aria-label="Tin trong 7 ngày" className="grid gap-3 md:grid-cols-2">
        {fresh.map((item) => (
          <FeedArticle key={item.id} item={item} now={now} />
        ))}
      </ol>
      {older.length > 0 && (
        <>
          <p className="text-sm font-semibold text-muted">Cũ hơn 7 ngày</p>
          <ol aria-label="Tin cũ hơn 7 ngày" className="grid gap-3 md:grid-cols-2">
            {older.map((item) => (
              <FeedArticle key={item.id} item={item} now={now} />
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
