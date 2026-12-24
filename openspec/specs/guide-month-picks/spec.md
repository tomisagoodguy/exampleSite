# guide-month-picks Specification

## Purpose

Guide month picks select the routes worth doing first in a chosen month (all eligible routes in ranked order, shown in batches on both the web and LINE), so a month with hundreds of all-year routes still has a short, timely answer. The same rules serve the web guide tab and the LINE bot.

## Requirements

### Requirement: Shared month rules

The month range, the month-to-season mapping, and the grouping of guides into occasion, season, and all-year sections SHALL be implemented once in a pure module under `supabase/functions/line-webhook/` that imports nothing. The web guide timeline SHALL use this module, and its existing behavior SHALL remain unchanged.

#### Scenario: Web timeline keeps its behavior after the move

- **WHEN** the existing timeline checks in `scripts/check-guide-timeline.ts` run after the rules are moved
- **THEN** every check passes without changing its expected values

---
### Requirement: Month pick selection

For a selected month M and today's date in Asia/Taipei, the system SHALL return at most `max` picks, where `max` defaults to 3. Picks beyond 3 SHALL be chosen in successive batches of 3 from the remaining units, so a larger `max` never changes the first 3 picks. A pick unit SHALL be a single guide, or all guides sharing one `trip_key` treated as one unit. Each unit SHALL receive the tier of the section it belongs to under the shared month rules: occasion, then season, then all-year. Units with no section for month M SHALL NOT be picked. Units SHALL be ordered by tier first, then by `candidateScore` with kind `far` descending, then by the unit's representative guide id ascending, where the representative is the guide with the smallest `sort_order` in the unit. The result SHALL be deterministic for the same inputs.

#### Scenario: Occasion routes come before seasonal and all-year routes

- **WHEN** month M has one occasion unit with a low score, one season unit with a high score, and one all-year unit with the highest score
- **THEN** the picks are ordered occasion, season, all-year

##### Example: tier beats score

| Unit | Tier | Score | Position |
| ---- | ---- | ----- | -------- |
| A | occasion | -0.4 | 1 |
| B | season | 1.2 | 2 |
| C | all-year | 2.0 | 3 |

#### Scenario: Same inputs give the same picks

- **WHEN** the selection runs twice with identical guides, occasions, month, today, and ranking context
- **THEN** both runs return the same pick ids in the same order

#### Scenario: A multi-day trip counts as one pick

- **WHEN** three guides share `trip_key` `hualien-3d` and the unit ranks first
- **THEN** the picks contain that trip once, identified by its first day's guide id, and two other units fill the remaining slots

---
### Requirement: Section diversity cap

While filling each batch of 3 in order, the selection SHALL take at most 2 units from the same section (one occasion row, the season section, or the all-year section). If fewer than 3 picks are in the batch after every unit is examined, skipped units SHALL fill the remaining slots in their original order.

#### Scenario: One occasion does not take every slot

- **WHEN** December has five Christmas units ranked first through fifth and one all-year unit ranked sixth
- **THEN** the picks are the first two Christmas units and the all-year unit

#### Scenario: Cap is relaxed when nothing else exists

- **WHEN** month M has only four units and all belong to the same occasion section
- **THEN** the picks are the first three of those units

---
### Requirement: Excluded routes

The selection SHALL NOT pick a unit where any stop's place carries a 👎 reaction, a unit with no stop that has coordinates, or a unit whose every linked place has status `done`. An occasion-tier unit whose places are all `done` SHALL remain eligible when every place's latest visit date is earlier than the matching occasion's recommendation window start (`start_date` minus `lead_days`).

#### Scenario: Disliked route is skipped

- **WHEN** a top-scoring unit has a stop whose place reactions include `nope`
- **THEN** that unit is not among the picks

#### Scenario: Fully visited ordinary route is skipped

- **WHEN** an all-year unit has every linked place with status `done`
- **THEN** that unit is not among the picks

#### Scenario: Last year's flower route returns this year

