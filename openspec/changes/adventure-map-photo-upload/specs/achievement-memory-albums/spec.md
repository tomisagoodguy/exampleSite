## MODIFIED Requirements

### Requirement: Build theme albums from unlocked achievements

The system SHALL derive theme albums from existing achievement book and category assignments, and SHALL include photos attached to an unlocked achievement and photos attached to its linked places. The system SHALL NOT include photos belonging only to locked achievements. A theme with no collected photos SHALL NOT be listed as an available album. The system SHALL permit a photo source to appear in multiple theme albums.

#### Scenario: Collect photos for an unlocked achievement

- **GIVEN** an unlocked achievement has its own attached photos and a linked place with attached photos
- **WHEN** the user opens its assigned theme album
- **THEN** the album includes both sets of photos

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

The system SHALL build all memories from photos associated with unlocked achievements and SHALL list each photo no more than once in the timeline. The system SHALL sort dated items from newest to oldest. A photo with a recorded capture time SHALL use its capture date. Otherwise a photo attached to a place SHALL use its linked place's visit date, and a photo attached to an achievement SHALL use its achievement's unlock date. The system SHALL identify each date as a capture, visit, or unlock date. Photos without a valid source date SHALL appear in a clearly identified undated group.

#### Scenario: Sort memories and label source dates

- **GIVEN** an unlocked achievement has a linked place photo dated 2026-10-03 and an achievement photo unlocked on 2026-10-08
- **WHEN** the user opens all memories
- **THEN** the achievement photo appears before the place photo and their dates are identified as unlock and visit dates respectively

##### Example: Descending order

- **GIVEN** dated photos with source dates 2026-10-03 and 2026-10-08
- **WHEN** the timeline is ordered
- **THEN** the 2026-10-08 photo precedes the 2026-10-03 photo

#### Scenario: Prefer the capture date

- **GIVEN** a photo captured on 2026-09-20 is attached to an achievement unlocked on 2026-10-08
- **WHEN** the user opens all memories
- **THEN** the photo is listed under 2026-09-20 and its date is identified as a capture date

#### Scenario: Deduplicate the same photo source

- **GIVEN** the same photo is collected through more than one unlocked achievement
- **WHEN** the user opens all memories
- **THEN** that photo appears once in the timeline

#### Scenario: Group photos with no valid date

- **GIVEN** an included photo has no recorded capture time and no valid visit date or achievement unlock date
- **WHEN** the user opens all memories
- **THEN** the photo appears in the undated group without an inferred capture date
