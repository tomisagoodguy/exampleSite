## Purpose

Learns what each person (mainly 寶寶, identity `小黃`) has recently enjoyed, starting from zero data through a two-choice LINE game, and uses it in the LINE report, the outing recommendation ranking, and a card on the web guides tab.

## ADDED Requirements

### Requirement: Two-choice detective game

The LINE bot SHALL start a game when a person sends exactly `二選一`, `偵探遊戲` or `猜猜我喜歡`. Each round SHALL show one Flex card with two guides side by side that differ on one taste axis (`mountain_city`, `indoor_outdoor`, `quiet_lively`, `eat_stroll`, `near_far`, `free_paid`), each with a「選這個」postback button, plus a「都不太想」button that skips the round without a vote. Axes SHALL be asked in order of least existing evidence for the player, and no guide SHALL appear twice in a game. Pressing「選這個」SHALL record the vote for the person mapped from `LINE_USER_MAP` and immediately send the next round. A game SHALL have at most 5 rounds and SHALL end with a short conclusion text listing the sides chosen in this game. Every postback data SHALL be at most 300 characters.

#### Scenario: Play a round

- **WHEN** 小黃 sends `二選一`
- **THEN** the bot replies with a card「二選一偵探 1／5」showing two guides and their side labels, each with「選這個」

#### Scenario: Vote and continue

- **WHEN** 小黃 presses「選這個」under guide 48 on round 2 of game `k3x9q2`
- **THEN** a row with person `小黃`, game `k3x9q2`, round 2, winner 48 exists in `dating_map_taste_votes` and the round 3 card is sent

#### Scenario: Press the same round again

- **WHEN** the same round's button is pressed twice
- **THEN** only one vote row exists for that person, game and round, holding the latest choice

#### Scenario: Skip a round

- **WHEN** the player presses「都不太想」
- **THEN** no vote is written and the next round is sent

#### Scenario: Game ends

- **WHEN** round 5 is answered
- **THEN** the bot replies with「偵探結論」listing the chosen sides and buttons to play again and to see the report

#### Scenario: Vote write fails

- **WHEN** the RPC `dating_map_taste_vote` returns an error
- **THEN** the bot replies「沒記到，等一下再按一次」

### Requirement: Vote storage

Votes SHALL be stored in `dating_map_taste_votes`, readable only with the dating-map passphrase, and written only through `dating_map_taste_vote`, which SHALL reject a wrong passphrase, an unknown axis, an invalid game id or round, identical or missing guides, and SHALL overwrite the vote for the same person, game and round.

#### Scenario: Read without passphrase

- **WHEN** the table is read with the anon key and no `x-dating-map-pass`
- **THEN** the result is an empty list

### Requirement: Per-person taste

The view `dating_map_taste_person` SHALL return, for every person with at least one signal, one row per key: the 9 place categories, the 3 guide scenes, and the signed axes `indoor`, `cheap`, `near`, `quiet`. Signals SHALL be the person's duel votes (winner features minus loser features, ×1 on the voted axis keys and ×0.3 on other keys), places they liked (×0.8 when the place is on the wish list, else ×0.5, not counted again when they also proposed it), places and guides they proposed (×0.7), outing feedback they gave (`loved` +2, `ok` +1, `meh` −1), and guides replaced through「換一個」on their requests (×−0.5). Each signal SHALL be multiplied by `0.5 ^ (age in days / 75)`. The view SHALL expose `raw`, `weight = raw / (|raw| + 3)`, `recent` (undecayed sum over the last 30 days), `evidence_n`, `evidence` (per source, counts of positive and negative signals), `person_events`, `person_sources` and `confidence = least(1, person_events / 12)`.

#### Scenario: Recent vote counts more

- **WHEN** 小黃 picked a mountain guide over a city guide today and the opposite 150 days ago
- **THEN** the `mountain` raw score for 小黃 is positive

#### Scenario: Persons are separate

- **WHEN** 阿康 has 19 signals and 小黃 has none
- **THEN** the view returns no rows for 小黃 and the report for 寶寶 says the evidence is thin

### Requirement: Detective report

The LINE bot SHALL reply to `寶寶喜歡什麼` or `偏好偵探` with a report about 小黃, and to `我喜歡什麼` with a report about the sender. With at least 4 evidence events and at least one trait, the report SHALL list the top 3 traits with their supporting evidence in plain words, the evidence count by source, a star confidence, and when present the trend of the last 30 days, one disliked category or scene, and one blind-spot axis with no evidence suggesting a round of 二選一. With fewer events it SHALL say the evidence is thin and offer a「玩二選一」button. When the view cannot be read it SHALL say so instead of failing.

#### Scenario: Thin evidence

- **WHEN** 小黃 has 2 evidence events and 阿康 sends `寶寶喜歡什麼`
- **THEN** the reply says there are only 2 clues, suggests 寶寶 send「二選一」, and has a「🕵️ 玩二選一」quick reply

#### Scenario: Confident report

- **WHEN** 小黃 has 6 events with `mountain` weight 0.45 supported by 2 votes and 1 like
- **THEN** the reply lists「⛰️ 山 — 二選一選了 2 次、按讚 1 個地點」among the traits with confidence ★★☆

### Requirement: Personal taste in outing ranking

The LINE「去哪玩」candidate order SHALL add `PERSON_TASTE_BOOST × personGuideTaste`, where `PERSON_TASTE_BOOST` is 0.3 and `personGuideTaste` is the mean over the guide's non-zero features of feature value × 小黃's weight, clamped to −1..1. When the view cannot be read the term SHALL be 0. When 小黃 has at least 4 evidence events and a trait, the plan card SHALL show one line「🕵️ 寶寶最近偏好：…」with the top two traits and which of them the picked guide matches.

#### Scenario: View missing

- **WHEN** `dating_map_taste_person` does not exist
- **THEN** recommendations continue unchanged and the card has no detective line

#### Scenario: Card line

- **WHEN** 小黃's top traits are `mountain` and `quiet` with 6 events and the picked guide has scene `mountain`
- **THEN** the card shows「🕵️ 寶寶最近偏好：⛰️ 山・🤫 安靜（這條有⛰️ 山）」

### Requirement: Web detective card

The web guides tab SHALL show a「🕵️ 寶寶偏好偵探」card above the occasion card, loaded as a lazy chunk with data read through the passphrase-protected client. It SHALL show the evidence count, star confidence, the top traits with evidence, the trend and the blind spot, and when the evidence is thin or a blind spot exists a hint to play「二選一」in LINE. When the view cannot be read the card SHALL be hidden.

#### Scenario: No signals yet

- **WHEN** the view returns no rows for 小黃
- **THEN** the card says there are 0 clues and hints to play「二選一」in LINE
