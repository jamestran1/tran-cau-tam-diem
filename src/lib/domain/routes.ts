/**
 * URL builders. The single source of truth for every internal link, used by
 * Server Components, Client Components and tests alike.
 */
import type { LeagueCode } from "./types";
import { LEAGUES } from "./leagues";

function withMatchday(base: string, matchday: number | undefined | null): string {
  return typeof matchday === "number" && matchday > 0 ? `${base}/${matchday}` : base;
}

export const paths = {
  schedule(league: LeagueCode, matchday?: number | null): string {
    return withMatchday(`/lich-tran/${LEAGUES[league].slug}`, matchday);
  },
  match(league: LeagueCode, matchId: number): string {
    return `/lich-tran/${LEAGUES[league].slug}/tran-dau/${matchId}`;
  },
  hotness(league: LeagueCode, matchday?: number | null): string {
    return withMatchday(`/do-nong/${LEAGUES[league].slug}`, matchday);
  },
  standings(league: LeagueCode): string {
    return `/bang-xep-hang/${LEAGUES[league].slug}`;
  },
  scorers(league: LeagueCode, board?: "goals" | "assists" | null): string {
    const base = `/vua-pha-luong/${LEAGUES[league].slug}`;
    return board ? `${base}/${board}` : base;
  },
  club(league: LeagueCode, clubId: number): string {
    return `/doi-bong/${LEAGUES[league].slug}/${clubId}`;
  },
  news(league: LeagueCode): string {
    return `/tin-tuc/${LEAGUES[league].slug}`;
  },
} as const;
