## Purpose

Shows which of Taiwan's 22 counties and cities (plus island badges) the couple has visited, derived from existing map data and manual stamps, and suggests which county to fill next.

## ADDED Requirements

### Requirement: County evidence

The system SHALL decide each county as lit when at least one evidence item exists, without storing the result. A county key SHALL be the first three characters of an area after removing whitespace and replacing 臺 with 台, and SHALL be one of the 22 counties. Evidence SHALL be:

- a place with `status = 'done'` in the county, dated by `visit_date`
- a trip in `dating_map_docs` whose `date_text` starts with a `YYYY/M/D` date not later than today, lighting its `area_prefix`, dated by that start date
- an expense in `dating_map_ledger` linked to a place in the county, or linked to a trip whose `area_prefix` is in the county and dated on or after the trip's start date, dated by `spent_on`
- an unlocked achievement (by `achievementUnlock`) linked to a place in the county, dated by its unlock date
- a manual stamp for the county, dated by `stamped_on`

The first lit date SHALL be the earliest date among the county's evidence.

#### Scenario: Past trip lights its county

- **WHEN** the only data is trip `tainan-2026` with `date_text` 「2026/11/7（六）– 11/9（一）」 and `area_prefix` 台南市, and today is 2026-12-13
- **THEN** 台南市 is lit with first date 2026-11-07 and evidence 「旅行」, and the progress reads 已點亮 1／22

#### Scenario: Future trip does not light

- **WHEN** a trip's start date is after today
- **THEN** the trip is not evidence for its county

#### Scenario: Pre-trip booking does not light

- **WHEN** an expense is linked to a trip in 花蓮縣 and dated before the trip's start date, and nothing else is in 花蓮縣
- **THEN** 花蓮縣 is not lit

#### Scenario: Traditional character area

- **WHEN** a done place has area 「臺中市西區」
- **THEN** 台中市 is lit

### Requirement: Island badges

The system SHALL show island badges for 澎湖縣, 金門縣, 連江縣 (shown as 馬祖), and three extra badges not counted in the 22: 小琉球 (area starting 屏東縣琉球鄉), 綠島 (台東縣綠島鄉), 蘭嶼 (台東縣蘭嶼鄉). Evidence for an extra badge SHALL also light its parent county.

#### Scenario: Green Island lights Taitung

- **WHEN** an unlocked achievement links a place with area 「台東縣綠島鄉公館村」
- **THEN** the 綠島 badge and 台東縣 are both lit

### Requirement: Manual stamps

The table `dating_map_county_stamps` SHALL hold at most one stamp per county or extra badge (`county`, `stamped_on`, `note`, `stamped_by`), readable with the dating-map passphrase. `dating_map_stamp_county` SHALL check the passphrase, reject a future date, insert or overwrite the stamp and record the actor from `x-dating-map-who`. `dating_map_unstamp_county` SHALL check the passphrase and delete the stamp. Writes SHALL notify `dating_map_sync`. When the table cannot be read, the web page and the LINE bot SHALL treat it as having no stamps.

#### Scenario: Stamp with confirmation

- **WHEN** a user opens 嘉義市's stamp card, presses 「🏮 蓋章」, picks a date and presses 「✅ 確定蓋章」
- **THEN** the stamp is saved and 嘉義市 is lit with evidence 「手動蓋章」

#### Scenario: Unstamp keeps other evidence

- **WHEN** a user revokes the manual stamp of a county that also has a done place and confirms
- **THEN** the stamp row is deleted and the county stays lit

#### Scenario: Table missing

- **WHEN** `dating_map_county_stamps` does not exist
- **THEN** the light-up book still renders from the other evidence

### Requirement: Light-up book

The achievements tab SHALL offer a third book 「🏮 點亮台灣」 next to the two achievement books, showing its lit count out of 22. The book SHALL be loaded lazily and SHALL show a county map with lit counties in the lantern colour tokens for day and night themes, 「已點亮 N／22」, the island badges, and a stamp grid of the 22 counties. Opening a county SHALL show its stamp card with the first lit date, each evidence item and stamp actions.

#### Scenario: Switch to the book

- **WHEN** a user taps 「🏮 點亮台灣」 in the achievements tab
- **THEN** the achievement wall and lists are hidden, the map and stamp grid are shown, and the choice is remembered in `adv-ach-book`

### Requirement: Next puzzle suggestion

The system SHALL rank unlit counties other than 台北市 and show the top 3 with reasons. The score SHALL be `2×log2(1+guide trips) + 1.2×season fit + 1 if adjacent to a lit county + (0.8 if the matched window has enough days, otherwise −1.5) − 1.5 for 澎湖縣 and 連江縣 when the window starts in October–March − distance from 士林 in km / 250`. Guide trips SHALL count guides with any stop in the county, one per `trip_key`. Each suggestion with guides SHALL have a button that opens the guides tab with that county selected in the map filter.

#### Scenario: Show guides for the suggestion

- **WHEN** a user presses 「📚 看這裡的懶人包」 on the 台中市 suggestion
- **THEN** the guides tab opens with the county filter set to 台中市

### Requirement: Travel window

The system SHALL match each suggestion to a travel window. A county needing one or two days SHALL get the next Saturday–Sunday, unless an official long weekend starts on or before that Saturday. A county needing three days SHALL get the next official long weekend. Official long weekends SHALL come only from the 116 年政府行政機關辦公日曆表 published by 行政院人事行政總處; when none is left the next weekend SHALL be used and the page SHALL say so.

#### Scenario: Matching windows

- **WHEN** today is as in the example
- **THEN** the window is as listed

##### Example: windows

| Today | Need | Window |
| --- | --- | --- |
| 2026-12-13 | 2 days | 週末 12/19–12/20 |
| 2026-12-13 | 3 days | 元旦連假 1/1–1/3 |
| 2027-02-01 | 1 day | 春節連假 2/4–2/10 |
| 2028-01-05 | 3 days | 週末 1/8–1/9 |

### Requirement: LINE light-up command

The LINE bot SHALL reply to the whole-sentence messages `點亮`, `點亮地圖`, `點亮台灣`, `還沒去過哪`, `還沒去過哪裡`, `還沒去過哪?`, `還沒去過哪？` with a card showing the lit count out of 22, the lit and unlit counties, the island badges and the top suggestion with its window and reasons, with buttons for up to two of its guides that open the guide detail. The command SHALL only read data. When reading fails the bot SHALL reply with a short retry message.

#### Scenario: Ask what is left

- **WHEN** a user sends 「還沒去過哪」
- **THEN** the bot replies with the progress card and one or two 「📖」 guide buttons for the top suggestion
