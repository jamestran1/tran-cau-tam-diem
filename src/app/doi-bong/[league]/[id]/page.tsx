import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ClubView } from "@/components/club/ClubView";
import { ListSkeleton } from "@/components/feedback/DataNotice";
import { leagueBySlug } from "@/lib/domain/leagues";

export const metadata = { title: "Câu lạc bộ" };

/** `/doi-bong/{league}/{id}` — one club's season in this league. */
export default function ClubPage({ params }: PageProps<"/doi-bong/[league]/[id]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} label="Đang tải thông tin câu lạc bộ" />}>
      <Resolved params={params} />
    </Suspense>
  );
}

async function Resolved({ params }: { params: PageProps<"/doi-bong/[league]/[id]">["params"] }) {
  await connection();
  const { league: slug, id } = await params;
  const league = leagueBySlug(slug);
  const clubId = Number(id);
  if (!league || !/^\d+$/.test(id) || !Number.isInteger(clubId) || clubId <= 0) {
    notFound();
  }
  return <ClubView league={league.code} clubId={clubId} />;
}
