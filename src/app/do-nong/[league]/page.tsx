import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ListSkeleton } from "@/components/feedback/DataNotice";
import { HotnessView } from "@/components/hotness/HotnessView";
import { leagueBySlug } from "@/lib/domain/leagues";
import { leaguePageMetadata } from "@/lib/server/league-route";

export function generateMetadata({ params }: PageProps<"/do-nong/[league]">) {
  return leaguePageMetadata(params, "Độ nóng");
}

/** `/do-nong/{league}` — this league at its current matchweek. */
export default function LeagueHotnessPage({ params }: PageProps<"/do-nong/[league]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <CurrentMatchweek params={params} />
    </Suspense>
  );
}

type LeagueParams = PageProps<"/do-nong/[league]">["params"];

async function CurrentMatchweek({ params }: { params: LeagueParams }) {
  await connection();
  const league = leagueBySlug((await params).league);
  if (!league) {
    notFound();
  }
  return <HotnessView league={league.code} matchday={null} />;
}
