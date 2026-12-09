import { createHash } from "node:crypto";
import { matchClubs } from "@/lib/clubs/aliases";
import { categorizeArticle, isAboutLeague } from "@/lib/domain/news";
import type { LeagueCode, NewsItem } from "@/lib/domain/types";
import type { RawFeedItem } from "./feed-parser";
import type { NewsSource } from "./sources";

/**
 * A feed's article becomes the app's: labelled, and annotated with the clubs
 * it names. Pure, and run on every read, so a change to the aliases or the
 * labels takes effect without waiting for the feeds to be fetched again.
 *
 * Everything the club matcher and the category labeller need is computed on
 * the *original* text, before any translation: a Vietnamese rendering of a
 * headline must never decide which clubs an article names.
 */

/** How long a URL-safe article key is: 16 base64url characters of the id's SHA-256. */
const ARTICLE_KEY_LENGTH = 16;

/**
 * The article's address inside the app's reader. Deterministic from the
 * item's id (the publisher's own identity), URL-safe, and never reversible
 * into a fetchable URL — the reader resolves keys against known feed items.
 */
export function articleKeyOf(itemId: string): string {
  return createHash("sha256").update(itemId).digest("base64url").slice(0, ARTICLE_KEY_LENGTH);
}

/**
 * Wire copy opens with where it was filed: `(ANSA) - ROMA, 06 DIC - `. The city there is a place, not
 * the club that plays in it, so it is left out when clubs are looked for.
 */
const DATELINE = /^(?:\([A-Z]{2,8}\)\s*-\s*)?[A-Z][A-Z' ]{1,24},\s*\d{1,2}\s+[A-Z]{3}\.?\s*-\s*/;

function withoutDateline(text: string | null): string | null {
  return text === null ? null : text.replace(DATELINE, "");
}

export function toNewsItem(raw: RawFeedItem, source: Pick<NewsSource, "id" | "name" | "language">): NewsItem {
  const text = [raw.title, withoutDateline(raw.summary), raw.categories.join(" ")].filter((part) => part !== null && part !== "").join(" ");
  const id = `${source.id}:${raw.guid ?? raw.link}`;
  return {
    id,
    articleKey: articleKeyOf(id),
    title: raw.title,
    // Kept alongside the title, so the reader view can caption a translation.
    originalTitle: raw.title,
    link: raw.link,
    publishedAt: raw.publishedAt,
    source: { id: source.id, name: source.name },
    summary: raw.summary,
    category: categorizeArticle(raw.title, raw.categories),
    clubIds: matchClubs(text),
    language: source.language,
    // The news service turns this on for the items it managed to translate.
    translated: false,
  };
}

/** Whether an article belongs in the league's feed. A source devoted to the league keeps everything; a general one has to be asked. */
export function belongsToLeague(raw: RawFeedItem, item: NewsItem, source: Pick<NewsSource, "filter">, league: LeagueCode): boolean {
  if (source.filter === "all") {
    return true;
  }
  return isAboutLeague({ ...item, summary: withoutDateline(raw.summary) }, league, raw.categories);
}
