import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ListSkeleton } from "@/components/feedback/DataNotice";
import { HotnessView } from "@/components/hotness/HotnessView";
import { leagueBySlug } from "@/lib/domain/leagues";

export const metadata = { title: "Độ nóng theo vòng" };

/** `/do-nong/{league}/{vong}` — one chosen matchweek. */
export default function MatchweekHotnessPage({ params }: PageProps<"/do-nong/[league]/[vong]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <ChosenMatchweek params={params} />
    </Suspense>
  );
}

type MatchweekParams = PageProps<"/do-nong/[league]/[vong]">["params"];

async function ChosenMatchweek({ params }: { params: MatchweekParams }) {
  await connection();
  const { league: slug, vong } = await params;
  const league = leagueBySlug(slug);
  const matchday = Number(vong);
  if (!league || !/^\d+$/.test(vong) || !Number.isInteger(matchday) || matchday < 1 || matchday > league.matchdayCount) {
    notFound();
  }
  return <HotnessView league={league.code} matchday={matchday} />;
}