- **WHEN** a sakura unit's places were all visited on 2026-02-10 and the 2027 sakura row starts 2027-01-20 with `lead_days` 14
- **THEN** the unit is eligible for January 2027 picks

---
### Requirement: Ranking context for the month

The ranking context SHALL use a representative date: today when M is the current month, otherwise the first day of M's range. Seasonal and weekday taste context and thrifty status SHALL be computed for that date. Recent-recommendation penalties SHALL NOT be applied. Missing taste, saved, or occasion data SHALL produce picks from the remaining signals instead of an error.

#### Scenario: Future month uses its first day

- **WHEN** today is 2026-12-24 and March is selected
- **THEN** the representative date is 2027-03-01

#### Scenario: Taste data unavailable

- **WHEN** the taste views cannot be read
- **THEN** picks are still returned using tier and the remaining score terms

---
### Requirement: Web month picks block

When the guide tab has a month from 1 to 12 selected, the search box is empty, and 「📌 我的收藏」 is off, the guide tab SHALL show a 「🌟 這個月先去」 block below the month summary listing each pick's tier label, title, and reasons. The block SHALL show the first 6 picks and a button that shows how many remain and reveals 6 more at a time until every eligible unit is listed, with no fixed upper limit; changing the month SHALL return to the first 6. Picks SHALL be computed from all guides before the guide filters, so changing season, scene, duration, or other guide filters SHALL NOT change them. Selecting a pick SHALL clear the guide filters, scroll to that guide, and expand it. When there are no picks, or 「全年」 is selected, the block SHALL NOT render.

#### Scenario: Block shows for a month

- **WHEN** the user opens the guide tab in December with no search text
- **THEN** a 「🌟 這個月先去」 block with up to 6 picks appears below the month summary, with a button for more when more picks exist

#### Scenario: Block hidden for all-year view

- **WHEN** the user selects 「全年」
- **THEN** no 「🌟 這個月先去」 block is rendered

#### Scenario: Filters do not change picks

- **WHEN** the user turns on the 「⛰️ 山」 scene filter while December is selected
- **THEN** the 「🌟 這個月先去」 block lists the same picks as before

---
### Requirement: LINE month picks command

The LINE bot SHALL treat the whole-message texts `這個月去哪`, `這個月去哪玩`, `本月首選`, `每月首選` as a month picks request for the current Asia/Taipei month, and `N月去哪` or `N月去哪玩` with N from 1 to 12 as a request for month N. The text `這個月` SHALL remain the ledger monthly report. `N月去哪玩 第P批` SHALL request batch P of that month. The reply SHALL be one carousel of at most 9 picks with one bubble per pick showing tier label, title, summary, reasons, and the existing 「📖 詳細」 button, plus quick replies for the previous and next month. When more picks remain, the carousel SHALL end with a bubble showing how many remain and a button that sends the text for the next batch, so every eligible unit can be reached. A batch past the end SHALL reply that the month's picks have all been shown. When there are no picks the reply SHALL be a text message saying that month has no suitable route yet, with the same quick replies. The command SHALL NOT query weather or Google Places and SHALL NOT push messages. The feature menu in `menu.ts` SHALL include this command.

#### Scenario: Current month command

- **WHEN** a user sends `本月首選` on 2026-12-24
- **THEN** the bot replies with December picks in the same order as the web block for December on that date

#### Scenario: Specific month command

- **WHEN** a user sends `3月去哪玩`
- **THEN** the bot replies with March picks

##### Example: parse cases

| Text | Parsed |
| ---- | ------ |
| `這個月去哪` | month_picks, current month |
| `12月去哪` | month_picks, month 12 |
| `12月去哪玩 第2批` | month_picks, month 12, batch 2 |
| `13月去哪` | not a month_picks command |
| `這個月` | ledger monthly report |

#### Scenario: Ledger command unchanged

- **WHEN** a user sends `這個月`
- **THEN** the bot replies with the ledger monthly report as before
