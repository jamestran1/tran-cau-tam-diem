import type { ReactNode } from "react";
import { NEWS_CATEGORY_LABELS_VI, publishedAtTitleVi, relativeTimeVi } from "@/lib/domain/news";
import type { NewsCategory, NewsItem } from "@/lib/domain/types";

/**
 * The pieces every article is built from: the label that sets predictions
 * and punditry apart from plain news, the outlet and the age, and the link.
 *
 * These components have no state and read no clock of their own: the page
 * passes in the moment its articles were sorted by.
 */

type Label = Exclude<NewsCategory, "news">;

const BADGE_STYLES: Readonly<Record<Label, string>> = {
  prediction: "border-warm/40 bg-warm-soft text-warm",
  preview: "border-accent/40 bg-accent/15 text-accent-strong",
  analysis: "border-border bg-mild-soft text-foreground",
};

/** The mark of a prediction, a preview or an opinion. Plain news carries none. */
export function NewsBadge({ category }: { category: NewsCategory }) {
  if (category === "news") {
    return null;
  }
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-5 ${BADGE_STYLES[category]}`}
    >
      {NEWS_CATEGORY_LABELS_VI[category]}
    </span>
  );
}

function ExternalIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 5h5v5M19 5l-8 8M11 6H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-4" />
    </svg>
  );
}

/** A link to the publisher's own page. It always opens in a new tab, and does not tell that page where the reader came from. */
export function ArticleLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <ExternalIcon className="ml-1 inline-block h-3.5 w-3.5 shrink-0 align-[-0.15em]" />
      <span className="sr-only"> (mở ở tab mới)</span>
    </a>
  );
}

/**
 * Who published the article and how long ago it was, optionally led by its
 * label. The exact time sits behind the age.
 */
export function ArticleMeta({
  item,
  now,
  withBadge = false,
}: {
  item: Pick<NewsItem, "category" | "source" | "publishedAt">;
  now: number;
  withBadge?: boolean;
}) {
  const publishedTitle = publishedAtTitleVi(item.publishedAt);
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      {withBadge && <NewsBadge category={item.category} />}
      <span className="font-medium">{item.source.name}</span>
      <span aria-hidden="true" className="text-muted">
        ·
      </span>
      <time dateTime={item.publishedAt ?? undefined} title={publishedTitle || undefined} className="tnum text-muted">
        {relativeTimeVi(item.publishedAt, now)}
      </time>
    </p>
  );
}
