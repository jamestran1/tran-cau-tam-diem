# Design

## Context

See `proposal.md` for motivation and scope. Technically, two subsystems are affected:

1. **Hotness scoring (`src/lib/domain/hotness.ts`, `src/lib/domain/featured.ts`, `src/lib/clubs/derbies.ts`, `src/lib/server/football-data/index.ts`)**:
   - Today `scoreMatch(match, table, profile)` computes a deterministic 0–100 score from 5 factors summing to 1.0: `title` (0.35), `form` (0.25), `proximity` (0.15), `attack` (0.15), and binary `derby` (0.10, 14 PL/SA pairs).
   - `football-data.org` v4 free tier allows **10 requests/minute** and exposes 13 competitions — including 7 major European domestic leagues (`PL`, `SA`, `PD`, `BL1`, `FL1`, `DED`, `PPL`) plus `CL`. It does **not** expose historical trophy cabinets or UEFA association coefficients.
   - `src/lib/domain/hotness.test.ts` pins every exported uppercase constant in `hotness.ts` to `docs/hotness.md`.
2. **News pipeline (`src/lib/server/news/`, `src/lib/domain/news.ts`, `src/components/news/`, `src/app/tin-tuc/`)**:
   - Currently fetches 8 RSS feeds (4 EN for PL, 1 EN + 1 IT for SA, 2 VI for PL/SA), parses only `<title>` + short `<description>` (no body fetching), classifies category and matches clubs from raw text, caches raw feeds for 15 minutes in the shared in-memory `TtlCache`, and links every item directly to the external publisher.
   - The app deploys on Vercel Hobby (serverless, per-instance memory cache, no database/KV configured) with Next.js 16 (`cacheComponents: true`).

## Goals / Non-Goals

**Goals:**
- Expand `scoreMatch` into an 8-factor deterministic 0–100 model incorporating historical rivalry, domestic league standings (across the 7 free-tier European top flights for CL), club domestic/international cup pedigree, and domestic league stature — used consistently by `/do-nong/[league]` and `/` (`selectFeatured`).
- Protect the 10 req/min football-data.org free-tier budget when loading auxiliary domestic tables for CL, degrading neutrally when any domestic table is missing or fails.
- Translate non-Vietnamese news headlines and summaries in feeds/match news and translate full article bodies on-demand in a new in-app Vietnamese reader view via a server-side LLM API, with strict SSRF protection, isolated caching, and graceful fallback when extraction or translation fails.
- Keep all external credentials (`FOOTBALL_DATA_API_KEY`, `TRANSLATION_API_KEY`) strictly server-side.

**Non-Goals:**
- Adding C2/C3 competitions or new Champions League RSS feeds.
- Rendering raw publisher HTML in the browser (the reader renders sanitized structured text blocks only, eliminating XSS).
- Bypassing paywalls or mimicking browser fingerprints to defeat bot walls (transparent user-agent + graceful fallback to the original publisher link).
- Introducing an external database or Redis/KV store in this change.

## Decisions

### D1 — Eight-factor deterministic hotness model with neutral missing-domestic handling

`HotnessFactor` expands to 8 factors with weights summing to `1.00`:

| Factor | Weight | Source & Normalisation |
| --- | --- | --- |
| `title` | `0.22` | Competition table hot-zone race (`titleRaceShare`, top 6 PL/SA, top 8 CL), averaged across both clubs |
| `domestic` | `0.12` | Each club's domestic league standing: `clamp01((tableSize - position) / (tableSize - 1))`, averaged across clubs with a known domestic table |
| `form` | `0.16` | Points from last 5 competition matches as share of available points (unchanged formula) |
| `proximity` | `0.08` | Competition table proximity (`proximityShare`, span 10 domestic / 18 CL) |
| `attack` | `0.08` | Combined goals/game per club against `ATTACK_FULL_GOALS_PER_TEAM = 2.5` (unchanged formula) |
| `rivalry` | `0.14` | Curated historical rivalry intensity in `[0, 1]` (replaces binary `derby`) |
| `honours` | `0.12` | Average of both clubs' curated domestic & international cup/title prestige index in `[0, 1]` |
| `leagueStature` | `0.08` | Average of both clubs' domestic league stature index in `[0, 1]` |

