## Purpose

Brings Taiwan's official open data into the LINE outing bot: Central Weather Administration township forecasts and warnings and Ministry of Environment air quality shape which guide is recommended, and MOTC TDX gives live YouBike and bus information near a stop on demand.

## ADDED Requirements

### Requirement: Official forecast overrides rain chance

When secret `CWA_API_KEY` is set and a weather spot has an `area` whose first three characters (with 台 normalized to 臺) name one of the 22 counties, the system SHALL query that county's CWA 3-day township forecast and, for each target date, SHALL use the maximum 3-hour probability of precipitation overlapping 08:00–18:00 as the day's rain chance and the CWA apparent temperature range in that window as the feels-like range when present. Rain amount and gusts SHALL still come from open-meteo. When open-meteo has no data for that spot and date, the system SHALL build the day from CWA alone with rain amount and gust 0. The day SHALL be marked with source `cwa`.

#### Scenario: CWA and open-meteo both answer

- **WHEN** open-meteo gives 20% rain chance for 九份 tomorrow and CWA gives 3-hour probabilities 40, 70 and "-" for 瑞芳區 between 09:00 and 18:00
- **THEN** the day's rain chance is 70, its gust and rain amount are open-meteo's, and the card shows 「降雨 70%（氣象署）」

#### Scenario: No key or no area

- **WHEN** `CWA_API_KEY` is not set, or the place has no `area`
- **THEN** the day is exactly the open-meteo result, as before this change

### Requirement: Weather warnings affect suitability

When `CWA_API_KEY` is set, the system SHALL read CWA weather warnings and attach to each day the labels (phenomenon plus significance, for example 「大雨特報」) of warnings for the spot's county whose valid time overlaps that day's 08:00–18:00, or that day being today when no valid time is given. A day with a 大雨, 豪雨 or 颱風 warning SHALL count as wet, and a day with a 強風 or 颱風 warning SHALL count as windy; a mostly-outdoor guide SHALL NOT be recommended on a wet or windy day.

#### Scenario: Heavy rain warning tomorrow

- **WHEN** 新北市 has a 大雨特報 valid all of tomorrow and the open-meteo rain chance is 10%
- **THEN** an all-outdoor guide in 瑞芳區 is not recommended for tomorrow and an indoor-majority guide can be

### Requirement: Air quality lowers outdoor guides

When secret `MOENV_API_KEY` is set, the system SHALL attach an AQI to each day: for today, the current AQI of the nearest monitoring station within 15 km; otherwise the Ministry of Environment forecast for the spot's air-quality region on that date. A mostly-outdoor guide SHALL NOT be recommended on a day with AQI above 150, and for AQI 101–150 the guide's score SHALL be lowered by its outdoor share.

#### Scenario: Orange AQI

- **WHEN** the 北部 forecast for Saturday is AQI 120 and a guide is half indoor
- **THEN** its Saturday score is 0.5 lower than with a clean-air forecast, the card shows 「😷 空品橘・AQI 120 對敏感族群不健康（環境部預報）」 and the packing list includes 口罩

#### Scenario: Air data unavailable

- **WHEN** `MOENV_API_KEY` is not set or both air-quality requests fail
- **THEN** recommendations ignore air quality, as before this change

### Requirement: Live transit near a stop

When `TDX_CLIENT_ID` and `TDX_CLIENT_SECRET` are set, the one-day plan card SHALL have a button 「🚌 <first stop>即時交通」. Pressing it, or sending 「附近交通」「即時交通」「附近公車」「公車」「YouBike」「youbike」「Ubike」「ubike」「微笑單車」 with a LINE location saved in the last 30 minutes, SHALL reply with the time, up to 3 in-service YouBike stations within 500 m (distance, bikes to rent including e-bikes, docks to return), and for bus stops within 300 m each route's soonest estimate (「進站中」, 「N 分」, 「尚未發車」 or 「交管不停靠」, omitting routes whose last bus has passed or not running today), followed by a Google Maps transit link. Without a saved location the reply SHALL ask the user to share their location. When `TDX_CLIENT_ID` or `TDX_CLIENT_SECRET` is not set, the reply SHALL say live transit is not enabled and give the Google Maps transit link. A failure of the YouBike or bus part SHALL only replace that part with 「這次沒查到，晚點再試」.

#### Scenario: Button on a plan card

- **WHEN** a user presses 「🚌 士林官邸即時交通」 on a plan card
- **THEN** the bot replies with nearby YouBike availability and bus arrival estimates for 士林官邸

#### Scenario: Command without location

- **WHEN** a user sends 「附近交通」 and has not shared a location in the last 30 minutes
- **THEN** the bot asks them to share their location, with a share-location quick reply
