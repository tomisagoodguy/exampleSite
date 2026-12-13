## Purpose

Turns one LINE sentence describing a date (when, what to do, budget, area) into up to three ready-to-follow day plans built from the existing guides, places and wishlist.

## ADDED Requirements

### Requirement: Day request parsing

The LINE webhook SHALL parse a text message as a day-plan request when it starts with a plan prefix (`幫我排`, `排一天`, `排行程`, `排個行程`, `一句話排`, or `排` followed by a space or colon), or when, without a prefix, it contains a date, at least one activity, no `還是`, and either `預算` or two or more activities, and does not end with a bare number unless it says `預算`. The parsed request SHALL hold the date (今天/明天/後天/大後天, 這/下/下下週X, 週末, M/D), the time window (上午, 中午, 下午, 傍晚, 晚上, 一整天, 午餐, 晚餐, or an explicit start time), the activities in the order written, the budget for two people, an optional area (`在X`, `X附近`, `去X`), and whether the order is fixed (`再`, `然後`, `接著`, `之後`, `最後`). Day-plan parsing SHALL run before ledger, wishlist and pick parsing.

#### Scenario: Example sentence

- **WHEN** 阿康 sends「週六下午吃甜點再散步，預算一千」on Sunday 2026-12-13
- **THEN** the request has date 2026-12-19, window 下午 (13:30–18:00), activities dessert then walk, fixed order, and budget 1000

#### Scenario: Ledger text is not taken

- **WHEN** a person sends「週六吃甜點 300」
- **THEN** the message is not parsed as a day-plan request and keeps its ledger behaviour

### Requirement: Plan building

The system SHALL build up to 3 plans from `dating_map_places` and `dating_map_guides` with their stops, where every requested activity is covered by one stop. Plans SHALL come from guides whose stops cover the activities (keeping the guide's order, filling missing activities with nearby places) and from anchor places (wishlist first) with nearby places within 1.5 km. Plans SHALL be ranked by wishlist status, likes, visited status, travel distance, outdoor share on wet days, and budget overrun, and near-duplicate plans SHALL be dropped. Unless the order is fixed, stops SHALL be ordered by the shortest route, with dinner or night stops last. The origin SHALL be the location the person shared in the last 30 minutes, otherwise 士林.

#### Scenario: Wishlist place preferred

- **WHEN** two cafes are equally near and one has status `proposed`
- **THEN** the first plan uses the `proposed` cafe

#### Scenario: No plan possible

- **WHEN** no set of places covers the requested activities
- **THEN** the reply is a text explaining that no plan fits and suggesting fewer activities, another area, or「去哪玩」

### Requirement: Hours, weather and cost

Each plan SHALL show an arrival and leaving time for every stop, rounded to 5 minutes, and a travel estimate for every leg. Opening hours SHALL be looked up through `HoursLookup` for food, cafe, museum, shop and diy places only, at most 12 lookups per request; a stop that opens later or closes earlier than scheduled SHALL carry a note, and a plan with a stop closed for its whole visit SHALL be dropped with a notice. The reply SHALL include the day's weather from Open-Meteo. The cost SHALL be estimated from the guide stop's cost text (人均 doubled, 免費 as 0) or the activity's default for two, plus 60 per travel leg, and the card SHALL say the cost is an estimate and flag plans over budget.

#### Scenario: Stop opens late

- **WHEN** a cafe is scheduled 10:00–11:00 and opens at 11:00
- **THEN** its row says it opens at 11:00

### Requirement: Plan card

The reply SHALL be a Flex carousel with one bubble per plan (方案 A/B/C), each with a button「🗺️ 照這個順序走」opening Google Maps directions through its stops, and, for a guide-based plan, a button「📖 原本的懶人包」with postback `{"s":"info","g":<guide id>}`. The first bubble SHALL summarize the request and say where the plans were searched from.

#### Scenario: Guide plan button

- **WHEN** plan A comes from guide 48
- **THEN** its bubble has a postback button with data `{"s":"info","g":48}`
