## Why

每週去哪玩排程整理懶人包時只能靠網路搜尋部落格文章，Threads 上很多人分享的一日路線（常常是乾貨）完全看不到：排程的雲端環境連不到 threads.com，Threads 也要登入才能好好搜尋。Kang-Core 已經有一支不用登入的 Threads 爬蟲，可以搬過來補上這個缺口。

## What Changes

- 新增 `scripts/threads_scrape.py`：從 Kang-Core `services/threads-scraper` 搬來的抓法（Playwright 開公開頁面、解析內嵌 JSON），改成關鍵字搜尋＋追蹤帳號兩種，讚數高的另外展開作者自己的串文；量開小（每次最多 6 個關鍵字、5 個帳號、頁與頁隨機等 15–30 秒）
- 新增 `scripts/threads_sources.json`：關鍵字、帳號與篩選門檻
- 新增 GitHub Actions `threads-scrape.yml`：每週三台北 23:00 跑一次，沒設密碼 secret 就不抓
- 新增資料表 `dating_map_threads_posts`、RPC `dating_map_save_threads_posts`、view `dating_map_threads_ideas`（破關地圖自己的 Supabase，不跟 Kang-Core 的資料混在一起）
- 每週去哪玩排程第 4 節多讀 `dating_map_threads_ideas` 當點子來源，試過的貼文寫進既有的來源記憶表

## Capabilities

### New Capabilities

- `threads-ideas`: 抓 Threads 旅遊貼文存成候選，並讓每週排程把它當整理懶人包的點子來源

### Modified Capabilities

（無）

## Impact

- Affected specs: threads-ideas（新增）
- Affected code:
  - scripts/threads_scrape.py、scripts/threads_sources.json、scripts/test_threads_scrape.py（新檔）
  - .github/workflows/threads-scrape.yml（新檔）
  - supabase/sql/dating_map_threads_posts.sql（新檔）
  - CLAUDE.md：每週去哪玩段落加 Threads 點子
- 資料庫（adventure-map `ugjqncbaaeghujjpkvnv`）：新表、RPC、view 各一
- GitHub：repo secret `DATING_MAP_PASSPHRASE`
- 雲端排程：每週去哪玩（`trig_01CEc1RgEu8uwQJhb42YuiB8`）prompt 加一段，文字在本 change 的 `schedule-prompt.md`，使用者自己貼
