/**
 * URL builders and parser. The single source of truth for every internal
 * link, used by Server Components, Client Components and tests alike.
 */
import type { LeaderboardBoard, LeagueCode } from "./types";
import { LEAGUES, knockoutRoundBySlug, knockoutRoundByStage, leagueBySlug, type LeagueDefinition } from "./leagues";

/** First path segment of each section. */
export const SECTION_SEGMENTS = {
  schedule: "lich-tran",
  hotness: "do-nong",
  standings: "bang-xep-hang",
  scorers: "vua-pha-luong",
  news: "tin-tuc",
  /** The in-app article reader, nested under a league's news section. */
  article: "bai-viet",
  club: "doi-bong",
  match: "tran-dau",
} as const;

export type Section = keyof typeof SECTION_SEGMENTS;

/** URL segment of each leaderboard board. */
const BOARD_SEGMENTS: Record<LeaderboardBoard, string> = { goals: "pha-luoi", assists: "kien-tao" };

export function boardBySlug(slug: string | undefined): LeaderboardBoard | undefined {
  return (Object.keys(BOARD_SEGMENTS) as LeaderboardBoard[]).find((board) => BOARD_SEGMENTS[board] === slug);
}

function slugOf(league: LeagueCode): string {
  return LEAGUES[league].slug;
}

/**
 * The URL segment for a round key: the matchday itself, or the knockout
 * round's slug. A stage the registry does not name has no address, so the
 * round is dropped from the URL.
 */
function roundSegment(league: LeagueCode, round: string | number | null | undefined): string | null {
  if (round === null || round === undefined) {
    return null;
  }
  const key = String(round);
  if (/^\d+$/.test(key)) {
    return Number(key) >= 1 ? key : null;
  }
  return knockoutRoundByStage(league, key)?.slug ?? null;
}

function withRound(base: string, league: LeagueCode, round: string | number | null | undefined): string {
  const segment = roundSegment(league, round);
  return segment === null ? base : `${base}/${segment}`;
}

export const paths = {
  schedule(league: LeagueCode, round?: string | number | null): string {
    return withRound(`/${SECTION_SEGMENTS.schedule}/${slugOf(league)}`, league, round);
  },
  /** A match lives under its league's schedule. */
  match(league: LeagueCode, matchId: number): string {
    return `/${SECTION_SEGMENTS.schedule}/${slugOf(league)}/${SECTION_SEGMENTS.match}/${matchId}`;
  },
  hotness(league: LeagueCode, round?: string | number | null): string {
    return withRound(`/${SECTION_SEGMENTS.hotness}/${slugOf(league)}`, league, round);
  },
  standings(league: LeagueCode): string {
    return `/${SECTION_SEGMENTS.standings}/${slugOf(league)}`;
  },
  scorers(league: LeagueCode, board?: LeaderboardBoard | null): string {
    const base = `/${SECTION_SEGMENTS.scorers}/${slugOf(league)}`;
    return board ? `${base}/${BOARD_SEGMENTS[board]}` : base;
  },
  club(league: LeagueCode, clubId: number): string {
    return `/${SECTION_SEGMENTS.club}/${slugOf(league)}/${clubId}`;
  },
  news(league: LeagueCode): string {
    return `/${SECTION_SEGMENTS.news}/${slugOf(league)}`;
  },
  /** One article inside the in-app Vietnamese reader. */
  article(league: LeagueCode, articleKey: string): string {
    return `/${SECTION_SEGMENTS.news}/${slugOf(league)}/${SECTION_SEGMENTS.article}/${articleKey}`;
  },
} as const;

export interface AppLocation {
  section: Section | null;
  league: LeagueCode | null;
  /** Round key: a matchday number as a string (`"6"`) or a knockout stage (`"QUARTER_FINALS"`). */
  round: string | null;
  /** Match id (match section) or club id (club section). */
  id: number | null;
  /** Leaderboard board for the scorers section. */
  board: LeaderboardBoard | null;
  /** The article key of the reader route, when the path names one. */
  articleKey: string | null;
}

/**
 * Resolves a round URL segment for one competition: a matchday within its
 * league phase (`"6"`) or one of its knockout rounds' slugs (`"tu-ket"`).
 * Anything else names no round and gives null.
 */
export function roundKeyFor(league: LeagueDefinition | undefined, segment: string | undefined): string | null {
  if (!league || !segment) {
    return null;
  }
  if (/^\d+$/.test(segment)) {
    const matchday = Number(segment);
    return matchday >= 1 && matchday <= league.matchdayCount ? segment : null;
  }
  return knockoutRoundBySlug(league.code, segment)?.stage ?? null;
}

function positiveInt(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) {
    return null;
  }
  const parsed = Number(value);
  return parsed > 0 ? parsed : null;
}

/** Reads the app's own URL structure back into its parts. */
export function parseAppPath(pathname: string): AppLocation {
  const [head, second, third, fourth] = pathname.split("/").filter(Boolean);
  const definition = leagueBySlug(second);
  const league = definition?.code ?? null;
  const base: AppLocation = { section: null, league, round: null, id: null, board: null, articleKey: null };
  const segment = SECTION_SEGMENTS;

  if (head === segment.schedule) {
    if (third === segment.match) {
      return { ...base, section: "match", id: positiveInt(fourth) };
    }
    return { ...base, section: "schedule", round: roundKeyFor(definition, third) };
  }
  if (head === segment.hotness) {
    return { ...base, section: "hotness", round: roundKeyFor(definition, third) };
  }
  if (head === segment.standings) {
    return { ...base, section: "standings" };
  }
  if (head === segment.scorers) {
    return { ...base, section: "scorers", board: boardBySlug(third) ?? null };
  }
  if (head === segment.news) {
    if (third === segment.article) {
      return { ...base, section: "article", articleKey: fourth ?? null };
    }
    return { ...base, section: "news" };
  }
  if (head === segment.club) {
    return { ...base, section: "club", id: positiveInt(third) };
  }
  return base;
}

/** Link to the same section for another league, keeping the round when the section has one. */
export function sectionHref(section: Section, league: LeagueCode, round?: string | number | null): string {
  switch (section) {
    case "schedule":
      return paths.schedule(league, round);
    case "hotness":
      return paths.hotness(league, round);
    case "standings":
      return paths.standings(league);
    case "scorers":
      return paths.scorers(league);
    case "news":
      return paths.news(league);
    case "article":
      // The reader belongs to the league's news section, however it is reached.
      return paths.news(league);
    default:
      return paths.schedule(league);
  }
}
