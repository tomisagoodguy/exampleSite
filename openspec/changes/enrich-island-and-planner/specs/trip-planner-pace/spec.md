## Purpose

Lets the couple shape long-trip options by pace, queue avoidance and the hours they can really travel on the first and last day.

## ADDED Requirements

### Requirement: Slow pace preference

The planner SHALL offer a「🐢 慢步調」toggle, off by default. When it is on, county-cluster options SHALL be built only from single-day guides with at most 4 stops, and SHALL fall back to all eligible guides for a county that cannot fill the requested days otherwise. Existing multi-day trips SHALL remain candidates and lose score in proportion to their days over 4 stops. Every returned option SHALL carry a note naming each day over 4 stops.

#### Scenario: Slow guides preferred

- **WHEN** the toggle is on and a county has enough guides with at most 4 stops
- **THEN** its cluster option contains no day over 4 stops

#### Scenario: Not enough slow guides

- **WHEN** the toggle is on and a county cannot fill the days with guides of at most 4 stops
- **THEN** the county still yields an option and its note names the busy days

### Requirement: Queue avoidance preference

The planner SHALL offer a「🚫 避開排隊」toggle, off by default. A stop counts as queueing when `guideStopHonest` returns a `queue` or `walk-in` note. When the toggle is on, county-cluster options SHALL be built from guides without queueing stops, with the same fallback and scoring rule as the slow pace preference. Every returned option SHALL carry a note naming the day and the stop for each remaining queueing stop. When both toggles are on, a guide SHALL satisfy both to be preferred.

#### Scenario: Queueing guide replaced

- **WHEN** the toggle is on and the nearest guide has a queueing stop while another eligible guide has none
- **THEN** the option uses the guide without a queueing stop

#### Scenario: Queue cannot be avoided

- **WHEN** the toggle is on and a returned option still has a queueing stop on day 2
- **THEN** its note names day 2 and that stop

### Requirement: First and last day hours

The planner SHALL accept an optional leave-home time for the first day and an optional be-home-by time for the last day. The estimated arrival SHALL be the leave-home time plus the one-way hours of the option's transport rule (its driving hours when driving is chosen and possible and the rule lists them), and the latest departure SHALL be the be-home-by time minus those hours. On the first day a stop SHALL be marked as missed when its end time, or its start time when no end is given, is earlier than the arrival. On the last day a stop SHALL be marked as missed when its start time is at or after the latest departure. A stop without a parsable `HH:MM` SHALL NOT be marked. An invalid time input SHALL be treated as empty. Marks SHALL be recomputed after days are reordered for weather.

#### Scenario: Late arrival

- **WHEN** the leave-home time is 09:00 and the one-way time is 2.5 hours
- **THEN** a first-day stop at 10:00 is marked as missed and a stop at 13:00 is not

##### Example: boundary cases with arrival 11:30 and latest departure 16:30

| Day | time_text | Missed |
| --- | --- | --- |
| first | 09:00–12:00 | no |
| first | 10:00–11:00 | yes |
| first | 11:30 | no |
| first | 午餐 | no |
| last | 16:00–17:30 | no |
| last | 16:30 | yes |

#### Scenario: Weather reorder

- **WHEN** weather reordering moves another guide to the first day
- **THEN** missed stops are computed for the guide now on the first day

### Requirement: Missed stops in actions

An option SHALL show the estimated arrival and latest departure as approximate times and list missed stops under their day. The copied text SHALL list them as well. Scheduling the option SHALL skip places whose every stop on that day is missed, and the confirmation SHALL name them. When every stop of a day is missed, the option SHALL say that the day is mostly travel.

#### Scenario: Scheduling skips missed stops

- **WHEN** the first day has one missed stop and the user confirms「📅 排進行程」
- **THEN** that place is not scheduled and the other places of the day are

### Requirement: Unchanged defaults

When both toggles are off and both times are empty, the planner SHALL return the same options, order, scores and notes as before this change. The LINE「連假 N天」command SHALL keep its input and output.

#### Scenario: No new input

- **WHEN** `planTrips` runs without the new fields
- **THEN** its options, order, scores and notes equal those of the previous version for the same data
