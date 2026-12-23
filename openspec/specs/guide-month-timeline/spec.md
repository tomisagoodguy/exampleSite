# guide-month-timeline Specification

## Purpose

The guide month timeline presents routes for a selected calendar month using actual occasion dates, seasonal suitability, and all-year suitability. It helps users find timely routes quickly while keeping an all-year view available for search and browsing.

## Requirements

### Requirement: Month selection and date range

The guide timeline SHALL default to the current month in Asia/Taipei and SHALL NOT persist the selected month across fresh page entries. Selecting month M SHALL use the current year when M is the current month or a later month, and the next year when M is earlier than the current month. The month range SHALL include the first and last calendar dates of that month. The 「全年」 selection SHALL show the filtered flat guide list. On phones, the month selector SHALL scroll horizontally and bring the selected month into view; at viewport widths of at least 900px it SHALL show all 12 months without horizontal scrolling.

#### Scenario: January selected in December

- **WHEN** today is 2026-12-23 and the user selects January
- **THEN** the selected range is 2027-01-01 through 2027-01-31

#### Scenario: December selected in December

- **WHEN** today is 2026-12-23 and the user selects December
- **THEN** the selected range is 2026-12-01 through 2026-12-31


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
### Requirement: Date-aware guide sections

For a selected month, the timeline SHALL create an occasion section for each occasion row whose actual `start_date`–`end_date` interval overlaps that month and whose key is tagged on at least one eligible guide. `lead_days` SHALL NOT affect month membership. A guide with one or more occasion tags SHALL appear only when one of its tagged occasion rows overlaps the selected month. If multiple tagged occasion rows overlap, the guide SHALL appear once under the row with the earliest `start_date`, using the occasion key as a stable tie-breaker. A tagged guide without a matching date row SHALL NOT fall back to a season or all-year section. An untagged guide SHALL appear in the season section when its `seasons` includes the selected month's season, and SHALL appear in 「全年皆宜」 only when its `seasons` is empty. The season mapping SHALL be spring for months 3–5, summer for months 6–8, autumn for months 9–11, and winter for months 12, 1, and 2. Empty sections SHALL NOT be rendered.

#### Scenario: Occasion dates cross a year boundary

- **WHEN** today is 2026-12-23, January 2027 is selected, and an occasion row tagged by a guide runs from 2026-11-15 through 2027-01-15
- **THEN** the guide appears in that occasion section for January 2027

#### Scenario: Lead days do not add routes early

- **WHEN** a guide is tagged `sakura`, the `sakura` row starts on 2027-01-20 with `lead_days` 14, and December 2026 is selected
- **THEN** the guide does not appear in December 2026 solely because its recommendation window begins in December

#### Scenario: A route with two matching occasions is not duplicated

- **WHEN** a guide is tagged with two occasions whose actual date rows both overlap the selected month
- **THEN** the guide appears once under the matching occasion with the earliest `start_date`

#### Scenario: Untagged seasonal and all-year routes

- **WHEN** January is selected, an untagged route has `seasons = ['winter']`, and another untagged route has an empty `seasons` array
- **THEN** the first route appears under the winter section and the second appears under 「全年皆宜」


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
### Requirement: Multi-day trip continuity

If any day of a multi-day trip matches the selected month's sections, the timeline SHALL keep the entire `trip_key` group, place all days together once under the earliest matching section, and preserve the existing day ordering. Month and section counts SHALL count the visible guide-day cards, including every retained day of the trip.

#### Scenario: One matching day keeps the whole trip

- **WHEN** one day of a three-day `trip_key` trip matches an occasion section and the other days do not independently match a section
- **THEN** all three days appear together once under that occasion section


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
### Requirement: Occasion section status and ordering

Occasion sections SHALL be ordered by `start_date`. Each section SHALL show its actual date range and one of these status labels: 「倒數 N 天」 when today is before `start_date`, 「進行中」 when today is within the inclusive actual date interval, and dates only when the interval has ended. Countdown days SHALL be measured to `start_date` and SHALL NOT use `lead_days`. Guides within a section SHALL retain the active guide ordering, including taste ranking or newest-first ordering.

#### Scenario: Countdown, ongoing, and ended labels

- **WHEN** an occasion starts on 2027-01-10 and ends on 2027-01-20
- **THEN** on 2027-01-05 its status is 「倒數 5 天」, on 2027-01-10 its status is 「進行中」, and on 2027-01-21 it shows its date range without a status label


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
### Requirement: Filtered month and section counts

