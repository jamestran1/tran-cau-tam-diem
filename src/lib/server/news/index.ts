/**
 * Typed, cached access to the news feeds.
 *
 * Server-only: feeds are fetched here, never by the browser, and go through
 * the shared TTL cache (single-flight, stale on error), so a burst of page
 * loads costs one request per feed per cache lifetime. Foreign-language
 * headlines and summaries are translated into Vietnamese after the league
 * filter, through the isolated translation cache.
 */
import "server-only";

import { buildNewsFeed, capPerSource, isFreshNews, newestFirst, NEWS_PER_SOURCE_FRESH } from "@/lib/domain/news";
import type { LeagueCode, NewsItem } from "@/lib/domain/types";
import { getSharedCache, type Cached, type TtlCache } from "../cache";
import { nowMs } from "../clock";
import { isTranslationConfigured } from "../env";
import { translationService, type TranslatableItem, type TranslatedMeta } from "../translation";
import { fetchFeedText } from "./feed-client";
import { parseFeed, type RawFeedItem } from "./feed-parser";
import { belongsToLeague, toNewsItem } from "./mapper";
import { newsSourcesFor, type NewsSource } from "./sources";

/** How long a feed is trusted before it is read again (design decision D4). */
export const NEWS_TTL_MS = 15 * 60_000;

/**
 * The most items one read will translate: what the feed page shows, plus
 * match-relevant fresh articles — anything further would spend tokens on
 * articles no page is going to display.
 */
export const NEWS_TRANSLATION_POOL_LIMIT = 50;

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

/** Translates a set of feed items' headlines and summaries, returning what it managed. */
export type FeedTranslator = (items: readonly TranslatableItem[]) => Promise<Map<string, TranslatedMeta>>;

interface Answer {
  source: NewsSource;
  feed: Cached<RawFeedItem[]> | null;
  error: unknown;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * What one read should spend translation on: what the feed page will show,
 * plus the fresh club-mentioning articles a match page could list. Vietnamese
 * sources never enter the pool at all.
 */
function eligibleForTranslation(pool: readonly NewsItem[], now: number): TranslatableItem[] {
  const feed = buildNewsFeed(pool, now);
  const matchRelevant = capPerSource(
    pool.filter((item) => isFreshNews(item, now) && item.clubIds.length > 0).sort((a, b) => newestFirst(a, b)),
    NEWS_PER_SOURCE_FRESH,
  );
  const seen = new Set<string>();
  const eligible: NewsItem[] = [];
  for (const item of [...feed, ...matchRelevant]) {
    if (seen.has(item.id) || item.language === "vi") {
      continue;
    }
    seen.add(item.id);
    eligible.push(item);
    if (eligible.length >= NEWS_TRANSLATION_POOL_LIMIT) {
      break;
    }
  }
  return eligible.map((item) => ({ id: item.id, title: item.title, summary: item.summary ?? "" }));
}

/** Applies what was translated, leaving any missed item exactly as the feed wrote it. */
function withTranslations(pool: readonly NewsItem[], translations: ReadonlyMap<string, TranslatedMeta>): NewsItem[] {
  return pool.map((item) => {
    const meta = translations.get(item.id);
    if (!meta) {
      return item;
    }
    return {
      ...item,
      title: meta.titleVi,
      summary: meta.summaryVi.trim() === "" ? item.summary : meta.summaryVi,
      translated: true,
    };
  });
}

/**
 * The news service. `cache`, `loadFeed`, `translate` and `now` are injected so
 * the behaviour around failures is tested against feeds and translators that
 * fail on demand.
 */
export function createNewsService(options: { cache: TtlCache; loadFeed: FeedLoader; translate?: FeedTranslator; now?: () => number }): NewsService {
  const translate = options.translate ?? translationService.translateMeta;
  const now = options.now ?? nowMs;
  // Without a key there is nothing to ask and nothing to warn about: original
  // text is the steady state, not an outage.
  const translationEnabled = options.translate !== undefined || isTranslationConfigured();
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

      let bundle: NewsItem[] = items;
      if (translationEnabled && items.length > 0) {
        try {
          const translations = await translate(eligibleForTranslation(items, now()));
          bundle = withTranslations(items, translations);
        } catch (error) {
          // A translator outage must not hide the feed: original text stands in.
          console.warn(`[news] translation unavailable, serving original text:`, describeError(error));
        }
      }

      const serving = answers.flatMap((answer) => (answer.feed ? [answer.feed] : []));
      return {
        data: { items: bundle, sources },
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
