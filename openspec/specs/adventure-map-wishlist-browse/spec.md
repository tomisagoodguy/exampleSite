# adventure-map-wishlist-browse Specification

## Purpose

Defines how the adventure map wishlist is browsed once it holds thousands of places: signalled places first, search and quick filters as the main entry, and an on-demand clustered map, without deleting or hiding any data.

## Requirements

### Requirement: Signalled places shown first

The 願望清單 sub-view SHALL show a 「💕 我們挑過的」 block directly below the quick filter row and the 清單｜地圖 switch, above every other wishlist list (recently added, region groups, county map), listing idea places with heat ≥ 2 (see the heat score in adventure-map-today-picks) sorted by heat descending, then newer `created_at`. The block SHALL show at most 12 rows and a 「看全部 N 筆」 button when more exist. When no place qualifies, the block SHALL be hidden.

#### Scenario: Liked place listed first

- **WHEN** one idea place has `liked_by = ["阿康"]` and 3,458 have no signal
- **THEN** 「💕 我們挑過的」 shows exactly that one place above the region groups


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
### Requirement: Quick filter chips

The 願望清單 sub-view SHALL show a sticky row of quick filter chips under the search box: 📍 附近, ☔ 下雨可去, 💕 寶寶要去, 🆕 新加入. Chips SHALL combine with AND and with the search text. 附近 SHALL request the browser location once and keep places within 10 km sorted by distance; when location is denied the chip SHALL turn off and show the toast 「沒拿到位置，先用其他篩選」. 下雨可去 SHALL keep `is_indoor = true`. 寶寶要去 SHALL keep places whose `note` contains `寶寶` or where `小黃` (寶寶) reacted `fire`. 新加入 SHALL keep places created within the last 14 days. The chip row SHALL show the result count.

#### Scenario: Combine chips with search

- **WHEN** the user turns on ☔ 下雨可去 and types 咖啡
- **THEN** only indoor idea places matching 咖啡 are listed and the count shows that number

#### Scenario: Location denied

- **WHEN** the user taps 📍 附近 and denies location permission
- **THEN** the chip is off, the toast 「沒拿到位置，先用其他篩選」 appears, and the list is unchanged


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
### Requirement: Clustered wishlist map

The 願望清單 sub-view SHALL offer a 清單｜地圖 switch. 地圖 SHALL load the map bundle on demand (not in the entry bundle) and show every currently filtered idea place that has coordinates as a clustered marker. Tapping a cluster SHALL zoom in; tapping a place SHALL show its name, area and a 「🗳️ 提案」 button. The map SHALL show 「N 筆沒有座標，不在地圖上」 when filtered places lack coordinates. When the bundle fails to load, the switch SHALL return to 清單 and show the existing chunk-failure message.

#### Scenario: Filters apply to the map

- **WHEN** ☔ 下雨可去 is on and the user switches to 地圖
- **THEN** only indoor places with coordinates are drawn, and the missing-coordinate note counts only filtered places

#### Scenario: Map bundle not in entry

- **WHEN** `yarn build` finishes
- **THEN** `static/js/adventure-map.bundle.js` does not contain the markercluster code and a separate `static/assets/placemap-*.js` chunk exists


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
### Requirement: One-row filter area on mobile

On viewports narrower than 900px, the 願望清單 sub-view SHALL show the search box and the quick filter chips as the only filter rows above the list; the existing category, attribute and region filter bars SHALL move behind a 「⚙️ 篩選」 chip at the end of the chip row that opens them in a bottom sheet, and the chip SHALL show how many of those filters are active. Each wishlist row SHALL show who liked or reacted 🔥 (names as small badges) and a ☔ badge when `is_indoor = true`.

#### Scenario: First result near the top

- **WHEN** the user opens 探索 › 願望清單 at 390×844 with no filters active
- **THEN** the search box and one chip row are the only filter controls visible and the 「💕 我們挑過的」 block or first list group starts above y = 320px

#### Scenario: Advanced filters still available

- **WHEN** the user taps 「⚙️ 篩選」 and chooses region 北北基
- **THEN** the sheet closes, the chip reads 「⚙️ 篩選 1」, and only 北北基 places are listed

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