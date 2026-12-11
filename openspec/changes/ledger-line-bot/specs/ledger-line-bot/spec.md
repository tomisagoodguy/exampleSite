## Purpose

Lets the two ledger partners record shared expenses from a LINE group by sending a short text and tapping menus, and check monthly spending and the shared balance, without opening the website. Entries land in the same ledger and change history as the website.

## ADDED Requirements

### Requirement: Webhook accepts only signed LINE requests

The `line-webhook` Edge Function SHALL verify the `x-line-signature` HMAC-SHA256 of the raw request body against `LINE_CHANNEL_SECRET` before reading any event. A request with a missing or invalid signature SHALL receive status 403 and SHALL cause no database access. If `LINE_CHANNEL_SECRET` is not configured the function SHALL respond with status 503. A correctly signed request with an empty event list SHALL receive status 200.

#### Scenario: Forged request

- **WHEN** a POST arrives with a body that does not match its `x-line-signature`
- **THEN** the response status is 403 and no ledger row is written

#### Scenario: LINE console verification

- **WHEN** a correctly signed POST arrives with `{"events":[]}`
- **THEN** the response status is 200

### Requirement: Only whitelisted members are served

The bot SHALL map the event `source.userId` to a ledger name through the `LINE_USER_MAP` secret, a JSON object of LINE user id to `阿康` or `小黃`. Events from a user id absent from the map, or without a user id, SHALL be ignored with no reply and no database access. The only exception is the setup command defined in Requirement: Setup mode reveals the sender's own user id.

#### Scenario: Stranger in the group

- **WHEN** a group member not in `LINE_USER_MAP` sends `午餐 120`
- **THEN** the bot sends no reply and nothing is written

### Requirement: Setup mode reveals the sender's own user id

While the secret `LINE_SETUP_MODE` equals `1`, a message whose whole text is `我的ID` SHALL be answered with the sender's own LINE user id and no other user id. When `LINE_SETUP_MODE` is any other value or unset, the message SHALL be treated like any other text.

#### Scenario: Setup mode off

- **WHEN** `LINE_SETUP_MODE` is unset and a whitelisted member sends `我的ID`
- **THEN** the bot sends no reply

### Requirement: Expense text is parsed by fixed rules

A text message SHALL count as an expense draft only when, after splitting on whitespace, its last token that is not a payment word is an amount expression and at least one note token remains. An amount expression SHALL be positive integers joined by `+`, each allowing thousands commas, summing to between 1 and 9,999,999. A first token of `今天`, `昨天`, `前天`, or `M/D` SHALL set the date, otherwise the date SHALL be today in Asia/Taipei; `M/D` SHALL resolve to the most recent such date not after today. A token `公帳卡`, `公帳帳戶`, or `自己付` SHALL preset the payment method. When the last token that is not a payment word is not itself an amount expression but ends in one directly after a character that is not a digit, `/`, `:`, `.` or `-`, that token SHALL be split into a note part and the amount. The note SHALL be the remaining tokens joined by one space, cut to 60 characters. Any other text SHALL get no reply.

#### Scenario: Plain expense

- **WHEN** a member sends `午餐 120`
- **THEN** the draft has note `午餐`, amount 120, and today's date

#### Scenario: Sum, date and payment word

- **WHEN** a member sends `昨天 全聯 60+55 自己付`
- **THEN** the draft has note `全聯`, amount 115, yesterday's date, and method `own`

#### Scenario: No space before the amount

- **WHEN** a member sends `午餐120`
- **THEN** the draft has note `午餐` and amount 120

#### Scenario: Ordinary chat

- **WHEN** a member sends `晚點到家`
- **THEN** the bot sends no reply

#### Scenario: Zero amount

- **WHEN** a member sends `午餐 0`
- **THEN** the bot sends no reply and nothing is written

### Requirement: Category and payment are chosen from LINE menus

