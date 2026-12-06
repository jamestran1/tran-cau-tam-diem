# Spec Delta

## Purpose

Ranks each matchweek's matches by how hot they are and gives each match a worth-watching verdict with human-readable reasons, so fans know what to watch.

## ADDED Requirements

### Requirement: Hotness ranking per matchweek
For the selected league and matchweek, the app SHALL order all matches by a hotness score from 0 to 100 and display them as a ranked list with the score visible.

#### Scenario: Matchweek with several matches
- **WHEN** the user views the hotness ranking for a matchweek
- **THEN** matches are listed in descending hotness order and each entry shows its score

### Requirement: Worth-watching verdict per match
Each match SHALL display a verdict tier derived from its hotness score, with tiers such as must-watch, worth watching, and casual, labeled in Vietnamese.

#### Scenario: High-stakes match
- **WHEN** a match's hotness score falls in the top tier
- **THEN** the match displays the must-watch verdict label

#### Scenario: Low-stakes match
- **WHEN** a match's hotness score falls in the bottom tier
- **THEN** the match displays the casual verdict label

### Requirement: Verdict reasons are shown
For each match, the app SHALL display the concrete drivers behind its hotness score, in Vietnamese, such as title-race stakes, table proximity of the two clubs, recent form, and scoring rates.

#### Scenario: Two title contenders meet
- **WHEN** the top two clubs in the table face each other
- **THEN** the verdict cites the title race and table positions among its reasons

#### Scenario: Mid-table match with hot form
- **WHEN** both clubs are mid-table but on winning streaks
- **THEN** the verdict cites recent form among its reasons

### Requirement: Ranking reflects current season inputs
The hotness score SHALL be computed from standings, recent form, and match context current as of the matchweek being viewed, and SHALL change when those inputs change materially.

#### Scenario: Inputs change before kickoff
- **WHEN** results in the preceding matchweek move the two clubs' table positions significantly
- **THEN** the match's hotness score and rank update on the next load of that matchweek

### Requirement: Deterministic scoring
The same standings, form, and match inputs SHALL always produce the same hotness score for a given match, and the weighting of each factor SHALL be documented in the repository.

#### Scenario: Recomputing an unchanged matchweek
- **WHEN** the ranking for a matchweek is recomputed with unchanged inputs
- **THEN** every match receives the same score and order as before
