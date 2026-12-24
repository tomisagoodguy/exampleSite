## Why

現有的 LINE Bot 可以記帳、依天氣從懶人包推薦「去哪玩」、依定位「找吃的」及記錄個人提醒，但還無法查詢雙北／北北基近期的期間限定活動（展覽、快閃店、文創市集、花季、音樂演出與講座）。為了避免每次出門前都要手動翻各大網站，新增活動雷達功能：整合文化部全國藝文活動 Open Data 自動同步與每週排程精選，讓 LINE Bot、每週四推播與破關地圖網頁都能即時查看近期活動，並無縫串接既有的「找吃的」與願望清單。

## What Changes

- 在 `adventure-map` 資料庫新增 `dating_map_events` 資料表、RLS 策略與 RPC（批次 upsert、手動新增／編輯、刪除），並以 `pg_cron` 每日凌晨自動同步雙北／北北基政府 Open Data
- 在 `line-webhook` 新增 `/events-sync` 同步端點，抓取文化部 Open Data（展覽、獨立音樂、演唱會、講座、音樂、其他），篩選北北基與近期日期並自動分類
- 在 `line-webhook` 新增活動指令（`最近活動`、`週末活動`、`展覽`、`市集`、`花季`、`演出`、`免費活動`、`室內活動` 等）與日系繪本風 Flex Carousel 卡片，每張卡片附「活動詳情」「地圖」與「🍴 找吃的」連動
- 擴充 `line-webhook/push`，支援 `includeEvents` 參數於每週四「每週去哪玩」推播一併附上本週末精選與即將結束的活動卡片
- 在 LIFF「記一筆」頁面的「🗺️ 去哪玩」分頁與 LINE Quick Reply 加入最近活動快捷入口
- 在破關地圖網頁願望清單上方新增「🎪 最近雙北活動」折疊區，支援分類篩選、手動新增／刪除活動，以及一鍵收進願望清單

## Capabilities

### New Capabilities

- `line-events`: 雙北／北北基近期活動資料表、每日 Open Data 自動同步、LINE 指令與 Flex 卡片查詢（含找吃的連動）、每週推播活動整合、破關地圖網頁活動區塊

### Modified Capabilities

- `ledger-line-bot`: 新增活動指令、Quick Reply 入口、LIFF 去哪玩活動按鈕與 `/push` 活動推播參數

## Impact

- Affected code:
  - New: `supabase/sql/dating_map_events.sql`, `supabase/functions/line-webhook/events.ts`, `src/apps/adventure-map/events.ts`
  - Modified: `supabase/functions/line-webhook/index.ts`, `supabase/functions/line-webhook/parse.ts`, `supabase/functions/line-webhook/cards.ts`, `supabase/functions/line-webhook/outing.ts`, `static/adventure-map/line-ledger/index.html`, `layouts/adventure-map/list.html`, `src/apps/adventure-map/supabase.ts`, `src/apps/adventure-map/index.ts`, `src/apps/adventure-map/styles/list.css`, `CLAUDE.md`
- Database（專案 `adventure-map`：`ugjqncbaaeghujjpkvnv`）：新增 `dating_map_events` 表、索引、RLS、3 支 RPC 與 1 個 `pg_cron` 排程 `line-events-sync`
- Edge Function（部署在舊專案 `zvomerdcsxvuymnpuvxk`）：部署更新後的 `line-webhook`（維持 `verify_jwt: false`），不需新增額外 secrets（沿用現有 `LINE_REMINDER_KEY` 與 `DATING_MAP_PASSPHRASE`）
