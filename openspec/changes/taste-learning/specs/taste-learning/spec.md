## Purpose

Makes the outing recommendation learn from positive choices as well as rejections, track the two people separately and prefer what both like, weigh old signals less, learn by weather, season and weekday vs weekend, and report weekly accuracy.

## ADDED Requirements

### Requirement: Positive signals

Every LINE outing card (去哪玩, 換一個, weekly push) SHALL have a「👍 就去這條」postback button carrying the guide id, the outing date and, when known, the outing log id. Pressing it SHALL mark one outing log row of the presser for that guide and date with `picked_at` and `picked_by` (creating a `suggest` row when none exists) and reply with a confirmation. A picked guide SHALL add +1 × each feature value to the presser's taste. An outing that happened (feedback `loved`, `ok` or `meh`, or a stop of the guide marked `done` around the outing date, unless the feedback was `skipped`) SHALL add +0.5 × each feature value to the recommended person's taste.

#### Scenario: Pick a suggested route

- **WHEN** 阿康 presses「👍 就去這條」on a card for guide 12 on 2026-12-19
- **THEN** 阿康's outing log row for guide 12 and 2026-12-19 has `picked_at` set and the bot replies「👍 就去「…」（12/19）！記下了…」

#### Scenario: Press twice

- **WHEN** the same person presses the button for the same guide and date again
- **THEN** `picked_at` keeps the first time

### Requirement: Swap penalises distinguishing traits

A swapped guide SHALL subtract 0.5 × (feature value − mean of that feature over all guides) for each feature of the swapped guide, so traits common to most guides are barely penalised. A swap SHALL not count when the same person later picked or went on the same guide and date.

#### Scenario: Swap a museum route

- **WHEN** a guide with a museum stop and the food category is swapped
- **THEN** museum (rare) loses more than food (common)

### Requirement: Per-person taste with a both-like combination

All signals SHALL be stored per person in `dating_map_taste_signals` and decayed with a 75-day half-life. `dating_map_taste.weight` SHALL be, per key, trust × lowest person weight + (1 − trust) × confidence-weighted mean, where trust is the lower confidence divided by the higher; the previous formula SHALL remain as `weight_total`. The LINE ranking SHALL use the same combination over each person's guide score when any person has signals.

#### Scenario: One person has few signals

- **WHEN** 阿康 has confidence 1 and 小黃 has 0.08
- **THEN** the combined score stays close to 阿康's

#### Scenario: Both have enough signals

- **WHEN** both have confidence 1 and 小黃 dislikes a route 阿康 likes
- **THEN** the combined score equals 小黃's lower score

### Requirement: Context-aware taste

Outing logs SHALL record the forecast as `weather` (`wet` or `dry`). `dating_map_taste_context` SHALL give, per person, context (`season`, `daytype`, `weather`) and key, a weight blended with the overall weight as (n × context weight + 4 × overall) / (n + 4). The ranking SHALL use the outing date's season and weekday/weekend, and after the forecast is known SHALL add 0.5 × (weather-context score − base score).

#### Scenario: No context data

- **WHEN** no signal exists for the outing's season
- **THEN** the overall weight is used

### Requirement: Weekly accuracy

`dating_map_outing_accuracy` SHALL return per week (by outing date, Monday start) the counts recommended, weekly, swapped, picked, went, loved, ok, meh, skipped and the rates pick_rate, went_rate, like_rate. The LINE bot SHALL reply to exactly「推薦準不準」or「推薦準確度」with up to six recent weeks and the change in pick rate from the previous week.

#### Scenario: Ask for accuracy

- **WHEN** a person sends「推薦準不準」
- **THEN** the bot replies with one line per week, newest first
