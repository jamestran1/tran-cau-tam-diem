import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ListSkeleton } from "@/components/feedback/DataNotice";
import { ScorersView } from "@/components/scorers/ScorersView";
import { leagueBySlug } from "@/lib/domain/leagues";
import { leaguePageMetadata } from "@/lib/server/league-route";

export function generateMetadata({ params }: PageProps<'/vua-pha-luong/[league]'>) {
  return leaguePageMetadata(params, "Vua phá lưới");
}

/** `/vua-pha-luong/{league}` — this league. */
export default function ScorersPage({ params }: PageProps<'/vua-pha-luong/[league]'>) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <Resolved params={params} />
    </Suspense>
  );
}

async function Resolved({ params }: { params: PageProps<'/vua-pha-luong/[league]'>["params"] }) {
  await connection();
  const league = leagueBySlug((await params).league);
  if (!league) {
    notFound();
  }
  return <ScorersView league={league.code} board="goals" />;
}
