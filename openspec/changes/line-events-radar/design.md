## Context

破關地圖採用雙 Supabase 專案架構：資料庫與排程位於 `adventure-map`（`ugjqncbaaeghujjpkvnv`），LINE Webhook Edge Function 部署於 `my-case-tracker`（`zvomerdcsxvuymnpuvxk`）並直連新專案。

實測台灣政府活動 Open Data 端點後：
- `www.travel.taipei/open-api` 已啟用 Cloudflare Managed Challenge（HTTP 403），不適合由伺服器端排程直抓
- `gis.taiwan.net.tw`／`media.taiwan.net.tw` 舊靜態活動檔已不可用（DNS 失敗／404）
- `data.ntpc.gov.tw` 查詢清單端點需授權（401）
- `cloud.culture.tw/frontsite/trans/SearchShowAction.do?method=doFindTypeJ&category={id}`（文化部全國藝文活動資訊系統）實測直連 200 OK、無需金鑰、回應快速，且已整合台北市、新北市、基隆市文化局與藝文場館資料

## Goals / Non-Goals

- **Goals**:
  - 混合資料模式：每日自動同步文化部 Open Data，並支援每週雲端排程（`curated`）與網頁手動新增（`manual`）補齊熱門市集、快閃店與花季
  - LINE 查詢只讀 Supabase，毫秒級回應，支援分類、週末、室內、免費篩選與分頁，並直接連動既有「🍴 找吃的」
  - 零新增外部密鑰、零新增收費 API
  - 破關地圖網頁同步呈現，符合日系繪本風白天／夜晚雙主題與 390px／桌面響應式規範
- **Non-Goals**:
  - 不在 Edge Function 回覆當下即時爬取外部網頁
  - 不繞過任何 Cloudflare 或反爬蟲驗證
  - 本次不修改外部 Claude 雲端排程 prompt，但提供完整 SQL/RPC 介面與 `/push` 參數供排程直接調用

## Decisions

### Decision 1: 單一統一活動表 `dating_map_events` 與 `(source, external_id)` 冪等寫入
- 所有來源（`iculture`、`curated`、`manual`）共存於 `dating_map_events`，由 `source` 區分來源、`featured` 標記精選
- 透過 `unique (source, external_id)` 讓每日同步與每週排程皆可安全重跑不重複，同步同時清理該來源過期超過 7 天的舊資料

### Decision 2: 每日同步走 `pg_cron` 呼叫 `line-webhook/events-sync`
- 沿用既有 `line-reminder-morning` 模式，在 `adventure-map` 以 `pg_cron`（每日 UTC 20:00 ＝ 台北 04:00）呼叫 `line-webhook/events-sync`
- 驗證接受 `x-reminder-key`（共用 Vault `line_reminder_key`）或 `x-dating-map-pass`，避免新增額外 Secret 設定成本

### Decision 3: 文化部 Open Data 篩選與自動分類策略
- 抓取 `category=6`（展覽）、`5`（獨立音樂）、`17`（演唱會）、`7`（講座）、`15`（其他）、`1`（音樂，限 21 天內且優先免費／熱門最多 30 筆以避免淹沒展覽與市集）
- 只收台北、新北、基隆實體活動，過濾純線上展；期間限 `end_date >= today` 且 `start_date <= today + 45 天`
- 依關鍵字自動對應四大分類：`exhibition`、`market`、`season`、`music`，並推斷 `is_indoor` 與 `is_free`

### Decision 4: LINE 卡片沿用繪本風 Flex Carousel 並複用既有 `eat` Postback
- 每頁顯示 5 張卡片（Flex Carousel），排序優先權：`featured`/`curated` → 7 天內結束 → 免費／新開展 → 結束日近 → 離士林近
- 有座標的活動卡片直接帶出既有 `OutingStep` `{ s: 'eat', c: 'cafe', p: [lat, lng], n: venue, o: 0 }`，零重複實作即可串接 Google 找吃的
- 分類與篩選切換使用 Quick Reply，避免塞爆卡片 footer

### Decision 5: 破關地圖網頁整合於願望清單頂部可折疊區塊
- 比照「🤖 最近幫你找到的」，在願望清單頂部新增「🎪 最近雙北活動」折疊卡片區（`src/apps/adventure-map/events.ts` 獨立模組），提供分類篩選、一鍵加入願望清單（複用現有 `createPlace`）與手動新增／刪除活動表單

## Risks / Trade-offs

- **文化部資料偶有缺座標**：若無座標，卡片改提供 Google Maps 場地搜尋連結，不顯示「🍴 找吃的」按鈕
- **市集與品牌快閃不在文化部系統**：由 `source = 'curated'`（每週去哪玩排程）與網頁手動新增補齊，並在排序中優先置頂
