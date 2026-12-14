## Why

推薦只在有人主動打「去哪玩」或週四到週六的每週推播時才出現，喜好學習（`taste-learning`）的加分線索因此很少：一週頂多幾次「👍 就去這條」。2026-12-14 阿康問 LINE bot 能不能每天推一條去哪玩，看到喜歡就按喜歡或儲存，下次推得更準。

## What Changes

- **每日推播**：line-webhook 新路由 `/daily-outing`，`pg_cron` 每天台北 12:15（13:15 補推）呼叫；每個收件人用既有 `suggest`（`kind: 'any'`、看這週末）挑一條，寫一列推薦紀錄 `kind = 'daily'`，推一張 Flex 卡片。推出失敗就刪掉那列；同一人一天只推一次（今天已有 `daily` 列就跳過）
- **收件人**：`dating_map_settings.daily_outing_recipients`（jsonb 名字陣列），沒設＝只推阿康，避免 LINE 免費方案每月額度不夠
- **卡片按鈕**：「❤️ 喜歡」「📌 收藏」「👍 就去這條」「換一個」「📖 詳細」。喜歡／收藏是新 postback `like`／`save`，RPC `dating_map_outing_react` 在推薦紀錄標 `liked_at`／`liked_by` 或 `saved_at`／`saved_by`（重按不覆寫，沒那列就補一列 `suggest`）
- **回饋到喜好**：`dating_map_taste_signals` 新增來源 `react`：喜歡 +0.7、收藏 +1（同一條同一天同一人兩個都按只算 +1），跟其他線索一樣衰減、分情境；喜歡或收藏過的被換掉也不扣分
- **我的收藏**：LINE 整句打 `我的收藏`／`收藏的路線` 回最近收藏的 5 條（view `dating_map_outing_saved`），卡片同每週推播
- **準確度**：`dating_map_outing_accuracy` 多 `daily`、`hearted`、`saved` 三欄（加在最後），「推薦準不準」有喜歡或收藏時多一段 ❤️／📌
- **週一回饋**：`daily` 的推薦只有選了、喜歡或收藏過才會在週一被問去了沒

## Capabilities

### New Capabilities

- `daily-outing-push`：每日推播、喜歡／收藏、我的收藏

### Modified Capabilities

- `taste-learning`：新增線索來源 `react`；準確度多三欄

## Impact

- Affected specs: daily-outing-push（新增）
- Affected code:
  - supabase/sql/dating_map_daily_outing.sql（新檔，手動執行；排程 SQL 在檔尾註解）
  - supabase/functions/line-webhook/daily.ts（新）、index.ts（`/daily-outing`、我的收藏）
  - supabase/functions/line-webhook/cards.ts（`dailyMessage`、`planBubble` 每日按鈕）、outing.ts（`like`／`save`）、parse.ts、taste.ts、accuracy.ts
  - supabase/tests/line-webhook/daily_outing_test.ts（新）
- 資料庫（adventure-map `ugjqncbaaeghujjpkvnv`）：`dating_map_outing_log` kind 加 `daily`、四個新欄位；新 RPC `dating_map_outing_react`、`dating_map_outing_log_discard`；新 view `dating_map_outing_saved`；改寫 `dating_map_taste_signals`、`dating_map_outing_accuracy`、`dating_map_outing_feedback_due`（欄位相容）
- 部署順序：先執行 SQL，再部署 line-webhook（`zvomerdcsxvuymnpuvxk`），用 `dryRun` 試一次，最後建兩個 cron
- LINE 額度：只推阿康每月約多 30 則，兩人約 60 則
- 每週排程：讀的是 `kind = 'weekly'` 列與 `dating_map_taste`，不用改
