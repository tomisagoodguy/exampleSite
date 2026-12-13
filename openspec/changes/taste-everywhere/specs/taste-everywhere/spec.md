## ADDED Requirements

### Requirement: Taste-ranked guide tab

The web guide tab SHALL rank the filtered guides by the pair taste score (the same `pairGuideTaste` as LINE, with the season and weekday/weekend context of today) from highest to lowest when at least one person has taste evidence and the "適合我們" toggle is on. Ties SHALL keep the original order. A multi-day trip (same `trip_key`) SHALL be ranked as one group by its average score with its days kept in order. When no one has evidence or the taste rows cannot be read, the tab SHALL keep the existing order (newly added first). A guide whose score is at least 0.15 SHALL show a "💞 合你們口味" badge.

#### Scenario: Both like cafés

- **WHEN** both people have positive `cafe` weights and negative `museum` weights, and guide 1 is a café route and guide 2 is a museum route
- **THEN** guide 1 is listed before guide 2

#### Scenario: No evidence

- **WHEN** every person's confidence is 0
- **THEN** no toggle is shown and the order is newly-added-first

#### Scenario: Multi-day trip

- **WHEN** a trip has days 10 and 11 and a single guide 12 scores between them
- **THEN** days 10 and 11 stay adjacent and in day order

### Requirement: Taste in the long-trip planner

The long-trip planner SHALL add `0.8 × average pair taste score of the plan's days` to each plan's score when taste evidence is available, and add the reason "💞 合你們口味" when the average is at least 0.15. When taste data cannot be read, scores SHALL be unchanged.

#### Scenario: Taste unavailable

- **WHEN** `taste` is null
- **THEN** plan scores equal the scores before this change

---
### Requirement: Seasonal revisit

A guide with a non-empty `occasions` whose stops are all done SHALL still be a candidate (LINE suggestion, weekly push, rain plan B, and the long-trip planner) when the latest done date of every stop is earlier than the start of the active recommendation window (`start_date − lead_days`, the earliest among its active occasions), and its done share SHALL then count as 0. A stop done without any date SHALL block the revisit. Guides without occasions SHALL stay excluded once every stop is done.

#### Scenario: Last year's sakura route

- **WHEN** a guide tagged `sakura` has all stops done on 2026-03-25 and the sakura window starts 2027-01-13
- **THEN** it is a candidate on 2027-02-20

#### Scenario: Already done this year

- **WHEN** the same stops were done on 2027-02-01
- **THEN** it is not a candidate on 2027-02-20

#### Scenario: Ordinary route

- **WHEN** a guide without occasions has all stops done
- **THEN** it is not a candidate
