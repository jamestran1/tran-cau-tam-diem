# Spec Delta

## MODIFIED Requirements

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
