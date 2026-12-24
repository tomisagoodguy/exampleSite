## 1. 抓取腳本

- [x] 1.1 依 Requirement: Threads post collection 與「只依賴 Playwright」寫 `scripts/threads_scrape.py`、`scripts/threads_sources.json`；驗證：`uv run python -m unittest scripts/test_threads_scrape.py` 全過
- [x] 1.2 實際抓一次：`uv run scripts/threads_scrape.py --dry-run --out posts.json`（本機或 Actions 手動跑 dry_run），確認有解析到貼文、`thread_text` 有接到串文 [after: 1.1]（2026-12-16：已解析到貼文並寫入 37 篇；展開 5 篇都沒有 thread_text，尚未確認是沒有串文還是沒抓到）（2026-12-24 完成：資料庫 108 篇中 16 篇有串文）

## 2. 資料庫（adventure-map）

- [x] 2.1 依 Requirement: Threads posts table 與「寫入走帶密碼的 RPC」寫 `supabase/sql/dating_map_threads_posts.sql`；驗證：本機 PostgreSQL 16 套用兩次不報錯，upsert、略過外部網址、90 天清除、錯密碼被拒都符合 spec
- [x] 2.2 在 `ugjqncbaaeghujjpkvnv` 執行該 SQL（使用者 2026-12-13 同意）；驗證：不帶密碼以 anon 查表與 view 都是 0 筆、錯密碼呼叫 RPC 回「密碼錯誤」 [after: 2.1]

## 3. 排程

- [x] 3.1 依「在 GitHub Actions 跑，不在排程裡跑」寫 `.github/workflows/threads-scrape.yml`；沒設 secret 時只印提示
- [x] 3.2 加 repo secret `DATING_MAP_PASSPHRASE`，手動跑一次正式寫入（等使用者同意）；驗證：`select count(*) from dating_map_threads_ideas` 大於 0 [after: 2.2, 3.1]
- [x] 3.3 依 Requirement: Ideas for the weekly schedule 與「試過與否沿用來源記憶表」寫 `schedule-prompt.md`
- [x] 3.4 把 `schedule-prompt.md` 貼進每週去哪玩排程（使用者自己貼）；驗證：下一次排程的信裡第 4 節出現 🧵 Threads 試過的貼文或「Threads 點子：沒有資料」[after: 3.2, 3.3]（2026-12-24 完成：改由每日收集懶人包讀取（`guide-collect.md` 4.0b），已試過 4 篇、收 3 篇）

## 4. 文件

- [x] 4.1 更新 `CLAUDE.md` 每週去哪玩段落：Threads 點子的位置與規則；驗證：內容審閱，與本 change 的 design 一致
