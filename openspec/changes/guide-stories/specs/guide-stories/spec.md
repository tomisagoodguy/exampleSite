## Purpose

Adds short, sourced background stories to the places in outing guides, so the LINE bot and the website can tell the couple the history and fun facts behind each stop in a narrative voice without making cards long or inventing facts.

## ADDED Requirements

### Requirement: Place story storage

The system SHALL store at most one story per place in `dating_map_place_stories`, keyed by `place_id` and deleted together with the place. A story SHALL have a `teaser` of 1–60 characters, a `story` of 1–350 characters, an optional `fun_fact` of 1–120 characters, `sources`, `written_by`, `checked_at` and `updated_at`. The system MAY store one opening `intro` of 1–200 characters with sources per guide in `dating_map_guide_stories`. Both tables SHALL be readable only by requests carrying the passphrase, and writes SHALL change `dating_map_sync` so open web pages reload.

#### Scenario: One story shared by every guide

- **WHEN** place 106 (艋舺龍山寺) has a story and two guides include place 106
- **THEN** both guides show the same story

#### Scenario: Read without passphrase

- **WHEN** an anon request without `x-dating-map-pass` selects from `dating_map_place_stories`
- **THEN** it receives no rows

### Requirement: Stories require sources

The system SHALL reject a story or guide intro whose `sources` is not an array of 1 to 5 objects, each with a non-blank `title` of at most 60 characters and a `url` starting with `https://`. The save RPCs SHALL check the passphrase first and SHALL answer「沒有出處就不寫故事」when the sources array is empty. Readers SHALL ignore a story that has no usable https source.

#### Scenario: Empty sources rejected

- **WHEN** `dating_map_save_place_story` is called with the correct passphrase and `p_sources = []`
- **THEN** it raises「沒有出處就不寫故事」and no row is written

#### Scenario: Non-https source rejected

- **WHEN** `dating_map_save_place_story` is called with a source whose url is `http://example.com`
- **THEN** it raises an error and no row is written

### Requirement: Story writing rules

Stories SHALL be written once per place ahead of time, never generated while a push is being built. Each story SHALL be rewritten in the writer's own words only from pages actually read: official tourism, culture or heritage authority, museum pages or publications, or Wikipedia. A place with no such source SHALL get no story. Stories SHALL address the couple in a narrative voice and SHALL NOT contain invented quotes, names, dates or numbers.

#### Scenario: No source, no story

- **WHEN** the writer cannot find an official, museum or Wikipedia page about 少帥禪園
- **THEN** no story is written for that place

### Requirement: Card teaser and story button

When at least one stop of a recommended guide has a story, the LINE plan card SHALL show exactly one extra line「💬 你知道嗎？<teaser>」using the teaser of the first storied stop in route order, and a full-width「📖 聽故事」button whose postback is `{"s":"story","g":<guide id>}`. When no stop has a story, the card SHALL be unchanged. This SHALL apply to「去哪玩」,「換一個」and weekly push cards.

#### Scenario: Storied guide card

- **WHEN** 「去哪玩」picks guide 49 whose first stop 艋舺龍山寺 has a story
- **THEN** the card shows「💬 你知道嗎？二戰時正殿被炮火擊中全毀，裡頭的觀音像卻完好無損。」and a「📖 聽故事」button

#### Scenario: Guide without stories

- **WHEN** the picked guide has no storied stop
- **THEN** the card has no teaser line and no「📖 聽故事」button

### Requirement: Story mode message

Pressing「📖 聽故事」SHALL reply with one text message titled「📖 <guide title>・故事模式」containing the guide intro if any, then one section per storied stop in route order (stop number and label, story, optional「💡」fun fact, and source reference numbers), and a final source list with each distinct URL once. The message SHALL be at most 4500 characters; when longer, the system SHALL drop fun facts, then the intro, then trailing stops with a note, and SHALL NOT cut a story or URL in the middle. When the guide has no story the reply SHALL say no story is written yet; when stories cannot be read the reply SHALL say to try later.

#### Scenario: Shared source listed once

- **WHEN** a guide's three storied stops all cite the same 新北市文化局 PDF
- **THEN** that URL appears once in the source list and each stop references its number

#### Scenario: Story table missing

- **WHEN** `dating_map_place_stories` does not exist and a person presses「📖 聽故事」
- **THEN** the reply is「📖 景點故事暫時讀不到，晚點再試；行程照卡片走就好」

### Requirement: Detail marks storied stops

The「📖 詳細」text SHALL append「📖」to the line of each stop whose place has a story and add a closing hint about「📖 聽故事」. When stories cannot be read, the detail text SHALL be the same as before this change.

#### Scenario: Marked stop

- **WHEN** a person presses「📖 詳細」on guide 49 and 艋舺龍山寺 has a story
- **THEN** the 艋舺龍山寺 line ends with「📖」

### Requirement: Story fail-soft

Any error reading story tables SHALL be logged and treated as no stories. Recommendation, weekly push, detail text and the web guide list SHALL behave as before this change.

#### Scenario: Push with missing table

- **WHEN** the story tables do not exist and `/push` builds weekly cards
- **THEN** the cards are built without teaser lines or story buttons and the push succeeds

### Requirement: Web stories in the guide timeline

In the web guide timeline, each stop whose place has a story SHALL show a collapsed「📖 故事」that expands to the story, the fun fact and source links opening in a new tab; a guide with an intro SHALL show a collapsed「📖 這條路線的故事」above the timeline. A place appearing twice in one guide SHALL show its story only at the first stop.

#### Scenario: Expand a story

- **WHEN** the user expands guide 43 and taps「📖 故事」under 地熱谷
- **THEN** the story, the「💡」fun fact and a link「臺北旅遊網：地熱谷」are shown

### Requirement: Read-aloud includes stories

「🔊 聽導覽」SHALL read each storied stop's story right after that stop's information, within the same segment so the highlighted stop stays correct, and SHALL read the guide intro in the opening segment. Long segments SHALL be spoken as several utterances of at most 120 characters split at sentence ends.

#### Scenario: Highlight stays on the stop

- **WHEN** read-aloud reaches the story of stop 2
- **THEN** stop 2 is the highlighted stop
