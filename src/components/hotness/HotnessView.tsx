import Link from "next/link";
import { connection } from "next/server";
import { LoadError, StaleNotice } from "@/components/feedback/DataNotice";
import { CompetitionNotAvailable } from "@/components/feedback/CompetitionNotAvailable";
import { MatchweekNav } from "@/components/schedule/MatchweekNav";
import { HotnessRanking } from "./HotnessRanking";
import { rankMatches } from "@/lib/domain/hotness";
import { LEAGUES } from "@/lib/domain/leagues";
import { currentRound, fixturesOfRound, matchdayOfRound, roundOptions } from "@/lib/domain/matchweek";
import { paths } from "@/lib/domain/routes";
import type { LeagueCode, Standing } from "@/lib/domain/types";
import {
  getDomesticStandingIndex,
  getKnockoutFixtures,
  getMatchweekFixtures,
  getSeason,
  getTableAsOf,
  isCompetitionAvailable,
} from "@/lib/server/football-data";
import { load } from "@/lib/server/load";
import { nowMs } from "@/lib/server/clock";

export interface HotnessViewProps {
  league: LeagueCode;
  /** `null` shows the competition's current round. A matchday key (`"6"`) or a knockout stage. */
  round: string | null;
}

/** What the page needs besides the ranking itself. */
interface HotnessData {
  standings: Standing[];
  /** Where the table came from, said in the footnote. */
  tableNote: string;
  /** When the data shown was last fetched, for the stale notice. */
  fetchedAt: string;
  stale: boolean;
}

/**
 * The round's ranking. Scores the fixtures against the table as it stood for
 * that round — the finished league-phase table for a knockout round — and
 * degrades like the schedule does: when the fresh listing fails, the season
 * listing's fixtures are ranked instead, flagged stale.
 */
export async function HotnessView({ league, round }: HotnessViewProps) {
  // Nothing below may run at build time: the provider must only be asked once a visitor is waiting.
  await connection();
  if (!(await isCompetitionAvailable(league)).data) {
    return <CompetitionNotAvailable league={league} />;
  }
  const now = nowMs();
  const definition = LEAGUES[league];
  const season = await load(getSeason(league));
  if (!season.ok) {
    return <LoadError reason={season.reason} />;
  }

  const current = currentRound(season.data.matches, now, season.data.league.currentMatchday, definition);
  const selected = round ?? current ?? "1";
  // A knockout round is judged against the league-phase table as it finished: everything before the knockouts.
  const tableMatchday = matchdayOfRound(selected) ?? definition.matchdayCount + 1;
  const [listing, table] = await Promise.all([
    matchdayOfRound(selected) !== null
      ? load(getMatchweekFixtures(league, matchdayOfRound(selected) as number))
      : load(getKnockoutFixtures(league, selected)),
    load(getTableAsOf(league, tableMatchday)),
  ]);
  if (!table.ok) {
    return <LoadError reason={table.reason} />;
  }

  const matches = listing.ok ? listing.data : fixturesOfRound(season.data.matches, selected);
  // In a cup the clubs' domestic tables come from the auxiliary standings; a
  // league that fails to load simply renormalizes, so this never blocks the page.
  const context = definition.hotnessProfile.distinctDomesticTable
    ? await getDomesticStandingIndex(matches)
    : new Map();
  const fetched = [season.fetchedAt, listing.ok ? listing.fetchedAt : null, table.fetchedAt]
    .filter((time): time is string => time !== null)
    .sort();
  const stale = !listing.ok || listing.stale || table.stale;
  const data: HotnessData = {
    standings: table.data.standings,
    tableNote:
      table.data.basis === "official"
        ? "Theo bảng xếp hạng hiện tại của nhà cung cấp."
        : table.data.beforeMatchday !== null
          ? `Theo bảng xếp hạng tính từ kết quả các trận trước vòng ${table.data.beforeMatchday}.`
          : "Theo bảng xếp hạng tính từ kết quả các trận đã đá.",
    // When something is stale, the oldest source says how old the page really is.
    fetchedAt: (stale ? fetched[0] : fetched.at(-1)) ?? season.fetchedAt,
    stale,
  };

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-3">
        <h1 className="text-xl font-bold sm:text-2xl">Độ nóng {definition.nameVi}</h1>
        <MatchweekNav
          league={league}
          section="hotness"
          round={selected}
          rounds={roundOptions(season.data.matches, definition)}
          current={current}
        />
      </header>
      {stale && <StaleNotice fetchedAt={data.fetchedAt} />}
      <HotnessRanking league={league} ranked={rankMatches(matches, data.standings, definition.hotnessProfile, context)} now={now} />
      <p className="text-xs text-muted">
        Điểm độ nóng (0–100) tính từ vị trí trên bảng xếp hạng, phong độ 5 trận gần nhất (T: thắng, H: hòa, B: thua),
        số bàn thắng, thù hận lịch sử, bề dày danh hiệu và vị thế giải đấu của hai đội. {data.tableNote}
        {definition.hotnessProfile.distinctDomesticTable &&
          " Với trận cúp, vị trí nội địa của mỗi CLB lấy từ bảng giải VĐQG của họ; giải nào chưa có bảng thì điểm tự cân bằng lại, không phạt đội nào."}
        {table.data.basis === "computed" && " Thứ tự có thể khác bảng chính thức khi các đội bằng điểm."}{" "}
        Trận đã hoãn hoặc đã hủy không được xếp hạng.{" "}
        <Link href={paths.standings(league)} className="text-accent hover:underline">
          Xem bảng xếp hạng
        </Link>
      </p>
    </div>
  );
}
