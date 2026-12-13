## Purpose

Assembles multi-day trip options from the all-Taiwan guide collection for a chosen number of days, budget, start date and transport preference, and lets the couple schedule an option or save it as a trip card.

## ADDED Requirements

### Requirement: Planner entry and inputs

The guides tab header SHALL show a「🧳 長假規劃器」button that lazily loads the planner module and opens a modal. The modal SHALL accept: days (2, 3, 4 or 5; default 3), total budget for two in NTD (optional), start date (default the next Saturday after today in Asia/Taipei; today being Saturday means next week's), transport preference (大眾運輸 or 開車; default 大眾運輸) and a「優先沒去過的縣市」toggle (default off). A start date earlier than today SHALL fall back to the default.

#### Scenario: Default start date

- **WHEN** the planner is opened on Sunday 2026-12-13
- **THEN** the start date defaults to 2026-12-19

#### Scenario: Module loads on demand

- **WHEN** the page loads without pressing the button
- **THEN** the planner module is not downloaded

### Requirement: Candidate assembly

The planner SHALL build candidates of exactly N days, one guide per day, from two sources: (a) each `trip_key` group, keeping only the first route of a day, trimmed to the first N days or extended with the nearest single-day guides in the same transport zone within 40 km of the group's centre; (b) for each county outside 台北市／新北市／基隆市, the county's single-day guides plus single-day guides in the same transport zone within 40 km of the county centre, chained greedily from the guide nearest 士林 to the nearest next guide. No place SHALL appear on two days of a type (b) candidate or an extension. Candidates that cannot reach N days SHALL be dropped. Guides needing permits, mountain huts, climbing, river tracing or camping, guides whose every place is done, and occasion-tagged guides outside their recommendation window SHALL be excluded; type (b) SHALL also exclude guides whose seasons exclude the start date's season.

#### Scenario: Trip group extended

- **WHEN** 4 days are requested and the 澎湖 3-day trip qualifies
- **THEN** a candidate holds its 3 days plus the nearest qualifying 澎湖 single-day guide as day 4

#### Scenario: No crossing transport zones

- **WHEN** a 宜蘭 cluster is built
- **THEN** it never includes a 新北市 guide even if it lies within 40 km

### Requirement: Option scoring

Each candidate SHALL be scored by season fit, occasions active within the date range, budget fit, travel effort from 士林 spread over the days, unvisited-county bonus (stronger when the toggle is on), share of already-done places, wish-list places, and a bonus for existing multi-day trips. The planner SHALL return the top 3 options, preferring distinct main counties.

#### Scenario: Unvisited county preferred

- **WHEN** the toggle is on and two otherwise equal options go to a county with done places and one without
- **THEN** the option in the county without done places ranks first

### Requirement: Day plan details

For each day an option SHALL show the date, guide title, stop count and the time span parsed from `time_text`. Every day except the last SHALL show a lodging area (the most frequent `area` among that day's places) with up to 2 `stay` places within 5 km as hints. Every day SHALL show a rainy backup: none needed when at least half the day's places are indoor; otherwise the nearest indoor-majority single-day guide in the same county not used elsewhere in the option; otherwise up to 2 indoor places within 5 km of the day's centre.

#### Scenario: Last day has no lodging

- **WHEN** a 3-day option is shown
- **THEN** days 1 and 2 show a lodging area and day 3 does not

### Requirement: Transport and budget estimate

Transport SHALL come from the rule table in `data.ts`, matched by the option's most frequent `area`. The budget breakdown SHALL list transport, lodging (per-night constant × nights), food (per-day constant × days) and tickets (amounts parsed from stop `cost`: first「N 元」×2, parking once and only when driving, free as 0, unparsable ignored), all labelled as estimates, with ✅ when the total is within the entered budget and ⚠️ with the overage otherwise. When driving is chosen for an island destination, the estimate SHALL use public transport and say so.

#### Scenario: Over budget

- **WHEN** the estimated total is 13,700 and the budget is 12,000
- **THEN** the option shows ⚠️ 超過預算 $1,700

##### Example: stop cost parsing

| cost text | transport | counted |
| --- | --- | --- |
| 全票 600 元起 | 大眾運輸 | 1200 |
| 停車 汽車 50 元／機車 20 元 | 大眾運輸 | 0 |
| 停車 汽車 50 元 | 開車 | 50 |
| 免費 | 任一 | 0 |
| 需購票 | 任一 | not counted |

### Requirement: Weather-aware ordering

When the start date is within 7 days of today, the planner SHALL fetch the Open-Meteo daily forecast for each day's centre (cached for an hour) and show it per day. For options assembled from county clusters, the planner SHALL reorder days to minimise the sum of outdoor share × rain chance, apply it only when it improves by more than 15, recompute lodging and backups, and note the change on the card. Forecast failure SHALL leave the options unchanged.

#### Scenario: Outdoor day moved off a rainy day

- **WHEN** day 1 of a cluster option is outdoor, day 2 is indoor, and day 1's date has 80% rain while day 2's has 10%
- **THEN** the two guides swap dates and the card notes the change

#### Scenario: Far start date

- **WHEN** the start date is 10 days away
- **THEN** no forecast is requested

### Requirement: Option actions

Each option SHALL offer「📅 排進行程」, which after confirmation sets each day's `idea`／`proposed` places to `confirmed` on that day's date in stop order (skipping places already scheduled or used on an earlier day);「✈️ 存成旅行卡片」, which after confirmation saves a trip card with the option title, M/D–M/D date text, a per-day summary, emoji 🧳, tag 🧳長假規劃器 and `area_prefix` set to the main county; and「📋 複製文字」, which copies a plain-text plan for LINE.

#### Scenario: Schedule needs confirmation

- **WHEN** 「📅 排進行程」 is pressed and the confirmation is cancelled
- **THEN** no place is changed
