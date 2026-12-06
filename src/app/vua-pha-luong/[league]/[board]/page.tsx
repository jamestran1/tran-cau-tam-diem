import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ScorersView } from "@/components/scorers/ScorersView";
import { ListSkeleton } from "@/components/feedback/DataNotice";
import { leagueBySlug } from "@/lib/domain/leagues";
import { boardBySlug } from "@/lib/domain/routes";

export const metadata = { title: "Bảng xếp hạng cầu thủ" };

/** `/vua-pha-luong/{league}/{board}` — one leaderboard: `pha-luoi` or `kien-tao`. */
export default function BoardPage({ params }: PageProps<"/vua-pha-luong/[league]/[board]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <Resolved params={params} />
    </Suspense>
  );
}

async function Resolved({ params }: { params: PageProps<"/vua-pha-luong/[league]/[board]">["params"] }) {
  await connection();
  const { league: slug, board } = await params;
  const league = leagueBySlug(slug);
  const resolved = boardBySlug(board);
  if (!league || !resolved) {
    notFound();
  }
  return <ScorersView league={league.code} board={resolved} />;
}
