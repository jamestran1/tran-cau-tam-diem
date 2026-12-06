import Link from "next/link";
import { Crest } from "@/components/brand/Crest";
import { LeagueLogo } from "@/components/brand/LeagueLogo";
import { EmptyState } from "@/components/feedback/DataNotice";
import { scoreText } from "@/components/schedule/MatchList";
import { compactClubName } from "@/lib/clubs/names";
import { TIER_LABELS_VI, type HotTier, type RankedMatch } from "@/lib/domain/hotness";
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

export interface HotnessRankingProps {
  league: LeagueCode;
  /** The matchweek's fixtures, already scored and ordered hottest first. */
  ranked: ReadonlyArray<RankedMatch & { match: Match }>;
  /** Clock used to tell a match awaiting the provider's update from one that has not started. */
  now?: number;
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

/** What a reader needs beside the verdict: the result, or when the match kicks off. */
function contextLabel(match: Match, league: LeagueCode, now: number): string {
  if (isLive(match)) {
    return `Đang diễn ra · ${scoreText(match.score)}`;
  }
  if (isFinished(match)) {
    return `Hết trận · ${scoreText(match.score)}`;
  }
  const kickoff = formatKickoff(match.utcDate, league);
  return kickoff ? `${kickoff.time}${kickoff.nextDay ? " +1 ngày" : ""} · ${kickoff.date}` : statusLabelVi(match, now);
}

/** A matchweek's matches as a ranked list: hottest first, each with its score, verdict and the reasons behind it. */
export function HotnessRanking({ league, ranked, now = 0 }: HotnessRankingProps) {
  if (ranked.length === 0) {
    return (
      <EmptyState title="Chưa có trận nào để xếp hạng ở vòng này">
        Nhà cung cấp chưa công bố trận đấu của vòng này. Hãy chọn vòng khác hoặc quay lại sau.
      </EmptyState>
    );
  }

  return (
    <ol aria-label="Xếp hạng độ nóng" className="flex flex-col gap-2">
      {ranked.map(({ match, rank, hotness }) => (
        <li key={match.id}>
          <Link
            href={paths.match(league, match.id)}
            className="flex gap-3 rounded-xl border border-border bg-surface p-3 shadow-card transition-colors hover:border-accent"
          >
            {/* The list itself announces the position, so the number is for the eye only. */}
            <span
              aria-hidden="true"
              className="tnum mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border text-sm font-bold text-muted"
            >
              {rank}
            </span>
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
              {/* Every match entry carries the league's mark beside the clubs' crests, as on the schedule. */}
              <p className="mt-2 flex items-start gap-1.5 text-xs">
                <LeagueLogo league={league} alt="" size={14} />
                {/* One run of text, so the line can break where it likes and not at the separator. */}
                <span>
                  <span className={`font-semibold ${TIER_TEXT[hotness.tier]}`}>{TIER_LABELS_VI[hotness.tier]}</span>
                  <span className="text-muted"> · {contextLabel(match, league, now)}</span>
                </span>
              </p>
              {hotness.reasons.length > 0 ? (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {hotness.reasons.map((reason) => (
                    <li
                      key={reason}
                      className="rounded-full border border-border bg-surface-muted px-2 py-0.5 text-[11px] text-muted"
                    >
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
      ))}
    </ol>
  );
}
