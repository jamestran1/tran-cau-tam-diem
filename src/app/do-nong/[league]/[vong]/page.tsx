import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ListSkeleton } from "@/components/feedback/DataNotice";
import { HotnessView } from "@/components/hotness/HotnessView";
import { leagueBySlug } from "@/lib/domain/leagues";
import { roundKeyFor } from "@/lib/domain/routes";

export const metadata = { title: "Độ nóng theo vòng" };

/** `/do-nong/{league}/{vong}` — one chosen round: a matchday (`6`) or a knockout round (`tu-ket`). */
export default function MatchweekHotnessPage({ params }: PageProps<"/do-nong/[league]/[vong]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <ChosenRound params={params} />
    </Suspense>
  );
}

type RoundParams = PageProps<"/do-nong/[league]/[vong]">["params"];

async function ChosenRound({ params }: { params: RoundParams }) {
  await connection();
  const { league: slug, vong } = await params;
  const league = leagueBySlug(slug);
  const round = roundKeyFor(league, vong);
  if (!league || round === null) {
    notFound();
  }
  return <HotnessView league={league.code} round={round} />;
}
