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

The guide filter bar SHALL NOT include occasion filter chips or an occasion overflow control. Occasion routes SHALL instead be discovered through the date-aware month timeline and the retained occasion/weather card. The retained scene, duration, weather, walk, celebration, map, sorting, and favorites controls SHALL continue to work with the timeline's visible routes and counts. Selecting a month SHALL replace the old occasion-chip filtering behavior; selecting 「全年」 SHALL show the filtered flat guide list.

#### Scenario: Occasion routes are available through the timeline

- **WHEN** at least one guide carries an occasion tag with a date row overlapping the selected month
- **THEN** the guide appears in the matching occasion section and no occasion filter chip is rendered

##### Example: January occasion route

- **GIVEN** guide 501 is tagged `sakura` and its actual date row starts on 2027-01-20
- **WHEN** the user selects January 2027
- **THEN** guide 501 appears in the `sakura` section without an occasion filter chip

#### Scenario: No occasion filter controls

- **WHEN** the guide filter bar is rendered
- **THEN** neither occasion chips nor a 「更多節慶」 control is present

##### Example: No overflow control

- **GIVEN** guides carry `xmas` and `sakura` tags
- **WHEN** the guide filter bar is rendered
- **THEN** neither the `xmas` or `sakura` chip nor 「更多節慶」 is shown


<!-- @trace
source: guide-month-timeline
updated: 2026-12-24
code:
  - static/assets/tripmap-CLVhXVml.js
  - static/js/adventure-map.bundle.js
  - static/assets/tripplanner-BRxdjuMI.js
  - static/assets/lightup-BW-jSD3g.js
  - static/assets/lightup-Dq3RCMLh.js
  - src/apps/adventure-map/styles/list.css
  - static/assets/foodfinder-jcpMVm7w.js
  - static/assets/adventure-map-DIf-JIpp.js
  - src/apps/adventure-map/occasions.ts
  - static/assets/ledger-dLpWF18l.js
  - static/assets/linetools-CT2nxJZU.js
  - static/assets/ui-BvGxTewz.js
  - src/apps/adventure-map/index.ts
  - static/assets/feast-T0YsUt9H.js
  - static/css/adventure-map.bundle.css
  - static/assets/tripmap-COqSMf9K.js
  - static/assets/feast-DTtFgUWj.js
  - src/apps/adventure-map/ui.ts
  - src/apps/adventure-map/guide-timeline.ts
  - static/assets/adventure-map-BxmzmhYB.js
  - static/assets/adventure-map-BXN6TTvC.css
  - scripts/check-guide-timeline.ts
  - static/assets/ledger-BbaRiHGr.js
  - static/assets/linetools-AdOywsoV.js
  - static/assets/tripplanner-DIihSovH.js
  - static/assets/ui-Dl3WH0nU.js
  - static/assets/foodfinder-BKIbZqNs.js
  - static/assets/adventure-map-D0dw9wtk.css
-->

---
### Requirement: Occasion card navigates to the timeline

The occasion/weather card SHALL retain its existing occasion and weather content. Activating an occasion's 「看全部」 control SHALL select the month containing that active occasion row's actual `start_date` when that date is today or in the future. If today falls within the row's inclusive actual date interval, the control SHALL instead select the current month, so an ongoing cross-month occasion remains visible. The matching occasion section SHALL be rendered and expanded. Clicking a route in the card SHALL use guide focus to reveal, expand, and scroll to that route in the all-year flat view, clearing the current search, guide filters, favorites-only mode, and county selection that would otherwise hide it. The occasion card's rain, cold-weather, and celebration route actions SHALL continue to reveal their selected routes or filtered results.

#### Scenario: Show all routes for an upcoming occasion

- **WHEN** the user activates 「看全部」 for an occasion whose actual `start_date` is 2027-01-20 while today is in December 2026
- **THEN** the timeline selects January 2027 and expands that occasion section

#### Scenario: Show all routes for an ongoing cross-month occasion

- **WHEN** the user activates 「看全部」 for an occasion running from 2026-11-15 through 2027-01-15 while today is 2026-12-23
- **THEN** the timeline selects December 2026 and expands that occasion section

#### Scenario: Focus a route from the occasion card

- **WHEN** the user clicks a route in the occasion/weather card while search, a guide filter, favorites-only mode, or county selection would hide it
- **THEN** the guide tab switches to the all-year flat view, clears the conflicting constraints, expands the route card, and scrolls it into view

##### Example: Card route bypasses active constraints

- **GIVEN** route 501 is hidden by search, favorites-only mode, and a county selection
- **WHEN** the user clicks route 501 in the occasion/weather card
- **THEN** the guide tab clears those constraints, shows route 501 in the flat all-year list, expands its card, and scrolls to it

<!-- @trace
source: guide-month-timeline
updated: 2026-12-24
code:
  - static/assets/tripmap-CLVhXVml.js
  - static/js/adventure-map.bundle.js
  - static/assets/tripplanner-BRxdjuMI.js
  - static/assets/lightup-BW-jSD3g.js
  - static/assets/lightup-Dq3RCMLh.js
  - src/apps/adventure-map/styles/list.css
  - static/assets/foodfinder-jcpMVm7w.js
  - static/assets/adventure-map-DIf-JIpp.js
  - src/apps/adventure-map/occasions.ts
  - static/assets/ledger-dLpWF18l.js
  - static/assets/linetools-CT2nxJZU.js
  - static/assets/ui-BvGxTewz.js
  - src/apps/adventure-map/index.ts
  - static/assets/feast-T0YsUt9H.js
  - static/css/adventure-map.bundle.css
  - static/assets/tripmap-COqSMf9K.js
  - static/assets/feast-DTtFgUWj.js
  - src/apps/adventure-map/ui.ts
  - src/apps/adventure-map/guide-timeline.ts
  - static/assets/adventure-map-BxmzmhYB.js
  - static/assets/adventure-map-BXN6TTvC.css
  - scripts/check-guide-timeline.ts
  - static/assets/ledger-BbaRiHGr.js
  - static/assets/linetools-AdOywsoV.js
  - static/assets/tripplanner-DIihSovH.js
  - static/assets/ui-Dl3WH0nU.js
  - static/assets/foodfinder-BKIbZqNs.js
  - static/assets/adventure-map-D0dw9wtk.css
-->