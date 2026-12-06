import type { Metadata } from "next";
import { LEAGUE_LIST, leagueBySlug } from "@/lib/domain/leagues";

/** Both leagues' shells are rendered at build time; any other slug becomes a 404 at request time. */
export function generateStaticParams() {
  return LEAGUE_LIST.map((league) => ({ league: league.slug }));
}

export async function generateMetadata({ params }: LayoutProps<"/lich-tran/[league]">): Promise<Metadata> {
  const { league: slug } = await params;
  const league = leagueBySlug(slug);
  if (!league) {
    return {};
  }
  return { title: { default: league.nameVi, template: `%s · ${league.nameVi}` } };
}

/**
 * The league slug is validated by each page inside its own `<Suspense>`
 * boundary; reading `params` here would make every navigation wait for it.
 */
export default function LeagueLayout({ children }: LayoutProps<"/lich-tran/[league]">) {
  return children;
}
