## Why

懶人包大多只排景點：183 條有座標的路線裡有 151 條沒有任何「吃」的站（2026-12-16 以 SQL 統計），走到中午還要自己再找。使用者已經累積 Google 收藏、破關地圖美食與六份美食名單，卻沒有跟路線接在一起。

## What Changes

- 推薦或展開懶人包的當下，在適合的兩站之間插入一個「🍴 吃飯站」（午餐或晚餐），店家來自使用者自己的美食資料庫
- 先選存過的店（破關地圖美食、Google 收藏），沒有才選美食名單（米其林、必比登、500碗／盤、黃仁勳吃過）；限前後兩站 800 公尺內，有人按 👎 的不推
- 路線本來就有吃的就不插
- LINE 的「去哪玩」「換一個」、每日推播與每週推播卡片放在原卡片裡，不另外推播
- 網頁懶人包展開時顯示同一套結果
- 不改懶人包資料，每次推薦可以換不同家

## Capabilities

### New Capabilities

- `guide-meal-stops`: 懶人包吃飯站的插入位置、選店順序、營業時間標示，以及 LINE 與網頁的顯示

### Modified Capabilities

(none)

## Impact

- Affected specs: guide-meal-stops（新增）
- Affected code:
  - New: supabase/functions/line-webhook/mealstop.ts, supabase/functions/line-webhook/mealdb.ts, supabase/functions/line-webhook/mealstop_test.ts
  - Modified: supabase/functions/line-webhook/suggest.ts, supabase/functions/line-webhook/cards.ts, supabase/functions/line-webhook/food.ts, supabase/functions/line-webhook/index.ts, src/apps/adventure-map/supabase.ts, src/apps/adventure-map/ui.ts, src/apps/adventure-map/index.ts, src/apps/adventure-map/styles/list.css, CLAUDE.md
- 資料庫：只讀，沒有新增或修改資料表
- Google Places：LINE 每次推薦最多多查 3 次（每日上限 100 次），網頁不查
