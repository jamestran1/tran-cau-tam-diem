import Link from "next/link";
import { Crest } from "@/components/brand/Crest";
import { compactClubName } from "@/lib/clubs/names";
import { LEAGUES, type StandingZones } from "@/lib/domain/leagues";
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

/** Which qualification zone a league-phase row sits in, for cups that have them. */
function zoneOf(position: number, zones: StandingZones | null): "direct" | "playoff" | null {
  if (zones === null) {
    return null;
  }
  if (position <= zones.direct) {
    return "direct";
  }
  return position <= zones.playoff ? "playoff" : null;
}

const ZONE_EDGE: Record<"direct" | "playoff", string> = {
  direct: "border-l-[3px] border-l-accent",
  playoff: "border-l-[3px] border-l-warm",
};

/** What the zone's colour means, also used as the mark's accessible label. */
const ZONE_LABELS_VI: Record<"direct" | "playoff", string> = {
  direct: "Đi thẳng vòng 1/8",
  playoff: "Vào vòng play-off",
};

/**
 * The whole table. The club column stays put while the rest scrolls sideways
 * on a phone, and every club links to its season summary. A cup's league-phase
 * table marks the qualification zones with a coloured edge and a legend.
 */
export function StandingsTable({ league, standings }: { league: LeagueCode; standings: readonly Standing[] }) {
  const head = "px-2 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wide text-muted";
  const zones = LEAGUES[league].standingsZones;

  return (
    <>
      {/* `relative` so the screen-reader labels inside are positioned, and clipped, by this scroller and not the page. */}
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
            {standings.map((row) => {
              const zone = zoneOf(row.position, zones);
              return (
                <tr key={row.club.id} className="group">
                  <th
                    scope="row"
                    className={`sticky left-0 z-10 whitespace-nowrap border-b bg-surface px-3 py-2 text-left font-normal group-hover:bg-surface-muted ${
                      zone === null ? "border-border" : ZONE_EDGE[zone]
                    }`}
                  >
                    <Link href={paths.club(league, row.club.id)} className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="tnum w-5 shrink-0 text-center text-xs font-semibold text-muted"
                          title={zone === null ? undefined : ZONE_LABELS_VI[zone]}
                        >
                          {row.position}
                        </span>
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
              );
            })}
          </tbody>
        </table>
      </div>
      {zones !== null && (
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-3 w-1 rounded-sm bg-accent" />
            1–{zones.direct}: đi thẳng vòng 1/8
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-3 w-1 rounded-sm bg-warm" />
            {zones.direct + 1}–{zones.playoff}: vào vòng play-off
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-3 w-1 rounded-sm border border-border" />
            {zones.playoff + 1} trở đi: bị loại
          </span>
        </p>
      )}
    </>
  );
}
