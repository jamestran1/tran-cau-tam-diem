import { connection } from "next/server";
import { LeagueLogo } from "@/components/brand/LeagueLogo";
import { LoadError, StaleNotice } from "@/components/feedback/DataNotice";
import { CompetitionNotAvailable } from "@/components/feedback/CompetitionNotAvailable";
import { SectionHeader } from "@/components/feedback/LastRefreshed";
import { LEAGUES } from "@/lib/domain/leagues";
import type { LeagueCode } from "@/lib/domain/types";
import { getStandings, isCompetitionAvailable } from "@/lib/server/football-data";
import { load } from "@/lib/server/load";
import { StandingsTable } from "./StandingsTable";

/** The league's current table, in the provider's own order. */
export async function StandingsView({ league }: { league: LeagueCode }) {
  // Nothing below may run at build time: the provider must only be asked once a visitor is waiting.
  await connection();
  if (!(await isCompetitionAvailable(league)).data) {
    return <CompetitionNotAvailable league={league} />;
  }
  const table = await load(getStandings(league));
  if (!table.ok) {
    return <LoadError reason={table.reason} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader
        title={`Bảng xếp hạng ${LEAGUES[league].nameVi}`}
        emblem={<LeagueLogo league={league} alt="" size={40} />}
        fetchedAt={table.fetchedAt}
      />
      {table.stale && <StaleNotice fetchedAt={table.fetchedAt} />}
      <StandingsTable league={league} standings={table.data} />
      <p className="text-xs text-muted">
        Trận: số trận đã đá · T/H/B: thắng, hòa, thua · BT/BB: bàn thắng, bàn bại · HS: hiệu số · Đ: điểm. Phong độ
        là 5 trận gần nhất (T: thắng, H: hòa, B: thua).
      </p>
    </div>
  );
}
