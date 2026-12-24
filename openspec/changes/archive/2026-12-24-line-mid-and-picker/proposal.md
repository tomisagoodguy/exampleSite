## Why

情侶平日下班常在不同地點，約吃飯時需要快速找兩個人之間的中間點；此外，「今天吃什麼／去哪裡」經常陷入選擇困難，一次列 5 家店或面對多個選項仍難以拍板。現有 LINE Bot 已經具備每人定位暫存表（`dating_map_line_food_state`）與「找吃的」引擎（`food.ts`），可以直接無痛擴充「兩人中間點找吃的」與「選擇困難終結者（自訂轉盤抽籤＋附近美食盲抽）」。

## What Changes

- **資料庫（`adventure-map`）**：新增只讀 RPC `dating_map_line_get_all_locations(p_window_minutes)`，驗證 `x-dating-map-pass` 後回傳時間窗內（預設 60 分鐘）各成員的最新定位，供中間點計算使用；不修改資料表結構、不開啟 SELECT policy
- **兩人中間點找吃的**：
  - 新增指令 `約中間`、`找中間`、`中間點`、`中間吃什麼` 及帶類型／價位寫法（如 `中間吃火鍋`、`中間平價火鍋`、`約中間 日式`）
  - 兩人皆有 60 分鐘內定位時計算地理中點、顯示雙方距離提示與中點 Google 地圖連結，並直接複用 `findFood()` 融合破關地圖與 Google Maps 個人收藏
  - 缺一人定位時明確引導分享定位，並將待找意圖暫存於既有的 `pending_kind`（最長 17 字，符合現有 `<= 20` 字 CHECK 約束），待另一方傳位置後自動接續推薦
- **選擇困難終結者（盲抽／轉盤）**：
  - 新增 `pick.ts` 模組：支援自訂多選項抽籤（`抽 拉麵 咖哩 壽司`、`抽 拉麵、咖哩`、`幫我選 A / B`、`A 還是 B`），回傳日系繪本風 Flex 卡片並附「不想這個，重抽（排除已拒絕項）」與全部抽完重轉按鈕，嚴格控管 LINE Postback `data` 在 300 字元內
  - 新增「附近美食盲抽」指令（`隨便吃`、`吃什麼`、`午餐吃什麼`、`晚餐吃什麼`、支援價位／分類／中間點組合如 `平價隨便吃`、`隨便吃火鍋`、`中間隨便吃`），依台北時段加權挑類並從附近有開的店中盲抽 1 家大卡片呈現，附「📍 導航」、「🔄 換一家」、「📋 看附近 5 家」、「💰 換價位」
- **LIFF「記一筆」頁面整合**：
  - 在 `static/adventure-map/line-ledger/index.html` 的「🍴 找吃的」分頁地點列加入 `🤝 兩人中間`，食物清單加入 `🎲 隨便吃（盲抽 1 家）`

## Capabilities

### New Capabilities

- `line-mid-food`: 兩人近期定位查詢 RPC、地理中點計算與距離檢查、缺定位引導與自動接續流程、中間點找吃的指令與卡片
- `line-picker`: 自訂選項轉盤抽籤（含防重複拒絕重抽與 Postback 長度保護）以及附近美食單家盲抽（支援價位、指定分類與兩人中間點）

### Modified Capabilities

- `ledger-line-bot`: 擴充 `parse.ts` 文字解析規則、`food.ts` `pending_kind` 編解碼、`cards.ts` 繪本風卡片排版、以及 LIFF「找吃的」分頁選項

## Impact

- Affected code:
  - New: `supabase/functions/line-webhook/pick.ts`
  - Modified: `supabase/sql/dating_map_line_food_state.sql`, `supabase/functions/line-webhook/food.ts`, `supabase/functions/line-webhook/parse.ts`, `supabase/functions/line-webhook/cards.ts`, `supabase/functions/line-webhook/outing.ts`, `supabase/functions/line-webhook/index.ts`, `static/adventure-map/line-ledger/index.html`, `CLAUDE.md`
- Database（專案 `adventure-map`：`ugjqncbaaeghujjpkvnv`）：新增 1 支 `SECURITY DEFINER` RPC `dating_map_line_get_all_locations`（不新增表、不動現有表結構）
- Edge Function（部署在專案 `my-case-tracker`：`zvomerdcsxvuymnpuvxk`）：部署更新後的 `line-webhook`（含新檔 `pick.ts`，維持 `verify_jwt: false`）
