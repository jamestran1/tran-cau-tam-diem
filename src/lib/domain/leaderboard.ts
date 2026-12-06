/**
 * Player leaderboards: who leads the league in goals and in assists.
 * Pure functions over the provider's season records, so a board is always
 * the same for the same records.
 */
import type { LeaderboardBoard, PlayerRecord, PlayerSection } from "./types";

/** Players listed on each board. */
export const LEADERBOARD_SIZE = 25;

export const BOARD_LABELS_VI: Readonly<Record<LeaderboardBoard, string>> = {
  goals: "Vua phá lưới",
  assists: "Vua kiến tạo",
};

/** The only playing positions the provider names, in Vietnamese. */
export const PLAYER_SECTION_LABELS_VI: Readonly<Record<PlayerSection, string>> = {
  Goalkeeper: "Thủ môn",
  Defence: "Hậu vệ",
  Midfield: "Tiền vệ",
  Offence: "Tiền đạo",
};

export function playerSectionLabelVi(section: PlayerSection | null): string {
  return section === null ? "Chưa rõ vị trí" : PLAYER_SECTION_LABELS_VI[section];
}

export interface LeaderboardEntry {
  /** 1 is the leader. Players level on the board's own number share a rank. */
  rank: number;
  player: PlayerRecord;
}

/**
 * One board, best first. Players without a single goal or assist, as the
 * board counts it, are left out: the provider lists every scorer, and a
 * board of zeros tells nobody anything. Inside a tie the other number, then
 * the name, settle the order.
 */
export function leaderboard(
  records: readonly PlayerRecord[],
  board: LeaderboardBoard,
  limit = LEADERBOARD_SIZE,
): LeaderboardEntry[] {
  const metric = board;
  const other = board === "goals" ? "assists" : "goals";
  const sorted = records
    .filter((player) => player[metric] > 0)
    .sort((a, b) => b[metric] - a[metric] || b[other] - a[other] || a.name.localeCompare(b.name, "en"));

  const entries: LeaderboardEntry[] = [];
  sorted.slice(0, limit).forEach((player, index) => {
    const tiedWithPrevious = index > 0 && sorted[index - 1][metric] === player[metric];
    entries.push({ rank: tiedWithPrevious ? entries[index - 1].rank : index + 1, player });
  });
  return entries;
}
