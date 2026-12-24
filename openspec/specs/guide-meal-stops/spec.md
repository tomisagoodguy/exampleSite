# guide-meal-stops Specification

## Purpose

Adds a meal stop from the couple's own food database to a day guide at display time, so a sightseeing-only route also tells them where to eat. It covers where the meal is placed, how the shop is chosen, and how LINE and the website present it.

## Requirements

### Requirement: Meal slot placement

The system SHALL compute meal slots from a guide's stops without modifying stored guide data. The system SHALL NOT add any slot when a stop's place category is `food` or when stop text states that a meal is already arranged. When at least two stops have `HH:MM` start times in ascending order, the system SHALL add a lunch slot after the last timed stop starting before 12:00 if the first timed stop starts at or before 12:00 and the route lasts until 12:00 or later, and SHALL add a dinner slot after the last timed stop starting before 18:00 if the route lasts until 16:30 or later. When times are absent, the system SHALL add one lunch slot in the middle gap of a guide that has two or more stops, and SHALL use the closest gap within two gaps of the middle when the middle gap has no eligible shop. At most one slot SHALL exist between the same two stops.

#### Scenario: Placement by schedule

- **WHEN** a guide without food stops is shown
- **THEN** the slots match its schedule

##### Example: placement cases

| Stops | Slots |
| --- | --- |
| 10:00, 11:30, 14:00 | lunch after stop 2 |
| 10:00, 14:00, 17:00 | lunch after stop 1, dinner after stop 3 |
| 14:00, 15:30 | none |
| no times, 4 stops | lunch after stop 2 |
| no times, 1 stop | none |

#### Scenario: Guide already includes a meal

- **WHEN** one stop links to a place with category `food`
- **THEN** no meal stop is added

---
### Requirement: Meal shop selection

For each slot the system SHALL consider only shops within 800 metres of the located stop before or after the slot. The system SHALL exclude shops already on the route, shops matching a place with a 👎 reaction, shops that serve only cafe or dessert items, Google saved entries without a specific cuisine kind, and shops known to be closed at that meal. The system SHALL prefer shops confirmed open over unconfirmed shops, and within each group SHALL prefer saved shops over award-list shops. Google saved entries that appear only in imported award lists SHALL be treated as award-list shops. When no shop remains, the slot SHALL be omitted.

#### Scenario: Saved shop preferred

- **WHEN** a saved shop and a Michelin-listed shop are both confirmed open within 800 metres
- **THEN** the saved shop is chosen

#### Scenario: Saved shop closed

- **WHEN** the only saved shop nearby is closed at lunch and an award-list shop is confirmed open
- **THEN** the award-list shop is chosen

#### Scenario: Nothing nearby

- **WHEN** no eligible shop is within 800 metres
- **THEN** the guide is shown without a meal stop

---
### Requirement: Meal stop disclosure

Each meal stop SHALL state the meal, the shop name, its source, its approximate distance from the nearer stop, and whether opening hours were confirmed for that meal. Unconfirmed hours SHALL be labelled as unconfirmed.

#### Scenario: Hours not confirmed

- **WHEN** no opening hours are available for the chosen shop
- **THEN** the meal stop states that opening hours are not confirmed

---
### Requirement: Meal stops in LINE recommendation cards

LINE one-day and half-day recommendation cards, including daily and weekly pushes, SHALL show meal stops inside the existing card after the corresponding stop without changing stop numbers and without sending an additional message. The system SHALL perform at most 3 extra Google lookups per card. A failure while choosing meal stops SHALL NOT prevent the card from being sent.

#### Scenario: Daily push with a meal stop

- **WHEN** the daily push selects a sightseeing-only guide with an eligible shop nearby
- **THEN** the same card contains the meal stop row and no extra message is sent

#### Scenario: Food data unavailable

- **WHEN** the food tables cannot be read
- **THEN** the card is sent without a meal stop

---
### Requirement: Meal stops on the website

The website SHALL request meal stops when a guide is first expanded, SHALL show them in the timeline at the same position with the same wording as LINE, and SHALL NOT trigger Google lookups. The endpoint SHALL require the map passphrase and a known identity. When the request fails, the rest of the guide SHALL remain usable.

#### Scenario: Expand a guide

- **WHEN** the user expands a sightseeing-only guide
- **THEN** the meal stop appears between the corresponding stops with a map link

#### Scenario: Endpoint failure

- **WHEN** the endpoint returns an error
- **THEN** the timeline shows its original stops only

#### Scenario: Missing passphrase

- **WHEN** a request has no valid passphrase
- **THEN** the endpoint responds with status 403
