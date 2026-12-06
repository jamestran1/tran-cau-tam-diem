import type { ReactNode } from "react";
import Link from "next/link";
import { Crest } from "@/components/brand/Crest";
import { LeagueLogo } from "@/components/brand/LeagueLogo";
import { StaleNotice } from "@/components/feedback/DataNotice";
import { scoreText } from "@/components/schedule/MatchList";
import { LEAGUES } from "@/lib/domain/leagues";
import { isFinished, isLive, statusLabelVi } from "@/lib/domain/match-status";
import { paths } from "@/lib/domain/routes";
import { formatKickoff, formatLocalDateTime } from "@/lib/domain/time";
import type { Club, LeagueCode, Match } from "@/lib/domain/types";

export interface MatchDetailViewProps {
  match: Match;
  league: LeagueCode;
  emblemUrl: string | null;
  /** Home ground of the home club, or null when it is unknown. */
  venue: string | null;
  fetchedAt: string;
  stale: boolean;
  /** Request-time clock, which tells a match awaiting the provider's update from one that has not started. */
  now: number;
  /** Shown between the header and the score card, e.g. the live-update note. */
  notice?: ReactNode;
  /** The news block, streamed in on its own so that a slow feed never holds back the score. */
  news?: ReactNode;
}

function ClubSide({ club, league, align }: { club: Club; league: LeagueCode; align: "left" | "right" }) {
  return (
    <Link
      href={paths.club(league, club.id)}
      className={`flex min-w-0 flex-col items-center gap-2 rounded-xl p-1 text-center transition-colors hover:bg-surface-muted sm:flex-1 sm:p-2 ${
        align === "right" ? "sm:items-end sm:text-right" : "sm:items-start sm:text-left"
      }`}
    >
      <Crest club={club} size={64} priority />
      {/* On a phone the column is about 100 px wide: thin padding lets the longest name fit on one line, and anything longer wraps. */}
      <span className="w-full break-words text-sm font-semibold leading-tight sm:truncate sm:text-lg" title={club.name}>
        {club.shortName}
      </span>
      <span className="text-[11px] font-medium uppercase text-muted">Xem mùa giải</span>
    </Link>
  );
}

function Result({ match, kickoffTime }: { match: Match; kickoffTime: string }) {
  if (isFinished(match)) {
    return (
      <p className="tnum text-3xl font-bold sm:text-5xl" aria-label={`Tỷ số ${scoreText(match.score)}`}>
        {scoreText(match.score)}
      </p>
    );
  }
  if (isLive(match)) {
    return (
      <p className="tnum text-3xl font-bold text-live sm:text-5xl" aria-label={`Tỷ số tạm thời ${scoreText(match.score)}`}>
        {scoreText(match.score)}
      </p>
    );
  }
  return (
    <p className="tnum text-2xl font-bold sm:text-4xl" aria-label={`Kickoff lúc ${kickoffTime}`}>
      {kickoffTime}
    </p>
  );
}

/** Full view of one match: result, kickoff in both time zones, venue, links to both clubs and news about them. */
export function MatchDetailView({ match, league, emblemUrl, venue, fetchedAt, stale, now, notice, news }: MatchDetailViewProps) {
  const definition = LEAGUES[league];
  const kickoff = formatKickoff(match.utcDate, league);
  const local = formatLocalDateTime(match.utcDate, league);
  const finishedOrLive = isFinished(match) || isLive(match);
  const hasHalfTimeScore = match.halfTimeScore.home !== null && match.halfTimeScore.away !== null;
  const status = statusLabelVi(match, now);

  const facts: Array<{ label: string; value: string }> = [
    { label: "Giờ đá (giờ VN)", value: kickoff ? `${kickoff.time} · ${kickoff.date}` : "Chưa xác định" },
    ...(kickoff?.nextDay && local ? [{ label: `Giờ tại ${definition.nameVi === "Serie A" ? "Ý" : "Anh"}`, value: local }] : []),
    { label: "Tình trạng", value: status },
    { label: "Sân vận động", value: venue ?? "Chưa có thông tin" },
    ...(finishedOrLive && hasHalfTimeScore
      ? [{ label: "Kết quả hiệp 1", value: `${match.halfTimeScore.home}–${match.halfTimeScore.away}` }]
      : []),
  ];

  return (
    <article className="flex flex-col gap-4">
      {/* The score card is the visible title. This heading says the same for screen readers and search engines. */}
      <h1 className="sr-only">{`${match.home.name} – ${match.away.name}, vòng ${match.matchday ?? "?"} ${definition.nameVi}`}</h1>
      <Link href={paths.schedule(league, match.matchday)} className="text-sm font-medium text-accent hover:underline">
        ‹ Lịch trận vòng {match.matchday ?? ""}
      </Link>

      {stale && <StaleNotice fetchedAt={fetchedAt} />}

      <header className="flex items-center gap-2 text-sm text-muted">
        <LeagueLogo league={league} emblemUrl={emblemUrl} alt="" size={20} />
        <span>{definition.name}</span>
        <span aria-hidden="true">·</span>
        <span>Vòng {match.matchday ?? "?"}</span>
      </header>

      {notice}

      <section className="rounded-2xl border border-border bg-surface p-4 shadow-card sm:p-6">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-6">
          <ClubSide club={match.home} league={league} align="right" />
          <div className="flex flex-col items-center gap-1">
            <Result match={match} kickoffTime={kickoff?.time ?? "--:--"} />
            <p className={`text-xs font-medium ${isLive(match) ? "text-live" : "text-muted"}`}>{status}</p>
          </div>
          <ClubSide club={match.away} league={league} align="left" />
        </div>
      </section>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {facts.map((fact) => (
          <div key={fact.label} className="rounded-xl border border-border bg-surface p-3">
            <dt className="text-[11px] uppercase tracking-wide text-muted">{fact.label}</dt>
            <dd className="tnum mt-1 text-sm font-semibold">{fact.value}</dd>
          </div>
        ))}
      </dl>

      {news}
    </article>
  );
}
