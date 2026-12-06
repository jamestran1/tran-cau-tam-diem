import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ListSkeleton } from "@/components/feedback/DataNotice";
import { ScheduleView } from "@/components/schedule/ScheduleView";
import { leagueBySlug } from "@/lib/domain/leagues";
import { leaguePageMetadata } from "@/lib/server/league-route";

export function generateMetadata({ params }: PageProps<"/lich-tran/[league]">) {
  return leaguePageMetadata(params, "Lịch trận");
}

/** `/lich-tran/{league}` — this league at its current matchweek. */
export default function LeagueSchedulePage({ params }: PageProps<"/lich-tran/[league]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <CurrentMatchweek params={params} />
    </Suspense>
  );
}

type LeagueParams = PageProps<"/lich-tran/[league]">["params"];

async function CurrentMatchweek({ params }: { params: LeagueParams }) {
  await connection();
  const league = leagueBySlug((await params).league);
  if (!league) {
    notFound();
  }
  return <ScheduleView league={league.code} matchday={null} />;
}
