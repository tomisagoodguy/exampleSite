# feature-menu Specification

## Purpose

Let both users find and run every bot feature by tapping, without memorising command keywords, on LINE and on the adventure map page.

## Requirements

### Requirement: Single feature catalog

The system SHALL define all user-facing bot features in one catalog that both LINE and the web helper read. Every command type reachable by keyword SHALL appear in the catalog.

#### Scenario: A command is missing from the catalog

- **WHEN** a keyword command type exists in the parser but no catalog item leads to it
- **THEN** the catalog test fails and names the missing type

---
### Requirement: Feature menu on LINE

The system SHALL reply with a swipeable menu card grouped by purpose when a user sends 全部功能, 選單, 功能, 說明 or 怎麼用. Owner-only reminder items SHALL appear only in the owner's private chat.

#### Scenario: Opening the menu

- **WHEN** a user sends "選單"
- **THEN** the bot replies with one bubble per group, and each row shows a label and a one-line description

#### Scenario: Other person opens the menu

- **WHEN** a person who is not the reminder owner opens the menu
- **THEN** no reminder item is shown

---
### Requirement: Guided input for commands that need content

The system SHALL open the keyboard with the command prefix filled in when a menu item needs extra content, and SHALL reply with an example plus tappable options where ready-made options exist.

#### Scenario: Tapping a command that needs a place name

- **WHEN** a user taps 想去
- **THEN** the keyboard opens with "想去 " filled in and the bot replies with an example

#### Scenario: Tapping recall

- **WHEN** a user taps 回憶 and visited places exist
- **THEN** the reply offers the most recently visited places as buttons

---
### Requirement: Unrecognised private messages get a way forward

The system SHALL reply with a short message and the feature menu button when a private text message is not understood, and SHALL stay silent in groups and rooms.

#### Scenario: Unknown text in a private chat

- **WHEN** a user privately sends text that matches no command
- **THEN** the bot says it did not understand and offers the menu button

#### Scenario: Unknown text in a group

- **WHEN** the same text is sent in a group or a room
- **THEN** the bot sends nothing

---
### Requirement: Grouped menu on the web helper

The system SHALL show the web-supported catalog items as grouped buttons, and SHALL show tappable words that append to the input for items that need content.

#### Scenario: Planning a day without typing

- **WHEN** a user taps 排一天 and then taps 週六, 咖啡 and 展覽
- **THEN** the input reads "排一天 週六 咖啡 展覽" and can be submitted

#### Scenario: Unsupported text on the web

- **WHEN** a user submits text the web helper does not support
- **THEN** the page says it did not understand instead of reporting a failure
