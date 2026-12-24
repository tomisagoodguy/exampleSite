# line-reminders Specification

## Purpose

Lets one member save dated reminders and message drafts by private LINE chat, and delivers one morning summary per day to that member only. The member copies, edits and sends any drafted message personally.

## Requirements

### Requirement: Reminder commands are private to the owner

The reminder commands SHALL be active only when the LINE event source type is `user` and the sender's `LINE_USER_MAP` name equals the secret `LINE_REMINDER_OWNER`. In every other case, including when `LINE_REMINDER_OWNER` is unset, the message SHALL be handled exactly as it was before this capability existed. For the owner in private chat, a message equal to `提醒` or `句子`, or starting with `記` or `句子` followed by whitespace, SHALL be handled by this capability before expense parsing.

#### Scenario: Owner writes in the group

- **WHEN** the owner sends `提醒` in a group chat
- **THEN** the bot sends no reply

#### Scenario: Other member writes a similar text

- **WHEN** the other member sends `記 12/15 買票 500` in private chat
- **THEN** the bot offers the expense category menu as before and no reminder is stored

#### Scenario: Expense form command is unaffected

- **WHEN** the owner sends `記帳` in private chat
- **THEN** the bot replies with the expense form button

---
### Requirement: Owner can save a dated reminder

A message `記 <date> <body>` SHALL store one reminder and reply with its date, weekday and body plus a cancel button. The date SHALL be one of `今天`, `明天`, `後天`, `週一` to `週日`, `下週一` to `下週日`, or `M/D`, resolved in Asia/Taipei with weeks starting on Monday. `週X` SHALL resolve to the nearest such weekday on or after today. `下週X` SHALL resolve to that weekday in the next calendar week. `M/D` SHALL resolve to the nearest such date on or after today. The body SHALL be 1 to 100 characters. Text after the first `｜` or `|` SHALL be stored as the reminder's own phrase of 1 to 200 characters. A missing or unknown date, an empty body, or an over-long part SHALL store nothing and SHALL be answered with a usage example. The same LINE message id SHALL store at most one reminder.

#### Scenario: Date resolution

- **WHEN** the owner saves reminders on Friday 2026-12-11
- **THEN** each date resolves as listed

##### Example: dates on Friday 2026-12-11

| Input | Stored date |
| --- | --- |
| `記 今天 還書` | 2026-12-11 |
| `記 後天 還書` | 2026-12-13 |
| `記 週五 還書` | 2026-12-11 |
| `記 週一 還書` | 2026-12-14 |
| `記 下週五 還書` | 2026-12-18 |
| `記 12/11 還書` | 2026-12-11 |
| `記 12/10 還書` | 2027-12-10 |
| `記 2/30 還書` | nothing stored, usage example |
| `記 還書` | nothing stored, usage example |

#### Scenario: Webhook redelivery

- **WHEN** LINE delivers the same reminder message twice
- **THEN** exactly one reminder exists

---
### Requirement: Owner can save a yearly reminder

A message `記 每年 <M/D> <body>` SHALL store a reminder that recurs every year on that month and day. A reminder on 2/29 SHALL occur on 2/28 in years without 2/29.

#### Scenario: Yearly reminder recurs

- **WHEN** the owner saved `記 每年 3/1 繳年費` in 2026
- **THEN** the reminder is due on 2027-03-01 and again on 2028-03-01

---
### Requirement: Owner can list and finish reminders

The message `提醒` SHALL list at most 12 reminders ordered by next occurrence, overdue ones first, with one button each, and SHALL state how many more exist when there are more than 12. Pressing a button SHALL delete that reminder and reply with its body. Pressing a button whose reminder no longer exists SHALL reply that it is already gone. A button press by anyone other than the owner SHALL have no effect. With no reminders the reply SHALL say so.

#### Scenario: Finish a reminder

- **WHEN** the owner presses the button of a listed reminder
- **THEN** the reminder is deleted and the reply contains its body

#### Scenario: Button pressed twice

- **WHEN** the owner presses the same button again
- **THEN** no other reminder is deleted and the reply says it is already gone

---
### Requirement: Owner can store phrases