An expense draft SHALL be answered with quick reply buttons listing the rows of `dating_map_ledger_categories` where `hidden` is false, in `sort_order`, followed by a cancel button. When more than 12 categories are visible the first 12 SHALL be listed. Choosing a category SHALL show buttons for 公帳卡, 公帳帳戶, 自己付 and cancel, unless the text preset the method. No ledger row SHALL exist until the category and method are both known. Only the member who sent the original text SHALL be able to advance the draft; taps from the other member SHALL be ignored.

#### Scenario: Two taps complete an expense

- **WHEN** 阿康 sends `午餐 120`, taps 吃飯, then taps 公帳卡
- **THEN** one expense row exists with amount 120, category `food`, method `card`, paid_by 阿康, created_by 阿康, and the bot replies with the note, amount, category, method, payer and date plus a 復原 button

#### Scenario: Preset method skips a step

- **WHEN** 小黃 sends `咖啡 85 自己付` and taps a category
- **THEN** the row is written with method `own` without showing payment buttons

#### Scenario: Cancelled draft

- **WHEN** a member taps cancel on either menu
- **THEN** no row is written and the bot replies that it was cancelled

#### Scenario: Hidden category

- **WHEN** the category `gift` has `hidden = true`
- **THEN** it does not appear among the buttons

#### Scenario: Other member taps

- **WHEN** 小黃 taps a button on a draft 阿康 started
- **THEN** the draft does not advance and nothing is written

### Requirement: Saved expense behaves like a website expense

A row saved from LINE SHALL have kind `expense` and `checked` false. A row saved from a text message SHALL have `is_drink` true exactly when the category is `cafe`; a row saved from the form SHALL use the form's drink checkbox. The change history SHALL attribute LINE actions to the member by sending the `x-dating-map-who` header. Saving SHALL go through `dating_map_save_expense` so the existing validation and sync trigger apply.

#### Scenario: Cafe expense

- **WHEN** a member completes the text `手搖 60` with category `cafe`
- **THEN** the row has `is_drink = true` and the website's drink count includes it

#### Scenario: Open website updates

- **WHEN** a row is saved from LINE while the ledger page is open
- **THEN** the row appears on the page without a manual reload

### Requirement: One text produces at most one expense

Saving SHALL be keyed by the LINE message id of the original text inside one database transaction. A repeated tap or a redelivered webhook event for an already saved message id SHALL NOT create another row and SHALL be answered as already recorded.

#### Scenario: Double tap

- **WHEN** the final button of a draft is delivered twice
- **THEN** exactly one ledger row exists and the second reply says it was already recorded

### Requirement: Member can undo their latest LINE expense

The text `復原` SHALL delete the sender's most recent expense saved from LINE that still exists, and the 復原 button SHALL delete only the expense it was shown with and only when tapped by the member who recorded it, both through the same deletion path as the website so that change history records it and it can be restored there. An expense with `checked = true` SHALL NOT be deleted and the reply SHALL say to change it on the website. If no such expense exists the reply SHALL say there is nothing to undo. Expenses entered on the website SHALL never be affected.

#### Scenario: Undo latest

- **WHEN** 阿康 saved `午餐 120` from LINE and sends `復原`
- **THEN** the row is deleted, the reply names `午餐 $120`, and the website's change history shows the deletion by 阿康

#### Scenario: Undo only touches own entries

- **WHEN** 小黃 sends `復原` and only 阿康 has LINE expenses
- **THEN** nothing is deleted and the reply says there is nothing to undo

#### Scenario: Undo button tapped twice

- **WHEN** 阿康 has two LINE expenses and taps the 復原 button of the latest one twice
- **THEN** only that expense is deleted, the earlier one stays, and the second reply says there is nothing to undo

#### Scenario: Checked expense

- **WHEN** the latest LINE expense was already ticked against the card statement
- **THEN** it stays and the reply points to the website

### Requirement: Member can query month spending and balance

