"use client";

import Link from "next/link";
import { Crest } from "@/components/brand/Crest";
import { LeagueLogo } from "@/components/brand/LeagueLogo";
import { RetryButton } from "@/components/feedback/RetryButton";
import { LiveUpdateNote } from "@/components/schedule/LiveUpdateNote";
import { scoreText } from "@/components/schedule/MatchList";
import { useFeaturedLive } from "@/lib/client/use-featured-live";
import { useTickingClock } from "@/lib/client/use-live-matches";
import { compactClubName } from "@/lib/clubs/names";
import type { FeaturedMatch } from "@/lib/domain/featured";
import { LEAGUES } from "@/lib/domain/leagues";
import { TIER_LABELS_VI, type HotTier } from "@/lib/domain/hotness";
import { isFinished, isLive, statusLabelVi } from "@/lib/domain/match-status";
import { paths } from "@/lib/domain/routes";
import { formatKickoff } from "@/lib/domain/time";
import type { Club, LeagueCode, Match } from "@/lib/domain/types";

/** Text colour of a tier's verdict, on the card surface. */
const TIER_TEXT: Record<HotTier, string> = {
  "must-watch": "text-hot",
  "worth-watching": "text-warm",
  casual: "text-mild",
};

/** Background and text colour of a tier's score badge. */
const TIER_BADGE: Record<HotTier, string> = {
  "must-watch": "bg-hot-soft text-hot",
  "worth-watching": "bg-warm-soft text-warm",
  casual: "bg-mild-soft text-mild",
};

export interface FeaturedStripProps {
  /** The strip's entries, scored and ordered on the server. */
  entries: FeaturedMatch[];
  /** Server clock when the strip was rendered; keeps the first paint identical on server and client. */
  renderedAt: number;
  /** Competitions whose data could not be loaded; named in a notice, never a blank strip. */
  failedLeagues: readonly LeagueCode[];
  /** True when no match is live or kicks off within the window, so the nearest fixtures stand in. */
  beyondWindow: boolean;
  /** Each competition's Vietnamese name, for the failure notice. */
  leagueNames: Readonly<Record<LeagueCode, string>>;
}

function Team({ club, side }: { club: Club; side: "home" | "away" }) {
  return (
    <p className="flex min-w-0 items-center gap-2">
      {side === "away" && <Crest club={club} alt="" size={24} />}
      <span
        className={`min-w-0 flex-1 truncate text-[13px] font-medium sm:text-base ${
          side === "home" ? "text-right" : "text-left"
        }`}
      >
        {compactClubName(club)}
      </span>
      {side === "home" && <Crest club={club} alt="" size={24} />}
    </p>
  );
}

/** What a reader needs beside the verdict: the score, or when the match kicks off. */
function contextLabel(match: Match, now: number): string {
  if (isLive(match)) {
    return `Đang diễn ra · ${scoreText(match.score)}`;
  }
  if (isFinished(match)) {
    return `Hết trận · ${scoreText(match.score)}`;
  }
  const kickoff = formatKickoff(match.utcDate, match.league);
  return kickoff ? `${kickoff.time}${kickoff.nextDay ? " +1 ngày" : ""} · ${kickoff.date}` : statusLabelVi(match, now);
}

