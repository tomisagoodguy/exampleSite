## Context

Kang-Core 的 `services/threads-scraper/src/core/scraper.py` 用 Playwright 開 Threads 公開頁面，從 `script[type="application/json"][data-sjs]` 裡含 `ScheduledServerJS` 與 `thread_items` 的 JSON 取出貼文，不用登入。它依賴 parsel、jmespath、nested-lookup，資料存 sqlite／Firestore，用 GitHub Actions 觸發。

破關地圖的每週去哪玩排程跑在雲端環境，網路連不到 threads.com，只能讀 Supabase。排程整理懶人包有「來源記憶」：試過的文章寫進 `dating_map_guide_articles`（`url` 唯一），`dating_map_guide_source_stats` 依網域＋作者算收錄率。

## Goals / Non-Goals

**Goals:**

- 破關地圖自己定期抓 Threads 旅遊貼文，存在破關地圖的 Supabase
- 排程不用連 Threads 也能讀到貼文全文（含作者接在後面的串文）
- 量小、好停：一個 JSON 改關鍵字，一個 secret 或停用 workflow 就停

**Non-Goals:**

- 不搬 Kang-Core 的 API、排程器、通知、探索頁、帳號探勘
- 不讀圖片裡的文字
- 網頁不顯示這張表

## Decisions

### 在 GitHub Actions 跑，不在排程裡跑

排程環境連不到 threads.com，Supabase Edge Function 跑不了 Playwright；GitHub Actions 的 ubuntu runner 可以裝 Chromium，Kang-Core 也是這樣跑。repo 是公開的，所以密碼只放 Actions secret。每週三台北 23:00 跑，週四 08:07 的排程就讀得到。

### 只依賴 Playwright

`nested_lookup` 換成自己寫的 `iter_key`，parsel 換成 `page.eval_on_selector_all` 直接拿 script 文字，jmespath 換成一般的 dict 讀取。腳本用 uv inline metadata，跟 `scripts/` 其他 Python 一樣 `uv run`。解析全是純函式，用標準庫 unittest 測，不加測試框架。

### 試過與否沿用來源記憶表

候選表不存「收／不收」狀態。排程試過一篇就照舊寫一列 `dating_map_guide_articles`（`url`＝貼文網址、`domain`＝`threads.com`、`author`＝帳號），view `dating_map_threads_ideas` 排除已經在記憶表的網址，並帶出該帳號的試過／收過篇數。這樣排程不需要 UPDATE 權限，Threads 帳號也自動進來源成績。

### 寫入走帶密碼的 RPC

`dating_map_save_threads_posts(p_passphrase, p_items)` 以 `post_id` upsert，網址必須是 `https://www.threads.com/@帳號/post/代碼`，不合格的那筆略過不報錯。每次順便刪 90 天沒再被抓到的貼文，表不會一直長大。

### 量開小

Meta 條款不允許自動抓取。每次最多 6 個關鍵字＋5 個帳號＋展開 5 篇串文（最多 16 頁），每頁只捲 1 次，頁與頁之間隨機等 15–30 秒。每一頁都解析不到貼文時當成被擋，結束碼 2、不寫入，Actions 會顯示失敗。

## Implementation Contract

- `uv run scripts/threads_scrape.py [--dry-run] [--out file.json] [--config path] [--headed]`
- 寫入的每筆欄位：`post_id, code, url, username, text, thread_text, like_count, reply_count, published_at, image_count, found_by (search|account), query`
- 篩選（`threads_sources.json`）：`min_text_length` 40、`min_likes` 5、`max_age_days` 45、帳號貼文要含 `account_must_match` 其中一個字、最多 `max_posts` 40 篇
- `dating_map_threads_ideas`：45 天內、不在 `dating_map_guide_articles` 的貼文，讚多的在前

## Risks / Trade-offs

- Threads 改版或要求登入時抓不到 → 結束碼 2，Actions 寄失敗通知；排程讀不到新資料就照原本方式找文章
- GitHub Actions 的機房 IP 可能比住家更容易被擋 → 量已經開小；被擋時再考慮在自己電腦用工作排程器跑同一支腳本
- 很多旅遊貼文重點在圖片 → 只存文字，排程會因「只有圖片」不收，來源成績會反映
- 貼文的店名、地址可能過時 → 排程照既有規則，每一站要在第二個來源核對到才寫

## Migration Plan

1. 在 adventure-map 執行 `supabase/sql/dating_map_threads_posts.sql`
2. repo 加 secret `DATING_MAP_PASSPHRASE`
3. 合併後在 Actions 手動跑一次（可先 dry_run）
4. 把 `schedule-prompt.md` 的段落貼進每週去哪玩排程

回退：停用 workflow；`drop view dating_map_threads_ideas; drop function dating_map_save_threads_posts(text, jsonb); drop table dating_map_threads_posts;`（含 DROP，由使用者手動執行）

## Open Questions

- 要追蹤哪些 Threads 帳號（`accounts` 目前是空的）
