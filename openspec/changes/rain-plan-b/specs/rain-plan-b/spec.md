## Purpose

Checks the weather the evening before a planned outing and, when a mostly outdoor plan will meet rain, prepares an indoor B plan in the same area and sends it through LINE, with a one-tap swap that reuses the web's existing scheduling RPCs. The web itinerary shows the same weather and indoor backups for the coming week.

## ADDED Requirements

### Requirement: Tomorrow's plans

The system SHALL collect the outing plans for tomorrow (Asia/Taipei) from two sources and group them per plan: (a) all `dating_map_places` rows with `status = 'confirmed'` and `visit_date` = tomorrow form one plan with key `day`; (b) each distinct guide of `dating_map_outing_log` rows with `target_date` = tomorrow that no other row references through `replaced_log_id` forms one plan with key `g:<guide id>`. A guide plan SHALL be merged into the `day` plan when at least half of its linked places are already scheduled tomorrow.

#### Scenario: Itinerary and recommendation

- **WHEN** tomorrow has three confirmed places and a weekly recommendation for guide 52 whose places are not scheduled
- **THEN** two plans are checked, `day` and `g:52`

#### Scenario: Replaced recommendation ignored

- **WHEN** the only log row for tomorrow was replaced through「換一個」
- **THEN** that guide is not a plan, and only its replacement is checked

### Requirement: Rain decision

For each plan the system SHALL fetch the Open-Meteo hourly forecast at the mean coordinates of the plan's outdoor places (all located places when none is outdoor, the default origin when none is located) for 09:00–18:00 tomorrow, and SHALL prepare a B plan only when `isWet` holds for that window and the plan's indoor share is below 0.5.

#### Scenario: Wet and outdoor

- **WHEN** a plan has an indoor share of 0.2 and the window's rain chance is 70%
- **THEN** a B plan is prepared

#### Scenario: Wet but indoor

- **WHEN** a plan has an indoor share of 0.6 and the window's rain chance is 80%
- **THEN** no B plan is prepared and nothing is pushed for it

### Requirement: B plan choice

The B plan SHALL be the first half-day or one-day guide, ranked with kind `in` by the existing candidate ordering, whose farthest stop is at most 15 km from the plan centre, whose indoor share is at least 0.5, and which is not the plan's own guide, preferring a guide whose stops are all open that day. When no such guide exists, the B plan SHALL be up to 3 indoor places with status `idea` or `proposed` within 3 km of an outdoor stop, not already in the plan, with varied categories and closed places skipped. One check SHALL look up Google opening hours for at most 8 places.

#### Scenario: Guide found

- **WHEN** an indoor-majority one-day guide ends 9 km from the plan centre
- **THEN** the card shows that guide as the B plan

#### Scenario: Places fallback

- **WHEN** no guide qualifies and two indoor idea places lie within 3 km of the outdoor stop
- **THEN** the card lists those two places

### Requirement: Rain card

For the plans that need a B plan, the system SHALL send one Flex message (a carousel when there are several) whose bubble shows「☔ 明天 N% 會下雨，B 計畫在這」, the original plan name, the forecast, one dry-window line, one line on what to bring, and a compact B plan of at most 5 stops. The dry window SHALL be the longest run of at least 2 consecutive hours with rain chance below 40% and rain below 0.3 mm, earliest on ties. Buttons SHALL include「📅 換成 B 計畫」when a B plan exists and「☀️ 照原計畫」, and every postback SHALL be at most 300 characters.

#### Scenario: Dry window

- **WHEN** hours 13, 14 and 15 are dry and the others are wet
- **THEN** the card says「⛅ 13:00–16:00 雨可能會停」and suggests moving the outdoor stop there

#### Scenario: Rain all day

- **WHEN** no two consecutive hours are dry
- **THEN** the card says that it rains from 9 to 6 and suggests replacing the outdoor stops

### Requirement: Swap to B plan

Pressing「📅 換成 B 計畫」SHALL re-read the database and SHALL only call existing RPCs: `dating_map_reset_to_idea` for the original plan's outdoor places that are still confirmed on that date (itinerary plans only), and `dating_map_update` with `status = 'confirmed'`, the date and a `sort_order` after the day's last place for the B plan's places whose status is `idea` or `proposed`, in stop order. A date in the past SHALL NOT be changed. Pressing「☀️ 照原計畫」SHALL only reply with a sentence.

#### Scenario: Swap itinerary

- **WHEN** the itinerary plan has outdoor place 10 confirmed tomorrow and the B guide has idea places 20 and 21
- **THEN** place 10 returns to the wish list and places 20 and 21 are confirmed tomorrow at the end of the day

#### Scenario: Pressed twice

- **WHEN** the same swap button is pressed again
- **THEN** nothing changes and the reply says it is already swapped

### Requirement: Scheduled rain check

`POST /rain-check` on `line-webhook` SHALL require header `x-reminder-key` equal to `LINE_REMINDER_KEY`, push the rain card to each name in setting `rain_check_recipients` (a JSON array of names in `LINE_USER_MAP`, default `["阿康"]`), record each pushed plan and person in `dating_map_rain_checks` so that the same date, plan and person is pushed at most once, and write one `dating_map_job_runs` row for job `line-rain-check` on every run. With `retry: true` it SHALL stop at once when today's latest `line-rain-check` run succeeded. A plan whose weather could not be read, or a recipient missing from `LINE_USER_MAP` or rejected by LINE, SHALL make the run fail. With `dryRun: true` it SHALL neither push nor record and SHALL return LINE's validation result.

#### Scenario: Evening run and retry

- **WHEN** the 20:30 run pushed successfully and the 21:30 run is called with `retry: true`
- **THEN** the retry returns `skipped` without pushing

#### Scenario: Retry after failure

- **WHEN** the 20:30 push was rejected by LINE and the 21:30 retry runs
- **THEN** the card is pushed to the recipients who have not received it

#### Scenario: Wrong key

- **WHEN** the header does not match
- **THEN** the endpoint returns 403 and pushes nothing

### Requirement: Manual rain command

The whole-sentence LINE messages「明天會下雨嗎」(with or without a question mark),「B計畫」,「B 計畫」and「雨天備案」SHALL run the same check on demand and reply only to the sender, without recording in `dating_map_rain_checks`. When no plan needs a B plan, the reply SHALL give one weather line per plan, or the default area's weather when tomorrow has no plan.

#### Scenario: No plan tomorrow

- **WHEN** someone sends「明天會下雨嗎」and nothing is planned tomorrow
- **THEN** the reply gives tomorrow's rain chance around the default origin

### Requirement: Web itinerary weather

The web 🧭 行程 section SHALL lazily load a module only when a day within the next 7 days has confirmed or done places, show one weather chip per such day (09:00–18:00 rain chance and temperature from Open-Meteo, cached for one hour per day and centre), and for a wet day show a「☔ 雨天備案」toggle listing up to 3 indoor-majority half-day or one-day guides within 15 km and up to 3 indoor places within 3 km of that day's outdoor places, excluding done places.

#### Scenario: Wet day backup

- **WHEN** Saturday's forecast is 75% rain and an indoor-majority guide lies within 15 km
- **THEN** Saturday shows「☔ 雨天備案」and opening it lists that guide, which jumps to the guide when pressed

#### Scenario: Nothing planned

- **WHEN** no place is scheduled in the next 7 days
- **THEN** the module is not loaded and no weather is fetched
