/**
 * URL builders and parser. The single source of truth for every internal
 * link, used by Server Components, Client Components and tests alike.
 */
import type { LeaderboardBoard, LeagueCode } from "./types";
import { LEAGUES, leagueBySlug } from "./leagues";

/** First path segment of each section. */
export const SECTION_SEGMENTS = {
  schedule: "lich-tran",
  hotness: "do-nong",
  standings: "bang-xep-hang",
  scorers: "vua-pha-luong",
  news: "tin-tuc",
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

function withMatchday(base: string, matchday: number | undefined | null): string {
  return typeof matchday === "number" && Number.isInteger(matchday) && matchday > 0 ? `${base}/${matchday}` : base;
}

export const paths = {
  schedule(league: LeagueCode, matchday?: number | null): string {
    return withMatchday(`/${SECTION_SEGMENTS.schedule}/${slugOf(league)}`, matchday);
  },
  /** A match lives under its league's schedule. */
  match(league: LeagueCode, matchId: number): string {
    return `/${SECTION_SEGMENTS.schedule}/${slugOf(league)}/${SECTION_SEGMENTS.match}/${matchId}`;
  },
  hotness(league: LeagueCode, matchday?: number | null): string {
    return withMatchday(`/${SECTION_SEGMENTS.hotness}/${slugOf(league)}`, matchday);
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
} as const;

export interface AppLocation {
  section: Section | null;
  league: LeagueCode | null;
  matchday: number | null;
  /** Match id (match section) or club id (club section). */
  id: number | null;
  /** Leaderboard board for the scorers section. */
  board: LeaderboardBoard | null;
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
  const league = leagueBySlug(second)?.code ?? null;
  const base: AppLocation = { section: null, league, matchday: null, id: null, board: null };
  const segment = SECTION_SEGMENTS;

  if (head === segment.schedule) {
    if (third === segment.match) {
      return { ...base, section: "match", id: positiveInt(fourth) };
    }
    return { ...base, section: "schedule", matchday: positiveInt(third) };
  }
  if (head === segment.hotness) {
    return { ...base, section: "hotness", matchday: positiveInt(third) };
  }
  if (head === segment.standings) {
    return { ...base, section: "standings" };
  }
  if (head === segment.scorers) {
    return { ...base, section: "scorers", board: boardBySlug(third) ?? null };
  }
  if (head === segment.news) {
    return { ...base, section: "news" };
  }
  if (head === segment.club) {
    return { ...base, section: "club", id: positiveInt(third) };
  }
  return base;
}

/** Link to the same section for another league, keeping the matchweek when the section has one. */
export function sectionHref(section: Section, league: LeagueCode, matchday?: number | null): string {
  switch (section) {
    case "schedule":
      return paths.schedule(league, matchday);
    case "hotness":
      return paths.hotness(league, matchday);
    case "standings":
      return paths.standings(league);
    case "scorers":
      return paths.scorers(league);
    case "news":
      return paths.news(league);
    default:
      return paths.schedule(league);
  }
}
