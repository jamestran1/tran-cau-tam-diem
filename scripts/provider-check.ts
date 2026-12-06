/**
 * Smoke-checks the provider layer against the real API with the real key.
 *
 * Usage: npm run provider:check [matchday]
 *
 * Prints typed, mapped data for one Premier League matchday plus the other
 * endpoints. The API key is never printed.
 */
import { getClubProfile, getLeague, getMatchdayMatches, getScorers, getSeason, getStandings } from "../src/lib/server/football-data";
import { STATUS_LABELS_VI } from "../src/lib/domain/match-status";

function scoreText(home: number | null, away: number | null): string {
  return home === null || away === null ? "–" : `${home}-${away}`;
}

async function main(): Promise<void> {
  const league = await getLeague("PL");
  const requested = Number(process.argv[2]);
  const matchday = requested > 0 ? requested : (league.data.currentMatchday ?? 1);
  console.log(`League: ${league.data.name} (${league.data.code}) season ${league.data.seasonStartYear}, current matchday ${league.data.currentMatchday}, emblem ${league.data.emblemUrl}, fetchedAt ${league.fetchedAt}`);

  const season = await getSeason("PL");
  console.log(`Season fixtures: ${season.data.matches.length} matches`);

  const fixtures = await getMatchdayMatches("PL", matchday);
  console.log(`\nMatchday ${matchday}: ${fixtures.data.length} typed matches (fetchedAt ${fixtures.fetchedAt}, stale ${fixtures.stale})`);
  for (const match of fixtures.data) {
    console.log(
      `  #${match.id} ${match.utcDate} [${match.status} → "${STATUS_LABELS_VI[match.status]}"] ${match.home.shortName} ${scoreText(match.score.home, match.score.away)} ${match.away.shortName}` +
        ` | crests ${match.home.crestUrl ?? "none"} , ${match.away.crestUrl ?? "none"}`,
    );
  }

  const again = await getMatchdayMatches("PL", matchday);
  console.log(`Second call served from cache: ${again.fetchedAt === fixtures.fetchedAt && again.data === fixtures.data}`);

  const standings = await getStandings("PL");
  console.log(`\nStandings: ${standings.data.length} rows; top 3:`);
  for (const row of standings.data.slice(0, 3)) {
    console.log(`  ${row.position}. ${row.club.shortName} P${row.played} W${row.won} D${row.drawn} L${row.lost} GF${row.goalsFor} GA${row.goalsAgainst} Pts${row.points} form=${row.form.join("")} CS=${row.cleanSheets}`);
  }

  const scorers = await getScorers("PL");
  console.log(`\nScorers: ${scorers.data.length} players; top 3:`);
  for (const player of scorers.data.slice(0, 3)) {
    console.log(`  ${player.name} (${player.section ?? "—"}) ${player.club.shortName} goals=${player.goals} assists=${player.assists} penalties=${player.penalties} apps=${player.appearances}`);
  }

  const club = await getClubProfile(fixtures.data[0]?.home.id ?? 57);
  console.log(`\nClub profile: ${club.data.name}, venue ${club.data.venue}, colours ${club.data.clubColors.join(" / ") || "none"}, squad ${club.data.squad.length}, crest ${club.data.crestUrl}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
