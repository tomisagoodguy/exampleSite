## Purpose

Lets the couple pick a Taiwan county on a map from three clear viewing angles and see what that county is known for before browsing its places.

## ADDED Requirements

### Requirement: Three view angles

The 3D island SHALL offer three view buttons「鳥瞰」「斜看」「平視」, with「斜看」active when the island first appears. Pressing a button SHALL move the camera to that angle and mark only that button as pressed. Rotating the island by dragging SHALL leave no view button pressed. The「⌂」button SHALL restore the「斜看」angle and its pressed state. The camera SHALL stay above the sea board at every angle.

#### Scenario: Switch to eye level

- **WHEN** the user presses「平視」
- **THEN** the camera moves to the low angle and only「平視」has `aria-pressed="true"`

#### Scenario: Drag clears the pressed view

- **WHEN** the user drags the island with a mouse
- **THEN** none of the three view buttons has `aria-pressed="true"`

#### Scenario: Reduced motion

- **WHEN** the system prefers reduced motion and a view button is pressed
- **THEN** the camera changes angle without animating

### Requirement: County specialties

When a county is selected, the county map SHALL show a「當地名產」row listing 3 to 4 specialties of that county, in both the 3D and the flat mode, on the wishlist and on the guides tab. Each specialty SHALL be a link that opens a Google Maps search for the county name plus the specialty in a new tab. The row SHALL be absent when no county is selected. Every county in `TAIWAN_COUNTIES` SHALL have an entry. The row SHALL NOT name specific shops.

#### Scenario: Selecting a county

- **WHEN** the user selects 台南市
- **THEN** the row lists the 台南市 specialties

#### Scenario: Clearing the selection

- **WHEN** the user presses「✕ 換一個」
- **THEN** the specialties row disappears

##### Example: search link

- **GIVEN** the county 台南市 and the specialty 牛肉湯
- **WHEN** the link is built
- **THEN** its decoded query is `台南市 牛肉湯`
