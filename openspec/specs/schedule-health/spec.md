# schedule-health Specification

## Purpose

Records each automated job's runs and alerts the owner on LINE when a job has not succeeded within its expected interval or its latest run failed.

## Requirements

### Requirement: Job run reporting

Each automated job SHALL write one row to `dating_map_job_runs` (`job`, `ran_at`, `ok`, `detail`) when it finishes: the webhook routes `/remind`, `/events-sync` and `/feedback-ask` after handling a request, `/push` on behalf of the weekly outing schedule when the request carries `job: "weekly-outing"` and is not a dry run, and the cloud schedules for the personal card and bank statements at the end of their prompt. The weekly outing schedule SHALL NOT write to the database itself. A text-only fallback push that is delivered SHALL count as `ok = true`. `ok` SHALL be false when the job's main delivery failed (LINE push or email not sent, sync error, no data written when data was expected), and `detail` SHALL hold a short reason or the list of unreachable sites. A skipped run because the work was already done SHALL be written as `ok = true` with detail「已完成，略過」.

#### Scenario: Webhook route reports

- **WHEN** `/events-sync` finishes successfully
- **THEN** a row with job `line-events-sync` and `ok = true` exists

#### Scenario: Cloud schedule reports failure

- **WHEN** the weekly outing schedule cannot send the LINE push
- **THEN** `/push` writes a row with job `weekly-outing`, `ok = false` and the HTTP status in `detail`

---
### Requirement: Job expectations

`dating_map_job_expectations` SHALL list each monitored job with a label, `max_age_hours`, `enabled` and `since`. The initial rows SHALL be:

| job | label | max_age_hours |
| --- | --- | --- |
| line-reminder-morning | 早上提醒 | 26 |
| line-events-sync | 活動同步 | 26 |
| line-outing-feedback | 週一回饋 | 192 |
| weekly-outing | 每週去哪玩 | 192 |
| personal-spend | 個人卡月報 | 840 |
| bank-statements | 銀行對帳單 | 840 |

#### Scenario: Expectations seeded

- **WHEN** the migration has been applied
- **THEN** `dating_map_job_expectations` contains the six rows above with `since` set to the apply time

---
### Requirement: Daily health check

Every day at 09:30 Asia/Taipei the system SHALL evaluate each enabled expectation: status `failed` when the latest run has `ok = false`; status `missing` when no run is newer than `max_age_hours` and `now − since` exceeds `max_age_hours`; otherwise `ok`. For every job not `ok`, the owner (`LINE_REMINDER_OWNER`) SHALL receive one LINE message listing the job labels, statuses and latest `detail`, unless the same job and status was already alerted within the last 72 hours. When every job is `ok` or already alerted, nothing SHALL be sent. The check itself SHALL write a run row with job `health-check`.

#### Scenario: Health decision

- **WHEN** the daily check runs
- **THEN** each job's status follows the example

##### Example: statuses (max_age 26 h)

| Latest run | since | Status |
| --- | --- | --- |
| 3 h ago, ok | 30 days ago | ok |
| 3 h ago, failed | 30 days ago | failed |
| 30 h ago, ok | 30 days ago | missing |
| none | 2 h ago | ok |
| none | 2 days ago | missing |

#### Scenario: Alert once in 72 hours

- **WHEN** `weekly-outing` is `missing` on two consecutive days
- **THEN** the owner is alerted on the first day only

#### Scenario: All healthy

- **WHEN** every job is `ok`
- **THEN** no LINE message is sent and a `health-check` run row with `ok = true` is written
