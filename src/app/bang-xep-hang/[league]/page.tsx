import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ListSkeleton } from "@/components/feedback/DataNotice";
import { StandingsView } from "@/components/standings/StandingsView";
import { leagueBySlug } from "@/lib/domain/leagues";
import { leaguePageMetadata } from "@/lib/server/league-route";

export function generateMetadata({ params }: PageProps<'/bang-xep-hang/[league]'>) {
  return leaguePageMetadata(params, "Bảng xếp hạng");
}

/** `/bang-xep-hang/{league}` — this league. */
export default function StandingsPage({ params }: PageProps<'/bang-xep-hang/[league]'>) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <Resolved params={params} />
    </Suspense>
  );
}

async function Resolved({ params }: { params: PageProps<'/bang-xep-hang/[league]'>["params"] }) {
  await connection();
  const league = leagueBySlug((await params).league);
  if (!league) {
    notFound();
  }
  return <StandingsView league={league.code} />;
}
