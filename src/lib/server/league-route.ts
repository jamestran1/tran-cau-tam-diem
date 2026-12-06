import type { Metadata } from "next";
import { LEAGUE_LIST, leagueBySlug } from "@/lib/domain/leagues";

/**
 * Shared by the `[league]` layout of every section (schedule, hotness, …).
 * Each layout declares `generateStaticParams` and `generateMetadata` itself,
 * as the Next.js docs show, and forwards to these.
 */

/** Both leagues' shells are rendered at build time; any other slug becomes a 404 at request time. */
export function leagueStaticParams() {
  return LEAGUE_LIST.map((league) => ({ league: league.slug }));
}

/** The page title followed by the league's Vietnamese name. */
export async function leagueMetadata(params: Promise<{ league: string }>): Promise<Metadata> {
  const league = leagueBySlug((await params).league);
  if (!league) {
    return {};
  }
  return { title: { default: league.nameVi, template: `%s · ${league.nameVi}` } };
}
