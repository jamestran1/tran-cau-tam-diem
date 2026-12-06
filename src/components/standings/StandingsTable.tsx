import Link from "next/link";
import { Crest } from "@/components/brand/Crest";
import { compactClubName } from "@/lib/clubs/names";
import { paths } from "@/lib/domain/routes";
import type { LeagueCode, Standing } from "@/lib/domain/types";
import { FormBadges } from "./FormBadges";

/** Numeric columns: the standing's field, the short Vietnamese header and the full name of the column. */
const COLUMNS = [
  ["played", "Trận", "Số trận đã đá"],
  ["won", "T", "Thắng"],
  ["drawn", "H", "Hòa"],
  ["lost", "B", "Thua"],
  ["goalsFor", "BT", "Bàn thắng"],
  ["goalsAgainst", "BB", "Bàn bại"],
  ["goalDifference", "HS", "Hiệu số"],
  ["points", "Đ", "Điểm"],
] as const;

function cellText(field: (typeof COLUMNS)[number][0], row: Standing): string {
  if (field === "goalDifference") {
    const value = row.goalDifference;
    return value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : "0";
  }
  return String(row[field]);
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

/**
 * The whole table. The club column stays put while the rest scrolls sideways
 * on a phone, and every club links to its season summary.
 */
export function StandingsTable({ league, standings }: { league: LeagueCode; standings: readonly Standing[] }) {
  const head = "px-2 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wide text-muted";

  return (
    // `relative` so the screen-reader labels inside are positioned, and clipped, by this scroller and not the page.
    <div className="relative overflow-x-auto rounded-xl border border-border bg-surface shadow-card">
      <table className="w-full min-w-[38rem] border-separate border-spacing-0 text-sm">
        <caption className="sr-only">Bảng xếp hạng</caption>
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 z-10 bg-surface px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
              <span className="flex items-center justify-between gap-3">
                <span>Câu lạc bộ</span>
                {/* On a phone the points sit here: the far column would be out of sight. It is the same column, so it is not announced twice. */}
                <span className="sm:hidden" aria-hidden="true">
                  Đ
                </span>
              </span>
            </th>
            {COLUMNS.map(([field, label, full]) => (
              <th key={field} scope="col" className={field === "points" ? `${head} hidden sm:table-cell` : head}>
                <HeaderCell label={label} full={full} />
              </th>
            ))}
            <th scope="col" className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">
              Phong độ
            </th>
          </tr>
        </thead>
        <tbody>
          {standings.map((row) => (
            <tr key={row.club.id} className="group">
              <th
                scope="row"
                className="sticky left-0 z-10 whitespace-nowrap border-b border-border bg-surface px-3 py-2 text-left font-normal group-hover:bg-surface-muted"
              >
                <Link href={paths.club(league, row.club.id)} className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="tnum w-5 shrink-0 text-center text-xs font-semibold text-muted">{row.position}</span>
                    <Crest club={row.club} alt="" size={24} />
                    <span className="text-[13px] font-medium sm:text-sm">{compactClubName(row.club)}</span>
                  </span>
                  <span className="tnum pr-1 text-sm font-bold sm:hidden">{row.points}</span>
                </Link>
              </th>
              {COLUMNS.map(([field]) => (
                <td
                  key={field}
                  className={`tnum border-b border-border px-2 py-2 text-center ${field === "points" ? "hidden sm:table-cell" : ""}`}
                >
                  {cellText(field, row)}
                </td>
              ))}
              <td className="border-b border-border px-3 py-2">
                <FormBadges form={row.form} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
