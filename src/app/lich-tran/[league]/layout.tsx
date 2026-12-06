import type { Metadata } from "next";
import { leagueMetadata, leagueStaticParams } from "@/lib/server/league-route";

export async function generateStaticParams() {
  return leagueStaticParams();
}

export function generateMetadata({ params }: LayoutProps<"/lich-tran/[league]">): Promise<Metadata> {
  return leagueMetadata(params);
}

/**
 * The league slug is validated by each page inside its own `<Suspense>`
 * boundary; reading `params` here would make every navigation wait for it.
 */
export default function LeagueLayout({ children }: LayoutProps<"/lich-tran/[league]">) {
  return children;
}