A message `句子 <text>` SHALL store the text, 1 to 200 characters, as a phrase and reply with the number of usable phrases. Storing an identical phrase SHALL NOT create a second one. An over-long text SHALL store nothing and SHALL be answered with the limit. The message `句子` alone SHALL reply with the number of usable phrases. A phrase is usable when it was never used or was last used at least 30 days ago.

#### Scenario: Duplicate phrase

- **WHEN** the owner sends `句子 早安` twice
- **THEN** one phrase `早安` exists

---
### Requirement: Morning summary is sent once per day

The system SHALL push one summary to the owner, and to nobody else, at 07:50 Asia/Taipei, and SHALL retry once at 08:00 when the first attempt was not recorded as sent. All attempts of one day SHALL use the same LINE retry key, and a 409 response from LINE SHALL count as sent. A day already recorded as sent SHALL NOT be sent again. A failed attempt SHALL NOT be recorded as sent and SHALL NOT mark a phrase as used.

#### Scenario: Second run after success

- **WHEN** the 07:50 run succeeded and the 08:00 run starts
- **THEN** no message is pushed and the response is `{"status":"already"}`

#### Scenario: First run fails

- **WHEN** LINE returns status 500 at 07:50
- **THEN** the 08:00 run pushes with the same retry key and the same phrase

---
### Requirement: Morning summary lists weather and due reminders

The summary SHALL contain today's minimum and maximum temperature and rain probability for Taipei, reminders due today, reminders due tomorrow, one-off reminders overdue by 1 to 7 days, and yearly reminders due in exactly 7 days. Empty sections SHALL be omitted. When the weather request fails or exceeds 8 seconds, the weather line SHALL be omitted and the rest SHALL still be sent. The notification text SHALL contain no reminder or phrase content.

#### Scenario: Reminder visibility by day

- **WHEN** the summary for 2026-12-11 is built
- **THEN** each reminder appears as listed

##### Example: summary on 2026-12-11

| Reminder | Section |
| --- | --- |
| one-off due 2026-12-11 | today |
| one-off due 2026-12-12 | tomorrow |
| one-off due 2026-12-04 | overdue |
| one-off due 2026-12-03 | not shown |
| one-off due 2026-12-18 | not shown |
| yearly 12/18 | upcoming |
| yearly 12/12 | tomorrow |
| yearly 12/10 | not shown |

#### Scenario: Weather service is down

- **WHEN** the weather request fails
- **THEN** the summary is sent without a weather line

---
### Requirement: Morning summary offers one phrase to copy

The summary SHALL show one phrase as text together with a button that copies it to the clipboard. The phrase SHALL be the own phrase of the earliest-created reminder due today when one exists. Otherwise it SHALL be chosen at random from never-used phrases, and when there are none, from phrases last used at least 30 days ago. When no phrase qualifies, the summary SHALL omit the phrase and button and SHALL state that the phrase library is used up. When 1 to 4 usable phrases remain after this one, the summary SHALL state the remaining count. The system SHALL NOT send the phrase to any other person.

#### Scenario: Reminder carries its own phrase

- **WHEN** a reminder due today was saved as `記 明天 還書｜記得帶書` the day before
- **THEN** the summary offers `記得帶書` and no library phrase is marked as used

#### Scenario: Library used up

- **WHEN** every phrase was used within the last 30 days and no reminder carries a phrase
- **THEN** the summary has no copy button and states that the library is used up

---
### Requirement: Reminder data is not reachable with the website passphrase

Reminder, phrase and run data SHALL be accessible through the API only by RPCs that require the reminder key. The website passphrase, the publishable key, or both SHALL NOT read or change this data. The `line-webhook/remind` route SHALL respond with status 403 to a missing or wrong `x-reminder-key` and with status 503 when a required secret is missing or the owner is not in `LINE_USER_MAP`. Logs SHALL NOT contain reminder bodies, phrases or keys.

#### Scenario: Website credentials are used

- **WHEN** a client reads the reminder table with the publishable key and the correct website passphrase
- **THEN** no reminder data is returned

#### Scenario: Wrong key on the route

- **WHEN** a POST to `line-webhook/remind` carries the website passphrase as `x-reminder-key`
- **THEN** the response status is 403 and nothing is pushed