The text `這個月` SHALL be answered with the current Asia/Taipei month's expense total, counting negative refunds, and a per-category breakdown. The text `餘額` SHALL be answered with the shared balance through today, computed as on the website: deposits plus adjustments minus expenses, excluding `method = 'own'` expenses that are not `checked`, followed by the same month total and per-category breakdown as `這個月`. The totals SHALL read every ledger row across pages rather than stopping at the 1,000-row PostgREST limit.

#### Scenario: Balance matches website

- **WHEN** a member sends `餘額`
- **THEN** the number equals the balance shown on the ledger page the same day

#### Scenario: Balance shows where the money went

- **WHEN** a member sends `餘額` in a month with spending in 住宿 and 吃飯
- **THEN** the reply shows the balance, then the month total, then each category with its amount, largest first

#### Scenario: Self-paid excluded

- **WHEN** the only change today is a 60 expense with method `own`
- **THEN** `餘額` is unchanged and `這個月` is 60 higher

### Requirement: Failures are reported to the member

When a database or configuration failure stops a save, undo, or query, the bot SHALL reply that the action did not succeed and SHALL NOT report success. The function SHALL log the error without logging the passphrase or access token.

#### Scenario: Passphrase out of date

- **WHEN** the website passphrase changed but `DATING_MAP_PASSPHRASE` did not, and a member completes a draft
- **THEN** no row is written and the reply says it was not recorded

### Requirement: Expense form opens from LINE without typing

When the secret `LINE_LIFF_ID` is set, every bot reply to a whitelisted member SHALL carry a quick reply button labelled 📝 記一筆 that opens `https://liff.line.me/<LINE_LIFF_ID>`, and the text `記帳` SHALL be answered with that button. Replies that already show a category or payment menu SHALL keep their menu and SHALL NOT exceed 13 buttons. The same link SHALL work when pinned as a group announcement.

Text replies with at most one other button SHALL also carry 🗺️ 去哪玩 and 🍴 找吃的 quick replies that send `去哪玩` and `找吃的`. Cards and category or payment menus SHALL NOT carry these two.

#### Scenario: Open from a command

- **WHEN** a member sends `記帳`
- **THEN** the reply has a 📝 記一筆 button that opens the form

#### Scenario: Button after a balance query

- **WHEN** a member sends `餘額`
- **THEN** the balance reply also has the 📝 記一筆 button

#### Scenario: Outing buttons after a balance query

- **WHEN** a member sends `餘額`
- **THEN** the reply also has 🗺️ 去哪玩 and 🍴 找吃的 buttons

#### Scenario: Menu stays focused

- **WHEN** the bot asks for a category
- **THEN** the reply has no 🗺️ 去哪玩 or 🍴 找吃的 button

### Requirement: Form page offers outing and food requests

The form page SHALL show the tabs 💰 記帳, 🗺️ 去哪玩 and 🍴 找吃的, opening on 記帳. Choosing an option in the other two tabs SHALL send its command text to the chat as the member and close the page, so the bot replies with a card. Switching tabs SHALL keep an unfinished entry. When the page cannot send to a chat, it SHALL stay open and tell the member which text to type.

On the 🍴 找吃的 tab, the page SHALL let the member choose between 📍 目前位置 (default) and 🏠 士林站, requesting browser geolocation only after that tab is opened, and choose a price filter (✨ 不限 default, 💵 平價, 💰 中價, 🥂 偏高). When coordinates are available (either from geolocation or 🏠 士林站), choosing a food type SHALL first store those coordinates via `POST line-webhook/liff` (`action: "location"`) before sending the food command text (prefixed with the selected price tier when set, e.g. `平價火鍋`) so the bot replies for that location and price. If geolocation fails or is denied, tapping a food type SHALL still send the command text so the chat flow asks for a LINE location share.

#### Scenario: Ask for hotpot with current location

- **WHEN** a member opens the page from the chat, taps 🍴 找吃的, browser geolocation resolves, and the member taps 🍲 火鍋
- **THEN** the coordinates are saved via `/liff`, `火鍋` is sent to the chat, the page closes, and the bot replies with nearby places around that location

