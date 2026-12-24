# adventure-map-mobile-nav Specification

## Purpose

Defines the mobile (viewport narrower than 900px) navigation of the adventure map: four top-level groups in a single bottom bar, sub-views switched inside each group, and compatibility for existing `?tab=` links. It keeps the number of entry points fixed as features grow.

## Requirements

### Requirement: Mobile bottom bar shows four groups

On viewports narrower than 900px, the bottom bar SHALL show exactly four group buttons in this order: 🧭 探索, 🗳️ 計畫, 📸 回憶, 💰 記帳. The bar SHALL be a single row; the former two-layer bar (play/ledger mode row plus seven sub-tab buttons) SHALL NOT be shown. Each group button SHALL have a touch target of at least 44×44 CSS px and its label SHALL NOT be truncated at a 390px viewport width. The existing scroll auto-hide behaviour of the bottom bar SHALL keep working.

#### Scenario: Four buttons at 390px

- **WHEN** the page is opened at a 390×844 viewport after unlocking
- **THEN** the bottom bar shows four buttons labelled 探索, 計畫, 回憶, 記帳 in one row, none with clipped text, each at least 44px tall

#### Scenario: Desktop unaffected

- **WHEN** the page is opened at a 1280px wide viewport
- **THEN** the desktop deskbar shows the same buttons as before this change and the mobile bottom bar is not visible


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
### Requirement: Each group switches sub-views from a top segmented control

Each group SHALL show a sticky segmented control at the top of its content listing its sub-views, and SHALL remember the last sub-view chosen within the group for the current page session. The groups and sub-views SHALL be:

| Group | Sub-views (order) | Default sub-view |
| --- | --- | --- |
| 探索 | 推薦 (`today`), 願望清單 (`idea`), 懶人包 (`guides`), 活動 (`events`) | `today` |
| 計畫 | 提案 (`proposed`), 行程 (`itinerary`) | `proposed` when any place is proposed, otherwise `itinerary` |
| 回憶 | 成就 (`achievements`), 旅行 (`trips`) | `achievements` |
| 記帳 | none (segmented control hidden) | `ledger` |

The active sub-view SHALL be written to `#adv-app-root[data-active-tab]` with the same values used before this change, so existing per-tab CSS and filter rules keep applying.

#### Scenario: Switch inside a group

- **WHEN** the user taps 探索, then taps 懶人包 in the segmented control, then taps 計畫, then taps 探索 again
- **THEN** the 懶人包 sub-view is shown again and `data-active-tab` is `guides`

#### Scenario: Ledger has no segmented control

- **WHEN** the user taps 記帳
- **THEN** no segmented control is visible and the 公帳 panel is shown with a floating 「＋ 記一筆」 button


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
### Requirement: Opening group follows current activity

On first render at a viewport narrower than 900px, when no `?tab=` parameter is present, the page SHALL open 計畫 › 提案 if at least one place has status `proposed`; otherwise it SHALL open 探索 › 推薦.

#### Scenario: Something is proposed

- **WHEN** one place has status `proposed` and the page opens without `?tab=`
- **THEN** the 計畫 group is active and `data-active-tab` is `proposed`

#### Scenario: Nothing proposed

- **WHEN** no place has status `proposed` and the page opens without `?tab=`
- **THEN** the 探索 group is active and `data-active-tab` is `today`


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
### Requirement: Legacy tab links resolve to the new groups

A `?tab=` parameter SHALL open the matching group and sub-view on all viewports.

#### Scenario: Every legacy value maps

- **WHEN** the page opens with one of the `?tab=` values below
- **THEN** the listed group is active and `data-active-tab` is the listed value; an unknown value falls back to the opening rule

##### Example: tab mapping

| `?tab=` | Group | `data-active-tab` |
| --- | --- | --- |
| `idea` | 探索 | `idea` |
| `guides` | 探索 | `guides` |
| `events` | 探索 | `events` |
| `proposed` | 計畫 | `proposed` |
| `itinerary` | 計畫 | `itinerary` |
| `achievements` | 回憶 | `achievements` |
| `explore` | 回憶 | `achievements` (explore card expanded, as before) |
| `trips` | 回憶 | `trips` |
| `ledger` | 記帳 | `ledger` |
| unknown value | opening rule applies | opening rule applies |

#### Scenario: LINE ledger link

- **WHEN** the page opens with `?tab=ledger` at 390px
- **THEN** the 記帳 group button is active and the 公帳 panel is shown

#### Scenario: LINE radar link

- **WHEN** the page opens with `?tab=explore`
- **THEN** the 回憶 group is active, `data-active-tab` is `achievements`, and the 探索等級 card is expanded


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
### Requirement: Compact header outside the today view

On viewports narrower than 900px, the full Hero (illustration, title, subtitle, action buttons) and the dismissible banners above the board SHALL be shown only while 探索 › 推薦 is active. Every other sub-view SHALL show a compact header no taller than 64 CSS px containing the title and the Hero action buttons (📅 最近行程要去哪？, 🍴 現在去哪吃？, 🥂 吃大餐, and the other existing Hero actions) as one horizontally scrollable row. The first interactive element of the sub-view content SHALL start above y = 200px at a 390×844 viewport when the page is scrolled to the top.

#### Scenario: Trips content visible without scrolling

- **WHEN** the user opens 回憶 › 旅行 at 390×844
- **THEN** the compact header is shown instead of the full Hero and the 「＋ 新增旅行」 button starts above y = 200px

#### Scenario: Hero actions still reachable

- **WHEN** 計畫 › 行程 is active at 390px
- **THEN** the 📅 最近行程要去哪？ button is visible in the compact header and opens the same next-trip card as before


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
### Requirement: Itinerary lists upcoming days first

The 行程 sub-view SHALL list day groups whose date is today or later (Asia/Taipei) first in ascending date order, then the unscheduled group, then past day groups inside one collapsed 「📒 已去過 N 天」 block in descending date order. This ordering SHALL apply on all viewports.

#### Scenario: Upcoming before history

- **WHEN** today is 2026-12-24, 26 done places have dates before today and 2 confirmed places are dated 2026-12-26 and 2026-12-27
- **THEN** the first day group shown is 12/26, then 12/27, and the past days are inside a collapsed 「📒 已去過」 block below them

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