The month selector and every rendered section SHALL show counts for guide cards remaining after the retained guide filters and county-map selection are applied. The guide filter bar SHALL NOT show season, all-year suitability, or occasion filter chips. It SHALL retain the existing non-temporal filters, sorting controls, and map controls. A section count SHALL equal the number of guide cards rendered in that section.

#### Scenario: Retained filters update timeline counts

- **WHEN** a retained filter excludes a route from a month and its sections
- **THEN** the month count and affected section count both exclude that route

##### Example: City filter updates January counts

- **GIVEN** January has one city guide in an occasion section, one city guide in the winter section, and one mountain guide in 「全年皆宜」
- **WHEN** the user selects the city scene filter
- **THEN** January shows a count of 2, with section counts of 1 and 1, and the all-year guide is not rendered

#### Scenario: Season and occasion chips are replaced

- **WHEN** the guide filter bar is rendered
- **THEN** it contains no season, all-year suitability, or occasion chips, while the retained filters remain available

##### Example: Retained controls remain available

- **GIVEN** the guide filter bar is rendered with available guide data
- **WHEN** the user inspects its controls
- **THEN** 「全部」, 「🗺️ 地圖選」, 「☔ 雨天也能走」, 「🥂 慶祝約會」, scene, and duration controls remain, while season, 「全年皆宜」, and occasion controls are absent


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
### Requirement: Search, favorites, and focus modes

Entering a non-empty guide search query SHALL automatically show the all-year flat list without changing the selected month; clearing the query SHALL restore the previously selected month. The favorites mode SHALL remain a flat list in saved order. The selected month SHALL reset to the current month on a fresh page entry. A guide-focus action originating outside the timeline SHALL reveal the target guide by using the all-year flat view and clearing the current search, guide filters, favorites-only mode, and county-map selection before scrolling to and expanding the guide.

#### Scenario: Search temporarily uses the all-year list

- **WHEN** the user selects March, enters a non-empty query, and then clears the query
- **THEN** search results use the all-year flat list and clearing the query restores March

##### Example: Search restores the selected month

- **GIVEN** March is selected and the guide search is empty
- **WHEN** the user enters 「櫻花」 and then clears the query
- **THEN** the search result is a flat all-year list and the March timeline returns after clearing

#### Scenario: Favorites stay flat and ordered

- **WHEN** favorites mode is active
- **THEN** the timeline shows a flat list in saved order, without section headings

##### Example: Favorites retain saved order

- **GIVEN** the saved guide order is guide 42 followed by guide 7
- **WHEN** favorites mode is active
- **THEN** the flat list renders guide 42 before guide 7 and renders no timeline section headings

#### Scenario: External focus reveals a filtered-out guide

- **WHEN** an external action focuses a guide excluded by the selected month, search, a guide filter, favorites-only mode, or county selection
- **THEN** the timeline reveals that guide in the all-year flat view, clears conflicting constraints, expands its card, and scrolls it into view

##### Example: Focus clears search and county selection

- **GIVEN** guide 501 is hidden by a search for 「櫻花」 and a county selection for Taipei
- **WHEN** an external action focuses guide 501
- **THEN** the search and county selection are cleared, guide 501 is visible in the flat all-year list, and its card is expanded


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
### Requirement: Section disclosure and sticky headings

The first three occasion sections SHALL be expanded by default; later occasion sections, the season section, and 「全年皆宜」 SHALL be collapsed by default. Users SHALL be able to expand or collapse each section. While scrolling through a section, its heading SHALL remain visible as a sticky heading.

#### Scenario: Default section expansion

- **WHEN** a month renders four occasion sections, a season section, and an all-year section for the first time
- **THEN** the first three occasion sections are expanded and all remaining sections are collapsed

##### Example: First three occasion sections open

- **GIVEN** the rendered sections are occasion A, occasion B, occasion C, occasion D, winter, and 「全年皆宜」
- **WHEN** the month view first renders
- **THEN** occasion A, B, and C are expanded, while occasion D, winter, and 「全年皆宜」 are collapsed

#### Scenario: User toggles a section

- **WHEN** the user activates a collapsed section heading
- **THEN** that section's guide cards become visible and its disclosure state is announced to assistive technology

##### Example: Expand a collapsed section

- **GIVEN** the winter section is collapsed and its disclosure control has `aria-expanded="false"`
- **WHEN** the user activates the winter heading
- **THEN** its guide cards become visible and the control has `aria-expanded="true"`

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