#### Scenario: Ask for hotpot near Shilin fallback

- **WHEN** a member opens 🍴 找吃的, switches to 🏠 士林站, and taps 🍲 火鍋
- **THEN** Shilin station coordinates are saved via `/liff`, `火鍋` is sent to the chat, and the bot replies with places near Shilin station

#### Scenario: Geolocation unavailable

- **WHEN** geolocation is denied on 🍴 找吃的 and the member taps 🍲 火鍋
- **THEN** `火鍋` is sent to the chat without saving invalid coordinates and the chat flow prompts to share a location or use Shilin station

#### Scenario: Unfinished entry is kept

- **WHEN** a member types an amount, opens 🗺️ 去哪玩, and returns to 💰 記帳
- **THEN** the amount is still there

#### Scenario: Opened outside a chat

- **WHEN** a member taps 🍲 火鍋 with the page open in an external browser
- **THEN** the page stays open and says to type `火鍋` in the LINE chat

### Requirement: Push route sends only to whitelisted members

`POST line-webhook/push` SHALL accept `{"to":["<name>"],"text":"..."}`, optionally with `picks` and `dryRun`, only when the `x-dating-map-pass` header equals the website passphrase. Every name in `to` SHALL exist in `LINE_USER_MAP`; otherwise nothing SHALL be sent. The response SHALL report the result for each member. `picks` SHALL hold 1 to 5 objects with a guide id, a date and an optional reason of at most 80 characters, and SHALL be sent as suggestion cards after the text. With `dryRun` true nothing SHALL be sent; the response SHALL state whether LINE accepts the message and which stops are closed or not found.

#### Scenario: Wrong passphrase

- **WHEN** the header is missing or wrong
- **THEN** the response is 403 and no message is sent

#### Scenario: Unknown recipient

- **WHEN** `to` contains a name outside `LINE_USER_MAP`
- **THEN** the response is 400 and no message is sent

#### Scenario: Valid push

- **WHEN** the passphrase is correct and `to` is `["阿康"]`
- **THEN** only 阿康 receives the text and the response is 200 with `ok` true

#### Scenario: Dry run

- **WHEN** a push with `picks` also has `dryRun` true
- **THEN** no message is sent and each pick is returned with its closed stops

#### Scenario: Malformed picks

- **WHEN** `picks` is empty, has more than 5 items or has an invalid date
- **THEN** the response is 400 and no message is sent

### Requirement: Member can ask for another outing suggestion

The bot SHALL reply with one outing from the saved guides when a member sends exactly `明天去哪玩`, `明天隨便挑`, `隨便挑`, `週末去哪玩`, `這週末去哪玩`, `這週去哪玩`, `換一個`, `要室內的`, `室內的`, `週末室內的`, `近一點`, `遠一點`, `動態的`, `靜態的`, `多日行程`, `多日的`, `多日去哪玩`, `兩天一夜` or `過夜`, or taps the matching card button. By default, single-day suggestions SHALL target tomorrow (Asia/Taipei) for weather forecasts, opening hours, backups and nearby food; weekend commands, push cards, or toggling to weekend in 🎯 挑類型 SHALL target the upcoming weekend dates instead, and subsequent 🔄 換一個 / 🎯 挑類型 taps SHALL preserve the current date mode. Single-day suggestions SHALL reply with a card showing the target day's weather at the destination, every stop with a map link when it has coordinates, and the buttons 🔄 換一個, 📖 詳細, 🎯 挑類型 and 🍴 找吃的. Multi-day requests (`✈️ 多日行程` or multi-day commands) SHALL select from saved guides with `duration = 'multi'` or a `trip_key` (including islands and distant regions), grouping guides that share a `trip_key` into one Flex Carousel ordered by day/route (or one card for a standalone multi-day guide), prioritizing guides matching the current season (or year-round) with a fallback notice when none match, showing reference weather without querying Google opening hours, and offering 🔄 換一趟, 📖 詳細, 🎯 挑類型 and 🍴 找吃的. It SHALL NOT write to the database except for the monthly lookup counter. Cards sent by a push SHALL carry the same buttons.

