import type { Metadata } from "next";
import { LEAGUE_LIST, leagueBySlug } from "@/lib/domain/leagues";
import { SITE_NAME } from "@/lib/domain/site";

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
  // A page's title only takes the template of its parent segment, so the brand is spelled out here as well as in the root layout.
  return { title: { default: league.nameVi, template: `%s · ${league.nameVi} | ${SITE_NAME}` } };
}

/**
 * The title of a section's league page (`/tin-tuc/premier-league`). It sits
 * in the same route segment as the league layout, where the layout's title
 * template does not reach, so it names the league itself.
 */
export async function leaguePageMetadata(params: Promise<{ league: string }>, pageTitle: string): Promise<Metadata> {
  const league = leagueBySlug((await params).league);
  // An unknown slug keeps the bare title; the page itself answers with a 404.
  return { title: league ? `${pageTitle} · ${league.nameVi}` : pageTitle };
}
