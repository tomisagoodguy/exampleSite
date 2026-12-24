---
paths:
  - "scripts/routines/**"
  - "scripts/threads_*"
  - "scripts/test_threads_scrape.py"
  - "scripts/check-places.py"
  - "scripts/taste-brief.ts"
  - ".github/workflows/threads-scrape.yml"
  - "supabase/sql/dating_map_guide_articles.sql"
---

# 破關地圖：雲端排程（每週去哪玩、每日收集、Threads）

> **paths-scoped**：只在碰到上面這些檔案時載入。內容自 `adventure-map-line-schedules.md` 依主題拆出（2026-12-24），原文沒有改寫。改雲端排程 prompt（不在 repo 裡）、呼叫 `line-webhook/push` 前要主動 Read。

**🗺️ 每週去哪玩**（雲端排程 `trig_01CEc1RgEu8uwQJhb42YuiB8`，`CRON_TZ=Asia/Taipei 7 8,20 * * 4-6`：週四到週六每天 08:07、20:07，第一次跑成的做完整流程、其餘是補跑檢查，Gmail＋Supabase）：依目的地天氣從懶人包與願望清單挑 3 個週末推薦，**逐站上網查證**（歇業、封閉、那天星期幾有沒有開）後推播 LINE 並寄 Gmail 留底。**完整指示在 `scripts/routines/weekly-outing.md`**（2026-12-17 起），排程只寫「讀這個檔並照做」和收件信箱，改檔 push 到 main 就生效；repo 公開，信箱不要寫進檔案。這支不寫資料庫，新地點與懶人包都由下面的「每日收集懶人包」寫入（以下「只准 INSERT」「自動懶人包」「全台收藏」「來源記憶」各條的寫入都指每日收集，規則以 `scripts/routines/guide-collect.md` 為準）。

- **補跑**（2026-12-13 起，三個排程都一樣）：用量用完時排程不會自動重跑，所以 cron 多排幾次，prompt 開頭先檢查做過沒（每週推薦與銀行對帳單看 Gmail 有沒有那封信，個人卡看上個月有沒有資料），做過就直接結束。改這幾個 prompt 時保留開頭那段檢查
  - 每週去哪玩另外查 3 天內有沒有 `weekly` 推薦紀錄：有紀錄但沒信＝上次推播完、寄信前用量用完，這次只補寄信，不再推播、不再寫地點與懶人包。週六補跑時「這個週末」＝當天與隔天（下午 2 點後只推週日）
  - 第 2 節讀 `dating_map_taste`（execute_sql）與 `dating_map_budget_status`（用 python 組 body、curl 打 REST RPC，密碼取自環境變數不印出）；省錢月份至少一條便宜路線並在 LINE 文字提一行，信裡寫用了哪些喜好 key 與預算狀態
- 只准 INSERT，座標過 `scripts/check-places.py` 才寫；自動新增的地點 `note` 結尾有「🤖 自動找到」
- **節慶**（2026-12-13 起，2026-12-23 放寬）：第 0 節查 45 天內開始或進行中的節慶與各節慶篇數；推薦時節慶路線只在推薦期間推、天氣允許就至少放一條；整理懶人包時每個近期節慶（已標路線少於 5 條）至少試 1–2 篇節慶文章，若近期節慶都達標則挑全年稀缺（少於 2 條）的節慶補 1 篇，寫入時填 `occasions`（全台收藏主題為節慶／花季時也標）；另每次排程至少試 1 篇「慶祝約會」儀式感路線（看展／散步＋甜點／氣氛晚餐／火鍋／夜景，`tags` 帶 `慶祝約會`）；核對到日期與場地的節慶活動用 `dating_map_upsert_events('curated', …)` 寫進 🎪 活動（最多 5 筆）。信裡有「🎄 節慶」段落
  - **每日收集懶人包當月優先**（2026-12-24 起，`guide-collect.md` 4.0a）：「近期節慶」改看 30 天內，另從 `dating_map_events` 抓 30 天內、還有 7 天以上才結束的展覽與花季活動當線索；每次前 6 篇先找當月節慶、花季、展覽（看展＋附近散步、吃飯，標「限期展覽」）、當季路線，做完才輪到 Threads 點子與全年的。節慶滿 5 條也不跳過，只是要換區或換玩法
  - **每週去哪玩當月優先**（2026-12-24 起，`weekly-outing.md` 第 0、2 節）：第 0 節另查這個週末的 `dating_map_events` 與 `限期展覽` 路線，連同推薦期間內的節慶懶人包、含當季的季節路線合稱「當月時令」；三個距離級各自先挑當月時令，沒有合格的才用全年皆宜，排在口味與 liked_by 之前。近期節慶仍看 21 天內
