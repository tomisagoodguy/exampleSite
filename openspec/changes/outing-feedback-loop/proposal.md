## Why

破關地圖每週推薦、LINE「去哪玩／換一個」推出去之後，系統不知道結果：有沒有去、去了喜不喜歡、哪條被換掉，所以推薦不會越來越準。月底快超出公帳預算時，推薦也照樣推要花錢的路線。

## What Changes

- 新增推薦紀錄：每週推播的推薦卡片、LINE「去哪玩」推出的路線、按「換一個」換掉的路線，都記成一筆（哪條懶人包、推給哪天、誰觸發）
- 新增週末回饋：每週一上午 LINE 問阿康「週末有去 ○○ 嗎？」，按鈕「😍 超喜歡／🙂 還好／😐 普通／❌ 沒去」，按下就記在那筆推薦上
- 新增喜好分數：資料庫依回饋、換掉的路線、寶寶按讚的地點、已去過的地點，算出每個地點分類與場景（山／海／城鎮）的喜好分數；LINE「去哪玩」排序時加入這個分數，每週推薦排程也讀它
- 新增預算感知：公帳每月總預算從前端常數搬進資料庫設定表；這個月花費超過進度時，「去哪玩」優先推省錢路線，卡片標「💸 這個月省一點」，每週推薦排程也照做
- 網頁公帳回顧的每月總預算改讀資料庫設定，讀不到時沿用原本常數

## Capabilities

### New Capabilities

- `outing-feedback`: 推薦紀錄與週末回饋的記錄、詢問、按鈕回覆
- `outing-taste`: 從回饋與既有資料算出的喜好分數，以及它對推薦排序的影響
- `outing-budget-aware`: 公帳總預算設定、本月花費進度判斷、省錢模式推薦

### Modified Capabilities

（無）

## Impact

- Affected specs: outing-feedback、outing-taste、outing-budget-aware（皆新增）
- Affected code:
  - supabase/functions/line-webhook/suggest.ts：排序加入喜好分數與省錢加權
  - supabase/functions/line-webhook/outing.ts：推出路線與「換一個」時寫推薦紀錄
  - supabase/functions/line-webhook/index.ts：`/push` 正式送出時寫推薦紀錄、新增 `/feedback-ask` 路由、處理回饋 postback
  - supabase/functions/line-webhook/cards.ts：回饋詢問卡片、「💸 這個月省一點」標籤
  - src/apps/adventure-map/ledger.ts、src/apps/adventure-map/data.ts、src/apps/adventure-map/supabase.ts：總預算改讀設定表
  - supabase/sql/dating_map_outing_feedback.sql（新檔）：資料表、view、RPC、pg_cron
- 資料庫（adventure-map `ugjqncbaaeghujjpkvnv`）：新表 `dating_map_outing_log`、`dating_map_settings`，view `dating_map_taste`，數支 RPC，pg_cron 排程 `line-outing-feedback`
- 雲端排程：每週去哪玩（`trig_01CEc1RgEu8uwQJhb42YuiB8`）的 prompt 加讀喜好分數與預算狀態
- 部署：line-webhook 部署在舊專案 `zvomerdcsxvuymnpuvxk`
- 相依：進行中的 change `line-outing-live-origin` 也改 suggest.ts 的 `candidateOrder`，本 change 實作前先完成或合併它
