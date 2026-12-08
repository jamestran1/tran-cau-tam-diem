# league-stats Specification

## Purpose

Shows current-season league standings, team season statistics, and player season records for the Premier League and Serie A.

## Requirements

### Requirement: League table
The app SHALL display the current standings table for each covered competition with position, club crest, club name, played, won, drawn, lost, goals for, goals against, goal difference, points, and recent-form string. For a cup league-phase table, the table SHALL mark which rows sit in each qualification zone — direct qualification to the next round, the play-off places, and elimination — with a legend in Vietnamese.

#### Scenario: Opening standings after a round
- **WHEN** the user opens the standings for a league
- **THEN** the table shows all clubs ordered by points with the columns listed above

#### Scenario: Positions change after a round
- **WHEN** matches in a completed matchweek change the order
- **THEN** the table reflects the new order and point totals on the next load

#### Scenario: Opening a cup league-phase table
- **WHEN** the user opens the Champions League standings during the league phase
- **THEN** the 36-row table marks the direct-qualification zone, the play-off zone and the eliminated rows, with a legend explaining the zones in Vietnamese

### Requirement: Team season summary
For each club, the app SHALL show a season summary including played, won, drawn, lost, goals for, goals against, clean sheets, and current form, sourced from current-season data.

#### Scenario: Viewing a mid-table club
- **WHEN** the user opens a club's season summary
- **THEN** its season totals and recent form are displayed with its crest and league position

### Requirement: Player season leaderboards
For each league, the app SHALL display current-season player leaderboards for goals and assists, each entry showing player name, club crest and name, position, and the to-date achievement numbers available for that player (goals, assists, appearances, cards).

#### Scenario: Browsing top scorers
- **WHEN** the user opens the top-scorers view for a league
- **THEN** players are listed in descending order of goals with their club and to-date numbers

#### Scenario: Browsing assist leaders
- **WHEN** the user opens the assists view for a league
- **THEN** players are listed in descending order of assists with their club and to-date numbers

### Requirement: Leaderboard staleness is visible
Player leaderboards SHALL indicate when the data was last refreshed, and the app SHALL NOT present stale numbers as live without that indication.

#### Scenario: Leaderboard loaded from cache
- **WHEN** the leaderboard data is older than the current matchweek
- **THEN** the view shows when it was last refreshed
