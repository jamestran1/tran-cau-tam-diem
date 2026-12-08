# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Covered competitions are configuration-driven
The set of covered competitions SHALL be defined in competition configuration covering each competition's identity, format (league or cup) and provider code, and adding a competition the provider's API plan can read SHALL require no changes to page or component code.

#### Scenario: A new competition is configured
- **WHEN** a competition supported by the provider's plan is added to the configuration
- **THEN** it appears in the competition switch and every section works for it without code changes

#### Scenario: A configured competition is not in the API plan
- **WHEN** a configured competition is refused by the provider because the API plan does not include it
- **THEN** the app excludes that competition from navigation and its sections rather than showing an error, and the other competitions are unaffected
