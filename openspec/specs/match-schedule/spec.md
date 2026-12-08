# match-schedule Specification

## Purpose

Lets fans browse Premier League and Serie A fixtures, results, and live scores by matchweek, and open a match detail view with kickoff context.

## Requirements

### Requirement: Browse matches by league and matchweek
The app SHALL list every match of the selected competition — Premier League, Serie A or Champions League — for the selected round, showing both clubs, kickoff date and time, match status, and the score for matches that have started or finished. For a cup competition, a round is either a league-phase matchday or a knockout round; knockout matches SHALL be grouped under their round's name, and each leg of a two-legged tie SHALL be listed as its own match.

#### Scenario: User opens a matchweek
- **WHEN** the user selects a league and a matchweek
- **THEN** all matches of that league and matchweek are listed with clubs, kickoff, status, and score where applicable

#### Scenario: Matchweek with no data
- **WHEN** the selected matchweek has no fixtures published yet
- **THEN** the app shows an explanatory empty state instead of an error

#### Scenario: Knockout round is published
- **WHEN** the user opens a Champions League round after the provider has published its knockout matches
- **THEN** those matches are listed under the round's name with clubs, kickoff, status, and score, each leg listed separately

### Requirement: Default to the current matchweek
When the user opens the schedule without choosing a matchweek, the app SHALL show the competition's current or nearest upcoming round: the current league-phase matchday for a cup in its league phase, and the nearest round with fixtures once knockout matches exist.

#### Scenario: Mid-week visit during an active round
- **WHEN** the user opens the schedule while a matchweek is in progress
- **THEN** that in-progress matchweek is shown by default

#### Scenario: Cup between league phase and knockout
- **WHEN** the Champions League league phase is finished but no knockout match is published yet
- **THEN** the schedule defaults to the last league-phase matchday instead of an error

### Requirement: Show kickoff times in Vietnam time
All kickoff times SHALL be displayed in the Asia/Ho_Chi_Minh timezone alongside the original local date if the two fall on different days.

#### Scenario: Late kick-off in England
- **WHEN** a match kicks off at 20:45 UK time
- **THEN** the app shows the equivalent 03:45 (next day) Vietnam time

### Requirement: Live score updates during play
While a match is in play, its score SHALL update automatically without a manual page reload, at least once per minute while the page is open.

#### Scenario: Goal happens while the page is open
- **WHEN** a listed match is in play and a goal is scored
- **THEN** the score shown updates within one minute without the user reloading

#### Scenario: Match finishes while the page is open
- **WHEN** an in-play match ends
- **THEN** its status changes to finished and the final score remains displayed

### Requirement: Match detail view
The app SHALL provide a match detail view showing status, score, kickoff time, venue, matchweek, both clubs with their crests, and navigation to each club's season context.

#### Scenario: Opening a finished match
- **WHEN** the user opens a finished match
- **THEN** the detail view shows the final score, venue, kickoff, and both clubs

### Requirement: Graceful degradation when data is unavailable
If match data cannot be fetched, the app SHALL show a retry action and the last successfully loaded data where available, never a blank screen.

#### Scenario: Provider outage
- **WHEN** the data provider is unreachable
- **THEN** the schedule shows cached data with a stale-data notice and a retry control

### Requirement: Covered competitions are configuration-driven
The set of covered competitions SHALL be defined in competition configuration covering each competition's identity, format (league or cup) and provider code, and adding a competition the provider's API plan can read SHALL require no changes to page or component code.

#### Scenario: A new competition is configured
- **WHEN** a competition supported by the provider's plan is added to the configuration
- **THEN** it appears in the competition switch and every section works for it without code changes

#### Scenario: A configured competition is not in the API plan
- **WHEN** a configured competition is refused by the provider because the API plan does not include it
- **THEN** the app excludes that competition from navigation and its sections rather than showing an error, and the other competitions are unaffected
