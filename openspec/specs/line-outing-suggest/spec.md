## Purpose

Defines where the LINE "去哪玩" one-day guide recommendation measures distance from and how distance affects which guide is suggested. It lets a user who is out of town get routes near where they are, and favors nearer routes slightly when the weather suits several equally.

## Requirements

### Requirement: Recommendation origin uses recent LINE location

For one-day outing suggestions (kinds any, in, near, far, act, calm, for tomorrow or the weekend), the system SHALL use the requesting LINE user's location saved within the last 30 minutes (as returned by `dating_map_line_get_location`) as the distance origin. When no such location exists or the lookup fails, the system SHALL use the Shilin station origin (25.0936, 121.5262). Each candidate's distance SHALL be the straight-line distance from the chosen origin to the guide's farthest located stop.

#### Scenario: Recent location exists

- **WHEN** a user shared their LINE location 10 minutes ago in Taichung and then sends `明天去哪玩`
- **THEN** candidate distances are measured from the shared Taichung location and only guides whose farthest stop is under 50 km from it are eligible

#### Scenario: No recent location

- **WHEN** a user has not shared a location within the last 30 minutes and sends `週末去哪玩`
- **THEN** candidate distances are measured from Shilin station, the same as before this change

#### Scenario: Location lookup fails

- **WHEN** `dating_map_line_get_location` returns an error
- **THEN** the system uses Shilin station as the origin and still replies with a suggestion

---
### Requirement: Fall back to Shilin when nothing is near the live location

When the origin is the user's recent location and no eligible guide has a farthest stop under 50 km from it, the system SHALL recompute candidates from Shilin station and the reply SHALL state that nothing was found within 50 km of the current location.

#### Scenario: User is far from every guide

- **WHEN** a user's recent location is in Kaohsiung, every guide is in northern Taiwan, and the user sends `去哪玩`
- **THEN** the suggestion is chosen using Shilin as origin and the card notice says no guide is within 50 km of the current location so distances are counted from Shilin

---
### Requirement: Distance slightly lowers sampling order

When ordering candidates for weather lookup, the system SHALL subtract a distance penalty equal to 0.3 × (distance km ÷ 50) from each candidate's preference score, together with the like, wish-list, occasion, done and recent terms; sampling is weighted random as defined in outing-suggest-variety. The penalty SHALL NOT apply when the request kind is `far`. Weather scoring and its tie tiers SHALL remain the primary ranking.

#### Scenario: Two equal candidates at different distances

- **WHEN** two candidates are neither liked, wished, festive, visited nor recently suggested, one is 5 km away and the other 45 km away
- **THEN** the 5 km candidate has the higher preference score

##### Example: penalty values

| Distance (km) | Penalty |
| ------------- | ------- |
| 5             | 0.03    |
| 25            | 0.15    |
| 45            | 0.27    |

#### Scenario: Far kind ignores distance

- **WHEN** the request kind is `far`
- **THEN** no distance penalty is applied to the preference score

#### Scenario: Wish list still outweighs distance

- **WHEN** a 45 km candidate contains a wish-list stop and a 5 km candidate does not
- **THEN** the 45 km candidate has the higher preference score because the wish boost (1) exceeds the largest distance penalty (0.3)

---
### Requirement: Card shows distance from the actual origin

The suggestion card SHALL label the distance with the origin used: `離目前位置約 N 公里` when the recent LINE location was used, and `離士林約 N 公里` when Shilin was used.

#### Scenario: Card label with live location

- **WHEN** the suggestion was computed from the user's recent location and the farthest stop is 12.4 km away
- **THEN** the card shows `離目前位置約 12 公里`

#### Scenario: Card label with Shilin

- **WHEN** the suggestion was computed from Shilin
- **THEN** the card shows `離士林約 N 公里` as before

---
### Requirement: Weekly push and multi-day trips keep Shilin origin

The weekly push (`planFor`) and multi-day trip suggestions (`suggestMulti`) SHALL continue to measure distance from Shilin station and SHALL NOT read the LINE saved location.

#### Scenario: Weekly push unaffected

- **WHEN** the weekly schedule calls `line-webhook/push` with picks
- **THEN** the cards show `離士林約 N 公里` regardless of any saved LINE location

#### Scenario: Multi-day unaffected

- **WHEN** a user with a recent location sends `多日行程`
- **THEN** distances on the multi-day card are measured from Shilin
