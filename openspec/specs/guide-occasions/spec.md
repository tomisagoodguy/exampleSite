# guide-occasions Specification

## Purpose

Lets the adventure map know about limited-time outing occasions (Gregorian and lunar festivals, flower seasons) so guides can be tagged with them, and shows an occasion-and-weekend-weather card on the guides tab that surfaces the right routes at the right time.

## Requirements

### Requirement: Occasion calendar table

The system SHALL store occasions in the table `dating_map_occasions` with columns `key`, `label`, `emoji`, `kind` (`festival` or `bloom`), `start_date`, `end_date`, and `lead_days`, one row per occasion per year, unique on (`key`, `start_date`). `end_date` MUST be on or after `start_date` and `lead_days` MUST be zero or greater. Reading the table SHALL require the same passphrase header as the other `dating_map_*` tables. The seeded data SHALL cover these keys from December 2026 through the end of 2030: `newyear`, `valentine`, `xmas`, `lantern`, `dragonboat`, `midautumn`, `sakura`, `tung`, `firefly`, `silvergrass`, `maple`. Lunar festival rows (`lantern`, `dragonboat`, `midautumn`) SHALL use the actual Gregorian date of each year as published in the Taiwan government calendar.

#### Scenario: Read without passphrase

- **WHEN** a client selects from `dating_map_occasions` without the `x-dating-map-pass` header
- **THEN** the query returns an empty array

#### Scenario: Lunar festival dates are per year

- **WHEN** the rows for `lantern` are listed
- **THEN** each year from 2027 to 2030 has its own row whose `start_date` is that year's 元宵 date

---
### Requirement: Occasion active window

An occasion row SHALL be active on date D when `start_date - lead_days <= D <= end_date`. It SHALL be in the upcoming phase when D is before `start_date`, with a countdown of `start_date - D` days, and in the ongoing phase when D is between `start_date` and `end_date` inclusive. The badge text of an occasion SHALL be `<emoji> <label>限定` for `festival` and `<emoji> <label>季` for `bloom`.

#### Scenario: Active window and phase

- **WHEN** the phase of an occasion row is computed for a date
- **THEN** the result follows the active window rule

##### Example: xmas 2026 with lead_days 21

| Date | Active | Phase | Countdown |
| ---- | ------ | ----- | --------- |
| 2026-12-02 | no | none | none |
| 2026-12-03 | yes | upcoming | 21 |
| 2026-12-13 | yes | upcoming | 11 |
| 2026-12-24 | yes | ongoing | none |
| 2026-12-26 | no | none | none |

---
### Requirement: Guide occasion tags

`dating_map_guides` SHALL have a column `occasions text[]` that defaults to an empty array, where each element is an occasion `key`. The RPC `dating_map_set_guide_occasions(p_passphrase, p_id, p_occasions)` SHALL replace the tags of one guide after the same passphrase check as the other write RPCs, and SHALL reject any element that is not a `key` present in `dating_map_occasions`. Existing guides that are clearly about an occasion SHALL be tagged during rollout, including guide 141 (三峽大熊櫻花林賞櫻) with `sakura`, guide 150 (石門水庫楓林步道賞楓) with `maple`, and guide 13 (草嶺古道芒花季) with `silvergrass`.

#### Scenario: Unknown key rejected

- **WHEN** `dating_map_set_guide_occasions` is called with `p_occasions = ['xmas', 'halloween']`
- **THEN** the call raises an error and the guide's tags are unchanged

#### Scenario: Edit tags from the guide form

- **WHEN** a user opens 「✏️ 修改」 on a guide, checks 🎄 聖誕 and saves
- **THEN** the guide's `occasions` becomes `['xmas']` and the card shows the 🎄 聖誕 tag after reload

---
### Requirement: Occasion and weather card on the guides tab

The guides tab SHALL show a card above the guide list that contains every occasion row active today, ordered by `start_date`. Each occasion entry SHALL show its badge text, the countdown ("還有 N 天") in the upcoming phase or "進行中，到 M/D" in the ongoing phase, and up to 3 guides tagged with that occasion. When no guide carries the tag, the entry SHALL say that there is no route yet and that the weekly schedule looks for one. The same card SHALL show this weekend's Taipei forecast for each weekend day (Saturday and Sunday from today; only today when today is Sunday): daily high and low temperature and maximum precipitation probability, fetched from open-meteo at the coordinates of 士林站. A weekend day SHALL count as rainy when its maximum precipitation probability is 60 or higher. When any weekend day is rainy, the occasion guides SHALL be ordered with indoor-majority guides first, and the card SHALL list up to 3 additional indoor-majority half-day or one-day guides under 「☔ 下雨也能去」. A guide is indoor-majority when at least half of its stops that link a place have `is_indoor = true`. Clicking a guide in the card SHALL clear the guide filters, scroll to that guide's card and expand it.

#### Scenario: Christmas countdown with tagged guide

- **WHEN** today is 2026-12-13 and one guide is tagged `xmas`
- **THEN** the card shows 「🎄 聖誕限定・還有 11 天」 with that guide listed

#### Scenario: Occasion without routes

- **WHEN** an occasion is active and no guide is tagged with it
- **THEN** its entry reads that there is no route yet and the weekly schedule will look for one

#### Scenario: Rainy weekend

- **WHEN** Saturday's maximum precipitation probability is 70
- **THEN** the card lists up to 3 indoor-majority guides under 「☔ 下雨也能去」 and indoor-majority occasion guides appear before outdoor ones

#### Scenario: Weather unavailable

- **WHEN** the open-meteo request fails
- **THEN** the weather row reads 「天氣查不到」, the occasion entries still render, and no error toast blocks the page

#### Scenario: Nothing to show

- **WHEN** no occasion is active and the weather request failed
- **THEN** the card is not rendered

---
### Requirement: Occasion filter chips

The guide filter bar SHALL include an occasion group with one chip per occasion `key` that at least one guide carries, labelled with emoji and label and showing the number of matching guides. Selecting a chip SHALL keep only guides whose `occasions` contain that key, combined with the season, scene and duration filters; selecting the active chip again SHALL clear it. Multi-day trips SHALL follow the existing rule that one matching day keeps the whole trip.

#### Scenario: Combine with scene filter

- **WHEN** the user selects 🌸 櫻花 and 山
- **THEN** only guides tagged `sakura` whose scenes include `mountain` are listed

#### Scenario: No tagged guides

- **WHEN** no guide carries any occasion tag
- **THEN** the occasion group and its separator are not shown
