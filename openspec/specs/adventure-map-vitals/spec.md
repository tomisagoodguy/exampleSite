# adventure-map-vitals Specification

## Purpose

Record how fast the adventure map actually loads for its two real users after they unlock it, so that performance work can be judged with field data instead of lab runs that only reach the passphrase screen.

## Requirements

### Requirement: Collect load metrics after unlock

After the passphrase is verified and the first `renderAll` has run, the adventure map SHALL load the measurement code as a separate chunk and collect LCP, INP, CLS, FCP and TTFB for that page load. It SHALL also record two custom metrics measured in milliseconds from navigation start: `adv_cached_render` (the board was first drawn from data stored on the device) and `adv_fresh_render` (data read from the network was drawn, or was found unchanged). When the network data is unchanged, the `adv_fresh_render` row SHALL carry the note `unchanged`. Each row SHALL carry the same `page_id` for one page load, the device class (`mobile` or `desktop`), the connection type when the browser exposes it, and the bundle version from the `?v=` query of the main bundle URL.

#### Scenario: Unlock with stored data

- **WHEN** a user with a remembered passphrase and stored data opens the adventure map and the network data differs from the stored data
- **THEN** the collected rows include `adv_cached_render` and `adv_fresh_render` with the same `page_id`, and `adv_fresh_render` has no note

#### Scenario: Data unchanged since last visit

- **WHEN** the bootstrap check reports that the database has not changed since the stored version
- **THEN** the `adv_fresh_render` row has the note `unchanged`

#### Scenario: No measurement before unlock or in offline view

- **WHEN** the page stays on the passphrase dialog, the passphrase is wrong, or the offline view is shown
- **THEN** no measurement chunk is loaded and no rows are sent

#### Scenario: Measurement does not delay first render

- **WHEN** the adventure map loads
- **THEN** the measurement chunk is requested only after the first `renderAll` has completed

---
### Requirement: Send changed metrics when the page is hidden

The adventure map SHALL keep collected metrics in memory and send all rows that were not sent yet, or whose value changed since they were last sent, in one request when `document.visibilityState` becomes `hidden`, using `fetch` with `keepalive: true` to the RPC `dating_map_log_vitals`. A metric whose value has not changed since it was last sent SHALL NOT be sent again. A failed request SHALL only log a warning; it SHALL NOT retry, show a message, or change the page.

#### Scenario: First and second hide

- **WHEN** the page becomes hidden, then visible, then hidden again
- **THEN** the first hide sends every metric collected so far, and the second hide sends only metrics that are new or whose value changed

##### Example: rows per hide

| Hide | Collected so far | Sent in this request |
| ---- | ---------------- | -------------------- |
| 1st | FCP, TTFB, LCP, adv_fresh_render | FCP, TTFB, LCP, adv_fresh_render |
| 2nd | same plus INP, CLS | INP, CLS |
| 3rd | INP grew from 200 to 350 | INP |
| 4th | nothing new | no request |

#### Scenario: RPC missing or rejected

- **WHEN** the RPC does not exist yet or returns an error
- **THEN** the page logs one warning and keeps working with no visible change

---
### Requirement: Store metrics through a passphrase-checked RPC

The database SHALL store rows in table `dating_map_vitals` and accept writes only through `dating_map_log_vitals(p_passphrase text, p_rows jsonb)`, which returns the number of rows written. The table SHALL hold at most one row per `page_id` and `metric`: writing the same pair again SHALL replace `value`, `rating` and `note` and keep the original `created_at`. The RPC SHALL reject the whole call when the passphrase is wrong, when `p_rows` has more than 20 rows, or when any row has a metric outside `LCP`, `INP`, `CLS`, `FCP`, `TTFB`, `adv_cached_render`, `adv_fresh_render`, a negative value, a CLS value above 10, any other value above 120000, or a device other than `mobile` or `desktop`. The writer name SHALL come from the `x-dating-map-who` header. Writing SHALL NOT notify `dating_map_sync`, and each call SHALL delete rows older than 180 days.

#### Scenario: Valid write

- **WHEN** the RPC is called with the correct passphrase and 5 valid rows
- **THEN** it returns 5 and the rows are readable with the passphrase header

#### Scenario: Same metric sent again

- **WHEN** one page load sends INP 200 and later INP 350
- **THEN** the table has one INP row for that `page_id` with value 350

#### Scenario: Invalid input rejected

- **WHEN** the RPC is called with input that breaks a rule
- **THEN** the call fails and no row is written

##### Example: rejected inputs

| Input | Result |
| ----- | ------ |
| wrong passphrase | error 密碼錯誤 |
| 21 rows | error |
| metric `FID` | error |
| LCP value -1 | error |
| CLS value 12 | error |
| device `tablet` | error |

#### Scenario: Write does not trigger sync

- **WHEN** a row is written
- **THEN** `dating_map_sync` is not updated, so open pages do not reload their data

---
### Requirement: Weekly percentile summary

The database SHALL provide view `dating_map_vitals_weekly` (security invoker) with one row per week (the Monday of the week in Asia/Taipei time), metric and device, giving the row count `n`, the 75th percentile `p75` of `value`, and `unchanged`, the count of `adv_fresh_render` rows with note `unchanged`. Reading the table or the view SHALL require the passphrase header like other `dating_map_*` tables.

#### Scenario: Read the summary

- **WHEN** an authorized query reads `dating_map_vitals_weekly`
- **THEN** each row shows week, metric, device, n, p75 and unchanged

##### Example: p75 of four values

- **GIVEN** LCP rows for mobile in one week with values 1000, 2000, 3000, 4000
- **WHEN** the view is read
- **THEN** that row has n = 4 and p75 = 3250

#### Scenario: Read without passphrase

- **WHEN** a query reads the table or the view without the passphrase header
- **THEN** it returns no rows
