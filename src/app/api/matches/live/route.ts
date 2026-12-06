import { NextResponse, type NextRequest } from "next/server";
import { toLiveUpdate, type LivePayload } from "@/lib/domain/live";
import { LEAGUES, isLeagueCode } from "@/lib/domain/leagues";
import { getMatchweekFixtures } from "@/lib/server/football-data";
import { load } from "@/lib/server/load";

/**
 * `GET /api/matches/live?league=PL&matchday=14`
 *
 * Serves only what can change during play (status and score) for one
 * matchweek. The browser polls this while a match is in play; the provider is
 * asked at most once per cache lifetime, however many users are polling.
 */
export async function GET(request: NextRequest) {
  const leagueParam = request.nextUrl.searchParams.get("league");
  const matchdayParam = request.nextUrl.searchParams.get("matchday") ?? "";
  const matchday = Number(matchdayParam);
  if (
    !isLeagueCode(leagueParam) ||
    !/^\d+$/.test(matchdayParam) ||
    !Number.isInteger(matchday) ||
    matchday < 1 ||
    matchday > LEAGUES[leagueParam].matchdayCount
  ) {
    return NextResponse.json({ error: "invalid_params" } as const, { status: 400 });
  }

  const fixtures = await load(getMatchweekFixtures(leagueParam, matchday));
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
