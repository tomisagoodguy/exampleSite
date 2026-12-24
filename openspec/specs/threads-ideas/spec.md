# threads-ideas Specification

## Purpose

Collects public Threads posts about short trips around Taipei into the adventure-map Supabase project, so the daily guide-collection schedule can use them as article ideas without reaching Threads itself.

## Requirements

### Requirement: Threads post collection

The system SHALL provide `scripts/threads_scrape.py`, which opens public Threads search pages for the keywords and profile pages for the accounts in `scripts/threads_sources.json` without logging in, and extracts posts from the page's embedded JSON. It SHALL open at most 6 keyword pages and 5 account pages per run, scroll each page at most once, and wait a random 15 to 30 seconds between pages. It SHALL keep a post only when its text has at least `min_text_length` characters, it has at least `min_likes` likes, and it was published within `max_age_days` days; a post from an account page SHALL also contain at least one word from `account_must_match`. The same post found by several keywords SHALL be kept once. At most `max_posts` posts SHALL be kept, most liked first. For up to `expand_top` of them, the system SHALL open the post page and store the author's own follow-up posts in that thread as `thread_text`.

#### Scenario: Short post is dropped

- **WHEN** a search result has 20 characters of text and `min_text_length` is 40
- **THEN** the post is not kept

#### Scenario: Duplicate across keywords

- **WHEN** post 123 appears in the results for「台北 一日遊」and「台北 散步 路線」
- **THEN** one row for post 123 is kept, with `query`「台北 一日遊」

#### Scenario: Author's follow-up posts are kept

- **WHEN** post 123 by `walker` has replies by `walker`「第二站：咖啡」and by `other`「好讚」
- **THEN** its `thread_text` is「第二站：咖啡」

#### Scenario: Every page is blocked

- **WHEN** no page of a run yields any post
- **THEN** the script writes nothing and exits with code 2

---
### Requirement: Threads posts table

The adventure-map project SHALL store posts in `dating_map_threads_posts`, readable only with the passphrase header. Writes SHALL go through `dating_map_save_threads_posts(p_passphrase, p_items)`, which rejects a wrong passphrase, upserts by `post_id` (updating text, likes, replies and `last_seen`, keeping `first_seen` and a non-empty `thread_text`), skips an item whose url is not `https://www.threads.com/@<username>/post/<code>` or that misses a required field, deletes posts not seen for 90 days, and returns the saved, skipped and pruned counts.

#### Scenario: Re-scraped post is updated

- **WHEN** post 1 is saved with 10 likes and later saved again with 30 likes
- **THEN** the table has one row for post 1 with 30 likes

#### Scenario: Foreign url is skipped

- **WHEN** an item has url `https://evil.example/x`
- **THEN** it is not stored and counted in `skipped`

#### Scenario: Wrong passphrase

- **WHEN** the RPC is called with a wrong passphrase
- **THEN** it raises「密碼錯誤」and stores nothing

---
### Requirement: Ideas for the daily guide collection

The view `dating_map_threads_ideas` SHALL list posts published within 45 days whose url is not in `dating_map_guide_articles`, most liked first, with the author's tried and accepted counts from `dating_map_guide_source_stats` (domain `threads.com`). The daily guide-collection schedule (`scripts/routines/guide-collect.md` section 4.0b) SHALL read at most 40 rows from it, excluding posts found by the food and event queries, try at most 3 posts per run as part of its article budget, treat `text` plus `thread_text` as the full article, verify every stop against a second source before writing a guide, and record each tried post in `dating_map_guide_articles` with domain `threads.com` and the username as author.

#### Scenario: Tried post leaves the list

- **WHEN** the schedule records post url U as rejected in `dating_map_guide_articles`
- **THEN** `dating_map_threads_ideas` no longer lists U

#### Scenario: No Threads data

- **WHEN** the view is missing or returns no rows
- **THEN** the schedule finds articles the usual way
