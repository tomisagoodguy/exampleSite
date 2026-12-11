## Why

要記得的事散在聊天和腦中，忙起來就忘。現有的 LINE bot 只能記帳和推薦出遊，所以加上個人提醒：隨手記一句，每天早上收到一則整理好的訊息，附一句可以複製、修改後自己傳出去的話。

## What Changes

- 新增私訊指令 `記 <日期> <內容>`、`記 每年 <M/D> <內容>`，存成提醒
- 新增 `提醒` 指令，列出還沒完成的事，按按鈕完成或刪除
- 新增 `句子 <內容>` 指令，把一句話存進句庫；`句子` 回報還有幾句能用
- 每天 7:50（台北）推播一則給提醒的主人：天氣、今天與明天的事、過期未完成的事、即將到來的年度日子，以及一句建議和「複製」按鈕
- 所有指令只在主人與 bot 的私訊裡有效；在群組或由其他人傳，行為跟現在完全一樣
- 提醒與句庫用獨立的密鑰存取，網頁密碼讀不到，網頁也不顯示

## Capabilities

### New Capabilities

- `line-reminders`: 主人在 LINE 私訊記提醒與句子，每天早上收到一則整理好的推播

### Modified Capabilities

(none)

## Impact

- Affected specs: 新增 `line-reminders`。進行中的 change `ledger-line-bot` 不改；主人私訊的 `記 `、`提醒`、`句子` 會先由本功能處理，其他文字照舊交給記帳
- Affected code:
  - New: supabase/functions/line-webhook/remind.ts
  - Modified: supabase/functions/line-webhook/index.ts, CLAUDE.md
- Database（專案 adventure-map）：新增三張表與存取用的 RPC，啟用 `pg_cron`、`pg_net`，Vault 新增一個密鑰
- Edge Function（部署在舊專案）：新增路由 `line-webhook/remind` 與 secrets `LINE_REMINDER_KEY`、`LINE_REMINDER_OWNER`
- 外部服務：Open-Meteo（已在用）、LINE push，每月最多約 31 則
