# Proposal

## Why

Fans following the Premier League and Serie A piece together fixtures, live scores, standings, player form, and news from several sites, and still have to guess which match is actually worth watching. A single hub that shows each matchweek's matches, ranks them by "hotness", and explains the verdict — in Vietnamese, for the repo owner's audience — turns "what should I watch tonight?" into one page. The repo (`tran-cau-tam-diem`) is empty today and free-tier hosting keeps running cost at zero.

## What Changes

This is a greenfield MVP. Everything below is new:

- TypeScript web app covering the Premier League and Serie A (current season, 2026/27), UI copy in Vietnamese.
- Matchweek schedule and results for both leagues, with in-play score updates for live matches.
- A per-matchweek "hotness" ranking of matches plus a worth-watching verdict per match (drivers such as title race, form, table proximity, scoring rates).
- League tables, team statistics, and player records for the current season (goals, assists, cards, appearance counts).
- Official club crests and league logos rendered wherever a club, league, or match appears.
- Match-related hot news aggregated from public sources, with pundit picks / pre-match predictions.
- App published from GitHub (`github.com/jamestran1/tran-cau-tam-diem`) to a free hosting tier (recommended: Vercel Hobby; fallback: Cloudflare Pages).

Out of scope for this MVP: other leagues, user accounts, notifications, betting odds, video highlights.

## Capabilities

### New Capabilities

- `match-schedule`: browsing fixtures, results, and live scores per league and matchweek; the match detail view.
- `match-hotness`: computing and displaying the hotness ranking of a matchweek's matches and the per-match worth-watching verdict with its reasons.
- `league-stats`: league standings, team season statistics, and player season records.
- `football-news`: aggregating and showing hot news articles and predictions related to matches.
- `app-platform`: the TypeScript app shell, branding assets (club crests, league logos), and the repo-to-hosting deploy pipeline.

### Modified Capabilities

(none — no existing specs; this is the project's first change.)

## Impact

- **Code**: entire repository is new; no existing code is affected.
- **External APIs**: football-data.org v4 free tier (includes both PL and Serie A, 10 req/min — requires server-side caching and the API key never reaching the browser); news via public RSS feeds.
- **Infrastructure**: GitHub repo `jamestran1/tran-cau-tam-diem` (to be initialized), CI deploy to Vercel/Cloudflare free tier with one preview URL per push.
- **Assumptions recorded**: season 2026/27; UI copy in Vietnamese with entity names kept in Latin script; crest/logo URLs come from the data provider with an initials-based fallback when missing.
