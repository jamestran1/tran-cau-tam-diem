# Design

## Context

The hub hardcodes two domestic leagues: `LEAGUE_CODES = ["PL", "SA"]`, `LEAGUES` in `src/lib/domain/leagues.ts` carries a static `matchdayCount: 38`, and every section is league-scoped (`/[section]/[league]/…`). `/` redirects to `/lich-tran` (`next.config.ts`). Hotness is a pure function over one 20-team table with global constants (`TITLE_RACE_PLACES = 6`, `PROXIMITY_SPAN_PLACES = 10` in `src/lib/domain/hotness.ts`). Live updates poll `/api/matches/live?league=&matchday=`. All provider reads go through the shared single-flight TTL cache (`src/lib/server/football-data/index.ts`).

Verified against the provider on 2026-12-07 with the production key: the free tier serves 13 competitions — including `CL` (Champions League), **not** `EL`/`ECL`. CL 2026/27 is in its league phase (current matchday 6, kicks off 2026-12-08): 36-team `TOTAL` standings available, matches carry `stage: "LEAGUE_STAGE"` and no group; knockout matches are not published yet, so their exact wire shape is unverified. The free tier allows 10 requests/minute; the cache is per serverless instance (MVP follow-up F2).

## Goals / Non-Goals

**Goals:**

- A homepage at `/` that shows live and hottest upcoming matches across every covered competition with zero navigation.
- Champions League usable in every existing section: schedule by round, hotness, standings with qualification zones, leaderboards, match and club pages.
- Adding C2/C3 later = one registry entry + provider access; no page or component code changes.
- Provider request budget per page no worse than today's section pages.

**Non-Goals:**

- C2/C3 data now (blocked on a paid football-data.org plan).
- European news feeds — the CL news tab keeps the existing empty state.
- Extending the derby map, aggregate tie scores for knockout rounds, bracket/draw visualisation.
- Renaming the codebase's "league" vocabulary to "competition" (churn with no observable benefit; specs keep the established requirement names).

## Decisions

### D1 — Competition registry replaces the hardcoded league list

`LeagueDefinition` grows: `providerCode`, `format: "league" | "cup"`, league-phase `matchdayCount` (CL: 8), per-competition hotness profile (D4) and zone boundaries (D5). `LEAGUE_CODES` becomes `["PL", "SA", "CL"]` with CL last in display order. Routes, the league switch, `generateStaticParams` and tests all read the registry, which is the single place a future C2/C3 entry lands.

*Alternative considered:* a runtime-remote competition list — rejected: static config is testable and the provider's competition set per plan changes only with billing.

**Availability for unlicensed competitions** is derived from data, not a flag: a season load that fails with an HTTP 403 marks that competition unavailable (cached with a long TTL), and the switch, featured strip and schedules skip it. This is what makes a premature C2/C3 entry harmless instead of user-visible breakage, matching the configuration-driven requirement's second scenario.

### D2 — Rounds: matchdays for the league phase, stage keys for knockouts

The domain `Match` gains the provider's `stage` (mapped in `wire.ts`/`mappers.ts`, tolerated if unknown). A competition's round list is derived: league-phase matchdays `1..matchdayCount`, plus one entry per knockout stage found in the season data (`ROUND_OF_16` → "Vòng 1/8", `QUARTER_FINALS` → "Tứ kết", `SEMI_FINALS` → "Bán kết", `FINAL` → "Chung kết", labels in the registry). Knockout rounds use slug keys in the existing `[vong]` URL segment (`tu-ket`, `ban-ket`, `chung-ket`, `vong-1-8`, …); `parseAppPath`/`paths` learn them per competition. Each leg of a tie is its own match, ordered by kickoff; legs are labelled "lượt 1/2" only when both matches of the same club pair exist.

*Alternative considered:* mapping knockout rounds onto pseudo-matchdays 9+ — rejected: the provider's knockout matchday numbering is unverified, while `stage` is the documented stable field.

### D3 — Featured strip: selection, data path, live updates

