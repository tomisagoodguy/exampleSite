# achievement-memory-albums Specification

## Purpose

Achievement memory albums make photos already associated with unlocked achievements browsable by theme and as one chronological collection. The feature reuses existing photo files and achievement data without creating another photo store.

## Requirements

### Requirement: Provide a dedicated achievement memory album view

The system SHALL provide a memory album view reachable from the achievement section. The view SHALL allow users to browse theme albums and all memories, and SHALL preserve the existing achievement view and photo viewer behavior.

#### Scenario: Open the memory album view

- **WHEN** a user opens the memory album view from the achievement section
- **THEN** the system presents controls for theme albums and all memories

#### Scenario: Return to achievements

- **WHEN** a user leaves the memory album view
- **THEN** the existing achievement view remains available with its existing unlock and photo behavior

---
### Requirement: Build theme albums from unlocked achievements

The system SHALL derive theme albums from existing achievement book and category assignments, and SHALL include photos from an unlocked achievement's own photo folder and linked place photo folders. The system SHALL NOT include photos belonging only to locked achievements. A theme with no collected photos SHALL NOT be listed as an available album. The system SHALL permit a photo source to appear in multiple theme albums.

#### Scenario: Collect photos for an unlocked achievement

- **GIVEN** an unlocked achievement has photos in its own folder and in a linked place folder
- **WHEN** the user opens its assigned theme album
- **THEN** the album includes photos from both folders

#### Scenario: Exclude locked achievements and empty themes

- **GIVEN** a theme contains a locked achievement and no photos from unlocked achievements
- **WHEN** the user opens the theme album list
- **THEN** the locked achievement's photos are excluded and the empty theme is not listed

#### Scenario: Reuse a photo across themes

- **GIVEN** one photo source is included by two theme definitions
- **WHEN** the user browses either theme album
- **THEN** that photo is available in both albums

---
### Requirement: Present all memories as a dated, deduplicated timeline

The system SHALL build all memories from photos associated with unlocked achievements and SHALL list each photo source URL no more than once in the timeline. The system SHALL sort dated items from newest to oldest. A place-folder photo SHALL use its linked place's visit date; an achievement-folder photo SHALL use its achievement's unlock date. The system SHALL identify the date as a visit or unlock date, not a capture date. Photos without a valid source date SHALL appear in a clearly identified undated group.

#### Scenario: Sort memories and label source dates

- **GIVEN** an unlocked achievement has a linked place photo dated 2026-10-03 and an achievement-folder photo unlocked on 2026-10-08
- **WHEN** the user opens all memories
- **THEN** the achievement-folder photo appears before the place photo and their dates are identified as unlock and visit dates respectively

##### Example: Descending order

- **GIVEN** dated photos with source dates 2026-10-03 and 2026-10-08
- **WHEN** the timeline is ordered
- **THEN** the 2026-10-08 photo precedes the 2026-10-03 photo

#### Scenario: Deduplicate the same photo source

- **GIVEN** the same photo URL is collected through more than one unlocked achievement
- **WHEN** the user opens all memories
- **THEN** that URL appears once in the timeline

#### Scenario: Group photos with no valid date

- **GIVEN** an included photo has no valid visit date or achievement unlock date
- **WHEN** the user opens all memories
- **THEN** the photo appears in the undated group without an inferred capture date

---
### Requirement: Open album photos with the existing photo viewer

The system SHALL open a selected album photo in the existing photo viewer and SHALL retain its existing caption and navigation behavior.

#### Scenario: View a captioned album photo

- **GIVEN** an album photo has a caption
- **WHEN** the user selects the photo
- **THEN** the existing photo viewer displays the photo and its caption
