# Spec Delta

## ADDED Requirements

### Requirement: Historical rivalry and animosity factor
The hotness score SHALL incorporate a curated historical rivalry factor covering local derbies, historic domestic classics, and European cup rivalries, scaled by rivalry intensity rather than limited to a binary local-derby flag.

#### Scenario: Fierce domestic derby or historic classic
- **WHEN** two clubs with a high-intensity historical rivalry meet
- **THEN** their rivalry contribution lifts the hotness score above an otherwise identical match between non-rivals and is cited by its Vietnamese rivalry name

#### Scenario: European cup rivalry
- **WHEN** two clubs with a curated Champions League or cross-border rivalry meet in the Champions League
- **THEN** the rivalry factor contributes positively to the match's hotness score and is eligible to appear in the verdict reasons

### Requirement: Domestic league standing factor
The hotness score SHALL incorporate each participating club's current domestic league standing, using the competition's own table for domestic leagues and available top-flight domestic league tables for cup matches, and SHALL fall back neutrally when a club's domestic table is unavailable.

#### Scenario: Two domestic leaders meet in a cup
- **WHEN** two clubs leading their respective domestic leagues face each other in the Champions League
- **THEN** their domestic standings increase the match's hotness score even if the cup's own table is still early or mid-pack

#### Scenario: Cup club from an uncovered domestic league
- **WHEN** a Champions League match involves a club whose domestic league table is not available from the data provider
- **THEN** the match is still scored and ranked without error using the remaining factors and neutral fallback for the missing domestic standing

### Requirement: Club cup achievements factor
The hotness score SHALL incorporate a curated measure of each participating club's domestic and international cup and title pedigree, so clashes between heavily decorated clubs score higher than otherwise identical matches between clubs with fewer honours.

#### Scenario: Clashes between European and domestic giants
- **WHEN** two clubs with extensive domestic and international trophy records meet
- **THEN** their combined honours lift the hotness score above an otherwise identical match between clubs with minimal trophy history

### Requirement: Domestic league stature factor
The hotness score SHALL incorporate a curated stature rating for each participating club's domestic league, differentiating matchups from stronger domestic leagues from otherwise identical matchups involving lower-ranked leagues.

#### Scenario: Top-league clash versus lower-stature league clash in a cup
- **WHEN** two clubs from top-ranked European domestic leagues meet in the Champions League and two clubs from lower-ranked leagues have identical cup positions and form
- **THEN** the match between the top-league clubs receives a higher domestic league stature contribution and a higher overall hotness score

## MODIFIED Requirements

### Requirement: Hotness ranking per matchweek
For the selected competition and matchweek, the app SHALL order all matches by a hotness score from 0 to 100 combining competition table stakes, domestic league standings, recent form, table proximity, scoring rates, historical rivalry, club cup achievements, and domestic league stature, and display them as a ranked list with the score visible.

#### Scenario: Matchweek with several matches
- **WHEN** the user views the hotness ranking for a matchweek
- **THEN** matches are listed in descending hotness order and each entry shows its score

#### Scenario: Cup league-phase matchday
- **WHEN** the user views the hotness ranking for a Champions League league-phase matchday
- **THEN** its matches are ranked with scores visible combining the Champions League table with domestic standings, rivalry, honours, and league stature, in the same list format as a league matchweek

### Requirement: Verdict reasons are shown
For each match, the app SHALL display the concrete drivers behind its hotness score, in Vietnamese, citing the highest-impact factors that apply: competition stakes, domestic league standings (when distinct from the competition table), table proximity, recent form, scoring rates, historical rivalry, club cup pedigree, and domestic league stature.

#### Scenario: Two title contenders meet
- **WHEN** the top two clubs in the table face each other
- **THEN** the verdict cites the title race and table positions among its reasons

#### Scenario: Mid-table match with hot form
- **WHEN** both clubs are mid-table but on winning streaks
- **THEN** the verdict cites recent form among its reasons

#### Scenario: Two cup qualification contenders meet
- **WHEN** two clubs placed in the direct-qualification zone of a cup league-phase table face each other
- **THEN** the verdict cites the race for direct qualification and their table positions among its reasons

#### Scenario: Historic giants with rivalry meet in Champions League
- **WHEN** two decorated clubs with a curated rivalry and strong domestic positions meet in the Champions League
- **THEN** the verdict cites the concrete historical and domestic drivers (such as the rivalry name, trophy pedigree, or domestic standing) in Vietnamese

### Requirement: Ranking reflects current season inputs
The hotness score SHALL be computed from the competition's standings, available domestic league standings, recent form, and match context current as of the matchweek being viewed, and SHALL change when those dynamic inputs change materially.

#### Scenario: Inputs change before kickoff
- **WHEN** results in the preceding matchweek move the two clubs' competition or domestic table positions significantly
- **THEN** the match's hotness score and rank update on the next load of that matchweek

#### Scenario: Auxiliary domestic table temporarily unavailable
- **WHEN** an auxiliary domestic league table needed for Champions League scoring fails to load from the provider
- **THEN** the Champions League hotness ranking still renders using the Champions League table and remaining available inputs without failing the page

### Requirement: Deterministic scoring
The same standings, domestic standings, form, match context, and curated static metadata SHALL always produce the same hotness score for a given match, and the weighting of each factor and curated data sources SHALL be documented in the repository.

#### Scenario: Recomputing an unchanged matchweek
- **WHEN** the ranking for a matchweek is recomputed with unchanged inputs
- **THEN** every match receives the same score and order as before
