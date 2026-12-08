import Link from "next/link";
import { Crest } from "@/components/brand/Crest";
import { LeagueLogo } from "@/components/brand/LeagueLogo";
import { compactClubName } from "@/lib/clubs/names";
import { estimateMinute } from "@/lib/domain/live";
import { isFinished, isLive, statusLabelVi } from "@/lib/domain/match-status";
import { groupByVietnamDay, legLabels, roundKeyOf, roundLabel } from "@/lib/domain/matchweek";
import { LEAGUES } from "@/lib/domain/leagues";
import { paths } from "@/lib/domain/routes";
import { formatKickoff } from "@/lib/domain/time";
import type { LeagueCode, Match } from "@/lib/domain/types";

export function scoreText(score: Match["score"]): string {
  const { home, away } = score;
  if (home === null || away === null) {
    return "–";
  }
  return `${home}–${away}`;
}

function LiveDot({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`relative flex h-1.5 w-1.5 ${className}`}>
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-live opacity-75" />
      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-live" />
    </span>
  );
}

function MatchScore({ match, now }: { match: Match; now: number }) {
  if (isLive(match)) {
    // The provider sends no minute on this tier, so the estimate is marked as one.
    const minute = estimateMinute(match.utcDate, match.status, now);
    const note = match.status === "PAUSED" ? "Nghỉ giải lao" : minute !== null ? `khoảng ${minute}′` : null;
    return (
      <span className="flex flex-col items-center leading-tight">
        <span className="tnum text-base font-bold text-live">{scoreText(match.score)}</span>
        {/* On phones the note sits in the row footer instead, so club names keep the room they have in other rows. */}
        {note && (
          <span className="hidden items-center gap-1 text-[11px] font-medium text-live sm:inline-flex">
            <LiveDot />
            {note}
          </span>
        )}
      </span>
    );
  }
  if (isFinished(match)) {
    return <span className="tnum text-base font-bold">{scoreText(match.score)}</span>;
  }
  return <span className="text-xs text-muted sm:text-sm">{statusLabelVi(match, now)}</span>;
}

export interface MatchListProps {
  matches: Match[];
  league: LeagueCode;
  /** Emblem URL the provider reports for the league; the bundled one is used otherwise. */
  emblemUrl?: string | null;
  /** Clock used to estimate minutes of play and to tell "kicked off, awaiting update" from "not started". */
  now?: number;
}

/** Every fixture of a round, grouped by Vietnam date; the legs of a tie are labelled. */
export function MatchList({ matches, league, emblemUrl, now = 0 }: MatchListProps) {
  if (matches.length === 0) {
    return <MatchweekEmpty />;
  }

  const days = groupByVietnamDay(matches, league);
  const legs = legLabels(matches);
  return (
    <div className="flex flex-col gap-6">
      {days.map((day) => (
        <section key={day.dateKey} aria-label={day.label}>
          <h2 className="mb-2 px-1 text-sm font-semibold text-muted">{day.label}</h2>
          <ul className="flex flex-col gap-2">
            {day.matches.map((match) => (
              <MatchRow key={match.id} match={match} league={league} emblemUrl={emblemUrl} now={now} leg={legs.get(match.id) ?? null} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function MatchRow({
  match,
  league,
  emblemUrl,
  now = 0,
  leg = null,
}: {
  match: Match;
  league: LeagueCode;
  leg?: string | null;
} & Pick<MatchListProps, "emblemUrl" | "now">) {
  const kickoff = formatKickoff(match.utcDate, league);
  const live = isLive(match);
  const minute = live ? estimateMinute(match.utcDate, match.status, now) : null;
  const homeWon = match.winner === "HOME";
  const awayWon = match.winner === "AWAY";
  const kickoffTime = kickoff?.time ?? "--:--";

  return (
    <li>
      <Link
        href={paths.match(league, match.id)}
        className="block rounded-xl border border-border bg-surface p-3 shadow-card transition-colors hover:border-accent"
      >
        {/* Kickoff has its own column from `sm` up; on phones it moves to the footer so club names get the room. */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:grid-cols-[2.75rem_minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-4">
          <div className="tnum hidden text-center leading-tight sm:block">
            <span className="block text-sm font-semibold">{kickoffTime}</span>
            {kickoff?.nextDay && (
              <span className="block text-[11px] font-medium text-accent-strong" title={kickoff.local ?? undefined}>
                +1 ngày
              </span>
            )}
          </div>
          <div className="flex min-w-0 items-center justify-end gap-2">
            <span className={`truncate text-right text-[13px] sm:text-base ${homeWon ? "font-bold" : "font-medium"}`}>
              {compactClubName(match.home)}
            </span>
            <Crest club={match.home} alt="" size={28} />
          </div>
          <MatchScore match={match} now={now} />
          <div className="flex min-w-0 items-center gap-2">
            <Crest club={match.away} alt="" size={28} />
            <span className={`truncate text-[13px] sm:text-base ${awayWon ? "font-bold" : "font-medium"}`}>
              {compactClubName(match.away)}
            </span>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border pt-2 text-[11px] text-muted">
          <span className="tnum text-xs font-semibold text-foreground sm:hidden">
            {kickoffTime}
            {kickoff?.nextDay && (
              <span className="ml-1 font-medium text-accent-strong" title={kickoff.local ?? undefined}>
                +1 ngày
              </span>
            )}
          </span>
          <LeagueLogo league={league} emblemUrl={emblemUrl} alt="" size={18} />
          <span>{roundTextOf(match, league)}</span>
          {leg && (
            <>
              <span aria-hidden="true">·</span>
              <span>{leg}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className={`inline-flex items-center gap-1.5 ${live ? "font-semibold text-live" : undefined}`}>
            {live && <LiveDot className="sm:hidden" />}
            {statusLabelVi(match, now)}
            {live && minute !== null && <span className="sm:hidden">{` khoảng ${minute}′`}</span>}
          </span>
          {kickoff?.nextDay && kickoff.local && <span>({kickoff.local})</span>}
        </div>
      </Link>
    </li>
  );
}

function MatchweekEmpty() {
  return (
    <div className="rounded-xl border border-dashed border-border bg-surface-muted p-6 text-center">
      <p className="font-semibold">Chưa có lịch thi đấu cho vòng này</p>
      <p className="mt-1 text-sm text-muted">
        Nhà cung cấp chưa công bố trận đấu của vòng đấu này. Hãy chọn vòng khác hoặc quay lại sau.
      </p>
    </div>
  );
}

/** The round a match belongs to, in Vietnamese: `Vòng 6` in the league phase, the knockout round's name later. */
function roundTextOf(match: Match, league: LeagueCode): string {
  const key = roundKeyOf(match);
  return key === null ? LEAGUES[league].nameVi : roundLabel(key, LEAGUES[league]);
}
