## Why

排好的出遊（行程裡定案到某天的地點、每週推薦、LINE「去哪玩」推過的懶人包）大多在戶外。當天早上才發現下雨，只能臨時翻網頁找室內的地方，常常乾脆不出門。天氣預報前一晚已經很準，系統手上也有室內地點、室內為主的懶人包與營業時間查詢，應該前一晚就把 B 計畫備好。

## What Changes

- 新增前一晚的雨天檢查：每天 20:30（台北）由 pg_cron 呼叫 `line-webhook/rain-check`，找出明天的出遊計畫，在戶外站中心查 9–18 點逐時天氣；會下雨（沿用 `isWet`）又戶外為主的，找 15 公里內室內為主的懶人包當 B 計畫，找不到就找戶外站附近 3 公里內 2–3 個室內地點，透過 LINE 推一則 Flex
- 卡片多兩個小功能：從逐時天氣找出「13:00–16:00 雨可能會停」這種雨停時段，建議把戶外站挪過去；一行「🎒 記得帶雨傘、防水鞋…」
- 卡片按鈕：「📅 換成 B 計畫」用網頁「↩️ 退回」同一支 RPC 把原本那天的戶外站退回願望清單，再用「📅 照這個排行程」同樣的寫法把 B 計畫的站排進那天；「☀️ 照原計畫」只回一句；「🍴 找吃的」接既有找吃的流程
- 新增 LINE 指令「明天會下雨嗎」「B計畫」（整句相符）：當場跑同一套檢查，只回給問的人
- 去重：同一天、同一個計畫、同一個人只推一次；21:30 補跑，只有 20:30 那次失敗才會再推
- 推播收件人可設定（`dating_map_settings` 的 `rain_check_recipients`），預設只有阿康
- 網頁 🧭 行程：7 天內有排的日子標題下方多一列天氣；會下雨的多「☔ 雨天備案」，列出附近室內為主的懶人包與室內地點

## Capabilities

### New Capabilities

- `rain-plan-b`: 前一晚雨天檢查、B 計畫挑選、LINE 推播與換成 B 計畫、手動指令、網頁行程天氣與雨天備案

### Modified Capabilities

（無）

## Impact

- Affected specs: rain-plan-b（新增）
- Affected code:
  - supabase/functions/line-webhook/rain.ts（新檔）：讀明天的計畫、逐時天氣、雨停時段、B 計畫挑選、換成 B 計畫
  - supabase/functions/line-webhook/suggest.ts：匯出既有的 `toCandidate`、`fetchGuides`、`fetchOccasions`、`fetchTaste`、`MONTH_SEASON`、`HourlyForecast`；`summarizeWeather` 可指定時段（預設不變）
  - supabase/functions/line-webhook/cards.ts：`rainPlanMessage`、`rainStatusText`
  - supabase/functions/line-webhook/parse.ts：指令「明天會下雨嗎」「B計畫」等
  - supabase/functions/line-webhook/index.ts：`POST /rain-check`、`rb:` postback、手動指令回覆
  - src/apps/adventure-map/rainplan.ts（新檔，動態載入）、index.ts、styles/list.css
  - supabase/sql/dating_map_rain_check.sql（新檔）
- 資料庫（adventure-map `ugjqncbaaeghujjpkvnv`）：新表 `dating_map_rain_checks`、RPC `dating_map_rain_check_record`、設定 `rain_check_recipients`、排程期望 `line-rain-check`、pg_cron `line-rain-check`／`line-rain-check-retry`（都等使用者說好才套用）
- 部署：line-webhook 部署在舊專案 `zvomerdcsxvuymnpuvxk`；網頁要重新 `yarn build`
