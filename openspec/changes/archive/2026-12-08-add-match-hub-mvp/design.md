# Design

## Context

Greenfield repository (`tran-cau-tam-diem`, currently empty except `openspec/`). See proposal.md for motivation and scope. Constraints that shape this design: football-data.org free tier allows 10 requests/minute; the app must stay free to run; the user asked for TypeScript but left the specific stack to this document.

## Goals / Non-Goals

**Goals:**

- One deployable TypeScript app delivering all five capabilities in the specs.
- Stay within provider free-tier limits under normal traffic (single user + a few friends).
- Deterministic, documented hotness scoring.
- Zero-cost hosting with automatic deploys from GitHub.

**Non-Goals:**

- Accounts, notifications, odds, video, other leagues (proposal-level exclusions).
- Full i18n framework — UI strings are hardcoded Vietnamese for the MVP.
- Full career histories per player — current-season records only (provider limitation).

## Decisions

### D1 — Stack: Next.js (App Router) + TypeScript + Tailwind CSS

- **Why:** Route handlers (server tier) hide the provider key and implement caching in the same deployable as the UI; React Server Components render data-heavy pages with minimal client JS; image pipeline handles crest/logo optimization; first-class free deploy on Vercel.
- **Alternatives:** Astro (leaner static output, but live-score polling and server caching would need extra glue); Vite SPA + separate functions (two things to deploy); SvelteKit (fine, but smaller ecosystem for this feature set).

### D2 — Football data: football-data.org v4 free tier

- **Why:** Free tier includes Premier League and Serie A (fixtures with live status/score, standings, top scorers, club crest and competition emblem URLs) at 10 req/min — the best free fit.
- **Alternatives:** API-Football free tier is capped at ~100 requests/day, which live updates would exhaust; unofficial SofaScore endpoints are fragile and against ToS.
- **Known gap:** no per-player career history and no odds on this tier — specs already scope to season leaderboards ("thành tích tới hiện tại" = current-season to-date numbers).

### D3 — News: server-side RSS aggregation with club keyword matching

- Free RSS feeds (e.g. BBC Sport, Sky Sports, The Guardian for PL; Football Italia / Gazzetta feed for Serie A) parsed server-side. Each club gets a curated Vietnamese/English alias list (including diacritic variants); an article matches a match when it mentions either club within the freshness window.

### D4 — Caching and rate-limit safety

- Per-endpoint in-memory cache in the server tier plus request coalescing (single-flight): only one upstream fetch per cache key regardless of concurrent users. TTLs: standings 5 min; current-matchweek fixtures 45 s while any match is live, 5 min otherwise; scorers 1 h; news 15 min.
- On a 429 from the provider, serve the stale cached payload with a staleness flag rather than an error. Worst case steady-state upstream usage ≈ 2-4 req/min, well under 10.

### D5 — Live updates

- The browser polls our own `/api/matches/live` route every 30 s **only while at least one match in view is in play**, then stops. This bounds both upstream quota and function invocations. No WebSockets in the MVP (stateless serverless tier).

### D6 — Hotness model (deterministic, documented)

- Inputs per match (from standings + last-5 form + season goals): title stakes (`min(rank)` and rank gap), table proximity `|rankA − rankB|`, combined form points, combined goals-per-game, and a curated derby/rivalry flag (e.g. North London, Milan, Rome, Della ... derbies).
- Each factor normalized to 0–1; weights: title stakes 0.35, form 0.25, proximity 0.15, attack 0.15, derby 0.10. Score rounded to 0–100. Verdict tiers: ≥ 70 "Nhất định phải xem", 45–69 "Đáng xem", < 45 "Xem cho vui". Reasons rendered from the top contributing factors.
- Weights and derivation live as constants in one module with a `docs/hotness.md` explanation (satisfies the deterministic-scoring requirement).

### D7 — Timezone

- Vietnam has no DST, so all kickoff times are formatted server-side at fixed UTC+7 — deterministic HTML, no hydration drift.

### D8 — Branding assets

- Crests/emblems from provider URLs through `next/image` (remote patterns allow-listed). A `<Crest>` component falls back to an initials badge with club primary colors from a small hardcoded 40-club color map when the image fails or is missing.

### D9 — Hosting: Vercel Hobby (primary), Cloudflare Pages (fallback)

- **Why Vercel:** free, zero-config Next.js, HTTPS, preview deploys per branch, image optimization. Hobby tier is non-commercial, which suits a personal fan site.
- **Fallback:** Cloudflare Pages via OpenNext if limits (100 GB bandwidth, invocation caps) are ever hit — unlimited static bandwidth; migration is a build-config change, not an app rewrite.
- **Repo/CI:** `github.com/jamestran1/tran-cau-tam-diem`; GitHub Actions runs `tsc --noEmit`, lint, and `next build` on PRs; production deploys on merge to `main` via the Vercel Git integration. Provider API key lives in Vercel/CF env vars only.

## Risks / Trade-offs

- [10 req/min provider cap] → single-flight cache with per-key TTLs; stale-on-429; browser never talks to the provider.
- [Vercel Hobby is non-commercial with usage caps] → acceptable for a personal site; documented Cloudflare fallback keeps exit cheap.
- [Hotlinked provider crest URLs can change] → fallback initials badge spec'd in app-platform; remote-pattern allow-list is a one-line config.
- [RSS keyword matching noise] → curated alias lists per club, match-only linking (never claim an article is related when no alias matched), freshness window caps clutter.
- [Polling burns function invocations] → poll only during live windows at 30 s; Vercel Hobby's invocation allowance is far above the expected load.
- [Hotness formula is inherently subjective] → weights are constants in one documented module; tuning changes no interfaces.

## Migration Plan

Greenfield: initialize repo → scaffold app → implement → first deploy to Vercel (import from GitHub, set `FOOTBALL_DATA_API_KEY`). Rollback = Vercel's redeploy of the previous production build; no data migrations exist.

## Open Questions

- Final RSS source shortlist (can be tuned during implementation without touching specs).
- Custom domain vs the free `*.vercel.app` URL (defer; does not affect the build).
