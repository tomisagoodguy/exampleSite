# outing-suggest-variety Specification

## Purpose

Keeps LINE「去哪玩」suggestions varied by sampling candidates at random in proportion to their preference score and lowering guides suggested in the last week.

## Requirements

### Requirement: Weighted random sampling

The LINE「去哪玩」candidate order and the multi-day trip order SHALL be a weighted random order: each candidate gets a preference score (the sum of the like, wish-list, saved, occasion, taste, thrifty, reaction, done, distance and recent terms), a weight `w = e^score`, and an order key `u^(1/w)` with `u` uniform in (0, 1]; candidates are sampled in descending key order. A candidate's chance of being ordered first SHALL be proportional to its weight. No single boost SHALL guarantee first place.

#### Scenario: Festive route is favoured but not fixed

- **WHEN** 46 candidates have score 0 except one tagged with an active occasion (score 1.5) and the order is sampled many times
- **THEN** the festive candidate is first in about 9% of samples, more often than any other single candidate, and at least 30 different candidates appear first

---
### Requirement: Recently suggested guides are down-weighted

When the requester is known, the system SHALL read that person's rows in `dating_map_outing_log` (any kind) created within the last 7 days and subtract `2.5 × (1 − ageDays / 7)` from the preference score of each guide, using the most recent row per guide. Guides not suggested within 7 days SHALL get no penalty. When the log cannot be read, no penalty SHALL apply and the suggestion SHALL still be produced. Guides listed in the request's `shown` SHALL still be excluded as before.

#### Scenario: Suggested today

- **WHEN** guide A was suggested to the requester 2 hours ago and the requester sends `去哪玩` again
- **THEN** guide A's score is lowered by about 2.5 and it is rarely ordered first

##### Example: penalties

| Last suggested | Penalty |
| --- | --- |
| never / over 7 days | 0 |
| today (0 days) | 2.5 |
| 3.5 days ago | 1.25 |
| 7 days ago | 0 |

#### Scenario: Log unavailable

- **WHEN** reading `dating_map_outing_log` fails
- **THEN** the suggestion is produced without the recent term

---
### Requirement: Indoor backups drawn at random

When filling the weather-lookup sample with indoor backups, and when the request kind is `in`, the system SHALL take mostly-indoor candidates (indoor share ≥ 0.5) in the same weighted random order, rather than always the candidates with the highest indoor share.

#### Scenario: Rainy day variety

- **WHEN** six mostly-indoor guides exist and three indoor backup slots are filled on repeated requests
- **THEN** the set of indoor backups differs between requests
