import { ArticleLink, ArticleMeta } from "@/components/news/Article";
import { Crest } from "@/components/brand/Crest";
import { compactClubName } from "@/lib/clubs/names";
import type { Club, NewsItem } from "@/lib/domain/types";

/** `Arsenal`, `Arsenal hoặc Chelsea`, `Arsenal, Chelsea hoặc Everton`. */
function clubListVi(names: readonly string[]): string {
  if (names.length <= 1) {
    return names[0] ?? "";
  }
  return `${names.slice(0, -1).join(", ")} hoặc ${names[names.length - 1]}`;
}

/**
 * The articles that mention either club of a match, newest first. Each one
 * shows which of the two clubs it is about, since a headline need not say.
 * When nothing mentions them the space says so rather than filling up with
 * articles about other clubs.
 */
export function MatchNews({ items, clubs, now }: { items: readonly NewsItem[]; clubs: readonly Club[]; now: number }) {
  if (items.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border bg-surface-muted p-4 text-sm text-muted">
        Chưa có bài viết nào trong 7 ngày nhắc tới {clubListVi(clubs.map((club) => club.name))}.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => {
        const mentioned = clubs.filter((club) => item.clubIds.includes(club.id));
        return (
          <li key={item.id}>
            <article className="flex flex-col gap-1.5 rounded-xl border border-border bg-surface p-3">
              <ArticleMeta item={item} now={now} withBadge />
              <h3 className="text-sm font-semibold leading-snug">
                <ArticleLink href={item.link} className="transition-colors hover:text-accent hover:underline">
                  {item.title}
                </ArticleLink>
              </h3>
              {mentioned.length > 0 && (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {mentioned.map((club) => (
                    <span key={club.id} className="inline-flex items-center gap-1 text-xs text-muted">
                      <Crest club={club} alt="" size={16} />
                      {compactClubName(club)}
                    </span>
                  ))}
                </p>
              )}
            </article>
          </li>
        );
      })}
    </ul>
  );
}
