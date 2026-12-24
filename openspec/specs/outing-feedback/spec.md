# outing-feedback Specification

## Purpose

Records every outing recommendation the LINE bot sends and collects a weekend feedback answer for it, so later recommendations can learn what the couple actually did and enjoyed.

## Requirements

### Requirement: Recommendation log

The system SHALL write one row to `dating_map_outing_log` for each guide recommendation shown to a person: each pick of a non-dry-run `/push` request (kind `weekly`, one row per recipient), each plan returned by a LINE「去哪玩」request (kind `suggest`), and each plan returned by「換一個」(kind `suggest`, with `replaced_log_id` set to the log row of the plan it replaced). Each row SHALL store the guide id, the target date, the person name from `LINE_USER_MAP`, and the creation time. A failure to write the log SHALL NOT block or change the reply sent to LINE; it SHALL be reported with `console.error`.

#### Scenario: Weekly push is logged

- **WHEN** `/push` is called without `dryRun` with `to: ["阿康"]` and picks for guides 48 and 52 and LINE accepts the message
- **THEN** two rows with kind `weekly`, person `阿康` and the picks' guide ids and dates exist in `dating_map_outing_log`

#### Scenario: Dry run is not logged

- **WHEN** `/push` is called with `dryRun: true`
- **THEN** no row is written to `dating_map_outing_log`

#### Scenario: Swap links to the replaced plan

- **WHEN** a person presses「換一個」on a card whose plan was logged as row 101
- **THEN** the new plan's log row has `replaced_log_id = 101`

#### Scenario: Log write failure does not break the reply

- **WHEN** the RPC that writes the log returns an error
- **THEN** the LINE reply with the plan is still sent

---
### Requirement: Weekend feedback question

Every Monday at 10:00 Asia/Taipei the system SHALL send each person a LINE message asking about the guides recommended to that person for the previous Saturday or Sunday that have no feedback yet. A guide that was replaced through「換一個」SHALL NOT be asked about. The same guide recommended several times for that weekend SHALL be asked once. At most 3 guides SHALL be asked per person, weekly picks first. Each guide SHALL offer four answers: `loved`「😍 超喜歡」, `ok`「🙂 還好」, `meh`「😐 普通」, `skipped`「❌ 沒去」. When a person has no guide to ask about, the system SHALL send that person nothing. The system SHALL mark a log row as asked only after the push to that person succeeds, and SHALL retry unasked rows at 10:00 Asia/Taipei on Tuesday, Wednesday and Thursday of the same week, never asking a guide that was already asked.

#### Scenario: Ask about last weekend's picks

- **WHEN** it is Monday 2027-01-04 10:00 and 阿康 received weekly picks for guides 48 (2027-01-02) and 52 (2027-01-03) without feedback
- **THEN** 阿康 receives one message listing both guides, each with the four answer buttons

#### Scenario: Retry when the push did not go out

- **WHEN** the Monday push to a person fails (for example the LINE message quota is used up) and on Tuesday at 10:00 pushing works again
- **THEN** that person receives the question on Tuesday, and a person whose Monday push succeeded is not asked again

#### Scenario: Nothing to ask

- **WHEN** it is Monday and a person has no unanswered recommendation dated the previous Saturday or Sunday
- **THEN** that person receives no message

##### Example: which logs are asked

| Logs for the weekend (person 阿康) | Asked |
| --- | --- |
| weekly guide 48, suggest guide 48 | guide 48 once |
| suggest guide 60, then 換一個 → suggest guide 61 | guide 61 only |
| weekly 48, 52, 55, suggest 70 | 48, 52, 55 |
| weekly 48 with feedback `loved` | nothing |

---
### Requirement: Feedback answer

Pressing a feedback button SHALL store the answer, the answering person and the time on that log row and on every other log row of the same guide for the same weekend that has no feedback. Pressing another button on the same question later SHALL overwrite the stored answer. The bot SHALL reply with a short confirmation naming the guide.

#### Scenario: Answer stored

- **WHEN** 阿康 presses「😍 超喜歡」for guide 48
- **THEN** the log rows of guide 48 for that weekend have feedback `loved` and the bot replies with a confirmation naming the guide

#### Scenario: Answer changed

- **WHEN** 阿康 presses「🙂 還好」after earlier pressing「😍 超喜歡」for the same guide
- **THEN** the stored feedback becomes `ok`

---
### Requirement: Outing log access

`dating_map_outing_log` SHALL be readable only with the dating-map passphrase header, like the other `dating_map_*` tables, and SHALL be writable only through security-definer RPCs that check the passphrase.

#### Scenario: Read without passphrase

- **WHEN** the table is queried with the anon key and no `x-dating-map-pass` header
- **THEN** the query returns no rows
