# Recorded provider responses

Raw responses from football-data.org v4 on the **free tier**, recorded on 2026-12-06 (season 2026/27, matchday 14 in progress). The unit tests map these files to the app's domain types, so the mappings are checked against what the provider really sends rather than against hand-written guesses.

| File | Endpoint | Note |
| --- | --- | --- |
| `competitions-PL.json` | `GET /v4/competitions/PL` | Includes the provider's full season history. |
| `competitions-PL-standings.json` | `GET /v4/competitions/PL/standings` | `form` is `null` on this tier. |
| `competitions-PL-scorers.json` | `GET /v4/competitions/PL/scorers` | Default list: top 10. Nulls for unrecorded assists/penalties. |
| `competitions-PL-matches-matchday-14.json` | `GET /v4/competitions/PL/matches?matchday=14` | Mix of `FINISHED`, `IN_PLAY` and `TIMED`. |
| `competitions-SA-matches-matchday-14.json` | `GET /v4/competitions/SA/matches?matchday=14` | |
| `competitions-SA-standings.json` | `GET /v4/competitions/SA/standings` | |
| `teams-57.json` | `GET /v4/teams/57` | Club profile with squad; the only place the provider names a venue. |
| `competitions-PL-matches-matchdays-1-3.json` | `GET /v4/competitions/PL/matches` | **Trimmed**: the season listing cut down to matchdays 1–3. |

Facts worth knowing when changing the mappings:

- Matches carry neither `venue` nor `minute` on this tier.
- A season listing has no `season` on the envelope; each match carries its own `season` object.
- Crests come as PNG URLs on `crests.football-data.org`, keyed by team id or by name.
- The only position vocabulary is the coarse section (`Goalkeeper`, `Defence`, `Midfield`, `Offence`), used on both the scorers list and squad entries, and it can be `null`.
- The listings are served from several cache nodes that disagree with each other. Now and then an answer is an **older copy** of the schedule — the whole round back to `TIMED`, or a state from midway through it — recognisable by a lower `resultSet.played` and `lastUpdated` values that are a day or more old. Measured on 2026-12-06 during a live round: between one answer in six and one in three, depending on the minute. Never trust a single answer right after a kickoff: the app checks each answer against the clock and against the copy it already holds (`src/lib/domain/fixtures.ts`) and asks once more when they disagree.

Load them through `tests/helpers/fixtures.ts`. No fixture contains an API key.
