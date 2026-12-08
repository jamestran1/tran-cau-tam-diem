import { connection } from "next/server";
import { LeagueLogo } from "@/components/brand/LeagueLogo";
import { EmptyState, LoadError, StaleNotice } from "@/components/feedback/DataNotice";
import { CompetitionNotAvailable } from "@/components/feedback/CompetitionNotAvailable";
import { SectionHeader } from "@/components/feedback/LastRefreshed";
import { BOARD_LABELS_VI, leaderboard } from "@/lib/domain/leaderboard";
import { LEAGUES } from "@/lib/domain/leagues";
import type { LeaderboardBoard, LeagueCode } from "@/lib/domain/types";
import { getScorers, isCompetitionAvailable } from "@/lib/server/football-data";
import { load } from "@/lib/server/load";
import { BoardSwitch, LeaderboardTable } from "./LeaderboardTable";

/** What the free tier cannot tell about each board, said plainly under the numbers. */
const BOARD_NOTES: Readonly<Record<LeaderboardBoard, string>> = {
  goals: "Số liệu tính tới thời điểm cập nhật ở trên. Gói dữ liệu miễn phí không có số thẻ phạt theo cầu thủ, nên bảng này không hiển thị thẻ.",
  assists:
    "Nhà cung cấp chỉ liệt kê các cầu thủ đã ghi bàn trong mùa, nên bảng kiến tạo có thể thiếu cầu thủ kiến tạo nhiều nhưng chưa có bàn thắng. Số kiến tạo chưa được ghi nhận được tính là 0. Gói miễn phí không có số thẻ phạt theo cầu thủ.",
};

/** One of the league's player leaderboards. */
export async function ScorersView({ league, board }: { league: LeagueCode; board: LeaderboardBoard }) {
  // Nothing below may run at build time: the provider must only be asked once a visitor is waiting.
  await connection();
  if (!(await isCompetitionAvailable(league)).data) {
    return <CompetitionNotAvailable league={league} />;
  }
  const scorers = await load(getScorers(league));
  if (!scorers.ok) {
    return <LoadError reason={scorers.reason} />;
  }

  const entries = leaderboard(scorers.data, board);

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader
        title={`${BOARD_LABELS_VI[board]} ${LEAGUES[league].nameVi}`}
        emblem={<LeagueLogo league={league} alt="" size={40} />}
        fetchedAt={scorers.fetchedAt}
      />
      <BoardSwitch league={league} board={board} />
      {scorers.stale && <StaleNotice fetchedAt={scorers.fetchedAt} />}
      {entries.length === 0 ? (
        <EmptyState title={`Chưa có dữ liệu cho bảng ${BOARD_LABELS_VI[board].toLowerCase()}`}>
          Nhà cung cấp chưa ghi nhận thành tích nào của loại này trong mùa giải.
        </EmptyState>
      ) : (
        <LeaderboardTable league={league} entries={entries} />
      )}
      <p className="text-xs text-muted">{BOARD_NOTES[board]}</p>
    </div>
  );
}
