# Spec Delta

## ADDED Requirements

### Requirement: Feed headlines and summaries are translated to Vietnamese
The server tier SHALL translate headlines and summaries of non-Vietnamese feed articles into natural Vietnamese football terminology and cache the results; articles from Vietnamese-language sources SHALL be shown verbatim without translation, and translation unavailability SHALL fall back to the original text rather than hiding articles.

#### Scenario: Foreign-language feed items are translated
- **WHEN** the user opens the Premier League or Serie A news feed with the translation provider configured
- **THEN** headlines and summaries from English and Italian sources are shown in Vietnamese while preserving official club and player names

#### Scenario: Vietnamese-language feed items are preserved
- **WHEN** the news feed includes articles from Vietnamese-language sources
- **THEN** those articles are displayed in their original Vietnamese without invoking the translation provider

#### Scenario: Translation provider unavailable or unconfigured
- **WHEN** the translation API key is missing or the translation provider fails while loading the feed
- **THEN** the feed still renders the articles with their original headlines and summaries instead of failing the page

### Requirement: In-app Vietnamese full-article reader
Opening a news item SHALL navigate to an in-app reader view that fetches and extracts the article body on the server, translates non-Vietnamese content into Vietnamese via the server-side translation provider, caches the translated result, and presents the full translated article with publisher attribution, publication time, and a link to the original article.

#### Scenario: Reading a foreign-language article in Vietnamese
- **WHEN** the user clicks a translated English or Italian article in the news feed or match detail view
- **THEN** the app opens an in-app reader page displaying the translated Vietnamese headline, full translated article paragraphs, publisher name, publication time, and an outbound link to the original article

#### Scenario: Reading an already-Vietnamese article in-app
- **WHEN** the user opens an article from a Vietnamese-language source in the in-app reader
- **THEN** the app displays the extracted Vietnamese article content without invoking translation, alongside publisher attribution and the outbound link to the original article

### Requirement: Graceful fallback when article extraction or translation fails
If fetching or extracting the publisher's article body fails (such as bot blocking, paywall, timeout, or unsupported markup) or the translation service is unavailable, the in-app reader SHALL still render cleanly with a Vietnamese notice explaining the limitation, the available headline and summary, and a prominent outbound link to read the original article.

#### Scenario: Publisher blocks extraction or requires subscription
- **WHEN** the user opens an article whose publisher returns a paywall, bot challenge, or HTTP error to the server fetcher
- **THEN** the reader page displays a Vietnamese notice explaining that the full text cannot be fetched automatically, shows the article's headline and summary, and provides a prominent link to open the original page

#### Scenario: Full-article translation fails after extraction
- **WHEN** the article body is extracted but the translation provider times out, returns an error, or is unconfigured
- **THEN** the reader page displays a Vietnamese notice that automatic translation is temporarily unavailable and provides a prominent link to the original article instead of a blank or broken page

### Requirement: Article fetching is restricted to known feed items
The server-side article fetcher SHALL only retrieve URLs matching articles returned by the app's configured RSS feeds and SHALL reject unknown, arbitrary, or non-HTTP(S) URLs while enforcing strict download size and request timeout limits.

#### Scenario: Requesting an unknown or arbitrary article identifier
- **WHEN** a client navigates to the reader route with an article identifier that does not match any known item from the configured feeds
- **THEN** the app responds with a not-found state without issuing an outbound fetch to an untrusted URL

## MODIFIED Requirements

### Requirement: News feed per league
The app SHALL show a news feed per league listing recent articles with Vietnamese headline and summary (falling back to original text if translation is unavailable), source name, publication time, a link to the in-app reader view, and an outbound link to the original article.

#### Scenario: Opening the league news tab
- **WHEN** the user opens the news feed for a league
- **THEN** recent articles are listed newest-first with Vietnamese headline, source, time, link to read in-app, and outbound link to the original publisher

### Requirement: Match-related news
The match detail view SHALL list recent articles that mention either participating club, newest first, capped at a bounded number of items, with Vietnamese-translated headlines and links to open the in-app Vietnamese reader view.

#### Scenario: Articles exist for both clubs
- **WHEN** the user opens a match detail view and recent articles mention either club
- **THEN** those articles are listed newest-first on the match page with Vietnamese headlines and links to read them in-app

#### Scenario: No related articles
- **WHEN** no recent article mentions either club
- **THEN** the match page shows an empty state instead of unrelated articles

### Requirement: Outbound links are safe and attributed
Every article displayed in the feed, match news, or in-app Vietnamese reader SHALL visibly attribute its original publisher by name and provide a safe outbound link that opens the original publisher's page in a new tab without leaking referrer information.

#### Scenario: Following an article
- **WHEN** the user clicks the original-article link on a feed item or inside the in-app reader
- **THEN** the original publisher's page opens in a new tab with safe link attributes