Selection (server-side, per request, from cached data): for each covered and available competition take `getSeasonMatches` + `getTableAsOf(current round)`, score every match that is live or kicks off within 48 hours, then order live-first (earliest kickoff) followed by upcoming (hotness desc, tie → earlier kickoff), capped at `FEATURED_MAX = 8`. When the window is empty, the nearest upcoming fixtures fill the strip with an explanatory note (spec scenario). The strip reuses `scoreMatch`, so its verdicts are identical to the "Độ nóng" page's.

The homepage is a server component at `/` (the `next.config.ts` redirect is removed; `/lich-tran` keeps working as the schedule index) with quick links to each competition's current round below the strip. Live updates go through a new parameter-less endpoint `GET /api/matches/live/featured`, which returns every live match across covered competitions from the cached season listings; the client component merges by match id and polls only while a featured match is in play and the tab is visible (the existing hook's behaviour).

*Alternatives considered:* polling the existing per-matchweek route once per competition — rejected: three poll streams for one page and extra `matchday:*` cache keys; client-side composition of the strip — rejected: scoring needs the table, which stays server-side.

**Budget:** a cold-cache homepage costs ~2 provider requests per competition (season + standings) — the same entries the section pages create, so the homepage adds no new cache keys and no extra steady-state traffic.

### D4 — Hotness profile per competition

`scoreMatch(match, table)` becomes `scoreMatch(match, table, profile)` where the profile comes from the registry: `hotZonePlaces` (PL/SA 6 — title race; CL 8 — direct qualification) with a per-competition reason label ("Tranh vô địch…" / "Tranh vé trực tiếp…"), and `proximitySpanPlaces` (10 for a 20-team table, 18 for 36). Weights, tiers, thresholds and determinism are unchanged; `docs/hotness.md` and the test that pins it to the code are updated in the same task. Form, attack and derby factors work unchanged (form/clean sheets are already computed from results; most CL pairs simply score 0 for derby, which is honest).

*Alternative considered:* keeping global constants — rejected: a 6-place zone in a 36-team table misrepresents the qualification race the spec asks the verdict to cite.

### D5 — Standings zones from registry boundaries

The registry carries zone boundaries per competition (`direct: 8, playoff: 24` for CL; none for PL/SA). `StandingsTable` derives each row's zone (`direct` / `playoff` / `eliminated`) when boundaries exist and marks it, with a Vietnamese legend. This is display-only derivation — `Standing` itself does not change.

### D6 — Timezone, status and degradation reuse

Kickoff display, match-status vocabulary, stale-on-error caching, `DataNotice`/`RetryButton` and the config-error message are reused untouched. The featured strip degrades per competition (spec scenario) by scoring each competition independently and keeping partial results with a notice when one load fails.

## Risks / Trade-offs

- [Knockout wire shape unverified (nothing published yet)] → The mapper passes unknown stages through and the round list is derived from data, so unknown shapes degrade to an unlabelled round rather than an error; verify labels against real data when the draw is published (~Feb 2027).
- [10 req/min free tier, per-instance cache (F2)] → The homepage adds no new provider cache keys; single-flight holds per instance. Under multi-instance load the existing stale-with-warning behaviour applies.
- [CL standings may lack fields the leagues send] → Enrichment already recomputes form and clean sheets from results; the mapper task double-checks `playedGames`/goal fields and derives anything missing from the season list.
- [Early league-phase rounds thin table → low title factor] → Same behaviour as the season start in domestic leagues; scores rise as the table fills. Acceptable.
- [Archive ordering] → The MODIFIED deltas target capabilities that exist only after `add-match-hub-mvp` is archived. Archive (or sync) the MVP change **before** this one.
- [Featured window edge] → A match kicking off in 48h+1min falls out of the strip; the fallback keeps the nearest fixtures visible, so the strip is never unexpectedly empty.

## Migration Plan

Pure addition: new registry fields, new `/` page, redirect removed, one new API route. No environment, schema or dependency changes — Vercel needs nothing new. Deploy by merge (existing CI + Vercel flow). Rollback = revert the merge; the previous deploy still contains the `/` → `/lich-tran` redirect.

## Open Questions

- Exact provider stage names/leg structure for knockouts — resolved by inspection when published; registry labels make renaming a config edit.
- Whether the navigation needs an explicit "Tâm điểm" tab in addition to the logo link — can be added later with no spec change; logo link only for now.