/** One featured match: clubs, verdict, kickoff and reasons, linking to the match's own page. */
function FeaturedEntry({ entry, now }: { entry: FeaturedMatch; now: number }) {
  const { match, hotness, league } = entry;
  return (
    <li>
      <Link
        href={paths.match(league, match.id)}
        className="flex gap-3 rounded-xl border border-border bg-surface p-3 shadow-card transition-colors hover:border-accent"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            {/* Phones: one club per line, so both names get the room. Wider screens: both on one line. */}
            <div className="min-w-0 flex-1">
              <div className="sm:hidden">
                <Team club={match.home} side="home" />
                <Team club={match.away} side="away" />
              </div>
              <p className="hidden items-center gap-2 sm:flex">
                <span className="truncate text-base font-medium">{compactClubName(match.home)}</span>
                <Crest club={match.home} alt="" size={24} />
                <span aria-hidden="true" className="text-muted">
                  –
                </span>
                <Crest club={match.away} alt="" size={24} />
                <span className="truncate text-base font-medium">{compactClubName(match.away)}</span>
              </p>
            </div>
            <span
              className={`tnum inline-flex shrink-0 items-baseline rounded-full px-2.5 py-1 text-base font-bold leading-none ${TIER_BADGE[hotness.tier]}`}
              aria-label={`Độ nóng ${hotness.score} trên 100`}
            >
              {hotness.score}
              <span className="ml-0.5 text-[10px] font-medium" aria-hidden="true">
                /100
              </span>
            </span>
          </div>
          <p className="mt-2 flex items-start gap-1.5 text-xs">
            <LeagueLogo league={league} alt="" size={14} />
            {/* One run of text, so the line can break where it likes and not at the separator. */}
            <span>
              <span className="text-muted">{LEAGUES[league].nameVi} · </span>
              <span className={`font-semibold ${TIER_TEXT[hotness.tier]}`}>{TIER_LABELS_VI[hotness.tier]}</span>
              <span className="text-muted"> · {contextLabel(match, now)}</span>
            </span>
          </p>
          {hotness.reasons.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {hotness.reasons.map((reason) => (
                <li key={reason} className="rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[11px] text-muted">
                  {reason}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[11px] italic text-muted">Không có yếu tố nổi bật</p>
          )}
        </div>
      </Link>
    </li>
  );
}

/**
 * The homepage's featured strip: what is worth watching right now, live
 * scores included. One competition failing leaves the strip standing, with a
 * notice and a retry.
 */
export function FeaturedStrip({ entries, renderedAt, failedLeagues, beyondWindow, leagueNames }: FeaturedStripProps) {
  const { matches, lastUpdated, failed, stale, polling } = useFeaturedLive({ initialMatches: entries.map((entry) => entry.match) });
  const now = useTickingClock(renderedAt, polling);
  const byId = new Map(entries.map((entry) => [entry.match.id, entry]));
  const live = matches
    .map((match) => byId.get(match.id))
    .filter((entry): entry is FeaturedMatch => entry !== undefined)
    .map((entry) => ({ ...entry, match: matches.find((match) => match.id === entry.match.id) ?? entry.match }));

  return (
    <section aria-label="Trận đấu tâm điểm" className="flex flex-col gap-3">
      <LiveUpdateNote polling={polling} lastUpdated={lastUpdated} failed={failed} stale={stale} />
      {beyondWindow && live.length > 0 && (
        <p className="rounded-xl border border-dashed border-border bg-surface-muted px-3 py-2 text-xs text-muted">
          Chưa có trận nào live hoặc đá trong 48 giờ tới — đây là những trận gần nhất.
        </p>
      )}
      {failedLeagues.length > 0 && (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-xl border border-border bg-surface-muted p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <p>
            Không tải được dữ liệu {failedLeagues.map((league) => leagueNames[league]).join(", ")} — các giải khác vẫn
            hiển thị bình thường.
          </p>
          <RetryButton />
        </div>
      )}
      {live.length === 0 && failedLeagues.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface-muted p-6 text-center">
          <p className="font-semibold">Chưa có trận nào để đưa lên trang chủ</p>
          <p className="mt-1 text-sm text-muted">Các giải chưa công bố lịch thi đấu. Hãy quay lại sau.</p>
        </div>
      ) : (
        <ol aria-label="Các trận đấu tâm điểm" className="flex flex-col gap-2">
          {live.map((entry) => (
            <FeaturedEntry key={entry.match.id} entry={entry} now={now} />
          ))}
        </ol>
      )}
    </section>
  );
}
