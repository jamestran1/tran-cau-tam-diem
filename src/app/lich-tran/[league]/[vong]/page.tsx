import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ListSkeleton } from "@/components/feedback/DataNotice";
import { ScheduleView } from "@/components/schedule/ScheduleView";
import { leagueBySlug } from "@/lib/domain/leagues";

export const metadata = { title: "Lịch trận theo vòng" };

/** `/lich-tran/{league}/{vong}` — one chosen matchweek. */
export default function MatchweekSchedulePage({ params }: PageProps<"/lich-tran/[league]/[vong]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <ChosenMatchweek params={params} />
    </Suspense>
  );
}

type MatchweekParams = PageProps<"/lich-tran/[league]/[vong]">["params"];

async function ChosenMatchweek({ params }: { params: MatchweekParams }) {
  await connection();
  const { league: slug, vong } = await params;
  const league = leagueBySlug(slug);
  const matchday = Number(vong);
  if (!league || !/^\d+$/.test(vong) || !Number.isInteger(matchday) || matchday < 1 || matchday > league.matchdayCount) {
    notFound();
  }
  return <ScheduleView league={league.code} matchday={matchday} />;
}
