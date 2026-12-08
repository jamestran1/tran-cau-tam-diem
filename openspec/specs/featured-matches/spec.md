# featured-matches Specification

## Purpose

Surfaces the matches worth watching the moment a visitor lands, across every covered competition, so the hottest football is visible without any navigation.

## Requirements

### Requirement: Featured strip on the homepage
The app's root URL SHALL render a featured strip immediately, with no redirect and no interaction, listing every currently live match plus the hottest upcoming fixtures kicking off within the next 48 hours across all covered competitions, bounded by a configured maximum number of entries.

#### Scenario: Landing on a midweek evening
- **WHEN** the visitor opens the site while a Champions League match is in play and Premier League and Serie A fixtures kick off the same evening
- **THEN** the strip lists the live match and the hottest of that evening's fixtures with verdicts, without any navigation

#### Scenario: Nothing scheduled within the window
- **WHEN** no covered competition has a live match or a fixture kicking off within the next 48 hours
- **THEN** the strip shows the nearest upcoming fixtures with a note explaining they are beyond the window, instead of an empty page

#### Scenario: Match day with more fixtures than slots
- **WHEN** the number of qualifying fixtures exceeds the strip's maximum
- **THEN** the entries with the highest hotness scores are shown and the overflow is left to the competition schedules

### Requirement: Featured entry shows match context
Each featured entry SHALL show both clubs with crests, the competition's name and logo, kickoff in Vietnam time, status and score where applicable, the hotness verdict with its reasons, and a link to that match's detail view.

#### Scenario: Reading one entry of the strip
- **WHEN** a featured entry is displayed
- **THEN** it names both clubs with their crests and competition, shows kickoff in Vietnam time with status and score where applicable, gives the verdict with reasons, and links to the match detail view

### Requirement: Live-first, hotness-ranked order
The strip SHALL order its entries with live matches first (earliest kickoff first), followed by upcoming matches in descending hotness order, ties broken by the earlier kickoff.

#### Scenario: Two live matches and several upcoming
- **WHEN** two matches are in play and six upcoming matches are within the window
- **THEN** the two live matches are listed first and the upcoming entries follow in descending hotness order

### Requirement: Live scores update without reload
While a featured match is in play, its score and status SHALL update on the homepage at least once per minute without a manual reload.

#### Scenario: Goal happens while the homepage is open
- **WHEN** a featured match is in play and a goal is scored
- **THEN** the score shown in the strip updates within one minute without the visitor reloading

#### Scenario: Featured match finishes while the homepage is open
- **WHEN** an in-play featured match ends
- **THEN** its entry shows the finished status and final score, and stops updating

### Requirement: Graceful degradation per competition
If one covered competition's data cannot be fetched, the strip SHALL still be built from the remaining competitions, with a stale-data or unavailability notice for the affected one and a retry control; it SHALL never render blank.

#### Scenario: Provider fails for one competition
- **WHEN** the data provider is unreachable for the Champions League but answers for the two leagues
- **THEN** the strip lists Premier League and Serie A matches and shows a notice that Champions League data is unavailable, with a retry control
