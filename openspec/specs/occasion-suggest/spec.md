# occasion-suggest Specification

## Purpose

Makes the LINE outing suggestion and the weekly recommendation favour occasion-tagged guides while their occasion is near, keep them out of season otherwise, label them on the cards, and lets the weekly schedule curate new occasion routes and events ahead of time.

## Requirements

### Requirement: Occasion-limited candidates in LINE suggestions

The LINE suggestion (`去哪玩` and its variants, card buttons, and the weekly push `picks`) SHALL read the occasion rows from `dating_map_occasions` and each guide's `occasions`. A half-day or one-day guide with a non-empty `occasions` SHALL be a candidate only when at least one of its occasions is active on at least one target date; when it is a candidate this way, the season filter SHALL NOT exclude it. Guides with empty `occasions` SHALL keep the current behaviour. When the occasion table cannot be read, guides with non-empty `occasions` SHALL be excluded and all other behaviour SHALL continue.

#### Scenario: Out-of-season festival route

- **WHEN** a guide tagged `xmas` is evaluated for target dates in July
- **THEN** it is not a candidate

#### Scenario: Sakura route in February

- **WHEN** a guide tagged `sakura` with `seasons = ['spring']` is evaluated for a target date of 2027-02-20 and the `sakura` row runs from 2027-01-20 to 2027-03-20
- **THEN** it is a candidate even though February maps to winter

---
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

---
### Requirement: Occasion badge on suggestion cards

A suggestion card, including the cards attached to the weekly push, SHALL show the badge text of every occasion of the guide that is active on the card's date, above the guide title, such as 「🎄 聖誕限定」 or 「🌸 櫻花季」. Cards for guides without an active occasion SHALL be unchanged.

#### Scenario: Christmas card

- **WHEN** a guide tagged `xmas` is suggested for 2026-12-19
- **THEN** its card shows 「🎄 聖誕限定」 above the title

---
### Requirement: Weekly schedule curates occasion routes

The weekly schedule `trig_01CEc1RgEu8uwQJhb42YuiB8` SHALL read the occasion rows whose `start_date` is within the next 21 days or that are ongoing (`start_date <= today <= end_date`). When such an occasion exists, it SHALL prefer at least one tagged guide among the weekend picks when the weather allows, and at least one of the articles attempted in the guide section SHALL be about that occasion. A guide written from such an article SHALL get that occasion key in `occasions`, and each guide follows the existing automatic guide rules. Dated occasion events found while searching (for example a Christmas market with venue and dates) SHALL be written with `dating_map_upsert_events('curated', …)`. The email and final report SHALL list each occasion that matched the 21-day rule and what was written for it.

#### Scenario: Christmas within three weeks

- **WHEN** the schedule runs on 2026-12-17
- **THEN** it searches at least one Christmas or New Year's Eve route article and reports the result for each

#### Scenario: No occasion near

- **WHEN** no occasion row starts within the next 21 days or is ongoing
- **THEN** the schedule runs the guide section as before and reports that no occasion was near