When a member sends exactly `去哪玩` (the rich menu and quick reply button send this), the bot SHALL first reply with a card of the same choices as the form page's 🗺️ 去哪玩 tab, each sending its command text, instead of picking an outing.

#### Scenario: Tap 去哪玩

- **WHEN** a member taps 去哪玩 on the rich menu
- **THEN** the bot replies with a card listing 🎲 明天隨便挑, 🗓️ 這週末去哪玩, the event choices and the outing types, and picks no outing yet

#### Scenario: Tap for a multi-day trip

- **WHEN** a member taps 🎯 挑類型 and then ✈️ 多日行程 (or sends `多日行程`)
- **THEN** the bot replies with a complete multi-day trip (a Carousel of days when sharing `trip_key`, or a single multi-day card) showing its season suitability, stops with map links, and 🔄 換一趟 / 📖 詳細 / 🎯 挑類型 / 🍴 找吃的 buttons without querying Google Places opening hours

#### Scenario: Tap for another multi-day trip

- **WHEN** a member taps 🔄 換一趟 on a multi-day trip card
- **THEN** the bot replies with a multi-day trip not yet shown in that button chain (or wraps around with a notice once all trips have been seen)

#### Scenario: Tap for another one

- **WHEN** a member taps 🔄 換一個 under a suggestion
- **THEN** the reply is a guide not yet shown in that chain of buttons, with the same buttons

#### Scenario: Pick a type

- **WHEN** a member taps 🎯 挑類型 and then 🛋 靜態的
- **THEN** the reply is a guide made mostly of exhibitions, cafes, shops or walks

#### Scenario: Details

- **WHEN** a member taps 📖 詳細
- **THEN** the reply lists the transit, tips, must-try items and costs stored for that guide

#### Scenario: Card rejected by LINE

- **WHEN** LINE refuses the card
- **THEN** the member receives a text saying it failed

#### Scenario: Rainy weekend

- **WHEN** the destination has a rain chance of 60% or more on both days
- **THEN** only guides with at least half of their stops indoors are suggested

#### Scenario: Weather unavailable

- **WHEN** the forecast cannot be fetched
- **THEN** a mostly indoor guide is suggested and the reply says the weather was not found

#### Scenario: Risky routes

- **WHEN** a guide mentions permits, rope climbing or river tracing
- **THEN** it is never suggested

#### Scenario: Expense text is unaffected

- **WHEN** a member sends `換一個 120`
- **THEN** it is handled as an expense

### Requirement: Suggested stops are checked for opening before replying

Before replying, the bot SHALL look up every located stop on Google Maps for the suggested day and show its hours. It SHALL prefer an outing with no closed stop. It SHALL NOT present a stop as open when the lookup failed or the result did not match by name and location. Lookups SHALL stop at 800 per month.

#### Scenario: A stop is closed

- **WHEN** a stop of the picked guide is permanently closed or closed that day
- **THEN** another day or another guide is suggested instead

#### Scenario: Every tried guide has a closed stop

- **WHEN** three guides in a row have a closed stop
- **THEN** the one with the fewest closed stops is sent and each closed stop is marked to be skipped

#### Scenario: Planned time is outside opening hours

- **WHEN** the guide plans a stop at 09:00 and it opens at 11:00
- **THEN** the reply warns that it opens at 11:00

#### Scenario: Lookup is unavailable

- **WHEN** the key is missing, the monthly limit is reached or Google fails
- **THEN** a suggestion is still sent and says opening was not confirmed this time

#### Scenario: Only some lookups fail

- **WHEN** the stops were found but the backup place lookup fails
- **THEN** the hours of the found stops are still shown and only the backup is marked as not found

### Requirement: Member can find a place to eat nearby

