# football-news Specification

## Purpose

Aggregates hot news articles and match-related analysis or predictions from public sources and surfaces them beside the matches they are about.

## Requirements

### Requirement: News feed per league
The app SHALL show a news feed per league listing recent articles with headline, source name, publication time, and a link to the original article.

#### Scenario: Opening the league news tab
- **WHEN** the user opens the news feed for a league
- **THEN** recent articles are listed newest-first with headline, source, time, and outbound link

### Requirement: Match-related news
The match detail view SHALL list recent articles that mention either participating club, newest first, capped at a bounded number of items.

#### Scenario: Articles exist for both clubs
- **WHEN** the user opens a match detail view and recent articles mention either club
- **THEN** those articles are listed newest-first on the match page

#### Scenario: No related articles
- **WHEN** no recent article mentions either club
- **THEN** the match page shows an empty state instead of unrelated articles

### Requirement: Predictions and analysis items are labeled
Articles or items that are match predictions, previews, or pundit analysis SHALL be visually distinguished from plain news, and every item SHALL carry its source's name.

#### Scenario: Preview article in match news
- **WHEN** a listed item is a pre-match prediction or preview
- **THEN** it is displayed with a prediction/analysis label and its source name

### Requirement: Freshness window
The news feed SHALL prioritize articles published within the last 7 days and SHALL display the age of each item in Vietnamese relative time.

#### Scenario: Article older than the window
- **WHEN** an article is older than 7 days but still listed
- **THEN** its displayed age makes the staleness apparent (e.g. "2 tuần trước")

### Requirement: Outbound links are safe and attributed
Every article link SHALL open in a new tab, link to the original publisher, and never re-host the article body inside the app.

#### Scenario: Following an article
- **WHEN** the user clicks an article headline
- **THEN** the original publisher's page opens in a new tab
