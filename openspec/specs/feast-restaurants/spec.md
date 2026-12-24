# feast-restaurants Specification

## Purpose

Help the couple choose and book a nicer restaurant on any ordinary day, birthday, anniversary or festival by date, cuisine type and budget per person, with identical results on the web page and in LINE.

## Requirements

### Requirement: Feast date selection

The system SHALL default to an ordinary day with no date chosen, and SHALL show results without requiring a date. The system SHALL offer Christmas, New Year's Eve and Valentine's Day using the nearest `dating_map_occasions` row whose end date has not passed, plus every saved birthday or anniversary converted to its next yearly occurrence. Each option SHALL show its date and the number of days left. The web page SHALL also accept any date from today onward.

#### Scenario: Ordinary day

- **WHEN** the user opens the feature without choosing a date
- **THEN** restaurants are listed without closing-day filtering, and recorded weekly closing days are shown on each entry

#### Scenario: Saved yearly date already passed this year

- **WHEN** today is later than the saved month and day in the current year
- **THEN** the option shows the same month and day in the next year

##### Example: next occurrence

| Today | Saved month-day | Date offered | Days left |
| --- | --- | --- | --- |
| 2026-12-17 | 12-20 | 2026-12-20 | 3 |
| 2026-12-17 | 12-17 | 2026-12-17 | 0 |
| 2026-12-17 | 03-01 | 2027-03-01 | 74 |
| 2026-12-17 | 02-29 | 2027-02-28 | 73 |

#### Scenario: Festival table unavailable

- **WHEN** the festival table cannot be read
- **THEN** saved dates remain selectable and the web page still accepts another date

---
### Requirement: Saved feast dates stay private

The system SHALL store birthdays and anniversaries only in the password-protected settings table, and SHALL reject writes that lack the correct passphrase or contain an invalid month and day.

#### Scenario: Read without passphrase

- **WHEN** a client requests saved feast dates without the passphrase header
- **THEN** no saved date is returned

#### Scenario: Invalid date rejected

- **WHEN** a save request contains the month-day `13-40`
- **THEN** the save fails and the previously saved dates remain unchanged

---
### Requirement: Feast restaurant filtering

The system SHALL filter restaurants by one feast type or all types, and by one budget band per person before service charge. A restaurant SHALL match a band when its price range overlaps that band. A restaurant without a known price SHALL be listed after priced matches and labelled as having no known price. The system SHALL NOT estimate a price.

#### Scenario: Budget band applied

- **WHEN** the user picks a budget band
- **THEN** only restaurants whose price range overlaps the band appear as matches

##### Example: overlap with the 1,501 to 3,000 band

| Price range | Result |
| --- | --- |
| 1150 to 1500 | excluded |
| 2180 to 4380 | match |
| 3001 to 5000 | excluded |
| unknown | listed after matches, labelled as price not found |

#### Scenario: No match

- **WHEN** no restaurant matches the chosen type and budget
- **THEN** the system says so and offers a control that repeats the search with no budget limit

---
### Requirement: Regular closing days excluded

The system SHALL exclude a restaurant from the matches when the chosen date falls on one of its recorded weekly closing days. When closing days are unrecorded, the system SHALL keep the restaurant and state that closing days are unconfirmed.

#### Scenario: Chosen date is a closing day

- **WHEN** a restaurant closes on Mondays and the chosen date is 2026-12-21, a Monday
- **THEN** the restaurant is absent from the matches

#### Scenario: Closing days unknown

- **WHEN** a restaurant has no recorded closing days
- **THEN** it stays in the results with a note that closing days are unconfirmed

---
### Requirement: Curated restaurants before Michelin restaurants

When no feast reaction is stored, the system SHALL list curated restaurants first, followed by Michelin-listed restaurants in Taipei, New Taipei and Keelung that map to a feast type. A restaurant present in both sources SHALL appear once, as the curated entry carrying its Michelin badge.

#### Scenario: Restaurant in both sources

- **WHEN** a curated restaurant is also on the Michelin list
- **THEN** one entry appears, showing the curated details and the Michelin badge

#### Scenario: Michelin restaurant without a cuisine

- **WHEN** a Michelin-listed restaurant maps to no feast type
- **THEN** it does not appear in feast results

---
### Requirement: Feast result details

Each curated result SHALL show the name, district, price or price-not-found label, reason, checked date, map link and source links. A phone action SHALL appear only when a phone number is recorded. For Christmas and New Year's Eve, the results SHALL state that restaurants often switch to holiday set menus.

#### Scenario: No phone recorded

- **WHEN** a restaurant has no recorded phone number
- **THEN** no phone action is shown and the map link remains available

---
### Requirement: Same feast results on web and LINE

The web page and the LINE bot SHALL produce the same restaurants in the same order for the same date, type and budget. The LINE bot SHALL start the flow on the exact messages `吃大餐`, `平日大餐`, `約會餐廳`, `過節大餐`, `節日大餐`, `慶生餐廳`, `生日大餐` and `約會大餐`, and SHALL show every match in one reply without paging. The web page SHALL also show every match without paging.

#### Scenario: Start in LINE

- **WHEN** a known user sends `吃大餐`
- **THEN** the bot replies with the type choices for an ordinary day and a control for choosing a date

#### Scenario: Expense message unaffected

- **WHEN** a user sends `生日大餐 3200`
- **THEN** the message is handled as an expense, not as a feast search

---
### Requirement: Feast booking reminder

The web page SHALL show one booking reminder for the nearest feast date that is 0 to 21 days away and has not been dismissed. Dismissing it SHALL hide that date only. The system SHALL NOT send a LINE push for this reminder.

#### Scenario: Reminder window

- **WHEN** the nearest feast date is evaluated
- **THEN** the reminder is shown only inside the window

##### Example: boundaries

| Days left | Dismissed | Reminder |
| --- | --- | --- |
| 22 | no | hidden |
| 21 | no | shown |
| 0 | no | shown |
| 7 | yes | hidden, next eligible date is evaluated |

---
### Requirement: Partial data failure is visible

When one restaurant source cannot be read, the system SHALL show results from the other source and state which source is missing. When both fail, the system SHALL report the failure instead of reporting zero matches.

#### Scenario: Michelin list unavailable

- **WHEN** the curated table is readable and the Michelin list is not
- **THEN** curated results appear with a note that the Michelin list was not read
