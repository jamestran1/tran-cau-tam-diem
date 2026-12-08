# Proposal

## Why

The site is called *Trận cầu tâm điểm* ("the featured match"), yet its root URL redirects to a league schedule and the hottest matches surface only after the visitor picks a league and a matchweek. At the same time the hub covers only two domestic leagues, although the provider's free tier already includes the UEFA Champions League — whose league phase is in full swing (matchday 6 kicks off 8 December 2026). Fans should land on the featured matches immediately, including European nights.

## What Changes

- **Featured-matches homepage.** `/` stops redirecting to `/lich-tran` and becomes the homepage: a featured strip listing every live match first, then the hottest fixtures kicking off within the next 48 hours, across **all** covered competitions — each with its hotness verdict, ranked without any navigation.
- **Champions League (C1) as a covered competition.** League-phase matchdays 1–8 are browsable like a matchweek; knockout rounds appear under their round name once the provider publishes them. Standings show the 36-team league-phase table with qualification zones; hotness scoring adapts to the cup context (qualification race instead of a title race).
- **Configuration-driven competition set.** The list of covered competitions moves into league configuration, so adding C2 (Europa League) and C3 (Conference League) later — both need a paid football-data.org plan; the current free-tier key cannot read them (verified: 13 competitions, no EL/ECL) — is a configuration change plus provider access, not a code change.
- **Out of scope:** C2/C3 data (blocked on the API plan), European news feeds (the CL news tab keeps the existing empty state), extending the derby map beyond PL/SA clubs.

## Capabilities

### New Capabilities

- `featured-matches`: the homepage featured strip — cross-competition selection, live-first ordering, hotness-ranked upcoming window, immediate visibility on landing, live score updates, graceful degradation.

### Modified Capabilities

*(Paths are established by the unarchived `add-match-hub-mvp` change; `openspec/specs` is still empty, so these deltas extend that change's capability paths.)*

- `match-schedule`: the covered set grows from Premier League + Serie A to also include the Champions League; browsing supports cup format (league-phase matchdays plus knockout rounds grouped by round, not matchweek); the competition set is configuration-driven.
- `match-hotness`: scoring generalizes to any single-table competition — for cups the title-race factor becomes the direct-qualification race (top 8), table proximity scales with table size, and verdict reasons cite the competition's real stakes.
- `league-stats`: standings tables for cup league phases mark qualification zones (direct qualification, play-off, elimination); leaderboards work for cup competitions.

## Impact

- `src/lib/domain`: `leagues.ts` becomes the configuration-driven competition registry (cup flag, phase/round model, per-competition hotness constants), `types.ts` (`LeagueCode` grows, `Match` carries its stage), `hotness.ts`, `routes.ts` (home path), `standings.ts` (zone boundaries).
- `src/lib/server/football-data`: `wire.ts`/`mappers.ts` map `stage`; no new provider endpoints — cup competitions reuse the same competition-scoped paths (`/competitions/{code}/…`).
- `src/app`: new root page (remove the `/` → `/lich-tran` redirect in `next.config.ts`), matchweek navigation that renders cup rounds, standings zone rendering; the featured strip reuses `/api/matches/live` polling.
- Provider budget: a cold-cache homepage load costs about two requests per covered competition (season fixtures + standings) through the existing shared cache; keys are already shared with the section pages, so the homepage adds no new cache entries beyond them.
