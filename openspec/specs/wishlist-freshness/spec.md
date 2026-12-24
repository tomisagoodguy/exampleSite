# wishlist-freshness Specification

## Purpose

Flags wish-list places that are likely closed or whose exhibition period has ended, so the couple and the schedules stop planning around them, without deleting anything.

## Requirements

### Requirement: Weekly freshness check

Every Wednesday at 03:00 Asia/Taipei the system SHALL check places with status `idea`, `proposed` or `confirmed`:

- Ended: for every such place, when the note contains a date written as `YYYY/M/D` or `YYYY-MM-DD` right after「到」「至」「~」「～」or「–」, the last such date is before today, the place SHALL be flagged `ended`.
- Closed: up to 15 places with category `food`, `cafe`, `shop`, `diy`, `museum` or `stay`, coordinates present, and `stale_checked_at` null or older than 90 days, places used as guide stops first and then oldest check first, SHALL be looked up on Google Places with the same name-and-distance match used for opening hours. `CLOSED_PERMANENTLY` SHALL flag `closed`, `CLOSED_TEMPORARILY` SHALL flag `paused`; an operational match SHALL clear an existing `closed` or `paused` flag. Every looked-up place SHALL get `stale_checked_at` set, matched or not.

Each Google lookup SHALL count against the existing monthly maps quota; when the quota or the daily Google limit is reached the run SHALL stop looking up and keep the results so far.

#### Scenario: Exhibition ended

- **WHEN** a place's note contains「🕒 展期 2026/10/1 到 2026/11/30」and the check runs on 2026-12-16
- **THEN** the place is flagged `ended`

##### Example: note dates

| Note | Today | Flag |
| --- | --- | --- |
| 展期 2026/10/1 到 2026/11/30 | 2026-12-16 | ended |
| 展期至 2027-01-05 | 2026-12-16 | none |
| 營業 11:00–20:00 | 2026-12-16 | none |
| 2026/3/1 開幕 | 2026-12-16 | none |

#### Scenario: Closed shop

- **WHEN** a `cafe` place matches a Google place with `CLOSED_PERMANENTLY`
- **THEN** the place is flagged `closed` and its `stale_checked_at` is set

#### Scenario: Quota exhausted

- **WHEN** the monthly maps quota refuses the 6th lookup
- **THEN** the first 5 results are kept and the run ends without error

---
### Requirement: Freshness flag display

A wish-list or plan card of a flagged place SHALL show「⚠️ 可能已歇業」for `closed`,「⏸️ 暫停營業」for `paused`, or「📅 展期已結束」for `ended`, and a「仍在營業」button. Pressing the button SHALL clear the flag and set `stale_checked_at` to now, so the place is not looked up again for 90 days. Flags SHALL NOT change the place's status or remove it.

#### Scenario: Card shows flag

- **WHEN** a place flagged `closed` is shown in the wish list
- **THEN** its card shows「⚠️ 可能已歇業」and「仍在營業」

#### Scenario: Dismiss flag

- **WHEN** a person presses「仍在營業」
- **THEN** the flag disappears and the place keeps its status

---
### Requirement: Weekly schedule skips flagged places

The weekly recommendation schedule prompt SHALL NOT recommend a wish-list place with a non-null `stale_reason`, and SHALL treat a guide with a flagged stop as needing an extra opening check before recommending it: the flagged stop counts as open only when an official source says so, otherwise the guide SHALL NOT be recommended.

#### Scenario: Flagged place skipped

- **WHEN** the weekly schedule chooses wish-list places and one is flagged `ended`
- **THEN** that place is not among the picks