**Handling missing domestic standings (e.g., CL clubs outside the 7 free-tier domestic leagues, or an auxiliary fetch failure):**
Instead of assigning a fake 0 (unfair penalty) or fake 0.5 (unfair boost), the `domestic` factor carries an effective weight proportional to how many of the two clubs have a known domestic standing (`0`, `0.5 × w`, or `1.0 × w`), and the weighted sum is divided by the total active weight (`sum(activeWeights)`). When both clubs have domestic tables (all PL/SA matches and all Big-7 CL clashes), `activeWeights = 1.0`; when one or both lack domestic tables, remaining factors re-normalize cleanly into `0–100`.

**Verdict reasons:**
- `REASON_MIN_CONTRIBUTION = 0.065`, `REASON_LIMIT = 4`.
- `rivalry` always keeps a slot when `> 0`, showing its Vietnamese label (e.g., `"Derby Bắc London"`, `"Kinh điển Tây Ban Nha (El Clásico)"`, `"Duyên nợ C1: Real Madrid – Bayern"`).
- `domestic` is cited only when the competition is a cup (`profile.distinctDomesticTable === true`, i.e., CL) so domestic leagues do not repeat positions already stated by `title`.
- `leagueStature` is cited only in cup competitions when both clubs come from high-stature leagues (avoiding noisy identical pills on every domestic match).
- `honours` is cited when its contribution reaches the threshold (e.g., `"Bề dày danh hiệu (15 – 6 C1)"` or `"Giàu thành tích cúp nội địa & châu Âu"`).

*Alternatives considered:*
- *Multiplicative league-stature multiplier outside the 0–100 sum* — rejected: harder to explain in `docs/hotness.md`, could push low-tier cup matches into cramped ranges, and breaks the additive factor-contribution model that drives verdict reasons.
- *Separating homepage score from `/do-nong` score* — rejected: the existing contract guarantees a match has the same verdict score on `/` and `/do-nong/[league]`.

### D2 — Curated static football metadata in `src/lib/clubs/`

Three small, pure, unit-tested TypeScript modules supply the deterministic historical/structural facts that football-data.org does not expose:

1. **`src/lib/clubs/rivalries.ts`** (superseding `derbies.ts`, keeping `derbyName` as a backwards-compatible helper or cleanly migrating all call sites):
   - Keyed by sorted `clubA-clubB` provider IDs: `{ nameVi: string; intensity: number; scope: "derby" | "domestic" | "european" }`.
   - Tiers: `1.0` fierce derbies & iconic animosity (North London, Merseyside, North-West, Manchester, Milan, Rome, Derby d'Italia, El Clásico, Der Klassiker, Real Madrid–Atlético, Real Madrid–Bayern, Liverpool–Real Madrid, etc.); `0.75` historic classics & major cross-border rivalries (Arsenal–Man Utd, Arsenal–Chelsea, Chelsea–Liverpool, Liverpool–Man City, Milan–Juventus, Juventus–Napoli, Barcelona–Bayern, Real Madrid–Man City, Barcelona–PSG, Inter–Bayern, etc.); `0.55` regional derbies (Chelsea–Fulham, Juventus–Torino, Crystal Palace–Brighton, Roma–Napoli, Newcastle–Sunderland).
2. **`src/lib/clubs/honours.ts`**:
   - Keyed by club provider ID: `{ ucl: number; otherEuro: number; domesticLeague: number; domesticCup: number }`.
   - Deterministic pure scoring function weighting international cups highest, then domestic leagues, then domestic cups, mapped onto `[0, 1]` via a logarithmic saturation curve (`Math.log1p(rawPoints) / Math.log1p(HONOURS_FULL_POINTS)`) so 15 UCLs doesn't crush 5–7 UCL giants to near-zero while still ranking Real Madrid (1.0) > Milan/Bayern/Liverpool/Barcelona (~0.85–0.92) > Juventus/Inter/Man Utd (~0.75–0.85) > Arsenal/Chelsea/Atletico/Ajax/PSG/Dortmund (~0.55–0.70) > mid-tier clubs (~0.10–0.40) > unlisted clubs (`0`).
   - Covers all current PL, SA, and major CL/European clubs.
3. **`src/lib/clubs/league-stature.ts`**:
   - Static stature map (`DOMESTIC_LEAGUE_STATURE`) for domestic leagues: `PL: 1.0`, `PD: 0.90`, `SA: 0.85`, `BL1: 0.85`, `FL1: 0.70`, `DED: 0.55`, `PPL: 0.55`, plus default `OTHER_DOMESTIC_LEAGUE_STATURE = 0.35` (with Vietnamese league display names for reasons).
   - Static club-to-domestic-league lookup (`CLUB_DOMESTIC_LEAGUE`) for known CL/European clubs so stature is known even when a club's domestic table is unavailable or hasn't been loaded; overridden/supplemented dynamically by any club found in loaded domestic tables.

*Alternative considered:* Scraping Wikipedia/UEFA coefficients at runtime — rejected: violates deterministic scoring, introduces brittle external dependencies, and adds latency.

### D3 — Rate-limit-safe auxiliary domestic standings for Champions League

To supply live domestic positions for CL matches without tripping football-data.org's 10 req/min limit:

- Define `AUXILIARY_DOMESTIC_LEAGUES = ["PD", "BL1", "FL1", "DED", "PPL"] as const` in `src/lib/server/football-data/`.
- `getDomesticStandingIndex(matches, extraTables?)`:
  1. Reuse already-loaded `PL` and `SA` standings whenever available (0 extra provider calls).
  2. Inspect the participating clubs in the CL fixtures being scored and determine which of `PD`, `BL1`, `FL1`, `DED`, `PPL` are actually referenced (via `CLUB_DOMESTIC_LEAGUE`). If no CL matches are being scored (e.g., `/` outside CL matchdays), fetch **zero** auxiliary tables.
  3. Fetch only the needed auxiliary `/competitions/{code}/standings` endpoints (never `/matches` — 1 request per league), cached in the football-data `TtlCache` with `TTL_MS.auxiliaryStandings = 60 * 60_000` (60 minutes).
  4. Issue auxiliary requests with bounded concurrency (max 2 at a time) and **best-effort error swallowing** (logging a warning without throwing): if any auxiliary league fails or hits 429, its clubs simply omit domestic standing and use D1's neutral normalization.
- Result is a compact `ReadonlyMap<number, DomesticStanding>` (`{ position, tableSize, leagueCode }`) passed via an optional `HotnessContext` argument to `scoreMatch` / `rankMatches` / `selectFeatured`.

*Alternative considered:* Pre-fetching all 7 standings on every homepage load — rejected: cold-start homepage would burst 11–14 requests in <1s and immediately hit 429 on the 10 req/min free tier.

### D4 — Server-side LLM translation client & cache isolation

- **Environment configuration (`src/lib/server/env.ts`):**
  - `TRANSLATION_API_KEY` (optional at runtime; lazy-read; never exposed to client or logged).
  - `TRANSLATION_BASE_URL` (optional; defaults to Gemini's OpenAI-compatible endpoint `https://generativelanguage.googleapis.com/v1beta/openai` so free-tier Gemini works out of the box, while OpenAI / OpenRouter / Groq / self-hosted OpenAI-compatible servers work by overriding URL + model).
  - `TRANSLATION_MODEL` (optional; defaults to `gemini-2.5-flash`).
  - `isTranslationConfigured()` helper lets callers skip network requests cleanly when no key is set.
- **HTTP client (`src/lib/server/translation/client.ts`):**
  - Uses Node 24 native `fetch` against `POST ${baseUrl}/chat/completions` with `Authorization: Bearer ${apiKey}`, `cache: "no-store"`, `AbortSignal.timeout(...)`, and `response_format: { type: "json_object" }`. Zero extra LLM SDK dependencies.
  - Translates using a concise football-domain Vietnamese system prompt (keep club/player/stadium names intact, use natural Vietnamese football terms, preserve structure).
- **Separate cache instance (`getTranslationCache()`):**
  - Dedicated `TtlCache` instance (`maxEntries: 1024`, separate `Symbol.for` slot) so translated news items and articles can never evict football-data cache entries.
  - TTL: `24 * 60 * 60_000` (24 hours) for both translated feed item metadata (`tr:meta:${item.id}`) and translated full articles (`tr:article:${item.id}`).
  - Single-flight coalescing prevents duplicate LLM bills during concurrent loads.

*Alternatives considered:*
- *Adding `openai` or `@google/genai` SDK* — rejected: unnecessary dependency weight when the app only needs one `POST /chat/completions` JSON call; direct `fetch` is trivially mockable in Vitest, matching `football-data/client.ts`.
- *Translating on the client via an open `/api/translate` endpoint* — rejected: risks unauthenticated abuse of the server's LLM quota and adds client round-trips. Keeping translation inside Server Components bound to known RSS items prevents arbitrary translation abuse.

### D5 — News feed translation pipeline (non-blocking, post-filter)

- Add `language: "en" | "it" | "vi"` to `NewsSource` in `src/lib/server/news/sources.ts`.
- Extend `NewsItem` in `src/lib/domain/types.ts`:
  - `articleKey: string` (deterministic 16-char base64url SHA-256 hash of `item.id` — safe for URL paths)
  - `language: "en" | "it" | "vi"`
  - `originalTitle: string`
  - `translated: boolean` (true when `title` / `summary` are Vietnamese translations of a foreign source)
- **Order of operations in `getNews(league)`:**
  1. Fetch/parse RSS feeds (15-min TTL cache, unchanged).
  2. Run `toNewsItem` (`categorizeArticle`, `matchClubs`) and `belongsToLeague` on the **original** text so club aliases and category keywords never break due to translation variations.
  3. Select the items eligible for display (capped per source via `buildNewsFeed` / union with match-relevant fresh items, or up to a bounded cap e.g. 50 items per league) so general feeds do not waste tokens on discarded items.
  4. For items with `language !== "vi"`: check `getTranslationCache()` per `tr:meta:${item.id}`; send only cache misses in batches of up to 15 items (max 2 concurrent batches, 12s timeout) to the LLM translator; store each translated `{ titleVi, summaryVi }` in cache.
  5. On missing key, timeout, malformed JSON, or provider error: log warning (no secrets), return original `title`/`summary` with `translated: false`. The feed never fails because translation failed.

### D6 — In-app Vietnamese full-article reader (SSRF-safe, XSS-safe, graceful fallback)

- **Route & URL contract:**
  - New route `/tin-tuc/[league]/bai-viet/[key]` (`src/app/tin-tuc/[league]/bai-viet/[key]/page.tsx`) wrapped in `<Suspense>` with a Vietnamese loading skeleton.
  - `routes.ts`: add `article: "bai-viet"` segment, `paths.article(league, articleKey)`, and parse `/tin-tuc/[league]/bai-viet/[key]` as `section: "article"` (mapped to active nav tab `"news"` in `activeSectionOf`).
  - `NewsFeedList` and `MatchNews`: headline links to `paths.article(league, item.articleKey)`; each card also renders a secondary safe outbound `"Bài gốc"` link (`target="_blank" rel="noopener noreferrer"`).
- **Server-side article lookup & SSRF defense (`src/lib/server/news/article-loader.ts`):**
  1. Resolve `articleKey` by calling `getNews(league)` and finding the exact `NewsItem` whose `articleKey === key`. If not found → `notFound()` (404). No user-controlled URL is ever accepted.
  2. Fetch `item.link` server-side with `USER_AGENT`, `timeoutMs = 10_000`, `maxBytes = 2 MB`, manual redirect limit (max 3 redirects, rejecting non-`http(s):` or private/loopback/link-local hostnames on every hop).
  3. Extract main article content using **`@mozilla/readability`** + **`linkedom`** (pure JS, fast on serverless, no `jsdom` overhead). Convert the extracted DOM into a sanitized flat array of structured blocks: `ArticleBlock = { type: "p" | "h2" | "blockquote"; text: string }`. Never pass raw HTML to React.
  4. Quality gate: require at least 200 characters of extracted text and reject obvious paywall/cookie-wall/bot-challenge boilerplate patterns. Cap total extracted text at 14,000 characters (setting `truncated: true` if clipped, so reader notes the rest is on the publisher's site).
  5. If `item.language === "vi"`: return extracted Vietnamese blocks directly (`status: "ok"`, `translated: false`).
  6. If `item.language !== "vi"`: translate title + blocks via the LLM translator (25s timeout) and cache the full `TranslatedArticle` in `getTranslationCache()` for 24h.
- **Typed degraded states (never blank/500):**
  - `status: "ok"` → full Vietnamese paragraphs, original title caption (if translated), `"Đã dịch tự động sang tiếng Việt"` note, publisher attribution, publication time, and prominent `"Đọc bài gốc tại {source.name}"` link (`target="_blank" rel="noopener noreferrer"`).
  - `status: "extraction_failed"` → Vietnamese notice explaining the publisher blocked or restricted automatic extraction (paywall/bot protection/network), showing the item's translated (or original) headline & summary plus a prominent button to read the original article.
  - `status: "translation_unavailable"` → Vietnamese notice explaining automatic translation is not configured or temporarily unavailable, showing the headline & summary plus a prominent button to read the original article.

*Alternatives considered:*
- *Regex HTML stripping instead of Readability* — rejected: news pages (BBC, Sky, Independent, Football Italia, TMW) are packed with navbars, related-story carousels, cookie banners, and footers; Readability cleanly isolates the article body.
- *`jsdom` instead of `linkedom`* — rejected: `jsdom` is heavy and slow on cold serverless starts (already a devDependency for Vitest only); `linkedom` is lightweight and designed for server-side DOM parsing.
- *Streaming partial translation chunks to the browser* — rejected: adds client complexity and prevents clean whole-article caching; `<Suspense>` with a clear loading state + 24h cache is simpler and aligns with every other page in the app.

## Risks / Trade-offs

- **[Publisher bot walls / paywalls on full-article fetch]** (e.g., Evening Standard, The Independent, Sky Sports may block non-browser user agents or show consent walls on HTML pages even when their RSS feed is open) → Mitigated by the extraction quality gate and `status: "extraction_failed"` fallback view with headline, summary, and prominent link to the original article; feed headline/summary translation still works independently.
- **[football-data.org 10 req/min limit on cold start with CL fixtures]** → Mitigated by lazy-loading only the auxiliary leagues present in active CL fixtures, reusing PL/SA standings, 60-minute cache TTL, max-2 concurrency, and non-fatal degradation if any auxiliary request fails or hits 429.
- **[Serverless per-instance cache resets on Vercel Hobby]** → Same known platform trade-off as MVP F2; per-instance 24h translation cache handles bursts on warm instances while cold instances re-translate on demand. Future KV/Vercel Data Cache migration drops directly behind `TtlCache`.
- **[LLM latency or malformed JSON responses]** → Mitigated by strict timeouts (12s feed batch, 25s full article), schema validation on parsed LLM JSON, per-item cache so partial successes aren't lost, and fallback to original text / degraded reader notice.
- **[Curated static honours/rivalry data drifts across seasons]** → Mitigated by documenting data sources and update cadence in `docs/hotness.md` and pinning constants/structures with unit tests (annual off-season review).
- **[RSS article rotation drops an old bookmarked reader URL]** → Because `articleKey` resolves against active cached feeds for SSRF safety, once an article ages out of its RSS feed its reader URL returns 404. Acceptable for a 7-day news hub; documented clearly.
- **[Copyright / attribution sensitivity of in-app full-article translation]** → Explicitly requested by the user and reflected as a breaking spec change in `football-news`; mitigated by prominent publisher attribution, clear "automated Vietnamese translation" disclosure, and direct outbound link to the original page on every reader screen.

## Migration Plan

1. Add new optional env vars (`TRANSLATION_API_KEY`, `TRANSLATION_BASE_URL`, `TRANSLATION_MODEL`) to `.env.example` and configure `TRANSLATION_API_KEY` (and optional base URL/model) in `.env.local` and Vercel project settings (Production + Preview).
2. Add lightweight production dependencies `@mozilla/readability` and `linkedom` (verified against Context7/npm during apply).
3. Deploy via standard GitHub PR → CI (`typecheck`, `lint`, `test`, `build`) → Vercel auto-deploy on merge to `main`.
4. **Zero-downtime without translation key:** If deployed before `TRANSLATION_API_KEY` is added to Vercel, the enriched hotness model works immediately and the news section gracefully serves untranslated feeds and reader fallbacks until the key is configured.
5. **Rollback:** Revert the merge commit; no persistent database or schema migration is involved.
