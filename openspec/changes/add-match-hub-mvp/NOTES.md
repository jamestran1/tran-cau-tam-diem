# Change notes — add-match-hub-mvp

Written while the change was applied, 6–7 December 2026. One line per spec scenario: either what
was checked and how, or a follow-up it is covered by. Follow-ups are numbered and listed at the end.

## Production

- Repository: https://github.com/jamestran1/tran-cau-tam-diem (`main`, public). CI on every pull
  request and on every push to `main`; every real run was green, and a probe with a type error was
  red.
- Vercel project `jamestran1s-projects/tran-cau-tam-diem`, Hobby plan, Node 26.x, region `iad1`,
  created with `vercel link`. `FOOTBALL_DATA_API_KEY` is stored as a Secret for all three
  environments.
- Production URL: https://tran-cau-tam-diem.vercel.app
- First pull request after the repository was connected: #2, preview at
  `tran-cau-tam-diem-git-docs-deploy-notes-jamestran1s-projects.vercel.app`. It answers with a
  redirect to Vercel's login unless the caller is the project owner.

## Spec scenarios

### app-platform

| Scenario | Result | Evidence |
| --- | --- | --- |
| A type error is pushed | CI fails. Blocking the deployment needs branch protection (F1). | Run 47700323754 on a probe branch with `const CI_PROBE: number = "not a number"`: both jobs failed at `npm run typecheck` with `TS2322`, later steps skipped. |
| Opening on a phone | Holds | 20 route × viewport checks at 360 px and 1280 px: `scrollWidth === clientWidth`, no element past the viewport. |
| Match list rendering | Holds | `EmblemsEverywhere.test.tsx`: both crests and the league logo on every schedule row, hotness entry, standings row, leaderboard row and the club page. |
| Crest image missing | Holds | `Emblem.test.tsx` with a failing address; in a browser with a real 404: crest replaced by the badge `IPS` in the club's colours, league logo by the badge `PL`. |
| Inspecting the browser traffic | Holds | On production: every page and all 15 client assets were fetched and searched for the key — not present — and for the provider's API host, which is in none of them; the pages make no request to it. Same result on the local build. |
| Burst of concurrent page loads | Holds in unit tests; see F2 | `cache.test.ts`: N concurrent calls make one upstream request; a 429 serves the stale payload. |
| Merging to main | Holds | PR #2 was merged at 01:12 UTC. Within a minute Vercel had built and deployed the merged commit and moved `tran-cau-tam-diem.vercel.app` to it, with no manual step. |
| Opening a feature-branch preview | Holds; see F11 | PR #2 got a preview URL for its own build, and it served the app (title, 10 matches, 19 crests) when fetched as the owner. |

### match-schedule

| Scenario | Result | Evidence |
| --- | --- | --- |
| User opens a matchweek | Holds | Each league lists its 10 matches of the round with clubs, kickoff, status and score; compared with the provider in task 3.1. |
| Matchweek with no data | Holds in unit tests | `LiveMatchList.test.tsx` renders "Chưa có lịch thi đấu cho vòng này". The provider has published all 38 rounds, so no real empty round exists mid-season. |
| Mid-week visit during an active round | Holds | Opening the schedule lands on "Vòng 14 (hiện tại)" for Serie A and "Vòng 15 (hiện tại)" for the Premier League. |
| Late kick-off in England | Holds | `time.test.ts`: 20:45 UK shows as 03:45 (+1 ngày). Real rows carry "+1 ngày" for evening kickoffs. |
| Goal happens while the page is open | Holds | Milan – Parma with the page open for the whole second half: 111 polls exactly 30 seconds apart, and the row changed from 0–0 to 1–0 by itself between 21:31 and 21:32 UTC. Also `use-live-matches.test.tsx`. |
| Match finishes while the page is open | Holds | Same page: at 21:45:35 UTC the row turned "Hết trận" with 1–0 kept, the live note disappeared, and no poll followed the last one at 21:45:31 (checked 4½ minutes later). Also `use-live-matches.test.tsx`: "stops polling once the final whistle blows". |
| Opening a finished match | Holds | Bologna 1–0 Roma: final score, half-time result, kickoff in Vietnamese and local time, venue, both clubs with links. |
| Provider outage | Holds | `cache.test.ts`, `use-live-matches.test.tsx` (last known scores kept when a poll fails); rehearsed with the development override in task 3.5. A production build without the key shows "Không thể hiển thị dữ liệu — Chưa cấu hình khóa truy cập" with a retry button, never a blank page. |

### match-hotness

| Scenario | Result | Evidence |
| --- | --- | --- |
| Matchweek with several matches | Holds | `hotness.test.ts`; the page lists the round's 10 matches with their scores. |
| High-stakes match / Low-stakes match | Holds | `HotnessRanking.test.tsx`, `hotness.test.ts`: "Nhất định phải xem" / "Đáng xem" / "Xem cho vui". |
| Two title contenders meet | Holds | `hotness.test.ts`: the title race and table positions are cited. |
| Mid-table match with hot form | Holds | `hotness.test.ts`: recent form is cited. |
| Inputs change before kickoff | Holds | Scores are pure functions of the standings and results loaded for each request; nothing is stored. |
| Recomputing an unchanged matchweek | Holds | `hotness.test.ts` for determinism; `docs/hotness.md`, whose constants a test compares with the code. |

