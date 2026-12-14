## 1. 資料庫（adventure-map）

- [x] 1.1 `supabase/sql/dating_map_daily_outing.sql`：kind 加 `daily`、`liked_*`／`saved_*` 欄位、`dating_map_log_outing` 允許 `daily`、RPC `dating_map_outing_react` 與 `dating_map_outing_log_discard`、view `dating_map_outing_saved`
- [x] 1.2 改寫 `dating_map_taste_signals`（來源 `react`）、`dating_map_outing_accuracy`（`daily`／`hearted`／`saved`）、`dating_map_outing_feedback_due`（`daily` 沒互動不問）；`react` 那段用唯讀交易（rollback）以線上資料跑過 [after: 1.1]
- [ ] 1.3 套用 SQL 後驗證：不帶密碼查 `dating_map_outing_saved` 回 `[]`、錯誤密碼呼叫 `dating_map_outing_react` 被拒、`dating_map_taste` 仍 12 列 [after: 1.2]

## 2. LINE webhook

- [x] 2.1 `daily.ts`、`index.ts` `/daily-outing`（`dryRun`、`retry`、job run `line-daily-outing`）[after: 1.1]
- [x] 2.2 卡片按鈕「❤️ 喜歡」「📌 收藏」，`outing.ts` `like`／`save` [after: 1.1]
- [x] 2.3 「我的收藏」、準確度 ❤️／📌、偵探證據文字 `react` [after: 1.1]
- [x] 2.4 `deno check` 通過、`daily_outing_test.ts` 與既有測試全過
- [ ] 2.5 部署後用 `dryRun` 呼叫一次，再建 cron `line-daily-outing`、`line-daily-outing-retry`（SQL 在檔尾註解）[after: 1.3]
- [ ] 2.6 LINE 實測：收到卡片、按喜歡／收藏、打「我的收藏」、隔天 `dating_map_taste_signals` 有 `react` [after: 2.5]

## 3. 文件

- [x] 3.1 `CLAUDE.md` 每日去哪玩推播段落
