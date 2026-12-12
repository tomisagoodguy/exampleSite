# events-browse Specification

## Purpose

Lets the couple browse upcoming Taipei/New Taipei/Keelung events on their own tab of the adventure map, sorted by distance from where they are, while keeping the event table free of expired rows and filling in missing coordinates during the daily sync.

## Requirements

### Requirement: Dedicated events tab

The adventure map page SHALL show events in a dedicated tab labelled 「🎪 活動」, reachable from the mobile 「🎒 玩」 sub-tab row and from the desktop top bar. The wish-list tab (`idea`) SHALL NOT render the events block. The events tab SHALL keep the existing event category chips, the search box filter, 「＋ 新增活動」, delete, and 「收進願望清單」 actions. The place category, attribute and region filter bars SHALL be hidden on the events tab, the same way they are hidden on the guides tab. The tab button SHALL show the count of events not yet ended. The events tab SHALL NOT be chosen as the opening tab.

#### Scenario: Events appear only on their own tab

- **WHEN** the user opens the wish-list tab
- **THEN** no 「🎪 最近雙北活動」 block is rendered in the wish-list
- **WHEN** the user taps 「🎪 活動」
- **THEN** the events list with category chips is shown and the place filter bars are hidden

#### Scenario: Mobile tab row fits a 390px screen

- **WHEN** the page is viewed at 390px width in the 「🎒 玩」 mode
- **THEN** all seven sub-tab buttons are visible without horizontal clipping or wrapping of a label

---
### Requirement: Sort events by distance from the user

The events tab SHALL offer two sort orders: the default order (featured first, then earliest end date) and 「📍 離我近的」. Selecting 「📍 離我近的」 SHALL request the browser geolocation only at that moment, never on page load. When a position is obtained, events with coordinates SHALL be ordered by straight-line distance ascending and each card SHALL show the distance in kilometres with one decimal; events without coordinates SHALL follow, in default order, each marked 「位置未知」. When geolocation is denied, unavailable, or times out, the list SHALL stay in default order, the sort SHALL revert to default, and a toast SHALL explain that the location could not be read. The obtained position SHALL be kept for the current page session only and SHALL NOT be stored in localStorage or sent to any server.

#### Scenario: Nearby sort with mixed coordinates

- **WHEN** the user taps 「📍 離我近的」 and allows geolocation
- **THEN** events with coordinates are listed nearest first with a km label, followed by events without coordinates labelled 「位置未知」

##### Example: ordering

| Event | Coordinates | Distance from user | Position in list | Label |
| ----- | ----------- | ------------------ | ---------------- | ----- |
| A | yes | 5.2 km | 2 | 5.2 km |
| B | yes | 0.8 km | 1 | 0.8 km |
| C | no | — | 3 | 位置未知 |

#### Scenario: Geolocation denied

- **WHEN** the user taps 「📍 離我近的」 and denies geolocation
- **THEN** the list keeps the default order, the default sort button is selected again, and a toast says the location could not be read

---
### Requirement: Fill missing event coordinates during daily sync

The daily Open Data sync SHALL, before calling `dating_map_upsert_events`, look up coordinates for synced events whose source data has no coordinates and whose stored row also has no coordinates. The lookup SHALL query ArcGIS `findAddressCandidates` with the address first and the venue name second, accept only a candidate with score at least 90 that falls inside the Taipei/New Taipei/Keelung bounding box and whose ArcGIS `Addr_type` is not an area-level match (`Locality`, `Region`, `Zone`, `Postal`, `PostalLoc`, `PostalExt`, `Country`), and pass the result as `lat` / `lng` in the upsert payload. At most 30 lookups SHALL run per sync. A failed or rejected lookup SHALL leave the event without coordinates and SHALL NOT fail the sync. The sync response SHALL report how many coordinates were filled.

#### Scenario: Event with address but no coordinates

- **WHEN** the sync receives an event with address 「台北市中山區中山北路一段 1 號」 and no coordinates, and no stored row has coordinates for it
- **THEN** ArcGIS is queried with that address and, on a score ≥ 90 hit inside the bounding box, the event is stored with those coordinates

#### Scenario: Hit outside the bounding box is rejected

- **WHEN** ArcGIS returns a score 100 candidate located in Kaohsiung for a venue name
- **THEN** the event is stored without coordinates and the sync still succeeds

#### Scenario: Area-level hit is rejected

- **WHEN** an event's address is only 「臺北市」 and ArcGIS returns a score 100 candidate with `Addr_type` `Locality`
- **THEN** the event is stored without coordinates

#### Scenario: Stored coordinates are not looked up again

- **WHEN** an event already has coordinates in `dating_map_events` and the source data still has none
- **THEN** no ArcGIS lookup is made for it and the stored coordinates are kept

---
### Requirement: Expired events are removed regardless of source

Each call to `dating_map_upsert_events` SHALL delete every row in `dating_map_events` whose `end_date` is more than 7 days before `p_today`, for all sources (`iculture`, `curated`, `manual`), not only the source being upserted.

#### Scenario: Manual event expires

- **GIVEN** a `manual` event with `end_date` 2026-12-01
- **WHEN** the daily `iculture` sync runs with `p_today` 2026-12-09
- **THEN** the manual event row is deleted
