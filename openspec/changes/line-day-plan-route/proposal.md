## Why

想約會時要自己翻懶人包、地點、想做清單，再一個個查營業時間和天氣，排一天要花很久。已經排好的多站行程，也常常照想到的順序走，來回繞路，順路的想做清單地點也沒想到。

## What Changes

- 新增「一句話排出一天」：LINE 打「週六下午吃甜點再散步，預算一千」這類句子，bot 從現有懶人包、地點、想做清單排出最多 3 套方案（Flex 輪播），每站有建議時間、預估花費、營業時間提醒，附當天天氣與「照這個順序走」的 Google 地圖連結
- 新增「排順序」：LINE 打「排順序 A、B、C」（或只打「排順序」用最近一次已確認的行程），bot 把各站排成最順的走法，說明比原本順序少走多少，並推薦順路的想做清單地點
- 兩個功能都只讀既有資料表，不新增資料表、RPC 或排程

## Capabilities

### New Capabilities

- `line-day-plan`: 解析一句話的約會需求，從既有資料排出最多 3 套方案並回成卡片
- `line-route-order`: 多站排最順的順序，並找出順路的想做清單地點

### Modified Capabilities

（無）

## Impact

- Affected specs: line-day-plan、line-route-order（皆新增）
- Affected code:
  - supabase/functions/line-webhook/route.ts（新檔）：排順序、順路推薦、Google 地圖連結
  - supabase/functions/line-webhook/dayplan-parse.ts（新檔）：解析日期、時段、活動、預算、地區、「排順序」指令
  - supabase/functions/line-webhook/dayplan.ts（新檔）：讀資料、排方案、查營業時間與天氣
  - supabase/functions/line-webhook/dayplan-cards.ts（新檔）：方案卡片與排順序文字
  - supabase/functions/line-webhook/parse.ts：新增 `day_plan`、`route` 兩種解析結果，排在記帳解析前面
  - supabase/functions/line-webhook/index.ts：處理上面兩種結果
  - supabase/functions/line-webhook/dayplan_test.ts、route_test.ts（新檔）：Deno 測試
- 資料庫：無變更（只讀 `dating_map_places`、`dating_map_guides`、`dating_map_guide_stops`）
- 外部服務：Open-Meteo 天氣（免費），Google Places 營業時間沿用既有 `HoursLookup` 與每月額度，一次最多查 12 個地點
- 部署：line-webhook 重新部署到 `zvomerdcsxvuymnpuvxk`；LINE 圖文選單不變
- 相依：其他進行中的 change 會改 suggest.ts，本 change 只 import 它的 `distanceKm`、`ORIGIN`、`summarizeWeather`、`isWet`，沒有修改它
