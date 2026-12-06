import Link from "next/link";
import { Crest } from "@/components/brand/Crest";
import { LeagueLogo } from "@/components/brand/LeagueLogo";
import { StaleNotice } from "@/components/feedback/DataNotice";
import { compactClubName } from "@/lib/clubs/names";
import { LEAGUES } from "@/lib/domain/leagues";
import { isFinished, isLive, statusLabelVi } from "@/lib/domain/match-status";
import { paths } from "@/lib/domain/routes";
import { formatKickoff } from "@/lib/domain/time";
import type { ClubProfile, LeagueCode, Match, Standing } from "@/lib/domain/types";
import { FormBadges, ResultBadge, outcomeOf } from "@/components/standings/FormBadges";

export interface ClubSummaryProps {
  league: LeagueCode;
  /** The club's row in the current table. */
  row: Standing;
  /** Club details from the provider, when they could be had. */
  profile: ClubProfile | null;
  /** Settled matches, oldest first. */
  results: readonly Match[];
  /** Matches still to come, soonest first. */
  fixtures: readonly Match[];
  fetchedAt: string;
  stale: boolean;
  /** Clock used to tell a match awaiting the provider's update from one that has not started. */
  now?: number;
}

const STATS = [
  ["played", "Trận", "Số trận đã đá"],
  ["won", "Thắng", null],
  ["drawn", "Hòa", null],
  ["lost", "Thua", null],
  ["goalsFor", "Bàn thắng", null],
  ["goalsAgainst", "Bàn bại", null],
  ["goalDifference", "Hiệu số", null],
  ["cleanSheets", "Sạch lưới", "Trận không thủng lưới"],
] as const;

/** A figure as a card. A goal difference carries its sign; everything else is a plain count. */
function statText(field: (typeof STATS)[number][0], row: Standing): string {
  if (field === "goalDifference") {
    const value = row.goalDifference;
    return value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : "0";
  }
  return String(row[field]);
}

function Stat({ label, full, value }: { label: string; full: string | null; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-3">
      <dt className="text-[11px] uppercase tracking-wide text-muted">
        {full ? <abbr title={full}>{label}</abbr> : label}
      </dt>
      <dd className="tnum mt-1 text-lg font-bold">{value}</dd>
    </div>
  );
}

/** One of the club's matches, seen from the club's side. */
function ClubMatch({ match, league, clubId, now }: { match: Match; league: LeagueCode; clubId: number; now: number }) {
  const atHome = match.home.id === clubId;
  const opponent = atHome ? match.away : match.home;
  const scored = atHome ? match.score.home : match.score.away;
  const conceded = atHome ? match.score.away : match.score.home;
  const settled = isFinished(match) && scored !== null && conceded !== null;
  const result = settled ? outcomeOf(scored, conceded) : null;
  const kickoff = formatKickoff(match.utcDate, league);

  return (
    <li>
      <Link
        href={paths.match(league, match.id)}
        aria-label={`${match.home.name} ${match.score.home ?? ""}–${match.score.away ?? ""} ${match.away.name}, vòng ${match.matchday ?? "?"}`}
        className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3 transition-colors hover:border-accent"
      >
        <span className="flex min-w-0 items-center gap-2">
          {result === null ? <span className="w-5 shrink-0" /> : <ResultBadge result={result} />}
          <Crest club={opponent} alt="" size={24} />
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-medium sm:text-sm">{compactClubName(opponent)}</span>
            <span className="block text-[11px] text-muted">
              {atHome ? "Sân nhà" : "Sân khách"} · Vòng {match.matchday ?? "?"}
            </span>
          </span>
        </span>
        <span className="shrink-0 text-right">
          {settled ? (
            <span className="tnum text-base font-bold">{scored}–{conceded}</span>
          ) : isLive(match) ? (
            <>
              <span className="tnum text-base font-bold text-live">{scored}–{conceded}</span>
              <span className="block text-[11px] font-semibold text-live">{statusLabelVi(match, now)}</span>
            </>
          ) : kickoff ? (
            <>
              <span className="tnum text-sm font-semibold">{kickoff.time}</span>
              <span className="block text-[11px] text-muted">
                {kickoff.date}
                {kickoff.nextDay ? " (+1 ngày)" : ""}
              </span>
            </>
          ) : (
            <span className="text-xs text-muted">{statusLabelVi(match, now)}</span>
          )}
        </span>
      </Link>
    </li>
  );
}

function MatchList({ title, matches, league, clubId, now }: { title: string; matches: readonly Match[]; league: LeagueCode; clubId: number; now: number }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-sm font-semibold text-muted">{title}</h2>
      {matches.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-surface-muted p-4 text-sm text-muted">Chưa có trận nào.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {matches.map((match) => (
            <ClubMatch key={match.id} match={match} league={league} clubId={clubId} now={now} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** A club's season: its place and totals, its recent results and what comes next. */
export function ClubSummary({ league, row, profile, results, fixtures, fetchedAt, stale, now = 0 }: ClubSummaryProps) {
  const club = row.club;
  const facts: Array<{ label: string; value: string }> = [
    ...(profile?.venue ? [{ label: "Sân vận động", value: profile.venue }] : []),
    ...(profile?.coach ? [{ label: "Huấn luyện viên", value: profile.coach.name }] : []),
    ...(profile?.founded ? [{ label: "Thành lập", value: `Năm ${profile.founded}` }] : []),
  ];

  return (
    <article className="flex flex-col gap-4">
      <Link href={paths.standings(league)} className="text-sm font-medium text-accent hover:underline">
        ‹ Bảng xếp hạng {LEAGUES[league].nameVi}
      </Link>
      {stale && <StaleNotice fetchedAt={fetchedAt} />}

      <header className="flex items-center gap-4 rounded-2xl border border-border bg-surface p-4 shadow-card">
        <Crest club={club} size={72} priority />
        <div className="min-w-0">
          <h1 className="text-xl font-bold sm:text-2xl">{club.name}</h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted">
            <LeagueLogo league={league} alt="" size={18} />
            <span>{LEAGUES[league].nameVi}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-foreground">Hạng {row.position}</span>
            <span aria-hidden="true">·</span>
            <span className="tnum font-semibold text-foreground">{row.points} điểm</span>
          </p>
          <FormBadges form={row.form} className="mt-2" />
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {STATS.map(([field, label, full]) => (
          <Stat key={field} label={label} full={full} value={statText(field, row)} />
        ))}
      </dl>

      {facts.length > 0 && (
        <dl className="grid gap-2 sm:grid-cols-3">
          {facts.map((fact) => (
            <div key={fact.label} className="rounded-xl border border-border bg-surface p-3">
              <dt className="text-[11px] uppercase tracking-wide text-muted">{fact.label}</dt>
              <dd className="mt-1 text-sm font-semibold">{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <MatchList title="Kết quả gần đây" matches={results} league={league} clubId={club.id} now={now} />
      <MatchList title="Lịch sắp tới" matches={fixtures} league={league} clubId={club.id} now={now} />
      <p className="text-xs text-muted">
        T: thắng, H: hòa, B: thua. Số liệu tính tới thời điểm cập nhật ở trên; điểm số hiển thị theo hướng CLB này (bàn
        thắng của CLB đứng trước).
      </p>
    </article>
  );
}
