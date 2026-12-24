# food-list-shop-identity Specification

## Purpose

Decide when records from different food lists describe the same restaurant, so awards and cuisine are attached to the correct shop and remain correct after every re-import.

## Requirements

### Requirement: Same address requires a matching name

The food list build SHALL treat two records at the same address as one shop only when their normalized names are equal, one contains the other, or the pair is listed as a known alias. Coordinate distance alone SHALL NOT merge records at the same address.

#### Scenario: Two restaurants in one hotel

- **WHEN** two records share a street address and have unrelated names
- **THEN** the build outputs two shops, each with only its own awards

##### Example: hotel address

- **GIVEN** record A named `Pierre Hermé` from the dessert list and record B named `晶華軒` from the Michelin list, both at `台北市中山區中山北路二段39巷3號` within 80 metres
- **WHEN** the build runs
- **THEN** shop `Pierre Hermé` has no Michelin award and shop `晶華軒` keeps its Michelin award

#### Scenario: Same restaurant with a branch suffix

- **WHEN** two records at one address are named `富錦樹台菜香檳` and `富錦樹台菜香檳 敦北店`
- **THEN** the build outputs one shop

---
### Requirement: Michelin cuisine lookup with sources

The build SHALL fill a missing Michelin cuisine from the lookup file, where every entry has a source URL. A cuisine supplied by the lists SHALL take precedence. A shop absent from both SHALL keep an empty cuisine.

#### Scenario: Cuisine missing in the lists

- **WHEN** a Michelin record has no cuisine and the lookup file has an entry for it
- **THEN** the output shop carries the lookup cuisine

#### Scenario: Lookup entry without a source

- **WHEN** a lookup entry has no source URL
- **THEN** the build stops with an error naming that entry

---
### Requirement: Misattached award cleanup preserves valid data

The cleanup SHALL delete only award rows attached to a shop that the rebuilt data assigns to a different shop. The deletion list SHALL be shown to the user and confirmed before it runs. The number of shops linked to wish-list places SHALL NOT decrease.

#### Scenario: Cleanup completed

- **WHEN** the confirmed cleanup has run
- **THEN** `Pierre Hermé` and `Old Bridge 義式冰淇淋` have no Michelin award, and the linked shop count is at least the count recorded before the cleanup
