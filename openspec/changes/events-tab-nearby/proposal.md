## Why

「🎪 最近雙北活動」現在塞在願望清單最上面，跟兩人自己存的地點混在同一頁，資訊太雜；而且只能照結束日排，看不出哪個活動離自己近。另外，資料庫只會清掉「同一個來源」過期的活動，手動新增與每週排程寫入的活動結束後會一直留在表裡。

## What Changes

- 活動從願望清單頂部（`#adv-idea-events`）搬到獨立分頁「🎪 活動」：手機底部「🎒 玩」的子分頁列多一顆、桌面主題列多一顆；願望清單不再顯示活動區塊
- 活動分頁新增「📍 離我近的」排序：按下才向瀏覽器要定位，有座標的活動依直線距離由近到遠排並標出公里數，沒座標的排在最後並標「位置未知」；拒絕定位時保留原排序並提示
- 每日 Open Data 同步（`line-webhook` 的 `syncEvents`）在寫入前，替缺座標的活動用 ArcGIS 以地址、再以場地名稱查座標，查到且落在北北基範圍內才帶入
- `dating_map_upsert_events` 的過期清理改成不分來源：任何來源只要結束超過 7 天都刪除

## Non-Goals

（見 design.md 的 Goals / Non-Goals）

## Capabilities

### New Capabilities

- `events-browse`: 破關地圖網頁的活動分頁、依距離排序、活動座標補齊與過期清理

### Modified Capabilities

(none)

## Impact

- Affected specs: `events-browse`（新增）
- Affected code:
  - layouts/adventure-map/list.html（新分頁區塊、手機子分頁按鈕、桌面主題列按鈕，移除願望清單裡的活動掛載點）
  - src/apps/adventure-map/events.ts（渲染到新分頁、距離排序與公里數）
  - src/apps/adventure-map/index.ts（分頁切換、活動分頁吃哪些篩選、定位狀態）
  - src/apps/adventure-map/styles/map.css、src/apps/adventure-map/styles/list.css（新分頁與排序按鈕樣式、手機 390px 分頁列）
  - supabase/functions/line-webhook/events.ts（同步時補座標）
  - supabase/sql/dating_map_events.sql（`dating_map_upsert_events` 清理條件）
- 部署：Supabase migration（adventure-map 專案）、重新部署 `line-webhook`（舊專案 `zvomerdcsxvuymnpuvxk`）、`yarn build`
- 外部服務：`geocode.arcgis.com`（免金鑰）
