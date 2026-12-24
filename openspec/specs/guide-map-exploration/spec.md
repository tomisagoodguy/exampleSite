# guide-map-exploration Specification

## Purpose

This capability lets users explore guide stops spatially, from neighborhood-level density to individual locations. It helps users identify where activities cluster and which saved guides include each place.

## Requirements

### Requirement: Explore guide stops with a separate street-level map

The guide tab SHALL provide a street-level map control separate from the existing county selector. Opening the street-level map SHALL show geocoded stops from the currently searched and facet-filtered guides. It SHALL retain the existing guide search and facet selections. The county selector SHALL remain available and SHALL continue filtering guide cards as before. Stops without a linked place or with missing or invalid coordinates SHALL NOT appear in the map. When any stops are omitted for missing location data, the map SHALL show the number omitted. When no eligible stop has usable coordinates, the map SHALL show an explanatory empty state instead of an empty map.

#### Scenario: Open the street-level map without replacing county selection

- **WHEN** the user opens the street-level map from the guide tab
- **THEN** the map shows geocoded stops from the current guide search and facet results
- **AND** the existing county selector remains independently available

#### Scenario: Map follows guide search and facets

- **GIVEN** the current search and selected facets leave guides A and B visible and exclude guide C
- **WHEN** the street-level map is opened
- **THEN** its heat data and stop-to-guide associations include A and B and exclude C

#### Scenario: Stops without coordinates are excluded and disclosed

- **GIVEN** eligible guide stops include two geocoded places and one stop without a usable place coordinate
- **WHEN** the street-level map is opened
- **THEN** only the two geocoded places contribute to the map
- **AND** the map identifies that one stop was omitted

#### Scenario: No geocoded stops are available

- **GIVEN** no eligible guide stop has a usable place coordinate
- **WHEN** the street-level map is opened
- **THEN** an explanatory empty state is shown instead of an empty map

---
### Requirement: Switch heat metrics

The map SHALL provide two heat metrics: unique places and stop mentions. In unique-place mode, each `place_id` in the eligible guide stops SHALL contribute one unit regardless of how many eligible stops reference it. In stop-mention mode, each eligible guide-stop record with a usable place coordinate SHALL contribute one unit. The map SHALL open in unique-place mode each time it is opened. Switching metrics SHALL update the heat layer without discarding the current map position or zoom.

#### Scenario: Unique-place mode counts each place once

- **GIVEN** eligible stops contain place IDs 10, 10, and 20
- **WHEN** the map uses unique-place mode
- **THEN** place 10 contributes one unit and place 20 contributes one unit

#### Scenario: Stop-mention mode counts each stop record

- **GIVEN** eligible stops contain place IDs 10, 10, and 20
- **WHEN** the map uses stop-mention mode
- **THEN** place 10 contributes two units and place 20 contributes one unit

#### Scenario: Metric switching preserves the map view

- **GIVEN** the user has panned and zoomed the map
- **WHEN** the user switches the heat metric
- **THEN** the heat data updates and the map retains its current center and zoom

---
### Requirement: Explore hotspots and navigate to associated guides

At overview scale, the map SHALL show the selected heat metric. When the user zooms into a hotspot, the map SHALL reveal individual place markers. Selecting a marker SHALL show the place name, district when available, and each eligible guide that contains the place. Selecting an associated guide SHALL close the map, expand the corresponding guide card, and scroll it into view.

#### Scenario: Zoom from a hotspot to individual stops

- **GIVEN** a hotspot represents multiple nearby geocoded places
- **WHEN** the user zooms into that hotspot
- **THEN** the map reveals individual markers for the nearby places

#### Scenario: Marker lists associated guides

- **GIVEN** a place appears in two eligible guides
- **WHEN** the user selects its map marker
- **THEN** the place name and district when available are shown
- **AND** both eligible guide titles are available from the marker details

#### Scenario: Navigate from a marker to a guide

- **GIVEN** the user selects an associated guide from a marker's details
- **WHEN** the guide is chosen
- **THEN** the map closes, the matching guide card is expanded, and the page scrolls to that card
