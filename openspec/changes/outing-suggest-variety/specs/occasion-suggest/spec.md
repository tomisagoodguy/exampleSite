## MODIFIED Requirements

### Requirement: Occasion boost in ranking

A candidate whose occasion is active on a target date SHALL receive an occasion boost of 1.5 in its preference score, added to the existing liked, wish-list and done-share terms, so that it is sampled more often than untagged guides of similar standing (weight e^1.5 ≈ 4.5 times). The boost SHALL NOT guarantee first place; sampling is weighted random as defined in outing-suggest-variety. The weather score and the outdoor-in-rain exclusion SHALL still apply to boosted candidates.

#### Scenario: Boost beats wish list

- **WHEN** candidate A is active for `xmas` and candidate B has a wish-list stop
- **THEN** A's preference score is higher than B's

##### Example: preference scores

| Candidate | liked | wish | occasion active | doneShare | Score |
| --------- | ----- | ---- | --------------- | --------- | ----- |
| A | no | no | yes | 0 | 1.5 |
| B | no | yes | no | 0 | 1.0 |
| C | yes | no | no | 0 | 0.15 |

#### Scenario: Rain still excludes outdoor festival route

- **WHEN** a mostly outdoor candidate tagged `xmas` meets a target day whose rain chance is 70
- **THEN** that day is not offered for it
