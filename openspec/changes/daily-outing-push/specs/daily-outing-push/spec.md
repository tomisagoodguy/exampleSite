## Purpose

Pushes one outing idea a day over LINE and learns from 喜歡 / 收藏 presses, so recommendations improve without anyone asking first.

## ADDED Requirements

### Requirement: Daily push

A `pg_cron` job SHALL call `line-webhook/daily-outing` every day at 12:15 Asia/Taipei, with a retry at 13:15. For each recipient in `dating_map_settings.daily_outing_recipients` (default `["阿康"]`) who has a LINE id and no `daily` outing log row created since Taipei midnight, the function SHALL pick one guide for the coming weekend with the existing suggestion ranking, write a `daily` outing log row and push a card whose buttons carry that row id. When the push fails the row SHALL be deleted. Every run SHALL write a `dating_map_job_runs` row for `line-daily-outing`.

#### Scenario: Normal day

- **WHEN** the job runs on 2026-12-15 and 阿康 has not been pushed today
- **THEN** 阿康 receives one card titled「☀️ 今天的靈感」for a guide on 2026-12-19 and one `daily` row exists for him

#### Scenario: Retry after success

- **WHEN** the 13:15 retry runs and 阿康 already has a `daily` row today
- **THEN** nothing is pushed to 阿康

### Requirement: Like and save

The daily card SHALL show「❤️ 喜歡」,「📌 收藏」,「👍 就去這條」,「換一個」and「📖 詳細」. Pressing 喜歡 or 收藏 SHALL set `liked_at`/`liked_by` or `saved_at`/`saved_by` on the presser's outing log row for that guide and date (creating a `suggest` row when none exists), keep the first time on repeated presses, and reply with a confirmation.

#### Scenario: Save a route

- **WHEN** 阿康 presses「📌 收藏」on the daily card for guide 12
- **THEN** the row has `saved_at` set and the bot replies「📌 收進收藏了：「…」。想看收藏的路線傳「我的收藏」」

### Requirement: Reactions feed taste

`dating_map_taste_signals` SHALL add source `react`: +0.7 × each feature value for a like and +1 for a save (+1 when both), dated by the outing date and carrying its weather. A swapped row that was liked or saved SHALL not be penalised.

#### Scenario: Liked a scenery route

- **WHEN** 阿康 likes a route whose scenery feature is 1
- **THEN** a `react` signal with key `scenery` and delta 0.7 exists for 阿康

### Requirement: Saved list

Sending exactly「我的收藏」or「收藏的路線」SHALL reply with up to 5 most recently saved guides of the sender as cards for the coming weekend, or a hint on how to save when there are none.

#### Scenario: Nothing saved

- **WHEN** 小黃 sends「我的收藏」with no saves
- **THEN** the bot replies「📌 還沒有收藏的路線。…」

### Requirement: Feedback ask skips idle daily pushes

The Monday feedback ask SHALL skip `daily` rows that were not picked, liked or saved.

#### Scenario: Ignored daily card

- **WHEN** 阿康 got a daily card for Saturday and pressed nothing
- **THEN** Monday's feedback ask does not include it
