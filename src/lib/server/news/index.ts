/**
 * Typed, cached access to the news feeds.
 *
 * Server-only: feeds are fetched here, never by the browser, and go through
 * the shared TTL cache (single-flight, stale on error), so a burst of page
 * loads costs one request per feed per cache lifetime.
 */
import "server-only";

import type { LeagueCode, NewsItem } from "@/lib/domain/types";
import { getSharedCache, type Cached, type TtlCache } from "../cache";
import { fetchFeedText } from "./feed-client";
import { parseFeed, type RawFeedItem } from "./feed-parser";
import { belongsToLeague, toNewsItem } from "./mapper";
import { newsSourcesFor, type NewsSource } from "./sources";

/** How long a feed is trusted before it is read again (design decision D4). */
export const NEWS_TTL_MS = 15 * 60_000;

export type NewsSourceState = "ok" | "stale" | "failed";

/** How one source fared on the last read. Shown in the diagnostics route and summed up by the staleness flag. */
export interface NewsSourceStatus {
  id: string;
  name: string;
  state: NewsSourceState;
  /** When the items shown were last fetched successfully. */
  fetchedAt: string | null;
  /** Articles this source contributed to the league. */
  itemCount: number;
  /** Why the source is missing, in words that carry no secrets. */
  error: string | null;
}

export interface NewsBundle {
  /** The league's articles from every serving source, in the sources' order: not yet ordered or trimmed for a page. */
  items: NewsItem[];
  sources: NewsSourceStatus[];
}

export interface NewsService {
  getNews(league: LeagueCode): Promise<Cached<NewsBundle>>;
}

export type FeedLoader = (source: NewsSource) => Promise<RawFeedItem[]>;

/** Reads and parses one feed. */
export const loadFeed: FeedLoader = async (source) => parseFeed(await fetchFeedText(source.feedUrl));

interface Answer {
  source: NewsSource;
  feed: Cached<RawFeedItem[]> | null;
  error: unknown;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * The news service. `cache` and `loadFeed` are injected so the behaviour
 * around failures is tested against feeds that fail on demand.
 */
export function createNewsService(options: { cache: TtlCache; loadFeed: FeedLoader }): NewsService {
  return {
    async getNews(league) {
      const answers: Answer[] = await Promise.all(
        newsSourcesFor(league).map((source) =>
          options.cache
            .get(`news-feed:${source.id}`, NEWS_TTL_MS, () => options.loadFeed(source))
            .then(
              (feed): Answer => ({ source, feed, error: null }),
              (error: unknown): Answer => ({ source, feed: null, error }),
            ),
        ),
      );

      // One outlet down is normal and the others cover for it; when every one is down there is nothing to show.
      const failed = answers.filter((answer) => answer.feed === null);
      for (const { source, error } of failed) {
        console.warn(`[news] ${source.id} unavailable:`, describeError(error));
      }
      if (failed.length === answers.length) {
        throw answers[0]?.error ?? new Error("No news sources for this league");
      }

      const items: NewsItem[] = [];
      const seen = new Set<string>();
      const sources: NewsSourceStatus[] = answers.map(({ source, feed, error }) => {
        let itemCount = 0;
        for (const raw of feed?.data ?? []) {
          const item = toNewsItem(raw, source);
          if (seen.has(item.id) || !belongsToLeague(raw, item, source, league)) {
            continue;
          }
          seen.add(item.id);
          itemCount += 1;
          items.push(item);
        }
        return {
          id: source.id,
          name: source.name,
          state: feed === null ? "failed" : feed.stale ? "stale" : "ok",
          fetchedAt: feed?.fetchedAt ?? null,
          itemCount,
          error: feed === null ? describeError(error) : null,
        };
      });

      const serving = answers.flatMap((answer) => (answer.feed ? [answer.feed] : []));
      return {
        data: { items, sources },
        // The oldest of the serving sources: a feed is only as fresh as its most tired outlet.
        fetchedAt: serving.map((feed) => feed.fetchedAt).sort()[0],
        stale: answers.some((answer) => answer.feed === null || answer.feed.stale),
      };
    },
  };
}

/** The app's news service, sharing the process-wide cache with the football-data layer. */
export const newsService: NewsService = createNewsService({ cache: getSharedCache(), loadFeed });

/** The league's articles, plus how each source fared. */
export function getNews(league: LeagueCode): Promise<Cached<NewsBundle>> {
  return newsService.getNews(league);
}
