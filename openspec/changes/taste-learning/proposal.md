## Why

推薦的喜好分數幾乎只從「換一個」學到扣分：2026-12-13 線上 `dating_map_taste` 的 12 個 key 全部是 0 或負的（城市 −0.47、博物館 −0.44），系統只知道兩人不要什麼。另外兩人的喜好混在一起算、舊回饋跟昨天的一樣重、喜好不分天氣與平假日，也沒有辦法看推薦是不是越來越準。

## What Changes

- **加分訊號**：LINE 推薦卡片加「👍 就去這條」（新 postback `take`，RPC `dating_map_outing_pick`，推薦紀錄多 `picked_at`／`picked_by`），選了 +1；真的出門（回饋不是「沒去」，或行程的站在出遊日前後被標「去過」）+0.5，新 view `dating_map_outing_went`
- **換一個只扣特點**：被換掉那條的每個特徵扣 0.5 ×（這條的值 − 全部懶人包平均值），常見的特徵幾乎不扣；換掉後又選了或去了同一條不扣
- **兩人分開記、取交集**：所有線索整理成 `dating_map_taste_signals`（每人每 key 一筆），`dating_map_taste_person` 改從它算（欄位不變）；`dating_map_taste` 的 `weight` 改成「兩人都喜歡」（線索少的人權重低，兩人都夠時看比較不喜歡的那位），原算法留在新欄位 `weight_total`；LINE 去哪玩改用同一套 `pairGuideTaste`（`PAIR_TASTE_BOOST` 0.7）
- **時間衰減**：所有線索（含 `dating_map_taste` 合計）都乘半衰期 75 天的衰減（原本只有偵探 view 有）
- **情境偏好**：推薦紀錄多記當天天氣 `weather`（wet／dry）；新 view `dating_map_taste_context` 依季節、平日／假日、天氣分開學，線索少時往整體靠；去哪玩依出遊日取季節與平假日情境，查到天氣後再微調（`WEATHER_TASTE_BOOST` 0.5）
- **每週準確度**：新 view `dating_map_outing_accuracy`（每週推了、換掉、選了、出門、喜歡幾條與比例）；LINE 新指令「推薦準不準」／「推薦準確度」

## Capabilities

### New Capabilities

- `taste-learning`: 加分線索、換一個只扣特點、兩人都喜歡、情境喜好、每週準確度

### Modified Capabilities

- `outing-taste`（`openspec/changes/outing-feedback-loop/`）：`dating_map_taste.weight` 的意義改成兩人都喜歡，原值在 `weight_total`

## Impact

- Affected specs: taste-learning（新增）
- Affected code:
  - supabase/sql/dating_map_taste_learning.sql（新檔，含 DROP FUNCTION，手動執行）
  - supabase/functions/line-webhook/taste.ts：`pairScore`、`pairGuideTaste`、`contextWeights`、`dateContext`
  - supabase/functions/line-webhook/suggest.ts：`tasteScore`、`weatherTasteNudge`、`pairContext`、讀每人喜好與情境喜好
  - supabase/functions/line-webhook/outing.ts、cards.ts：「👍 就去這條」、推薦紀錄寫天氣
  - supabase/functions/line-webhook/accuracy.ts（新）、parse.ts、index.ts：「推薦準不準」、每週推播寫天氣
  - supabase/tests/line-webhook/taste_learning_test.ts（新）
- 資料庫（adventure-map `ugjqncbaaeghujjpkvnv`）：`dating_map_outing_log` 三個新欄位、`dating_map_log_outing` 多 `p_weather`、新 RPC `dating_map_outing_pick`、新 view `dating_map_guide_features`／`dating_map_outing_went`／`dating_map_taste_signals`／`dating_map_taste_context`／`dating_map_outing_accuracy`，改寫 `dating_map_taste_person`、`dating_map_taste`
- 部署順序：先執行 SQL，再部署 line-webhook（`zvomerdcsxvuymnpuvxk`）；反過來時寫天氣會自動退回不帶天氣，「就去這條」會回「沒記到」
- 每週排程：`dating_map_taste` 欄位相容，不改也能跑；要用情境與準確度可貼 `outing-feedback-loop/每週去哪玩排程-喜好學習段落.md`
