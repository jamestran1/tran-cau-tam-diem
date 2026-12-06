import { matchClubs } from "@/lib/clubs/aliases";
import { categorizeArticle, isAboutLeague } from "@/lib/domain/news";
import type { LeagueCode, NewsItem } from "@/lib/domain/types";
import type { RawFeedItem } from "./feed-parser";
import type { NewsSource } from "./sources";

/**
 * A feed's article becomes the app's: labelled, and annotated with the clubs
 * it names. Pure, and run on every read, so a change to the aliases or the
 * labels takes effect without waiting for the feeds to be fetched again.
 */

/**
 * Wire copy opens with where it was filed: `(ANSA) - ROMA, 06 DIC - `. The city there is a place, not
 * the club that plays in it, so it is left out when clubs are looked for.
 */
const DATELINE = /^(?:\([A-Z]{2,8}\)\s*-\s*)?[A-Z][A-Z' ]{1,24},\s*\d{1,2}\s+[A-Z]{3}\.?\s*-\s*/;

function withoutDateline(text: string | null): string | null {
  return text === null ? null : text.replace(DATELINE, "");
}

export function toNewsItem(raw: RawFeedItem, source: Pick<NewsSource, "id" | "name">): NewsItem {
  const text = [raw.title, withoutDateline(raw.summary), raw.categories.join(" ")].filter((part) => part !== null && part !== "").join(" ");
  return {
    // The guid is the publisher's own identity for the article; the address stands in when there is none.
    id: `${source.id}:${raw.guid ?? raw.link}`,
    title: raw.title,
    link: raw.link,
    publishedAt: raw.publishedAt,
    source: { id: source.id, name: source.name },
    summary: raw.summary,
    category: categorizeArticle(raw.title, raw.categories),
    clubIds: matchClubs(text),
  };
}

/** Whether an article belongs in the league's feed. A source devoted to the league keeps everything; a general one has to be asked. */
export function belongsToLeague(raw: RawFeedItem, item: NewsItem, source: Pick<NewsSource, "filter">, league: LeagueCode): boolean {
  if (source.filter === "all") {
    return true;
  }
  return isAboutLeague({ ...item, summary: withoutDateline(raw.summary) }, league, raw.categories);
}
