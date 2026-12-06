import type { Metadata } from "next";
import { leagueMetadata, leagueStaticParams } from "@/lib/server/league-route";

export async function generateStaticParams() {
  return leagueStaticParams();
}

export function generateMetadata({ params }: LayoutProps<'/vua-pha-luong/[league]'>): Promise<Metadata> {
  return leagueMetadata(params);
}

/** The league slug is validated by each page inside its own `<Suspense>` boundary. */
export default function LeagueLayout({ children }: LayoutProps<'/vua-pha-luong/[league]'>) {
  return children;
}
