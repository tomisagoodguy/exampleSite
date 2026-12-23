## ADDED Requirements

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

## MODIFIED Requirements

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
