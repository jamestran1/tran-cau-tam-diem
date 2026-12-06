import type { Metadata } from "next";
import { leagueMetadata, leagueStaticParams } from "@/lib/server/league-route";

export async function generateStaticParams() {
  return leagueStaticParams();
}

export function generateMetadata({ params }: LayoutProps<'/tin-tuc/[league]'>): Promise<Metadata> {
  return leagueMetadata(params);
}

/** The league slug is validated by the page inside its own `<Suspense>` boundary. */
export default function LeagueLayout({ children }: LayoutProps<'/tin-tuc/[league]'>) {
  return children;
}
