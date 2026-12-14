## Why

2026-12-14 起每日去哪玩推播兩人都收（`daily-outing-push`）。阿康希望寶寶有參與感，但每按一次就通知對方太吵、也沒有驚喜，所以改成兩人都想去同一條時才通知，像配對成功；「我的收藏」也看得到對方收藏了什麼。

## What Changes

- **你們都想去**：按 ❤️ 喜歡或 📌 收藏後，另一個人 30 天內也對同一條按過 ❤️ 或 📌，就各推一則「💞 你們都想去：<標題>」，問要不要這週末就去（按鈕「👍 這週末就去」＝「就去這條」記成選了、「📖 詳細」）。同一條同一對人只通知一次（新表 `dating_map_outing_matches`、RPC `dating_map_outing_match`）
- **我的收藏看得到對方的**：自己收藏的在前（最多 5 條），對方收藏的接在後面（最多 5 條，標「📌 寶寶收藏的路線」），兩人都收藏的標「💞 你們都收藏了」

## Impact

- Affected specs: both-want-match（新增）
- Affected code: supabase/sql/dating_map_both_want.sql（新檔，手動執行）、line-webhook `daily.ts`（`savedPicks`、`fetchSaved`、`newMatches`）、`cards.ts`（`matchMessage`）、`index.ts`（`notifyMatches`、我的收藏）、測試 `daily_outing_test.ts`
- 部署順序：先執行 SQL，再部署 line-webhook；反過來時只是不會通知，喜歡／收藏照常記
- LINE 用量：每次配對 2 則
