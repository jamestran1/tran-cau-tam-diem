# Proposal

## Why

Two gaps limit how useful *Trận cầu tâm điểm* is for Vietnamese football fans today:

1. **Match hotness lacks historical, cross-league, and club-stature context.** The current 0–100 model scores each match solely on its own competition's current table, 5-match form, goal output, and a binary 14-pair PL/SA derby flag. A Champions League meeting between the Premier League leader and La Liga's 15-time European champion with decades of animosity is judged only on the 36-team league-phase table, with zero credit for domestic league standings, European/domestic trophy pedigree, historical rivalries beyond 14 local derbies, or domestic league prestige. On the homepage, a Premier League match and a Serie A match with identical table positions tie even though domestic league stature differs.
2. **Foreign football news stays untranslated.** Most configured RSS sources publish in English (BBC Sport, Sky Sports, The Independent, Evening Standard, Football Italia) or Italian (TuttoMercatoWeb). Vietnamese readers must decipher foreign headlines and leave the app to read foreign-language articles.

## What Changes

- **Richer, multi-factor match hotness model.** Extend the deterministic 0–100 hotness model (applied to both per-competition `/do-nong/[league]` rankings and the homepage `/` featured strip) to combine current-season performance with four additional dimensions:
  - **Historical rivalry & animosity (lịch sử thù hận):** Replace the binary PL/SA-only derby flag with a curated rivalry registry covering domestic derbies, historic domestic classics, and European/Champions League rivalries with intensity tiers and Vietnamese labels.
  - **Domestic league standings (vị trí BXH nội địa):** Incorporate each club's live domestic league position — directly from its league table for PL/SA, and for Champions League clubs by loading cached domestic tables across the 7 European top-flight leagues available on the football-data.org free tier (PL, SA, La Liga, Bundesliga, Ligue 1, Eredivisie, Primeira Liga), with graceful neutral fallback for clubs from uncovered domestic leagues.
  - **Domestic & international cup achievements (thành tích cúp nội địa & quốc tế):** Add curated, transparent club honours/pedigree records (European/international trophies and domestic league/cup titles) so heavyweight clashes carry historical weight.
  - **Domestic league stature (vị thế các giải VĐQG):** Incorporate a curated domestic league prestige index (e.g., UEFA association stature) so Champions League matchups and cross-competition rankings on the homepage reflect league strength.
  - Update verdict reasons in Vietnamese and keep `docs/hotness.md` synchronized with every scoring constant and curated dataset.
- **Vietnamese translation of news feeds and full articles in-app.**
  - Translate non-Vietnamese RSS headlines and summaries into natural Vietnamese football copy via a server-side LLM API (configured by environment variable, never shipped to the browser, cached server-side), while leaving already-Vietnamese sources (VnExpress, Znews) untouched.
  - **BREAKING (spec change to `football-news`):** Replace the strict "never re-host article body inside the app" constraint with an **in-app Vietnamese article reader** under `/tin-tuc/[league]/…` that fetches, extracts, translates, and displays the full article in Vietnamese for items originating from configured feeds, while preserving prominent publisher attribution and a safe outbound link (`target="_blank" rel="noopener noreferrer"`) to the original article.
  - Degrade gracefully when the LLM API key is missing/unavailable or when a publisher blocks/paywalls article extraction: feed items fall back to original text, and the reader view explains the limitation in Vietnamese with a prominent link to the original article.
- **Out of scope:** Adding new covered competitions beyond PL, SA, and CL (C2/C3 remain blocked on paid football-data.org plans); adding new Champions League RSS feeds (can be added later via `sources.ts`); persistent external database/KV storage (reuse and tune the existing server-side TTL cache, noting serverless per-instance trade-offs).

## Capabilities

### New Capabilities

*(None — all changes extend existing capabilities.)*

### Modified Capabilities

- `match-hotness`: Incorporate historical rivalry/animosity, domestic league standings (including across European top flights for cup matches), club domestic & international cup achievements, and domestic league stature into the deterministic 0–100 score, verdict reasons, and documented model, with graceful fallback when an auxiliary domestic league table is unavailable.
- `featured-matches`: Cross-competition featured ranking reflects domestic league stature, cup pedigree, historical rivalries, and domestic standings across PL, SA, and CL, while keeping Champions League matches available even if an auxiliary domestic league table cannot be fetched.
- `football-news`: **BREAKING** — Translate foreign-language feed headlines and summaries into Vietnamese; introduce an in-app Vietnamese full-article reader (relaxing the prior ban on displaying article body content inside the app) with mandatory publisher attribution, safe outbound link to the original page, SSRF-safe allowlisting to feed items, and graceful fallback when extraction or translation fails.
- `app-platform`: Extend server-side credential protection and caching/rate-limit safety requirements to cover the LLM translation provider alongside football-data.org (including auxiliary domestic standings requests).

## Impact

- `src/lib/domain`: `hotness.ts` (expanded factor set, weights, breakdown, reasons), `featured.ts` (passes domestic standings context into scoring), `leagues.ts` (auxiliary domestic league metadata / league stature), `routes.ts` (in-app article reader path), `types.ts` (translated news fields, article reader model), `news.ts`.
- `src/lib/clubs`: `derbies.ts` evolved/replaced by historical rivalries registry; new curated club honours & club-to-domestic-league/stature metadata modules.
- `src/lib/server/football-data`: auxiliary domestic standings loader (`PD`, `BL1`, `FL1`, `DED`, `PPL`) with long-TTL caching and strict rate-limit protection.
- `src/lib/server/news` & new `src/lib/server/translation`: article HTML fetcher/extractor (bounded size/timeout, feed-item allowlist), server-side LLM translation client (`env.ts` adds LLM API key/model config), server-side translation cache.
- `src/app` & `src/components`: updated hotness/featured UI footnotes & reasons; updated `NewsFeedList`/`MatchNews` linking to the in-app Vietnamese reader; new `/tin-tuc/[league]/bai-viet/[id]` (or equivalent) reader route and view.
- `docs/hotness.md`, `.env.example`, Vercel environment variables (new optional LLM API key for translation).
- Potential lightweight dependency for clean HTML article extraction (e.g., Mozilla Readability + lightweight HTML DOM parser, evaluated in `design.md`).
