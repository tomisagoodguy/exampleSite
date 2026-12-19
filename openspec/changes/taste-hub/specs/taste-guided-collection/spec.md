## Purpose

Give every scheduled collection task one shared taste brief so it mostly follows what the couple enjoys while keeping room for untried categories and never lowering its standards.

## ADDED Requirements

### Requirement: One taste brief for scheduled tasks

The system SHALL provide one command that prints a JSON taste brief with place category and scene weights, feast cuisine weights and reaction count, the least evidenced categories for exploration, saved place counts, saved cuisine counts, and names of places and restaurants marked not wanted. It SHALL list unreadable sources in `unavailable` and SHALL exit non-zero without partial output when it cannot produce the brief.

#### Scenario: Feast source unreadable

- **WHEN** feast taste cannot be read but place taste can
- **THEN** the brief lists `feast` in `unavailable` and still contains place weights

#### Scenario: Total failure

- **WHEN** the passphrase is missing
- **THEN** the command exits non-zero and prints no JSON

### Requirement: Restaurant picks follow feast taste

The weekly restaurant task SHALL read the taste brief before picking and fill about 80 percent of the listed restaurants from the types the couple likes most, with at least one restaurant of an exploration type when a qualified one exists. With fewer than five feast reactions it SHALL NOT use feast taste and SHALL say so in the email.

#### Scenario: Enough reactions

- **WHEN** at least five reactions exist and eight qualified restaurants are found
- **THEN** at least one listed restaurant is of an exploration type and the email names the types that influenced the choice

#### Scenario: Too few reactions

- **WHEN** three reactions exist
- **THEN** restaurants are chosen without feast taste and the email says there is not enough data yet

### Requirement: Guide collection follows place taste

The daily guide task SHALL read the taste brief before choosing articles, prefer categories with a higher weight, and use at least one of every five tried articles for exploration categories.

#### Scenario: Article allocation

- **WHEN** the task tries fifteen articles
- **THEN** at least three target exploration categories

### Requirement: Weekly outing keeps room to explore

The weekly outing task SHALL read the taste brief and choose at most two of its three picks by taste, leaving at least one pick outside the two highest weighted categories when a qualified guide exists.

#### Scenario: Three picks

- **WHEN** qualified guides exist in several categories
- **THEN** at least one pick is outside the two highest weighted categories and the email says which

### Requirement: Taste never lowers collection standards

The scheduled tasks SHALL apply the same verification, closure and acceptance rules regardless of taste, and SHALL continue without taste when the brief cannot be read.

#### Scenario: Liked type but unverified restaurant

- **WHEN** a restaurant of a favourite type has an address that does not match the post
- **THEN** it is not listed as a pick

#### Scenario: Brief unavailable

- **WHEN** the taste brief command fails
- **THEN** the task completes with its normal rules and reports that taste was unavailable