- **自動懶人包**：每週最多 6 條（2026-12-13 起，只收有主題、有特色的路線，制式「老街＋夜市」不收），一篇讀過全文的行程文章整理成一條，離士林 50 公里內的半日／一日路線；缺的站另計，每條最多新增 4 筆地點、整次合計 20 筆，有一站不合格就整條不寫，最多試 12 篇。
- **🧳 全台收藏**（2026-12-13 起）：近郊懶人包做完後，每週另外收 1–2 趟北北基以外縣市或離島的旅行路線（一日或最多 3 天，多日每天一條、同一個 `trip_key` 用 `auto-縣市英文-YYMMDD`，標題寫「Day N：…」），`tags` 是 `🤖自動整理`＋`🧳全台收藏`。只收進懶人包，**不當週末推薦**（第 2 節只挑 50 公里內的半日／一日）。上限另計：最多 6 筆懶人包、12 筆地點、試 4 篇文章；時間不夠就略過，近郊優先
- **來源記憶**（2026-12-13 起，SQL 在 `supabase/sql/dating_map_guide_articles.sql`）：排程每次試過的文章（收／不收＋原因）寫進 `dating_map_guide_articles`（`url` 唯一），view `dating_map_guide_source_stats` 依網域＋作者算收錄率。下次開頭先讀：收錄率 ≥0.3 的來源約佔一半、每週至少 2 篇新來源、試 3 篇都沒收的來源跳過、試過的網址不再試；也會把舊信「第 4 節試過的文章」補進表。只由排程寫入，網頁不讀`tags` 第一個是「🤖自動整理」，用它查哪些是自動寫的：`select id, title from dating_map_guides where '🤖自動整理' = any(tags)`
- **每日收集懶人包的防呆**（2026-12-16 起，排程 `trig_01G9V6gvguv8GZYV7STLA4bH`，每月單數日 03:17、補跑 13:17，Opus；2026-12-24 從每天改成隔天，省每週用量，選單數日是因為週五、週六必有一天跑到、不漏 Threads 活動；**改日期時排程 cron、`pg_cron` `guide-collect-check`、`max_age_hours`（現為 50）三處要一起改**；SQL 在 `supabase/sql/dating_map_guide_collect_check.sql`）：要不要略過由 `dating_map_guide_collect_gate()` 判斷（只有 13:10–13:40 且今天試滿 12 篇才略過，手動執行一律照跑）。`pg_cron` `guide-collect-check`（`0 7 1-31/2 * *`，單數日台北 15:00）把結果寫進 `dating_map_job_runs`：`guide-collect`（今天試不到 12 篇）、`guide-collect-empty`（最近 5 天、約 3 次收 0 條），再呼叫 `/health-check`，異常才推 LINE 給主人，同一個異常 72 小時只通知一次。週四到週六 08:00–13:00 的來源記憶是每週去哪玩寫的，不算進篇數。店家查證：兩個來源店名地址一致、沒有歇業消息就收，營業時間沒確認要標示。少做白工：view `dating_map_guide_blocked_domains`（30 天內 2 次以上打不開、沒有一篇讀到過）的網站直接跳過，標題一看就是制式路線的不打開，查證從最可能查不到的那一站開始、剩不到 3 站才停。手動重跑後先用 `get_run_log` 看它真的開始收，再回報**完整指示在 `scripts/routines/guide-collect.md`**，排程只寫「讀這個檔並照做」，改檔 push 到 main 就生效，不用改排程。收錄規則（2026-12-16 放寬）：每次讀 12–30 篇；不合格的站拿掉、剩 3 站以上就收並在摘要寫明；門牌只對到附近的標「位置是大概」；一篇清單最多拆 3 條；外縣市接受作者的建議順序。歇業、地址對不上的店仍不放。**導遊標準**（2026-12-17）：每站 `tip` 要寫看什麼、為什麼（補的資料註明來源），第 2 站起 `transit` 沒寫就用座標估步行時間並標「（估計）」，每條至少一站有「📖 景點故事」（排程直接 INSERT `dating_map_place_stories`，`written_by` 是 `routine:guide-collect`），每站 `time_text` 原文沒寫就排 `HH:MM–HH:MM（估計）`（時間要在最前面，海報甘特、吃飯站、`timeConflict` 才解析得到），看什麼／交通／時間做不到就不收；找不到故事出處的照收，`tags` 最後標「📖沒有故事」
- **🧵 Threads 點子**（規格在 `openspec/specs/threads-ideas/`，SQL 在 `supabase/sql/dating_map_threads_posts.sql`）：排程連不到 threads.com，所以由 GitHub Actions `threads-scrape.yml`（三個排程：旅遊每週三、美食每週一都是台北 23:00，活動每週四 18:37，手動跑可選 `topic`；要 repo secret `DATING_MAP_PASSPHRASE`）跑 `uv run scripts/threads_scrape.py`，不登入、從頁面內嵌 JSON 抓關鍵字搜尋與指定帳號的貼文（做法搬自 Kang-Core 的 `services/threads-scraper`），讚數高的另外展開作者自己的串文存進 `thread_text`，經 RPC `dating_map_save_threads_posts` 寫進 `dating_map_threads_posts`（以 `post_id` upsert，90 天沒再抓到就刪）。關鍵字、帳號、門檻在 `scripts/threads_sources.json`（旅遊）與 `threads_sources_food.json`（美食，`--topic food`：`query` 加前綴 `美食:`、展開留言最多的 5 篇，把頁面下方別人的貼文文字接進 `thread_text` 標【相關貼文】（沒登入看不到留言；2026-12-17 的舊資料標成【留言】，其實也是相關貼文），不存帳號；懶人包排程會略過），**關鍵字不能有空格**（未登入搜「台北 一日遊」回 No results，要寫「台北一日遊」），量刻意開小（關鍵字＋帳號每份合計 6 頁、頁與頁隨機等 15–30 秒），**不要調大**：Meta 條款不允許自動抓取，每頁都抓不到時腳本結束碼 2、不寫入。排程第 4 節讀 view `dating_map_threads_ideas`（45 天內、還沒在 `dating_map_guide_articles` 試過的），每次最多試 3 篇，text＋thread_text 當全文，每站仍要第二個來源核對；試過的照來源記憶寫一列（`domain = 'threads.com'`、`author` 是帳號），view 就不再列出。排程段落在 change 的 `schedule-prompt.md`。測試：`uv run python -m unittest scripts/test_threads_scrape.py`
- **🎪 Threads 活動**（2026-12-19 起）：同一個 workflow 每週四 18:37 跑 `--topic events`（`threads_sources_events.json`，`query` 前綴 `活動:`），追蹤 `taipei_gan_ma`、`ocean_magazine_10`、`taipei.selected` 的每週清單。每日收集排程在週五、週六有跑的那天照 `guide-collect.md` 4.0c 到官網核對日期場地，最多 8 筆寫進 🎪 活動（`curated`，`external_id` 開頭 `threads-`），不用貼文當出處。要追蹤新帳號就加進 `accounts`（合計最多 6 頁），先用 workflow 的 `dry_run=true` 看內容是不是寫在文字裡：`taipeinet_itaipei` 只有圖片所以沒收。這些活動在網頁與 LINE 卡片標「🧵 Threads 推薦」，網頁活動分頁有同名按鈕只看這些（可疊加類型、票價），LINE 打 `Threads`／`Threads推薦`；判斷只有一份在 `event-rank.ts` `isThreadsPick`（`curated`＋`external_id` 開頭 `threads-`），**前綴不要改**。推薦排序第一頁最多 3 場 Threads（`capThreads`，網頁與 LINE 共用），免得擠掉其他來源。寫活動要用 curl 帶 `x-dating-map-pass`，execute_sql 會回「密碼錯誤」。本機開帳號頁也會 429，只在 Actions 試
- **🍴 Threads 美食挑店**（2026-12-18 起，排程 `trig_016GF13Dc4soLdJdDap3HKWP`，每週二 09:07、補跑 21:07）：讀前一晚抓的 `美食:` 貼文，挑出有寫店名、適合約會慶祝的店，上網查證後寄信給使用者挑，**不寫資料庫、不推 LINE**。完整指示在 `scripts/routines/threads-food.md`，改檔 push 到 main 就生效。使用者說「Threads 美食信，收 1、3」時：讀那封信 → 用 Google 地圖核對地址、電話、公休、歇業 → 照 `supabase/sql/seed_feast_shops.sql` 加列並寫入 `dating_map_feast_shops`
- 雲端環境的網路設定要放行 `api.open-meteo.com`（天氣）、`geocode.arcgis.com`（座標）、`*.supabase.co`（檢查腳本與 LINE 推播）與各來源網站，否則推薦只剩室內、也不會新增地點

