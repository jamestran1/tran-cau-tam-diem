import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { LeagueLogo } from "@/components/brand/LeagueLogo";
import { ListSkeleton, LoadError } from "@/components/feedback/DataNotice";
import { FeaturedStrip } from "@/components/featured/FeaturedStrip";
import { selectFeatured, type FeaturedCandidate } from "@/lib/domain/featured";
import { LEAGUES, LEAGUE_LIST } from "@/lib/domain/leagues";
import { currentRound, matchdayOfRound, roundLabel } from "@/lib/domain/matchweek";
import { paths } from "@/lib/domain/routes";
import type { LeagueCode } from "@/lib/domain/types";
import { availableLeagueCodes, getDomesticStandingIndex, getSeason, getTableAsOf } from "@/lib/server/football-data";
import { load } from "@/lib/server/load";
import { nowMs } from "@/lib/server/clock";

export const metadata = { title: "Trận đấu tâm điểm" };

/** `/` — the featured strip first, then a way into every competition. */
export default function HomePage() {
  return (
    <Suspense fallback={<ListSkeleton rows={4} label="Đang tải các trận đấu tâm điểm" />}>
      <FeaturedHome />
    </Suspense>
  );
}

/** One competition's contribution to the homepage: its fixtures, its table, and where it stands. */
interface LeagueLoad {
  league: LeagueCode;
  failed: boolean;
  candidate?: FeaturedCandidate;
  /** The competition's current round, and its Vietnamese name for the quick links. */
  round: string | null;
  roundText: string | null;
  emblemUrl: string | null;
}

async function FeaturedHome() {
  // Nothing below may run at build time: the provider must only be asked once a visitor is waiting.
  await connection();
  const now = nowMs();
  const leagues = await availableLeagueCodes();

  const loads: LeagueLoad[] = await Promise.all(
    leagues.map(async (league) => {
      const definition = LEAGUES[league];
      const season = await load(getSeason(league));
      if (!season.ok) {
        return { league, failed: true, round: null, roundText: null, emblemUrl: null };
      }
      const round = currentRound(season.data.matches, now, season.data.league.currentMatchday, definition);
      // A cup's knockout round is judged against its finished league-phase table.
      const tableMatchday = (round !== null ? matchdayOfRound(round) : null) ?? definition.matchdayCount + 1;
      const table = await load(getTableAsOf(league, tableMatchday));
      if (!table.ok) {
        return { league, failed: true, round, roundText: round !== null ? roundLabel(round, definition) : null, emblemUrl: season.data.league.emblemUrl };
      }
      return {
        league,
        failed: false,
        candidate: { league, matches: season.data.matches, table: table.data.standings },
        round,
        roundText: round !== null ? roundLabel(round, definition) : null,
        emblemUrl: season.data.league.emblemUrl,
      };
    }),
  );

  if (leagues.length > 0 && loads.every((result) => result.failed)) {
    return <LoadError reason="unavailable" />;
  }

  const candidates = loads.flatMap((result) => (result.failed || result.candidate === undefined ? [] : [result.candidate]));
  const failedLeagues = loads.filter((result) => result.failed).map((result) => result.league);
  // Champions League matches are enriched with the clubs' domestic tables; the
  // two the homepage already holds are reused, the rest load best-effort and a
  // failing league just renormalizes — it never blocks the strip.
  const cupMatches = candidates.filter((candidate) => candidate.league === "CL").flatMap((candidate) => candidate.matches);
  const context =
    cupMatches.length > 0
      ? await getDomesticStandingIndex(cupMatches, {
          PL: loads.find((result) => result.league === "PL")?.candidate?.table,
          SA: loads.find((result) => result.league === "SA")?.candidate?.table,
        })
      : new Map();
  const selection = selectFeatured(candidates, now, { context });
  const leagueNames = Object.fromEntries(LEAGUE_LIST.map((league) => [league.code, league.nameVi])) as Record<LeagueCode, string>;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-xl font-bold sm:text-2xl">Trận cầu tâm điểm hôm nay</h1>
        <p className="mt-1 text-sm text-muted">
          Trận đang live và những trận đáng xem nhất trong 48 giờ tới, chấm điểm theo từng giải — bấm vào một trận để
          xem chi tiết.
        </p>
      </header>

      <FeaturedStrip
        entries={selection.entries}
        renderedAt={now}
        failedLeagues={failedLeagues}
        beyondWindow={selection.beyondWindow}
        leagueNames={leagueNames}
      />

      <section aria-label="Xem theo giải đấu" className="flex flex-col gap-2">
        <h2 className="px-1 text-sm font-semibold text-muted">Xem theo giải</h2>
        <ul className="flex flex-col gap-2">
          {loads
            .filter((result) => !result.failed)
            .map(({ league, round, roundText, emblemUrl }) => (
              <li key={league} className="rounded-xl border border-border bg-surface p-3 shadow-card">
                <div className="flex flex-wrap items-center gap-2">
                  <LeagueLogo league={league} emblemUrl={emblemUrl} alt="" size={22} />
                  <span className="font-semibold">{LEAGUES[league].nameVi}</span>
                  {roundText !== null && <span className="text-sm text-muted">· {roundText} (hiện tại)</span>}
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <Link href={paths.schedule(league, round)} className="text-accent hover:underline">
                    Lịch trận
                  </Link>
                  <Link href={paths.hotness(league, round)} className="text-accent hover:underline">
                    Độ nóng
                  </Link>
                  <Link href={paths.standings(league)} className="text-accent hover:underline">
                    Bảng xếp hạng
                  </Link>
                </div>
              </li>
            ))}
        </ul>
      </section>

      <p className="text-xs text-muted">
        Mọi giờ đều theo giờ Việt Nam (UTC+7). Điểm độ nóng của mỗi trận tính từ bảng xếp hạng, phong độ, thù hận lịch
        sử, bề dày danh hiệu và vị thế giải đấu — kể cả khi các trận của nhiều giải được xếp cạnh nhau.
      </p>
    </div>
  );
}
