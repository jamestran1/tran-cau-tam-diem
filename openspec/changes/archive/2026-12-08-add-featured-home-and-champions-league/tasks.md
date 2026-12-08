# Tasks

## 1. Competition registry

- [x] 1.1 Extend `LeagueDefinition` in `src/lib/domain/leagues.ts` with `providerCode`, `format`, league-phase `matchdayCount`, the hotness profile (D4) and standings zone boundaries (D5); add the Champions League entry (`slug: champions-league`, league phase 8 matchdays, zones 8/24) and register its emblem fallback. Verify: `leagues` unit tests cover slug/code lookups and the registry's per-competition fields.
- [x] 1.2 Map the provider's `stage` onto `Match` in `wire.ts`/`mappers.ts`, tolerating unknown stage values. Verify: `mappers.test.ts` cases with a real CL-shaped payload (`LEAGUE_STAGE`, knockout stage, unknown stage).
- [x] 1.3 Mark a competition unavailable when its season load answers HTTP 403 (long-TTL cached result) and have the league switch, sections and featured strip skip it. Verify: unit test stubbing the client with a 403 for a configured-but-unlicensed competition; navigation renders without it and the others are unaffected.

## 2. Cup rounds in the schedule

- [x] 2.1 Derive each competition's round list: league-phase matchdays plus one entry per knockout stage present in the season data, labelled from the registry ("Vòng 1/8", "Tứ kết", "Bán kết", "Chung kết"). Verify: unit tests over season fixtures containing knockout stages, and over a league-phase-only season.
- [x] 2.2 Accept knockout round keys in the `[vong]` URL segment and teach `parseAppPath`/`paths` the per-competition round slugs. Verify: `routes.test.ts` covers round-key parsing and path building for CL.
- [x] 2.3 Render the cup round list in `MatchweekNav` and group knockout matches under their round name, each leg its own match, legs labelled "lượt 1/2" when both matches of a pair exist. Verify: component tests with a published-knockout fixture set.
- [x] 2.4 Default round for cups: current league-phase matchday, and the last league-phase matchday while no knockout match is published (never an error). Verify: `matchweek` unit tests for both defaults.

## 3. Hotness across competitions

- [x] 3.1 Make `scoreMatch` take the registry's hotness profile: `hotZonePlaces` (6 for PL/SA title race, 8 for CL direct qualification) with the competition's reason label, and `proximitySpanPlaces` scaled to table size. Verify: `hotness.test.ts` extended with CL-table cases — a top-8 clash cites the direct-qualification race, determinism and ordering still hold.
- [x] 3.2 Update `docs/hotness.md` with the per-competition constants and keep the test that pins the document to the code passing.

## 4. Standings and leaderboards for the cup

- [x] 4.1 Check `getStandings` against the real CL standings payload (36 rows): confirm `playedGames` and goal fields map, derive anything the cup omits from the season fixtures. Verify: `mappers` test with a recorded CL standings body.
- [x] 4.2 Mark qualification zones (direct / play-off / eliminated) on `StandingsTable` rows for competitions with registry boundaries, with a Vietnamese legend. Verify: `StandingsTable.test.tsx` with a 36-row CL table and a zone-free league table.
- [x] 4.3 Confirm the scorers and assists pages work for CL (provider scorers endpoint, empty-state safety). Verify: leaderboard unit tests with a CL payload and a manual load of `/vua-pha-luong/champions-league`.

## 5. Featured homepage

- [x] 5.1 Implement featured selection as a pure function: live matches first (earliest kickoff), then upcoming within 48 hours by descending hotness against each competition's own table, capped at the configured maximum, with the beyond-window fallback. Verify: unit tests covering ordering, the cap, the empty window and the per-competition failure path.
- [x] 5.2 Add `GET /api/matches/live/featured` returning every live match across covered competitions from the cached season listings. Verify: route test with a stubbed loader, including the one-competition-fails case.
- [x] 5.3 Build the `/` homepage: server page composing the strip (clubs, crests, competition logo, Vietnam-time kickoff, verdict with reasons, link to match detail) and per-competition quick links; client component merges live updates by match id and polls only while a featured match is in play and the tab is visible. Verify: component tests for entry content and live merge; redirect removed from `next.config.ts`.
- [x] 5.4 Degrade per competition on the homepage: partial strip with an unavailability notice and a retry control, reusing `DataNotice`/`RetryButton`; never blank. Verify: component test forcing one competition's load to fail.

## 6. End-to-end verification

- [x] 6.1 Run the app locally against the real provider: CL matchday 6 (8 December 2026) browsable in schedule, hotness, standings and leaderboards; the homepage strip lists the live/hottest matches across all three competitions; `/lich-tran` unchanged. Verify: `npm run typecheck && npm run lint && npm run test && npm run build` all green plus the manual pass.
- [x] 6.2 Visual check at 360 px and 1280 px on `/` and the CL pages: no horizontal overflow, CL logo legible, crest fallback badge rendered for a CL club the crest map does not know.
- [x] 6.3 Watch the dev-server provider log through a cold homepage load: no more than one season and one standings request per competition (single-flight), and no new cache keys beyond the section pages'.

## Workflow follow-up

- Archive `add-match-hub-mvp` **before** this change — the MODIFIED deltas here target main specs that only exist after that archive.
- After both are archived, verify the merged main specs with `openspec validate --strict`.
- Deploy follows the existing flow: merge to `main`, CI checks, Vercel deploys.