The bot SHALL reply with up to five open places from Google Maps when a member taps a food type on a card, sends a LINE location message after naming a food type, or sends `咖啡廳`, `火鍋`, `中式`, `西式`, `日式`, `燒肉` or `甜點` (optionally with a price tier such as `平價火鍋`, `中價咖啡廳`, `偏高燒肉` or `火鍋 平價`). Each place SHALL show its Google price range (or price level symbol when range is unavailable) alongside rating, type, distance and opening hours. Food result cards SHALL carry a 💰 價位 button opening a four-option price menu (✨ 不限, 💵 平價, 💰 中價, 🥂 偏高) backed by Google `priceLevels`, defaulting to unlimited so unpriced local spots are included. From an outing card it SHALL search around the last stop for the card's date. For ad-hoc food requests it SHALL use the member's shared location rather than hardcoding Shilin station:

- Sending `找吃的` SHALL prompt to share a location with a LINE native `location` quick reply (`📍 分享目前位置`) and a `🏠 士林站附近` fallback button; if the member shared a location within the last 30 minutes, it SHALL also offer a button to keep searching around that location.
- Sending any LINE `location` message from a whitelisted member SHALL save that member's location (valid for 30 minutes) and either immediately search if the member had a pending food type (and optional price tier) from the last 5 minutes, or reply with the food type menu card centered on that location. Coordinates outside Taiwan SHALL be accepted.
- Sending a food type text directly (`火鍋`, `平價火鍋`, etc.) SHALL search around the member's location saved within the last 30 minutes if available; otherwise it SHALL record the pending food type and optional price tier (valid for 5 minutes) and prompt with `📍 分享目前位置` and `🏠 士林站附近` (which searches Shilin station and clears the pending food type).
- Food menu, price menu and food result cards SHALL carry a `📍 換個位置` native location quick reply so the member can relocate at any time.

Places already saved in the website SHALL come first and be marked. The bot SHALL NOT add any place to the website.

#### Scenario: From a card

- **WHEN** a member taps 🍴 找吃的 and then 🍲 火鍋 on a card for Saturday
- **THEN** the reply lists up to five places near the last stop with rating, price, distance, Saturday hours and a map link

#### Scenario: Ask for food then share location

- **WHEN** a member sends `找吃的`, taps 📍 分享目前位置 to send a LINE location message, and then taps 🍲 火鍋
- **THEN** the bot replies with the food menu around the shared coordinates and then lists up to five open hotpot places around those coordinates

#### Scenario: Send food type without a recent location

- **WHEN** a member with no location saved in the last 30 minutes sends `火鍋` and then sends a LINE location message within 5 minutes
- **THEN** the first reply asks for a location with 📍 分享目前位置 and 🏠 士林站附近, and the location message is answered directly with open hotpot places near the shared coordinates

#### Scenario: Send food type with a recent location

- **WHEN** a member shared a location 10 minutes ago and sends `甜點`
- **THEN** the bot immediately replies with open dessert places near that saved location

#### Scenario: Fallback to Shilin station

- **WHEN** a member is prompted for a location after sending `火鍋` and taps 🏠 士林站附近
- **THEN** the bot replies with open hotpot places near Shilin station and clears the pending food type

#### Scenario: Location from outside Taiwan

- **WHEN** a whitelisted member sends a LINE location message in Tokyo (e.g. 35.6812, 139.7671)
- **THEN** the bot accepts the coordinates and replies with the food menu centered on that location

#### Scenario: Next five

- **WHEN** a member taps 🔄 再 5 家
- **THEN** the next five places are listed, starting over after the last one

#### Scenario: Filter by price

- **WHEN** a member taps 💰 價位 on a food result card and chooses 💵 平價 (or sends `平價火鍋`)
- **THEN** the bot queries Google Places with `priceLevels: ["PRICE_LEVEL_INEXPENSIVE"]` and replies with up to five matching places; when none match, the reply offers ✨ 不限價位 to clear the filter

#### Scenario: Nothing open

- **WHEN** no matching place within 5 km is open
- **THEN** the reply says so and offers another food type