### league-stats

| Scenario | Result | Evidence |
| --- | --- | --- |
| Opening standings after a round | Holds | 20 clubs with every column and form badges; compared with the provider in task 5.1. |
| Positions change after a round | Holds | The provider's table is loaded on each request (cached 5 minutes). |
| Viewing a mid-table club | Holds | The club page shows position, totals, clean sheets, form, crest (Ipswich Town checked). Squad and club colours are not shown (F8). |
| Browsing top scorers / assist leaders | Holds | `leaderboard.test.ts` for the order; pages `/vua-pha-luong/{league}/pha-luoi` and `/kien-tao`. |
| Leaderboard loaded from cache | Holds | `LeaderboardTable.test.tsx`: the "Cập nhật lần cuối" indicator. |

### football-news

| Scenario | Result | Evidence |
| --- | --- | --- |
| Opening the league news tab | Holds | 40 Premier League and 28 Serie A articles, newest first, each with source, age and outbound link. |
| Articles exist for both clubs | Holds | Ipswich – Newcastle listed the day's articles about Newcastle, newest first, at most five. |
| No related articles | Holds | Seen with real feeds on Bologna – Roma: "Chưa có bài viết nào trong 7 ngày nhắc tới Bologna FC 1909 hoặc AS Roma."; also `MatchNews.test.tsx`. |
| Preview article in match news | Holds | Label and source on every item; `NewsFeedList.test.tsx`, checked in the browser in task 6.3. |
| Article older than the window | Holds | `news.test.ts` ("2 tuần trước"); older articles are listed under "Tin cũ hơn 7 ngày". |
| Following an article | Holds | Every link is `target="_blank" rel="noopener noreferrer"` to the publisher; the publisher's page opened in a new tab in task 6.3. |

## Follow-ups

- **F1 — Branch protection.** Vercel deploys every push to `main` without waiting for CI, and a lint
  error alone would deploy. Requiring the `Node 24` and `Node 26` checks before a merge is a
  repository setting the owner has to turn on.
- **F2 — Cache on serverless.** The provider cache is in the memory of each serverless instance.
  Under load Vercel runs several instances, each asking the provider on its own, so the free tier's
  10 requests a minute can still be reached; the pages then show cached data with a warning. No load
  test was run. In the first half hour after going live the runtime log held one
  `Provider request timed out`; six smoke passes in the following minutes were clean. A shared
  store (Vercel Data Cache or KV) would remove the risk.
- **F3 — News matching is keyword-based.** Labels come from headline keywords, feeds are public and
  unstable, and a city name can be mistaken for a club (Roma, Milano, Como). The source list lives in
  `src/lib/server/news/sources.ts`.
- **F4 — Light scheme seen by simulation.** The in-app browser cannot switch colour scheme, so the
  light theme was checked by injecting its variables and by measuring every text-on-surface pair
  (`src/app/globals.test.ts`). A look at a real device in light mode is still worthwhile.
- **F5 — `npm audit` reports one high advisory:** `zod < 4.6.6` under the devDependency
  `lsp-mcp-server`. It is editor tooling, never bundled; dropping it from the project removes the
  warning.
- **F6 — `npm ci` prints peer-dependency warnings** from `eslint-config-next@16.5.0`, whose plugins
  declare support up to ESLint 9 or 10. Harmless; upstream.
- **F7 — Live detail is estimated.** The provider gives no match minute, so "khoảng 46′" is computed
  from the kickoff, and scores are polled only while the tab is visible.
- **F8 — Club page scope.** It shows no squad list and does not name the club's colours.
- **F9 — The provider is late with the final whistle.** Milan – Parma stayed "Đang diễn ra
  khoảng 90′" until the provider reported the end, and the page kept polling until then. A match
  still reported in play well past its expected end could say that it is waiting for the result.
- **F10 — Region.** The project runs in `iad1` (US East), Vercel's default. The readers are in
  Vietnam, where Singapore would be closer. Left as it was.
- **F11 — Previews need a Vercel login.** Vercel Authentication protects every URL except the
  production domains, so a pull request's preview is readable by the project owner only. It can be
  turned off in *Settings → Deployment Protection*.
- **F12 — `vercel curl` changes the project.** Used to fetch a protected preview, it adds a
  "Protection Bypass for Automation" secret that stays until revoked, and revoking it through the
  API needs the secret itself (`PATCH /v1/projects/{id}/protection-bypass` with
  `revoke: { secret, regenerate: false }`). The one added here was revoked. `vercel link` also
  appends `VERCEL_OIDC_TOKEN` to `.env.local` and a `.env*` line to `.gitignore`; both were undone.
