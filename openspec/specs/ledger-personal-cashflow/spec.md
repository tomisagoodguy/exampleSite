# ledger-personal-cashflow Specification

## Purpose

Stores 阿康's personal credit card spending (Cathay and Taipei Fubon cards, not the shared CTBC card) next to the shared ledger, and shows in the monthly ledger review how much money left 阿康's pocket in a month: personal card spending plus what 阿康 actually put into the shared ledger.

## Requirements

### Requirement: Personal card spending table

The database SHALL have a table `dating_map_personal_spend` with one row per personal card transaction: `spent_on` (date), `auth_time` (text `HH:MM`), `card` (`cathay` or `fubon`), `merchant` (text, not empty), `category` (one of `food`, `transport`, `daily`, `clothes`, `sport`, `bills`, `subscription`, `other`), `amount` (integer NTD, negative for refunds), and `created_at`. The combination (`card`, `spent_on`, `auth_time`, `amount`) SHALL be unique. Reading SHALL require the same `x-dating-map-pass` header as the other `dating_map_*` tables; anonymous inserts, updates and deletes SHALL be rejected. Any insert, update or delete SHALL write the table name to `dating_map_sync`.

#### Scenario: Importing the same month twice

- **WHEN** the importer inserts the 2026-11 transactions with `ON CONFLICT DO NOTHING` and then inserts the same 36 rows again
- **THEN** the table holds 36 rows for 2026-11 and the second insert adds none

#### Scenario: Reading without the passphrase

- **WHEN** a client selects from `dating_map_personal_spend` without the `x-dating-map-pass` header
- **THEN** the result is an empty list

#### Scenario: Writing from the web page is rejected

- **WHEN** a browser client with the publishable key tries to insert a row into `dating_map_personal_spend`
- **THEN** the insert fails and no row is added


<!-- @trace
source: ledger-personal-cashflow
updated: 2026-12-09
code:
  - src/shared/types.ts
  - static/js/adventure-map.bundle.js
  - CLAUDE.md
  - src/apps/adventure-map/supabase.ts
  - src/apps/adventure-map/index.ts
  - src/apps/adventure-map/data.ts
  - src/apps/adventure-map/ledger.ts
-->

---
### Requirement: Monthly import of personal card spending

The existing monthly cloud task SHALL, independently of updating the claude.ai report page (a failure or skip on one side SHALL NOT stop the other), insert the previous month's Cathay and Fubon card transactions into `dating_map_personal_spend` through the Supabase connector, using `ON CONFLICT DO NOTHING`. Transactions of the CTBC card SHALL NOT be inserted. The 2026-11 transactions (36 rows, total 13,789) SHALL be inserted once by hand when the table is created.

#### Scenario: November backfill

- **WHEN** the backfill for 2026-11 has run
- **THEN** `select count(*), sum(amount) from dating_map_personal_spend where spent_on between '2026-11-01' and '2026-11-30'` returns 36 and 13789


<!-- @trace
source: ledger-personal-cashflow
updated: 2026-12-09
code:
  - src/shared/types.ts
  - static/js/adventure-map.bundle.js
  - CLAUDE.md
  - src/apps/adventure-map/supabase.ts
  - src/apps/adventure-map/index.ts
  - src/apps/adventure-map/data.ts
  - src/apps/adventure-map/ledger.ts
-->

---
### Requirement: Monthly cash outflow card in the ledger review

The ledger monthly review SHALL show a box titled 💳 阿康這個月流出多少 for the selected month whenever that month has personal card rows or 阿康 has shared-ledger outflow. The box SHALL show: personal card total with a per-category breakdown; 阿康's shared-ledger outflow, equal to 阿康's deposits plus 阿康's expenses with `method = 'own'` and `checked = false` in that month (the same definition as contributions); the sum of the two as the month's total outflow; and the shared ledger's total expenses for both people in that month as a comparison line. Months with no personal card rows and no 阿康 outflow SHALL NOT show the box. The box SHALL update when `dating_map_sync` reports a change to `dating_map_personal_spend`.

#### Scenario: Month with both sources

- **WHEN** the review for 2026-11 is opened with the data listed below
- **THEN** the box shows personal cards 13,789, shared-ledger outflow 10,060, total outflow 23,849, and shared expenses this month 9,000

##### Example: 2026-11

- **GIVEN** personal card rows summing to 13,789; ledger rows in 2026-11: 阿康 deposit 10,000, 阿康 own expense 60, 小黃 deposit 10,000, card expenses totalling 8,940
- **WHEN** the outflow is computed
- **THEN** personal = 13,789, shared outflow = 10,000 + 60 = 10,060, total = 23,849, shared expenses = 8,940 + 60 = 9,000

#### Scenario: Month without data

- **WHEN** the review is opened for a month with no personal card rows and no 阿康 deposit or own expense
- **THEN** no 💳 box appears

<!-- @trace
source: ledger-personal-cashflow
updated: 2026-12-09
code:
  - src/shared/types.ts
  - static/js/adventure-map.bundle.js
  - CLAUDE.md
  - src/apps/adventure-map/supabase.ts
  - src/apps/adventure-map/index.ts
  - src/apps/adventure-map/data.ts
  - src/apps/adventure-map/ledger.ts
-->