- 網頁入口：願望清單最上面「🤖 最近幫你找到的」（`ui.ts` `renderAutoFound`，`#adv-idea-recent`），靠 `note` 裡的「🤖 自動找到」辨認，最新 6 筆、標加入日期，跟著搜尋與篩選；改排程的標記文字要同步改 `AUTO_FOUND_MARK`
- LINE 推播走 `line-webhook/push`：`POST {"to":["阿康"],"text":"…","picks":[{"guide":48,"date":"YYYY-MM-DD","why":"80 字內，可省略"}],"includeEvents":true,"dryRun":true}`，header `x-dating-map-pass`；收件人只能是 `LINE_USER_MAP` 裡的名字，目前只傳阿康。`picks`（1–5 個，沒有就整欄省略）在文字後面接可左右滑的卡片；`includeEvents: true` 會另附一則本週末精選與即將結束的活動 Carousel；`dryRun` 不送出，只請 LINE 驗格式並回報哪幾站沒開與附帶活動；`job`（可省略，目前只收 `weekly-outing`，名單在 `upkeep.ts` `PUSH_JOBS`）正式送出後由 webhook 代寫 `dating_map_job_runs`，卡片失敗或 LINE 沒送到記 `ok=false`、改純文字送到記 `ok=true`，每週去哪玩每次都要帶，漏帶會被健康檢查報「沒跑」。**LINE 那則自己就要讀得完整**，不叫人去看 Gmail 或網頁：站序、營業時間、地圖在卡片，交通與花費在「📖 詳細」，文字只寫結論、天氣、非懶人包的推薦與新地點

