import { NextResponse } from "next/server";
import { toLiveUpdate, type LivePayload, type LiveUpdate } from "@/lib/domain/live";
import { isLive, isPastKickoff } from "@/lib/domain/match-status";
import { availableLeagueCodes, getSeasonMatches } from "@/lib/server/football-data";
import { load } from "@/lib/server/load";
import { nowMs } from "@/lib/server/clock";

/**
 * `GET /api/matches/live/featured`
 *
 * What can change during play (status and score) for every live match across
 * the covered competitions, cut from the cached season listings. The featured
 * strip merges these by match id; the provider is still asked at most once per
 * cache lifetime per competition.
 */
export async function GET() {
  const now = nowMs();
  const leagues = await availableLeagueCodes();
  const seasons = await Promise.all(leagues.map(async (league) => load(getSeasonMatches(league))));

  const updates: LiveUpdate[] = [];
  let fetchedAt = "";
  let stale = false;
  let loaded = 0;
  for (const season of seasons) {
    if (!season.ok) {
      // One competition's outage must not take the others' live matches down with it.
      stale = true;
      continue;
    }
    loaded += 1;
    if (season.stale) {
      stale = true;
    }
    if (season.fetchedAt > fetchedAt) {
      fetchedAt = season.fetchedAt;
    }
    for (const match of season.data) {
      if (isLive(match) || isPastKickoff(match, now)) {
        updates.push(toLiveUpdate(match));
      }
    }
  }

  if (loaded === 0 && leagues.length > 0) {
    return NextResponse.json({ error: "unavailable" } as const, { status: 503 });
  }

  const payload: LivePayload = { matches: updates, fetchedAt: fetchedAt || new Date(now).toISOString(), stale };
  return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
}
