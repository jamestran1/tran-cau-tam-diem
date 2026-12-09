/**
 * Where the news comes from. Public RSS feeds, read server-side only; the
 * browser never talks to these hosts. Free feeds disappear or start blocking
 * without notice, so this list is meant to be edited: nothing else in the app
 * names a source.
 *
 * Chosen after probing candidates on 2026-12-07: every feed below answered a
 * plain, non-browser user agent with well-formed RSS and items from the same
 * day. Left out, and why: The Guardian (403 to non-browsers), ESPN (bot wall),
 * Gazzetta dello Sport (feed abandoned since March), Mirror (bot wall),
 * Tuổi Trẻ (timestamps without a time zone), Thanh Niên (little football).
 */
import type { LeagueCode, NewsLanguage } from "@/lib/domain/types";

export interface NewsSource {
  /** Stable id, also the cache key. */
  id: string;
  /** How the outlet is credited under each headline. */
  name: string;
  feedUrl: string;
  leagues: readonly LeagueCode[];
  /** The language the outlet publishes in; `vi` items are never translated. */
  language: NewsLanguage;
  /**
   * `all`: the whole feed is about its league, every item is kept.
   * `topic`: a general sports feed, only items about the league are kept.
   */
  filter: "all" | "topic";
}

export const NEWS_SOURCES: readonly NewsSource[] = [
  // Premier League: four outlets with a feed devoted to the league.
  { id: "bbc-pl", name: "BBC Sport", feedUrl: "https://feeds.bbci.co.uk/sport/football/premier-league/rss.xml", leagues: ["PL"], language: "en", filter: "all" },
  { id: "sky-pl", name: "Sky Sports", feedUrl: "https://www.skysports.com/rss/11661", leagues: ["PL"], language: "en", filter: "all" },
  {
    id: "independent-pl",
    name: "The Independent",
    feedUrl: "https://www.independent.co.uk/sport/football/premier-league/rss",
    leagues: ["PL"],
    language: "en",
    filter: "all",
  },
  { id: "standard-pl", name: "Evening Standard", feedUrl: "https://www.standard.co.uk/sport/football/premier-league/rss", leagues: ["PL"], language: "en", filter: "all" },
  // Italian football in English and Italian, plus two Vietnamese sports desks.
  { id: "football-italia", name: "Football Italia", feedUrl: "https://football-italia.net/feed/", leagues: ["SA"], language: "en", filter: "topic" },
  { id: "tmw", name: "TuttoMercatoWeb", feedUrl: "https://www.tuttomercatoweb.com/rss/", leagues: ["SA"], language: "it", filter: "topic" },
  { id: "znews", name: "Znews", feedUrl: "https://znews.vn/rss/the-thao.rss", leagues: ["PL", "SA"], language: "vi", filter: "topic" },
  { id: "vnexpress", name: "VnExpress", feedUrl: "https://vnexpress.net/rss/the-thao.rss", leagues: ["PL"], language: "vi", filter: "topic" },
];

/** The sources that serve a league, in the order above. */
export function newsSourcesFor(league: LeagueCode): readonly NewsSource[] {
  return NEWS_SOURCES.filter((source) => source.leagues.includes(league));
}
