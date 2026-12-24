# adventure-map-today-picks Specification

## Purpose

Defines the 推薦 sub-view of the adventure map: a short list of wishlist places chosen for today from what the couple has already signalled, the season, and today's weather, so the first screen answers "where to go today" without browsing thousands of entries.

## Requirements

### Requirement: Place heat score

The system SHALL compute a heat score for each place from existing fields only, as a pure function shared by the 推薦 sub-view and the wishlist:

- +3 for each person whose `reactions` value is `fire`
- +2 for each name in `liked_by` that has not also reacted `fire` (a person counts once)
- +2 when `note` contains `寶寶` (寶寶 is the identity `小黃`)
- +1 when `created_at` is within the last 14 days (Asia/Taipei)

A place SHALL be excluded (heat `null`) when any person reacted `nope` or when `stale_reason` is set.

#### Scenario: Nope excludes regardless of likes

- **WHEN** a place has two `liked_by` names and one person reacted `nope`
- **THEN** its heat is `null` and it never appears in 推薦 or 💕 我們挑過的

##### Example: heat values

| liked_by | reactions | note | created_at (today 2026-12-24) | stale_reason | Heat |
| --- | --- | --- | --- | --- | --- |
| [] | {} | null | 2026-10-01 | null | 0 |
| ["阿康"] | {} | null | 2026-10-01 | null | 2 |
| ["阿康"] | {"阿康":"fire"} | null | 2026-10-01 | null | 3 |
| [] | {"小黃":"fire","阿康":"fire"} | 💕 寶寶要去的 | 2026-12-20 | null | 9 |
| ["阿康"] | {} | null | 2026-12-20 | closed | null |


<!-- @trace
source: adventure-map-mobile-ia
updated: 2026-12-24
code:
  - layouts/adventure-map/list.html
  - scripts/check-heat.ts
  - scripts/check-today-picks.ts
  - scripts/mobile-ia-audit.py
  - src/apps/adventure-map/fly.ts
  - src/apps/adventure-map/heat.ts
  - src/apps/adventure-map/index.ts
  - src/apps/adventure-map/placemap.ts
  - src/apps/adventure-map/quickfilter.ts
  - src/apps/adventure-map/rainplan.ts
  - src/apps/adventure-map/styles/map.css
  - src/apps/adventure-map/tabs.ts
  - src/apps/adventure-map/today.ts
  - src/apps/adventure-map/ui.ts
-->

---
### Requirement: Today picks selection

The 推薦 sub-view SHALL list at most 5 places with status `idea` chosen by descending today score, where today score = heat + 1 when the place is in season. A place is in season when at least one guide with a stop at that place (`dating_map_guide_stops.place_id`) lists the current Asia/Taipei season (`seasonOfMonth`: Mar–May spring, Jun–Aug summer, Sep–Nov autumn, Dec–Feb winter) in its `seasons`; guides with an empty `seasons` array (all-year) do not make a place in season. Places have no `seasons` column of their own. Places with heat `null` SHALL be excluded. Ties SHALL break by newer `created_at`, then higher `id`. At most 2 picks SHALL share the same `area`. When fewer than 3 places have heat ≥ 1, the remaining slots SHALL be filled from in-season places with heat 0, newest first.

#### Scenario: Area variety

- **WHEN** the four highest-scoring places are all in 臺北市大同區 and the fifth is in 新北市瑞芳區
- **THEN** the list shows two 大同區 places, then the 瑞芳區 place, then the next-highest places outside 大同區

#### Scenario: In season through a guide

- **WHEN** today is 2026-12-24 (winter), place 7 has heat 0 and is a stop of a guide whose `seasons` is `["winter"]`, and no idea place has heat ≥ 1
- **THEN** place 7 is listed with the reason 「❄️ 當季」

#### Scenario: Nothing signalled yet

- **WHEN** no idea place has heat ≥ 1 and none is in season
- **THEN** the sub-view shows an empty state with a button that switches to 願望清單


<!-- @trace
source: adventure-map-mobile-ia
updated: 2026-12-24
code:
  - layouts/adventure-map/list.html
  - scripts/check-heat.ts
  - scripts/check-today-picks.ts
  - scripts/mobile-ia-audit.py
  - src/apps/adventure-map/fly.ts
  - src/apps/adventure-map/heat.ts
  - src/apps/adventure-map/index.ts
  - src/apps/adventure-map/placemap.ts
  - src/apps/adventure-map/quickfilter.ts
  - src/apps/adventure-map/rainplan.ts
  - src/apps/adventure-map/styles/map.css
  - src/apps/adventure-map/tabs.ts
  - src/apps/adventure-map/today.ts
  - src/apps/adventure-map/ui.ts
-->

---
### Requirement: Rain-aware picks

When today's forecast at the Shilin station origin (25.0936, 121.5262) counts as wet by the shared `isWet` rule, the 推薦 sub-view SHALL show a ☔ banner and SHALL only pick places with `is_indoor = true`. When the forecast request fails or times out after 5 seconds, the picks SHALL be computed without the weather factor and no weather banner SHALL be shown.

#### Scenario: Rainy day

- **WHEN** today's forecast counts as wet and the top-scoring place has `is_indoor = false`
- **THEN** that place is not listed and the ☔ banner is shown above the picks

#### Scenario: Weather unavailable

- **WHEN** the Open-Meteo request fails
- **THEN** picks are listed without the weather filter and no error toast is shown


<!-- @trace
source: adventure-map-mobile-ia
updated: 2026-12-24
code:
  - layouts/adventure-map/list.html
  - scripts/check-heat.ts
  - scripts/check-today-picks.ts
  - scripts/mobile-ia-audit.py
  - src/apps/adventure-map/fly.ts
  - src/apps/adventure-map/heat.ts
  - src/apps/adventure-map/index.ts
  - src/apps/adventure-map/placemap.ts
  - src/apps/adventure-map/quickfilter.ts
  - src/apps/adventure-map/rainplan.ts
  - src/apps/adventure-map/styles/map.css
  - src/apps/adventure-map/tabs.ts
  - src/apps/adventure-map/today.ts
  - src/apps/adventure-map/ui.ts
-->

---
### Requirement: Pick card actions

Each pick card SHALL show the place name, area, why it was picked (for example 「🔥 寶寶超想去」「🍂 當季」「🆕 新加入」), and two actions: 「🗳️ 提案」 changes the place to `proposed` through the existing propose flow, and 「👎 不要」 records a `nope` reaction through the existing reaction flow. After either action the list SHALL re-render without that place. Below the place cards the sub-view SHALL show one card linking to 懶人包 for the current month.

#### Scenario: Propose from a pick

- **WHEN** the user taps 「🗳️ 提案」 on a pick
- **THEN** the place's status becomes `proposed`, it disappears from 推薦, and it appears in 計畫 › 提案

<!-- @trace
source: adventure-map-mobile-ia
updated: 2026-12-24
code:
  - layouts/adventure-map/list.html
  - scripts/check-heat.ts
  - scripts/check-today-picks.ts
  - scripts/mobile-ia-audit.py
  - src/apps/adventure-map/fly.ts
  - src/apps/adventure-map/heat.ts
  - src/apps/adventure-map/index.ts
  - src/apps/adventure-map/placemap.ts
  - src/apps/adventure-map/quickfilter.ts
  - src/apps/adventure-map/rainplan.ts
  - src/apps/adventure-map/styles/map.css
  - src/apps/adventure-map/tabs.ts
  - src/apps/adventure-map/today.ts
  - src/apps/adventure-map/ui.ts
-->