#### Scenario: Limit reached

- **WHEN** the daily or monthly lookup limit is reached
- **THEN** the reply says the lookups are used up

### Requirement: Rich menu gives a permanent entry

The one-on-one chat with the bot SHALL show a rich menu with six areas: 記一筆 opening `https://liff.line.me/<LINE_LIFF_ID>`, 帳本 opening the same link with `?view=book`, and 去哪玩, 找吃的, 餘額, 復原 each sending that exact text. Recording from this chat SHALL NOT notify the other member and SHALL NOT use push messages.

#### Scenario: Record without typing

- **WHEN** a member opens the chat with the bot and taps 記一筆
- **THEN** the expense form opens without sending any message first

#### Scenario: Query without typing

- **WHEN** a member taps 餘額 on the rich menu
- **THEN** the bot replies with the shared balance

#### Scenario: Other member not notified

- **WHEN** 阿康 records an expense from the one-on-one chat
- **THEN** 小黃 receives no LINE message about it

### Requirement: Ledger book opens from LINE without the passphrase

Opening the form link with `view=book` SHALL verify the member as in Requirement: Form identifies the member by LINE login, receive the website passphrase and member name from the function, store them in localStorage under `dating_map_passphrase` and `dating_map_identity`, and go to `/adventure-map/?tab=ledger`. The passphrase SHALL be returned only to a whitelisted member and SHALL NOT appear in any static file. The website SHALL open the 公帳 tab when the URL has `tab=ledger` and SHALL keep its usual opening tab otherwise.

#### Scenario: Open the ledger book

- **WHEN** 小黃 taps 帳本 on the rich menu
- **THEN** the 公帳 page opens inside LINE with 流水, 月曆 and 回顧, without asking for a password

#### Scenario: Stranger opens the book link

- **WHEN** a LINE user outside `LINE_USER_MAP` opens the book link
- **THEN** the function responds 403, no passphrase is returned, and the page says this account cannot view the ledger

#### Scenario: Website without the parameter

- **WHEN** someone opens `/adventure-map/` without `tab=ledger`
- **THEN** the opening tab is chosen as before

### Requirement: Form identifies the member by LINE login

The form SHALL send the LIFF ID token to the `line-webhook` function, which SHALL verify it with the LINE verify endpoint against `LINE_LOGIN_CHANNEL_ID` and map its `sub` through `LINE_USER_MAP`. An invalid token or a user outside the map SHALL receive status 403, SHALL cause no write, and the form SHALL show that this account cannot record. The form SHALL NOT ask for the website passphrase and the page SHALL contain no secret. Form requests SHALL be accepted only from the origin `https://tomisagoodguy.github.io`.

#### Scenario: Whitelisted member opens the form

- **WHEN** 小黃 opens the form inside LINE
- **THEN** the form shows 小黃 as the payer and the visible categories in `sort_order`

#### Scenario: Stranger opens the form

- **WHEN** a LINE user outside `LINE_USER_MAP` opens the link
- **THEN** the function responds 403 and the form shows no way to submit

### Requirement: Form records an expense by tapping

The form SHALL offer the date defaulting to today in Asia/Taipei, an amount field using the numeric keyboard with a ＋ button so sums such as `60+55` can be entered, category and payment buttons matching the website, and an optional note of up to 60 characters. Submit SHALL stay disabled until the amount is valid and a category and payment method are chosen. An empty note SHALL be saved as the category label so 復原 and the summary can name the entry. Each form session SHALL send one generated `liff:` id as the message id, so a repeated submit creates no second row. The function SHALL reject an amount outside 1 to 9,999,999, a malformed date, an unknown method, or an unknown or hidden category with status 400. A saved row SHALL follow Requirement: Saved expense behaves like a website expense.

#### Scenario: Submit by tapping

- **WHEN** 阿康 enters 120, taps 吃飯 and 公帳卡, and submits
- **THEN** one expense row exists with note 吃飯, paid_by 阿康, and the form shows success

