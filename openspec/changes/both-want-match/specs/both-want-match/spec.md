## Purpose

Tells both people when they each want the same outing route, and lets each see what the other saved.

## ADDED Requirements

### Requirement: Both-want notification

After a person presses ❤️ 喜歡 or 📌 收藏 on a route, when another person pressed ❤️ or 📌 on the same route within 30 days and the pair has not been notified for that route before, the bot SHALL push each of the two people one card「💞 你們都想去：<title>」asking whether to go this weekend, with「👍 這週末就去」(records a pick for the coming Saturday) and「📖 詳細」buttons. It SHALL NOT notify on presses that do not complete a match.

#### Scenario: Second person likes the same route

- **WHEN** 阿康 liked guide 46 yesterday and 小黃 presses ❤️ on guide 46 today
- **THEN** 阿康 receives「寶寶也想去這條，要不要 12/19（六）就去？」and 小黃 receives「阿康也想去這條，…」

#### Scenario: Pressing again

- **WHEN** 小黃 presses 📌 on guide 46 after the match was already sent
- **THEN** no new notification is sent

### Requirement: Partner saves in 我的收藏

「我的收藏」SHALL list the sender's own saves first (up to 5), then the other person's saves not already listed (up to 5) labelled with the other person's name as the sender calls them, and mark routes both saved with「💞 你們都收藏了」.

#### Scenario: 阿康 checks saves

- **WHEN** 小黃 saved guide 9 and 阿康 sends「我的收藏」
- **THEN** guide 9 appears after 阿康's own saves with「📌 寶寶收藏的路線」
