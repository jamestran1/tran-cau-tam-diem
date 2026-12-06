# Tasks

## 1. Repo and app scaffold

- [x] 1.1 Initialize git in the repo root, add `.gitignore` (node, next, env), and verify `git status` shows a clean tree after the first commit
- [x] 1.2 Scaffold the Next.js (App Router) + TypeScript app in the repo root, and verify `npm run dev` serves the default page and `npx tsc --noEmit` passes
- [x] 1.3 Add Tailwind CSS, ESLint, and the `FOOTBALL_DATA_API_KEY` env wiring (`.env.local` git-ignored, documented in README); verify lint and a build pass
- [x] 1.4 Create the domain type module (League, Club, Match, Standing, PlayerRecord, NewsItem) and verify `tsc --noEmit` still passes with it imported into a placeholder page

## 2. Provider layer (football-data.org)

- [x] 2.1 Implement the provider client (fixtures per matchweek, standings, scorers, club/competition images) reading only from the server env; verify a script/route handler logs typed data for one PL matchweek with the real key
- [x] 2.2 Add the in-memory cache with single-flight coalescing and per-key TTLs from design D4 (45 s live fixtures, 5 min standings/fixtures, 1 h scorers) plus stale-on-429; verify with unit tests that N concurrent calls trigger exactly one upstream fetch and that a 429 serves the stale payload
- [x] 2.3 Record provider fixture JSON samples under `tests/fixtures/` and verify the mapping to domain types is covered by unit tests (status codes, scores, crests, goals/assists fields)

## 3. Match schedule

- [x] 3.1 Build the league + matchweek selection and match list (clubs, crest, status, score); verify manually against the provider's site for the same matchweek and with a unit test on the empty-matchweek state
- [x] 3.2 Implement current-matchweek defaulting and fixed-UTC+7 kickoff formatting (with next-day indicator); verify unit tests covering a 20:45 UK kickoff rendering as 03:45 (+1 day) Vietnam time
- [x] 3.3 Build the match detail view (status, score, kickoff, venue, matchweek, both crests, links to each club's season context); verify navigation from the list renders all fields for a finished match
- [x] 3.4 Add the `/api/matches/live` route and the client polling hook (30 s, only while a match in view is in play, stops otherwise); verify with a stubbed live fixture that the score updates without reload and polling stops after the final whistle
- [x] 3.5 Implement degraded states (cached data + stale notice + retry on provider outage; empty state when no fixtures); verify by pointing the client at an unreachable host in a dev flag

## 4. Hotness engine

- [x] 4.1 Implement the scoring module (factors and weights per design D6, derby/rivalry map for both leagues) as pure functions; verify unit tests cover title-race boost, form boost, proximity, derby flag, and the 0–100 bounds
- [x] 4.2 Write `docs/hotness.md` explaining factors, weights, and tier cut-offs; verify the documented constant names match the code
- [x] 4.3 Build the matchweek ranking UI (ordered list, score badges, verdict tiers "Nhất định phải xem" / "Đáng xem" / "Xem cho vui", reason chips in Vietnamese); verify a seeded matchweek renders deterministically on reload and cites the expected reasons for a 1st-vs-2nd fixture

## 5. Standings and player records

- [x] 5.1 Build the league table (all columns incl. form string and crests); verify against the provider's standings for the same matchweek
- [x] 5.2 Build the club season summary view (played, W/D/L, goals, clean sheets, form, league position); verify one club's numbers match the provider's team data
- [x] 5.3 Build goals and assists leaderboards with player name, club crest/name, position, and to-date numbers; verify ordering and the last-refreshed indicator against a cached load

## 6. News and predictions

- [x] 6.1 Implement server-side RSS fetching/parsing with the freshness window and 15-min cache; verify a dev route returns parsed items with headline, source, timestamp, link
- [x] 6.2 Implement club alias matching (curated alias lists per club) and match-related news on the match detail view (bounded, newest-first, empty state when nothing matches); verify with fixture articles that only alias-matching articles are attached and no-alias articles are not
- [x] 6.3 Build the league news feed and the prediction/analysis labeling (badge + source name, Vietnamese relative ages, new-tab outbound links); verify labels and link behavior in the browser

## 7. Branding and app shell

- [x] 7.1 Build the `<Crest>` component with provider-image loading and initials-badge fallback (club color map for all 40 clubs); verify the fallback renders when an image URL 404s (unit test with a bad URL) and that every match/list/table entry shows crests plus the league logo
- [x] 7.2 Apply the responsive Vietnamese shell (navigation across schedule, ranking, standings, scorers, news); verify no horizontal scrolling at 360 px width and that copy renders in Vietnamese

## 8. CI, GitHub, and deployment

- [x] 8.1 Add the GitHub Actions workflow (`tsc --noEmit`, lint, `next build`) on PRs; verify it runs green on a throwaway PR (or workflow_dispatch) against the pushed repo
- [ ] 8.2 Push the app to `github.com/jamestran1/tran-cau-tam-diem` (main branch); verify the repo renders with the app's README (setup, env, deploy notes)
- [ ] 8.3 Import the repo into Vercel (Hobby), set `FOOTBALL_DATA_API_KEY`, deploy production; verify the HTTPS URL loads with real data, a crest renders, and a PR opened afterwards gets a working preview URL
- [ ] 8.4 Run an end-to-end smoke pass against production (schedule, ranking, standings, scorers, news, one live window if timed luckily) and record any follow-ups in the change notes; verify every spec scenario either holds or a follow-up is filed

## Workflow follow-up

- Archive the change (`openspec archive add-match-hub-mvp`) after review, so specs move into `openspec/specs/`.
- Revisit Cloudflare Pages fallback only if Vercel Hobby limits are hit.
