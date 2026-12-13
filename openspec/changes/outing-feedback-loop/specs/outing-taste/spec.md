## Purpose

Derives preference scores per place category and per guide scene from feedback and existing map data, and uses them to rank outing recommendations toward what the couple enjoys.

## ADDED Requirements

### Requirement: Preference score

The view `dating_map_taste` SHALL return one row per key, where a key is a place category (`food`, `cafe`, `shop`, `walk`, `museum`, `diy`, `scenery`, `stay`, `quest`) or a guide scene (`mountain`, `sea`, `city`). For each key the raw score SHALL be the sum of these signals:

- feedback on a guide: `loved` +2, `ok` +1, `meh` −1, `skipped` 0, applied once per log guide to each distinct category of its stops' places and to each of its scenes
- a guide replaced through「換一個」: −0.5 to each of its distinct stop categories and scenes
- a place whose `liked_by` contains 小黃: +0.5 to its category
- a place with `status = 'done'`: +0.5 to its category

The view SHALL expose `weight = raw / (abs(raw) + 5)`, so every weight lies strictly between −1 and 1, and keys without signals have weight 0.

#### Scenario: Weight from signals

- **WHEN** the view is read
- **THEN** each key's weight equals raw / (|raw| + 5) for the signals above

##### Example: weights

| Signals for key | raw | weight |
| --- | --- | --- |
| none | 0 | 0 |
| one `loved` guide with a museum stop | 2 | 0.29 |
| 4 liked museum places, 2 done | 3 | 0.38 |
| one `meh` guide, one swapped guide | −1.5 | −0.23 |

### Requirement: Preference-aware ranking

The LINE「去哪玩」candidate order SHALL add `TASTE_BOOST × guideTaste`, where `TASTE_BOOST` is 0.5 and `guideTaste` is the mean weight over the guide's distinct stop categories and scenes (keys missing from the view count as 0). When the view cannot be read, `guideTaste` SHALL be 0 for every guide and recommendations SHALL continue.

#### Scenario: Liked kind ranks earlier

- **WHEN** two candidates are otherwise equal and guide A's stops are `museum` (weight 0.4) while guide B's stops are `scenery` (weight −0.2)
- **THEN** guide A's ordering score is higher than guide B's by 0.3

#### Scenario: View unavailable

- **WHEN** reading `dating_map_taste` fails
- **THEN** the recommendation is produced without the taste term

### Requirement: Weekly schedule reads preferences

The weekly recommendation schedule prompt SHALL read `dating_map_taste` before choosing the three weekend picks and SHALL prefer guides whose categories and scenes have positive weight when weather and distance rules allow, stating in its email which keys influenced the choice.

#### Scenario: Weekly pick uses preferences

- **WHEN** the weekly schedule runs and `museum` has the highest weight
- **THEN** its email names the preference keys it used when choosing picks
