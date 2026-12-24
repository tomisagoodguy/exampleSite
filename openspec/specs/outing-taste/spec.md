# outing-taste Specification

## Purpose

Derives preference scores per place category and per guide scene from feedback and existing map data, and uses them to rank outing recommendations toward what the couple enjoys.

## Requirements

### Requirement: Preference score

The view `dating_map_taste` SHALL return one row per key, where a key is a place category (`food`, `cafe`, `shop`, `walk`, `museum`, `diy`, `scenery`, `stay`, `quest`) or a guide scene (`mountain`, `sea`, `city`). The signals, their decay and the per-person `weight` are defined in taste-learning. The view SHALL also expose `raw`, the sum of decayed signals plus +0.5 (decayed) per place with `status = 'done'` in that category, and `weight_total = raw / (abs(raw) + 5)`. Every weight SHALL lie strictly between −1 and 1, and keys without signals SHALL have weight 0.

#### Scenario: Weight from signals

- **WHEN** the view is read
- **THEN** each key's `weight_total` equals raw / (|raw| + 5)

##### Example: weights

| raw | weight_total |
| --- | --- |
| 0 | 0 |
| 2 | 0.286 |
| 3 | 0.375 |
| −1.5 | −0.231 |

---
### Requirement: Preference-aware ranking

When no person has taste signals, the LINE「去哪玩」candidate order SHALL add `TASTE_BOOST × guideTaste`; otherwise the per-person combination in taste-learning applies instead. Here `TASTE_BOOST` is 0.5 and `guideTaste` is the mean weight over the guide's distinct stop categories and scenes (keys missing from the view count as 0). When the view cannot be read, `guideTaste` SHALL be 0 for every guide and recommendations SHALL continue.

#### Scenario: Liked kind ranks earlier

- **WHEN** no person has taste signals, two candidates are otherwise equal and guide A's stops are `museum` (weight 0.4) while guide B's stops are `scenery` (weight −0.2)
- **THEN** guide A's ordering score is higher than guide B's by 0.3

#### Scenario: View unavailable

- **WHEN** reading `dating_map_taste` fails
- **THEN** the recommendation is produced without the taste term

---
### Requirement: Weekly schedule reads preferences

The weekly recommendation schedule prompt SHALL read the taste summary (`scripts/taste-brief.ts`, falling back to `dating_map_taste`) before choosing the three weekend picks and SHALL prefer guides whose categories and scenes have positive weight when weather and distance rules allow, stating in its email which keys influenced the choice.

#### Scenario: Weekly pick uses preferences

- **WHEN** the weekly schedule runs and `museum` has the highest weight
- **THEN** its email names the preference keys it used when choosing picks
