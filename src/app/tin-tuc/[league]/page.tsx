import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ListSkeleton } from "@/components/feedback/DataNotice";
import { NewsFeedView } from "@/components/news/NewsFeedView";
import { leagueBySlug } from "@/lib/domain/leagues";
import { leaguePageMetadata } from "@/lib/server/league-route";

export function generateMetadata({ params }: PageProps<'/tin-tuc/[league]'>) {
  return leaguePageMetadata(params, "Tin tức");
}

/** `/tin-tuc/{league}` — this league. */
export default function NewsPage({ params }: PageProps<'/tin-tuc/[league]'>) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} label="Đang tải tin tức" />}>
      <Resolved params={params} />
    </Suspense>
  );
}

async function Resolved({ params }: { params: PageProps<'/tin-tuc/[league]'>["params"] }) {
  await connection();
  const league = leagueBySlug((await params).league);
  if (!league) {
    notFound();
  }
  return <NewsFeedView league={league.code} />;
}