#### Scenario: Sum in the amount field

- **WHEN** a member enters 60, taps ＋, enters 55, and submits
- **THEN** the saved amount is 115

#### Scenario: Double submit

- **WHEN** the same form session submits twice
- **THEN** exactly one ledger row exists

#### Scenario: Save failure

- **WHEN** the database rejects the save
- **THEN** the form shows that nothing was recorded and keeps the entered values

### Requirement: Form records the member's own deposit

The form SHALL offer a choice between 支出 and 入金, defaulting to 支出. Choosing 入金 SHALL hide the category, drink, and payment fields and SHALL enable submit once the amount and date are valid. A saved deposit SHALL have kind `deposit`, method `account`, no category, `is_drink` false, `checked` false, and `paid_by` and `created_by` equal to the member verified by LINE login; the form SHALL NOT let a member record a deposit for the other member. An empty note SHALL be stored as null, as on the website. The amount and date rules, the status 400 rejections for them, and the 60-character note limit SHALL match Requirement: Form records an expense by tapping. Each form session SHALL send one generated `liff:` id per kind, so a repeated submit creates no second row and switching kinds never reuses the id of the other kind. A deposit saved from the form SHALL be undone by the text `復原` under the same rules as Requirement: Member can undo their latest LINE expense, and SHALL count in `餘額` as defined in Requirement: Member can query month spending and balance. The posted summary SHALL follow Requirement: Form result is visible in the chat.

#### Scenario: Submit a deposit

- **WHEN** 小黃 switches to 入金, enters 5000, and submits
- **THEN** one row exists with kind `deposit`, amount 5000, method `account`, no category, paid_by 小黃, and the form shows success

#### Scenario: Deposit needs no category

- **WHEN** a member switches to 入金 and enters a valid amount without choosing a category or payment method
- **THEN** submit is enabled

#### Scenario: Double submit a deposit

- **WHEN** the same form session submits the same deposit twice
- **THEN** exactly one ledger row exists

#### Scenario: Balance rises after a deposit

- **WHEN** a member records a 5000 deposit dated today and sends `餘額`
- **THEN** the balance is 5000 higher and the month spending total is unchanged

#### Scenario: Undo a deposit

- **WHEN** 阿康 records a deposit from the form and then sends `復原`
- **THEN** the deposit row is deleted and the website's change history shows the deletion by 阿康

### Requirement: Form marks drinks like the website

The form SHALL show a 🧋 寶寶的飲料 checkbox. Choosing the category `cafe` SHALL check it and choosing any other category SHALL clear it, until the member changes the checkbox by hand; after that the category SHALL no longer change it for this entry. The saved `is_drink` SHALL equal the checkbox. The function SHALL reject a save whose drink value is not a boolean with status 400.

#### Scenario: Drink by default

- **WHEN** a member chooses 飲料甜點 and submits without touching the checkbox
- **THEN** the row has `is_drink = true`

#### Scenario: Dessert is not a drink

- **WHEN** a member chooses 飲料甜點, unchecks the checkbox, and submits
- **THEN** the row has category `cafe` and `is_drink = false`, and the weekly drink count does not change

#### Scenario: Drink under another category

- **WHEN** a member checks the box by hand and then chooses 吃飯
- **THEN** the box stays checked and the row has `is_drink = true`

### Requirement: Form result is visible in the chat

After a save, a form opened from a chat SHALL use `liff.sendMessages` to post the summary in that chat as the member, then close the form. This SHALL NOT use push messages. When the form was opened outside a chat, or sending fails, the form SHALL show the success summary instead, and the expense SHALL stay saved. The bot SHALL NOT treat the posted summary as an expense draft.

#### Scenario: Opened from the group

- **WHEN** a member submits the form opened from the group
- **THEN** the group shows that member's message with the note, amount, category, method, payer and date, and the bot does not answer it

#### Scenario: Sending is not allowed

- **WHEN** `liff.sendMessages` fails after a save
- **THEN** the form shows the success summary and the row remains
