## MODIFIED Requirements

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
