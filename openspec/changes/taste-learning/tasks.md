## 1. 資料庫（adventure-map）

- [x] 1.1 `supabase/sql/dating_map_taste_learning.sql`：推薦紀錄 `picked_at`／`picked_by`／`weather`、`dating_map_log_outing` 加 `p_weather`、RPC `dating_map_outing_pick`（照「加分線索：選了 +1、出門 +0.5」）
- [x] 1.2 view `dating_map_guide_features`、`dating_map_outing_went`、`dating_map_taste_signals`，改寫 `dating_map_taste_person`（欄位不變）與 `dating_map_taste`（照「兩人都喜歡」），新 view `dating_map_taste_context`、`dating_map_outing_accuracy`；以唯讀 select 把各 view 本體換成 CTE、新欄位補 null，用線上資料跑過一次，確認 12／16 個 key、兩人分開、情境列與每週列合理 [after: 1.1]
- [ ] 1.3 套用 SQL 後驗證：不帶密碼查新 view 回 `[]`、錯誤密碼呼叫 `dating_map_outing_pick` 被拒、同一人同一條同一天按兩次 `picked_at` 不變、偵探報告與每週排程讀 `dating_map_taste` 照常 [after: 1.2]

## 2. LINE webhook（部署在 zvomerdcsxvuymnpuvxk）

- [x] 2.1 「👍 就去這條」：`cards.ts` 卡片按鈕（跟換一個並排）、`outing.ts` `take` 步驟與 `takeGuide`；去哪玩與每週推播寫 `weather`（`weatherTag`，函式不認得 `p_weather` 時退回）[after: 1.1]
- [x] 2.2 兩人都喜歡與情境：`taste.ts` `pairScore`／`pairGuideTaste`／`contextWeights`／`dateContext`，`suggest.ts` `tasteScore`／`weatherTasteNudge`／`pairContext`，讀 `dating_map_taste_person`（全部人）與 `dating_map_taste_context` [after: 1.2]
- [x] 2.3 「推薦準不準」／「推薦準確度」：`accuracy.ts`、`parse.ts`、`index.ts` [after: 1.2]
- [x] 2.4 `deno check` 通過、`supabase/tests/line-webhook/taste_learning_test.ts` 與既有測試全過
- [ ] 2.5 部署 line-webhook 後 LINE 實測：「明天隨便挑」按「👍 就去這條」、看 `dating_map_outing_log` 那列有 `picked_at` 與 `weather`、傳「推薦準不準」 [after: 1.3, 2.1, 2.2, 2.3]

## 3. 文件

- [x] 3.1 更新 `CLAUDE.md` 的喜好分數與偏好偵探段落
- [x] 3.2 每週排程可貼段落（專案檔 `outing-feedback-loop/每週去哪玩排程-喜好學習段落.md`）
