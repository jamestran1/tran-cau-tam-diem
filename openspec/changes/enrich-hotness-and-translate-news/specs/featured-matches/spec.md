# Spec Delta

## MODIFIED Requirements

### Requirement: Live-first, hotness-ranked order
The strip SHALL order its entries with live matches first (earliest kickoff first), followed by upcoming matches in descending hotness order using the enriched cross-competition hotness score (including domestic league stature, domestic standings, historical rivalry, and club cup achievements), ties broken by the earlier kickoff.

#### Scenario: Two live matches and several upcoming
- **WHEN** two matches are in play and six upcoming matches are within the window
- **THEN** the two live matches are listed first and the upcoming entries follow in descending hotness order

#### Scenario: Cross-competition comparison reflects league and club stature
- **WHEN** upcoming fixtures from different covered competitions have comparable table positions and recent form
- **THEN** the fixture carrying stronger domestic league stature, club trophy pedigree, or historical rivalry ranks higher in the featured strip

### Requirement: Graceful degradation per competition
If one covered competition's data cannot be fetched, the strip SHALL still be built from the remaining competitions, with a stale-data or unavailability notice for the affected one and a retry control; if only an auxiliary domestic league table used to enrich cup hotness fails, the affected cup's matches SHALL still be scored and shown without failing that competition.

#### Scenario: Provider fails for one competition
- **WHEN** the data provider is unreachable for the Champions League but answers for the two leagues
- **THEN** the strip lists Premier League and Serie A matches and shows a notice that Champions League data is unavailable, with a retry control

#### Scenario: Auxiliary domestic league table fails while loading Champions League
- **WHEN** a Champions League fixture's auxiliary domestic table (such as La Liga or Bundesliga) cannot be loaded, while the Champions League schedule and table succeed
- **THEN** the strip still displays the Champions League matches scored with the available factors and does not mark the Champions League as unavailable
