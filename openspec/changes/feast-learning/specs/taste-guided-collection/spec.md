## Purpose

Make the scheduled restaurant and guide collection look for what the couple enjoys while keeping part of every run for things they have not tried.

## ADDED Requirements

### Requirement: Restaurant picks follow feast taste

The weekly restaurant task SHALL read the couple's cuisine taste before picking and fill about 80 percent of the listed restaurants from the types they like most, with at least one restaurant of a type without reactions when a qualified one exists. With fewer than five stored reactions it SHALL NOT use taste and SHALL say so in the email.

#### Scenario: Enough reactions

- **WHEN** at least five reactions exist and eight qualified restaurants are found
- **THEN** at least one listed restaurant is of a type without reactions and the email names the types that influenced the choice

#### Scenario: Too few reactions

- **WHEN** three reactions exist
- **THEN** restaurants are chosen without taste and the email says there is not enough data yet

### Requirement: Guide collection follows place taste

The daily guide task SHALL read the couple's place taste before choosing articles, prefer categories with a higher weight, and use at least one of every five tried articles for the categories with the least evidence.

#### Scenario: Article allocation

- **WHEN** the task tries fifteen articles
- **THEN** at least three target categories with the least evidence

### Requirement: Taste never lowers collection standards

The scheduled tasks SHALL apply the same verification, closure and acceptance rules regardless of taste, and SHALL continue without taste when it cannot be read.

#### Scenario: Liked type but unverified restaurant

- **WHEN** a restaurant of a favourite type has an address that does not match the post
- **THEN** it is not listed as a pick

#### Scenario: Taste unavailable

- **WHEN** reading taste fails
- **THEN** the task completes with its normal rules and reports that taste was unavailable
