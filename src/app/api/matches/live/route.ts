import { NextResponse, type NextRequest } from "next/server";
import { toLiveUpdate, type LivePayload } from "@/lib/domain/live";
import { LEAGUES, isLeagueCode, knockoutRoundByStage, type LeagueDefinition } from "@/lib/domain/leagues";
import { getKnockoutFixtures, getMatchweekFixtures } from "@/lib/server/football-data";
import { load } from "@/lib/server/load";

/**
 * `GET /api/matches/live?league=PL&matchday=14`
 * `GET /api/matches/live?league=CL&stage=QUARTER_FINALS`
 *
 * Serves only what can change during play (status and score) for one round —
 * a matchday or a knockout stage. The browser polls this while a match is in
 * play; the provider is asked at most once per cache lifetime, however many
 * users are polling.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const leagueParam = params.get("league");
  const matchdayParam = params.get("matchday");
  const stageParam = params.get("stage");

  if (!isLeagueCode(leagueParam) || (matchdayParam === null) === (stageParam === null)) {
    return invalidParams();
  }
  const definition = LEAGUES[leagueParam];

  // Exactly one of the two params is set; both name a round the competition actually has.
  const roundFixtures =
    matchdayParam !== null
      ? matchdayFixtures(leagueParam, matchdayParam, definition)
      : stageParam !== null
        ? stageFixtures(leagueParam, stageParam)
        : null;
  if (roundFixtures === null) {
    return invalidParams();
  }

  const fixtures = await roundFixtures;
  if (!fixtures.ok) {
    return NextResponse.json({ error: fixtures.reason } as const, { status: 503 });
  }

  const payload: LivePayload = {
    matches: fixtures.data.map(toLiveUpdate),
    fetchedAt: fixtures.fetchedAt,
    stale: fixtures.stale,
  };
  return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
}

function invalidParams() {
  return NextResponse.json({ error: "invalid_params" } as const, { status: 400 });
}

function matchdayFixtures(league: Parameters<typeof getMatchweekFixtures>[0], raw: string, definition: LeagueDefinition) {
  const matchday = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isInteger(matchday) || matchday < 1 || matchday > definition.matchdayCount) {
    return null;
  }
  return load(getMatchweekFixtures(league, matchday));
}

function stageFixtures(league: Parameters<typeof getKnockoutFixtures>[0], stage: string) {
  return knockoutRoundByStage(league, stage) === undefined ? null : load(getKnockoutFixtures(league, stage));
}