## 排程紀錄與健康檢查

> 規格在 `openspec/specs/schedule-health/`，SQL 在 `supabase/sql/dating_map_upkeep.sql`，邏輯 `line-webhook/upkeep.ts`。

- **執行紀錄** `dating_map_job_runs`（`job`、`ran_at`、`ok`、`detail`）：每支排程跑完寫一筆，失敗也要寫。webhook 用 `reportJobRun`；每週去哪玩由 `/push` 帶 `job` 代寫；個人卡月報、銀行對帳單在 prompt 結尾自己 INSERT。`detail` 會出現在 LINE 通知裡，不要寫金額、帳號、密碼
- **要監看哪些** `dating_map_job_expectations`（`job`、`label`、`max_age_hours`、`enabled`、`since`）：目前名單直接查表。**新增排程時先確定它會寫紀錄，再加這張表**；順序反了就會誤報「沒跑」（2026-12-21 每週去哪玩就是這樣）
- **每日檢查**：`pg_cron` `line-health-check`（`30 1 * * *`，台北 09:30）呼叫 `line-webhook/health-check` → RPC `dating_map_job_health`：最新一筆 `ok=false` 是 failed；超過 `max_age_hours` 沒有紀錄是 missing（`since` 起算也要超過才算）。有異常就推 LINE 給主人，同一個異常 72 小時內只通知一次（`dating_map_job_alerts`）
- **收到「逾時未執行」時**：先用 `RemoteTrigger` `list_runs` 或看 `cron.job_run_details` 確認是真的沒跑，還是跑了沒寫紀錄
- **停用**：只停一支的監看 `update dating_map_job_expectations set enabled = false where job = '<job>';`；整個停掉 `select cron.unschedule('line-health-check');`

## 目前狀態

> 自 CLAUDE.md「Active Status」原文搬來（2026-12-24），沒有改寫。

- **最後更新**：2026-12-14（每日去哪玩推播：喜歡／收藏回饋喜好、我的收藏）
- **已知問題**：每週去哪玩的雲端環境還連不上 `sldo.gov.taipei`（士林官邸）與 `www.bella.tw`，這兩處的活動與店家無法核對
