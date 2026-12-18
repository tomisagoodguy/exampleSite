## Purpose

Let each partner record what they think of a feast restaurant and use those records to order, hide and diversify the restaurants shown on the web page and in LINE.

## ADDED Requirements

### Requirement: One feast reaction per person per restaurant

The system SHALL let each partner hold at most one reaction per restaurant: want to eat, ate and loved, ate and ordinary, or not wanted. Choosing the same reaction again SHALL remove it, and choosing another SHALL replace it. Curated and Michelin-listed restaurants SHALL both accept reactions.

#### Scenario: Toggle and replace

- **WHEN** a partner chooses a reaction
- **THEN** the stored reaction follows the table

##### Example: state changes

| Current | Chosen | Stored afterwards |
| --- | --- | --- |
| none | want | want |
| want | want | none |
| want | loved | loved |
| not wanted | ordinary | ordinary |

#### Scenario: Wrong passphrase

- **WHEN** a reaction is submitted without the correct passphrase
- **THEN** it is rejected and nothing is stored

#### Scenario: Michelin restaurant becomes curated

- **WHEN** a Michelin-listed restaurant with a reaction is later added as a curated restaurant
- **THEN** the merged entry still shows that reaction

### Requirement: Not wanted restaurants are hidden

The system SHALL leave out every restaurant that either partner marked as not wanted, SHALL state how many were left out, and SHALL let the web page reveal them and remove the mark.

#### Scenario: One partner does not want it

- **WHEN** one partner marked a restaurant as not wanted and the other marked it as want
- **THEN** it is absent from the results on both web and LINE and is counted as left out

### Requirement: Feast ordering learns from reactions

The system SHALL order restaurants by direct reactions first and by the couple's taste for each cuisine type second, keeping the baseline order for ties. With no reactions stored and no restaurant matching a saved Google place (see `taste-hub`), the order SHALL equal the baseline order. With a budget selected, restaurants with known matching prices SHALL stay ahead of restaurants with unknown prices.

#### Scenario: No reactions

- **WHEN** no reaction is stored and no restaurant matches a saved Google place
- **THEN** the results are identical to the results before this capability existed

#### Scenario: Wanted restaurant moves up

- **WHEN** one partner wants restaurant C and nobody reacted to the others
- **THEN** restaurant C is listed first

##### Example: ordering

- **GIVEN** baseline order A (steak), B (teppanyaki), C (italian), D (teppanyaki), with want on C and loved on D
- **WHEN** results are listed with no budget limit
- **THEN** the order is C, D, B, A

### Requirement: Room for untried cuisine types

When at least one reaction exists, the system SHALL reserve one of every five positions for a restaurant whose cuisine types have no reaction from either partner, SHALL label it as a change of taste, and SHALL keep the order unchanged when no such restaurant exists.

#### Scenario: Four familiar restaurants in a row

- **WHEN** the first four restaurants are all of types with reactions and an untried type exists further down
- **THEN** the first restaurant of an untried type takes the fifth position with the label

### Requirement: Same feast reactions on web and LINE

The system SHALL offer reactions on the web page and on LINE restaurant cards, store them in the same place, and produce the same order in both. It SHALL NOT send push messages because of a reaction. A LINE reply SHALL mention when both partners want the same restaurant.

#### Scenario: React in LINE, read on web

- **WHEN** a partner marks a restaurant as want in LINE and then opens the web page
- **THEN** the web page shows that reaction and the same ordering

#### Scenario: All restaurants still listed

- **WHEN** reaction buttons make the LINE result larger
- **THEN** every matching restaurant is still listed within LINE size limits

### Requirement: Reaction failures never hide restaurants

The system SHALL list restaurants in baseline order with a notice when reactions cannot be read, and SHALL tell the user when a reaction was not saved.

#### Scenario: Reactions unavailable

- **WHEN** reading reactions fails
- **THEN** the restaurants are listed in baseline order with a notice that preferences are unavailable

#### Scenario: Save fails

- **WHEN** saving a reaction fails
- **THEN** the previous state stays visible and the user is told that it was not saved
