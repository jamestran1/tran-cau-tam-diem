import Link from "next/link";
import { Crest } from "@/components/brand/Crest";
import { compactClubName } from "@/lib/clubs/names";
import { BOARD_LABELS_VI, PLAYER_SECTION_LABELS_VI, playerSectionLabelVi, type LeaderboardEntry } from "@/lib/domain/leaderboard";
import { paths } from "@/lib/domain/routes";
import type { LeaderboardBoard, LeagueCode } from "@/lib/domain/types";

/** Links to both boards, the open one marked as current. */
export function BoardSwitch({ league, board }: { league: LeagueCode; board: LeaderboardBoard }) {
  return (
    <nav aria-label="Bảng xếp hạng cầu thủ">
      <ul className="flex gap-2">
        {(Object.keys(BOARD_LABELS_VI) as LeaderboardBoard[]).map((candidate) => {
          const active = candidate === board;
          return (
            <li key={candidate}>
              <Link
                href={paths.scorers(league, candidate)}
                aria-current={active ? "page" : undefined}
                className={`inline-flex items-center rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border bg-surface text-foreground hover:border-accent"
                }`}
              >
                {BOARD_LABELS_VI[candidate]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function HeaderCell({ label, full }: { label: string; full: string }) {
  return (
    <>
      <span className="sr-only">{full}</span>
      <span aria-hidden="true" title={full}>
        {label}
      </span>
    </>
  );
}

/** One leaderboard: the players in order, each with the club, the position and the numbers the provider keeps. */
export function LeaderboardTable({ league, entries }: { league: LeagueCode; entries: readonly LeaderboardEntry[] }) {
  const head = "px-1.5 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wide text-muted sm:px-2";

  return (
    // `relative` so the screen-reader labels inside are positioned, and clipped, by this scroller and not the page.
    <div className="relative overflow-x-auto rounded-xl border border-border bg-surface shadow-card">
      <table className="w-full min-w-[19rem] border-separate border-spacing-0 text-sm sm:min-w-[27rem]">
        <thead>
          <tr>
            <th scope="col" className={`w-8 ${head} sm:w-10`}>
              <HeaderCell label="#" full="Hạng" />
            </th>
            <th scope="col" className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
              Cầu thủ
            </th>
            <th scope="col" className={head}>
              <HeaderCell label="Bàn" full="Bàn thắng" />
            </th>
            <th scope="col" className={head}>
              <HeaderCell label="KT" full="Kiến tạo" />
            </th>
            <th scope="col" className={`${head} hidden sm:table-cell`}>
              <HeaderCell label="11m" full="Bàn phạt đền" />
            </th>
            <th scope="col" className={head}>
              <HeaderCell label="Trận" full="Số trận đã đá" />
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map(({ rank, player }) => (
            <tr key={player.id}>
              <td className="tnum border-b border-border px-1.5 py-2 text-center text-xs font-semibold text-muted sm:px-2">{rank}</td>
              {/* On a phone the player column is capped, so the numbers fit beside it and a long name wraps. */}
              <th scope="row" className="max-w-[11rem] border-b border-border px-2 py-2 text-left font-normal sm:max-w-none sm:px-3">
                <Link
                  href={paths.club(league, player.club.id)}
                  aria-label={`${player.name}, ${player.club.name}, ${playerSectionLabelVi(player.section)}`}
                  className="flex items-center gap-2 hover:text-accent"
                >
                  <Crest club={player.club} alt="" size={24} />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium leading-tight sm:truncate sm:text-sm">{player.name}</span>
                    <span className="block text-[11px] leading-tight text-muted sm:truncate">
                      {compactClubName(player.club)} ·{" "}
                      {player.section ? PLAYER_SECTION_LABELS_VI[player.section] : "Chưa rõ vị trí"}
                    </span>
                  </span>
                </Link>
              </th>
              <td className="tnum border-b border-border px-1.5 py-2 text-center text-base font-bold sm:px-2">{player.goals}</td>
              <td className="tnum border-b border-border px-1.5 py-2 text-center sm:px-2">{player.assists}</td>
              <td className="tnum border-b border-border px-2 py-2 text-center hidden sm:table-cell">
                {player.penalties}
              </td>
              <td className="tnum border-b border-border px-1.5 py-2 text-center sm:px-2">{player.appearances}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
