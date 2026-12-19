## Purpose

Use places and restaurants the couple saved in Google Maps as a light preference signal when ordering guides and feast restaurants, on web and LINE alike.

## ADDED Requirements

### Requirement: Saved places are matched in the database

The system SHALL expose the places and feast restaurants that match a self-saved Google place through one database view readable only with the passphrase. A saved place counts only when at least one of its lists is not an imported award list and it lies inside Taiwan. A match requires both points within about 150 metres and the first four characters of either normalized name appearing in the other. The view SHALL NOT expose list names.

#### Scenario: Matching place

- **WHEN** a saved place named "Cafe Lumi (Daan)" in a personal list lies 40 metres from the place "Cafe Lumi"
- **THEN** the view returns that place

#### Scenario: Imported list only

- **WHEN** a restaurant appears only in an imported award list
- **THEN** it does not count as saved

#### Scenario: Without passphrase

- **WHEN** the view is read without the passphrase header
- **THEN** it returns no rows

### Requirement: Guides with saved places rank higher

Guide ordering on web and LINE SHALL add one fixed bonus, smaller than the wish-list bonus, to every guide with at least one stop matching a saved place, once per guide. With no saved matches available the scores SHALL equal the scores without this capability.

#### Scenario: One saved stop

- **WHEN** two otherwise identical guides differ only in that one has a saved stop
- **THEN** that guide's score is higher by the saved bonus

##### Example: bonus size

| Saved stops | Score change | Notes |
| ----------- | ------------ | ----- |
| 0 | 0 | unchanged |
| 1 | +0.5 | about 1.6 times the draw chance |
| 3 | +0.5 | counted once per guide |

#### Scenario: Matches unavailable

- **WHEN** reading saved matches fails
- **THEN** guides are ordered exactly as before and nothing is shown to the user

### Requirement: Saved feast restaurants count as a light want

Feast ordering on web and LINE SHALL treat a restaurant matching a saved place as a reaction weaker than want and good, and SHALL still hide it when anyone marked it not wanted. With neither reactions nor saved matches, the order SHALL equal the baseline order.

#### Scenario: Saved but no reactions

- **WHEN** restaurant B is saved and nobody reacted to any restaurant
- **THEN** B is listed before restaurants nobody saved or reacted to

##### Example: ordering with saved

- **GIVEN** baseline order A, B, C, D, with B saved and want on D
- **WHEN** results are listed with no budget limit
- **THEN** the order is D, B, A, C

#### Scenario: Saved but not wanted

- **WHEN** restaurant B is saved and one partner marked it not wanted
- **THEN** B is not in the main list
