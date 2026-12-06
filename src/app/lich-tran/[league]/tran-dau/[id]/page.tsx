import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ListSkeleton, LoadError } from "@/components/feedback/DataNotice";
import { LiveMatchDetail } from "@/components/schedule/LiveMatchDetail";
import { leagueBySlug } from "@/lib/domain/leagues";
import { getClubProfile, getMatchweekFixtures, getSeason } from "@/lib/server/football-data";
import { load } from "@/lib/server/load";
import { nowMs } from "@/lib/server/clock";

export const metadata = { title: "Chi tiết trận đấu" };

/** `/lich-tran/{league}/tran-dau/{id}` */
export default function MatchDetailPage({ params }: PageProps<"/lich-tran/[league]/tran-dau/[id]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={3} label="Đang tải thông tin trận đấu" />}>
      <MatchDetail params={params} />
    </Suspense>
  );
}

type MatchParams = PageProps<"/lich-tran/[league]/tran-dau/[id]">["params"];

async function MatchDetail({ params }: { params: MatchParams }) {
  await connection();
  const { league: slug, id } = await params;
  const league = leagueBySlug(slug);
  const matchId = Number(id);
  if (!league || !/^\d+$/.test(id) || !Number.isInteger(matchId) || matchId <= 0) {
    notFound();
  }

  const season = await load(getSeason(league.code));
  if (!season.ok) {
    return <LoadError reason={season.reason} />;
  }
  const found = season.data.matches.find((match) => match.id === matchId);
  if (!found) {
    notFound();
  }

  // The matchweek listing is refreshed more often than the season listing, so prefer its status and score.
  const matchday = found.matchday;
  const [listing, profile] = await Promise.all([
    matchday === null ? Promise.resolve(null) : load(getMatchweekFixtures(league.code, matchday)),
    load(getClubProfile(found.home.id)),
  ]);
  const fresher = listing?.ok ? listing.data.find((match) => match.id === matchId) : undefined;

  return (
    <LiveMatchDetail
      match={fresher ?? found}
      league={league.code}
      emblemUrl={season.data.league.emblemUrl}
      venue={profile.ok ? profile.data.venue : null}
      fetchedAt={fresher && listing?.ok ? listing.fetchedAt : season.fetchedAt}
      stale={fresher && listing?.ok ? listing.stale : season.stale}
      renderedAt={nowMs()}
    />
  );
}
