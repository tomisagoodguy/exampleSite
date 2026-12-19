## Purpose

Replace Threads search keywords that never lead to a saved restaurant or guide, using recorded results, without increasing how much is fetched.

## ADDED Requirements

### Requirement: Keyword results are measured

The system SHALL report for every Threads keyword the number of posts it first found and the number of those posts that led to a curated restaurant or an accepted guide within the last 28 days.

#### Scenario: Post found by two keywords

- **WHEN** a post first found by keyword A is found again by keyword B and leads to a curated restaurant
- **THEN** the result counts for keyword A only

### Requirement: Monthly keyword rotation

Once a month, for each topic, the system SHALL replace at most one active keyword that has been active for at least 28 days with zero results, choosing the one with the fewest posts, by the first candidate that was not retired within the last 180 days. It SHALL change nothing when the topic had no result at all in the period, when no keyword qualifies, or when no candidate is available.

#### Scenario: Rotation decision

- **WHEN** the monthly rotation runs for a topic
- **THEN** the outcome follows the table

##### Example: decisions

| Keywords (days active, posts, results) | Candidates | Outcome |
| --- | --- | --- |
| A(40,6,2) B(40,3,0) C(40,5,0) | X | B retired, X active |
| A(40,6,2) B(10,0,0) | X | no change |
| A(40,6,0) B(40,3,0) | X | no change |
| A(40,6,2) B(40,3,0) | none | no change |

#### Scenario: Run twice in one month

- **WHEN** the rotation runs a second time in the same month for the same topic
- **THEN** nothing changes

### Requirement: Fetch volume stays fixed

The number of active keywords per topic SHALL stay the same after a rotation, and the scraper SHALL never use more keywords than the limit in its settings file. The scraper SHALL use the keywords in the settings file when stored keywords cannot be read or are empty.

#### Scenario: Too many active keywords stored

- **WHEN** eight food keywords are active and the limit is six
- **THEN** the scraper uses the first six

#### Scenario: Stored keywords unavailable

- **WHEN** reading stored keywords fails
- **THEN** the scraper runs with the settings file and logs the reason

### Requirement: Keyword changes are reported

The weekly restaurant email SHALL include the results of each active keyword and every rotation since the previous email. New keyword ideas found by the scheduled task SHALL appear only as suggestions and SHALL NOT be activated without the user's approval.

#### Scenario: Rotation happened

- **WHEN** a keyword was replaced since the previous email
- **THEN** the email names the retired keyword, its replacement and the reason
